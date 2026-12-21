import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ALLOWED_ACTIONS = new Set(['start', 'stop', 'restart']);
const CONTAINER_ID_RE = /^[a-f0-9]{12,64}$/;
const STACK_SLUG_RE = /^[a-z0-9][a-z0-9_-]{1,38}$/;
const ALLOWED_CONFIG_FILENAMES = new Set([
  'docker-compose.yml',
  'docker-compose.yaml',
  'compose.yml',
  'compose.yaml',
  '.env',
  'nginx.conf',
  'Caddyfile',
]);

const dockerJob = {
  state: 'idle', // 'idle' | 'running' | 'succeeded' | 'failed'
  target: null,
  startedAt: null,
  finishedAt: null,
  exitCode: null,
  logs: [],
};

function appendJobLog(chunk) {
  const lines = String(chunk || '')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter(Boolean);
  for (const line of lines) {
    dockerJob.logs.push(line);
  }
  if (dockerJob.logs.length > 350) {
    dockerJob.logs = dockerJob.logs.slice(-350);
  }
}

export function getDockerJobStatus() {
  return { ...dockerJob };
}

let useSudoDocker = false;

async function runDockerCmd(args, timeout = 15000, cwd = undefined) {
  try {
    if (useSudoDocker && process.platform === 'linux') {
      return await execFileAsync('sudo', ['-n', 'docker', ...args], { timeout, cwd });
    }
    return await execFileAsync('docker', args, { timeout, cwd });
  } catch (err) {
    if (process.platform === 'linux' && !useSudoDocker) {
      const res = await execFileAsync('sudo', ['-n', 'docker', ...args], { timeout, cwd });
      useSudoDocker = true;
      return res;
    }
    throw err;
  }
}

function spawnDockerStep(args, cwd) {
  return new Promise((resolve, reject) => {
    const cmd = useSudoDocker && process.platform === 'linux' ? 'sudo' : 'docker';
    const finalArgs =
      useSudoDocker && process.platform === 'linux' ? ['-n', 'docker', ...args] : args;
    const child = spawn(cmd, finalArgs, { shell: false, cwd });
    child.stdout.on('data', appendJobLog);
    child.stderr.on('data', appendJobLog);
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

function parseLabelsMap(labelsStr) {
  const out = {};
  for (const part of String(labelsStr || '').split(',')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    out[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  }
  return out;
}

async function discoverManagedStackDirs(containers) {
  const stacksMap = new Map();

  for (const c of containers) {
    if (c.composeProject && c.composeWorkingDir) {
      const existing = stacksMap.get(c.composeProject);
      if (!existing) {
        stacksMap.set(c.composeProject, {
          project: c.composeProject,
          workingDir: c.composeWorkingDir,
          composeFile:
            c.composeConfigFile || path.join(c.composeWorkingDir, 'docker-compose.yml'),
          containers: [c],
        });
      } else {
        existing.containers.push(c);
      }
    }
  }

  // Also include stacks created via Runpier under ~/docker-stacks/*
  const customRoot = path.join(os.homedir(), 'docker-stacks');
  try {
    const entries = await fs.readdir(customRoot, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isDirectory() || !STACK_SLUG_RE.test(ent.name)) continue;
      if (stacksMap.has(ent.name)) continue;
      const dir = path.join(customRoot, ent.name);
      for (const fname of ['docker-compose.yml', 'compose.yaml', 'compose.yml']) {
        const candidate = path.join(dir, fname);
        try {
          await fs.access(candidate);
          stacksMap.set(ent.name, {
            project: ent.name,
            workingDir: dir,
            composeFile: candidate,
            containers: [],
          });
          break;
        } catch {
          // continue
        }
      }
    }
  } catch {
    // ~/docker-stacks may not exist yet
  }

  // List available safe config files in each stack directory
  const stacks = [];
  for (const st of stacksMap.values()) {
    const files = [];
    for (const fname of ALLOWED_CONFIG_FILENAMES) {
      try {
        await fs.access(path.join(st.workingDir, fname));
        files.push(fname);
      } catch {
        // file absent
      }
    }
    stacks.push({
      project: st.project,
      workingDir: st.workingDir,
      composeFileName: path.basename(st.composeFile),
      availableFiles: files,
      containerCount: st.containers.length,
      runningCount: st.containers.filter((c) => c.state === 'running').length,
    });
  }

  stacks.sort((a, b) => a.project.localeCompare(b.project));
  return { stacks, stacksMap };
}

export async function listDockerContainers() {
  try {
    const { stdout } = await runDockerCmd(
      ['ps', '-a', '--no-trunc', '--format', '{{json .}}'],
      6000
    );
    const containers = stdout
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          const raw = JSON.parse(line);
          const labels = parseLabelsMap(raw.Labels);
          const cfgFiles = labels['com.docker.compose.project.config_files'] || '';
          return {
            id: String(raw.ID || '').slice(0, 12),
            fullId: String(raw.ID || ''),
            name: String(raw.Names || ''),
            image: String(raw.Image || ''),
            state: String(raw.State || '').toLowerCase(),
            status: String(raw.Status || ''),
            ports: String(raw.Ports || ''),
            networks: String(raw.Networks || ''),
            composeProject: labels['com.docker.compose.project'] || null,
            composeWorkingDir: labels['com.docker.compose.project.working_dir'] || null,
            composeConfigFile: cfgFiles ? cfgFiles.split(',')[0].trim() : null,
            createdAt: String(raw.CreatedAt || ''),
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    containers.sort((a, b) => {
      const aRun = a.state === 'running' ? 1 : 0;
      const bRun = b.state === 'running' ? 1 : 0;
      if (aRun !== bRun) return bRun - aRun;
      return a.name.localeCompare(b.name);
    });

    const { stacks } = await discoverManagedStackDirs(containers);

    return {
      available: true,
      containers,
      stacks,
      job: getDockerJobStatus(),
    };
  } catch (err) {
    return {
      available: false,
      error: process.platform === 'win32' ? 'Docker Desktop non actif en local' : err.message,
      containers: [],
      stacks: [],
      job: getDockerJobStatus(),
    };
  }
}

async function resolveVerifiedContainer(idInput) {
  const clean = String(idInput || '').trim().toLowerCase();
  if (!CONTAINER_ID_RE.test(clean)) {
    throw new Error('Identifiant de conteneur invalide.');
  }
  const { available, containers } = await listDockerContainers();
  if (!available) throw new Error('Docker n’est pas disponible sur cet hôte.');
  const target = containers.find((c) => c.id === clean || c.fullId === clean);
  if (!target) throw new Error('Conteneur introuvable.');
  return target;
}

async function resolveVerifiedStack(projectName) {
  const clean = String(projectName || '').trim();
  const { available, containers } = await listDockerContainers();
  if (!available) throw new Error('Docker n’est pas disponible sur cet hôte.');
  const { stacksMap } = await discoverManagedStackDirs(containers);
  const stack = stacksMap.get(clean);
  if (!stack) {
    throw new Error(`Stack Docker Compose "${clean}" introuvable.`);
  }
  return stack;
}

export async function performDockerAction(containerId, action) {
  const act = String(action || '').trim().toLowerCase();
  if (!ALLOWED_ACTIONS.has(act)) {
    throw new Error('Action Docker non autorisée.');
  }
  const target = await resolveVerifiedContainer(containerId);
  await runDockerCmd([act, target.fullId], 30000);
  return listDockerContainers();
}

export async function getDockerContainerLogs(containerId, lines = 80) {
  const target = await resolveVerifiedContainer(containerId);
  const clamped = Math.max(10, Math.min(250, Number(lines) || 80));
  const { stdout, stderr } = await runDockerCmd(
    ['logs', '--tail', String(clamped), '--timestamps', target.fullId],
    6000
  );
  const combined = [stdout, stderr].filter(Boolean).join('\n').trim();
  return {
    id: target.id,
    name: target.name,
    logs: combined || '(Aucune sortie de journal récente)',
  };
}

// =========================================================
// DOCKER STACK CONFIG FILE READ / VALIDATED WRITE / CREATE
// =========================================================
export async function readDockerStackFile(projectName, fileName) {
  const stack = await resolveVerifiedStack(projectName);
  const cleanFile = String(fileName || '').trim();
  if (!ALLOWED_CONFIG_FILENAMES.has(cleanFile)) {
    throw new Error('Nom de fichier de configuration non autorisé.');
  }

  const realDir = await fs.realpath(stack.workingDir);
  const targetPath = path.join(realDir, cleanFile);
  if (path.dirname(targetPath) !== realDir) {
    throw new Error('Chemin invalide.');
  }

  try {
    const content = await fs.readFile(targetPath, 'utf8');
    return { project: stack.project, fileName: cleanFile, content, exists: true };
  } catch (err) {
    if (err.code === 'ENOENT' && cleanFile === '.env') {
      return { project: stack.project, fileName: cleanFile, content: '', exists: false };
    }
    throw new Error(`Fichier ${cleanFile} introuvable dans cette stack.`);
  }
}

export async function writeDockerStackFile(projectName, fileName, content, { redeploy = false } = {}) {
  const stack = await resolveVerifiedStack(projectName);
  const cleanFile = String(fileName || '').trim();
  if (!ALLOWED_CONFIG_FILENAMES.has(cleanFile)) {
    throw new Error('Nom de fichier de configuration non autorisé.');
  }
  const text = String(content ?? '');
  if (text.length > 128 * 1024) {
    throw new Error('Fichier trop volumineux (max 128 Ko).');
  }

  const realDir = await fs.realpath(stack.workingDir);
  const targetPath = path.join(realDir, cleanFile);
  if (path.dirname(targetPath) !== realDir) {
    throw new Error('Chemin invalide.');
  }

  const isComposeYaml = [
    'docker-compose.yml',
    'docker-compose.yaml',
    'compose.yml',
    'compose.yaml',
  ].includes(cleanFile);

  const tmpPath = path.join(realDir, `.runpier-tmp-${cleanFile}`);
  await fs.writeFile(tmpPath, text, { encoding: 'utf8', mode: 0o600 });

  if (isComposeYaml) {
    try {
      await runDockerCmd(['compose', '-f', tmpPath, 'config', '-q'], 10000, realDir);
    } catch (err) {
      await fs.unlink(tmpPath).catch(() => {});
      const detail = err.stderr || err.message || 'Syntaxe YAML Docker Compose invalide.';
      throw new Error(`Validation Docker Compose échouée : ${detail}`);
    }
  }

  // Backup existing file before replacing
  try {
    await fs.copyFile(targetPath, `${targetPath}.bak`);
    await fs.chmod(`${targetPath}.bak`, 0o600).catch(() => {});
  } catch {
    // file didn't exist yet (e.g. new .env)
  }

  await fs.chmod(tmpPath, 0o600).catch(() => {});
  await fs.rename(tmpPath, targetPath);

  if (redeploy) {
    startDockerUpdateJob({ projectName: stack.project, pullImages: false });
  }

  return { saved: true, redeployStarted: Boolean(redeploy), job: getDockerJobStatus() };
}

export async function createNewDockerStack({ projectName, composeContent, envContent = '' }) {
  const slug = String(projectName || '').trim().toLowerCase();
  if (!STACK_SLUG_RE.test(slug)) {
    throw new Error(
      'Le nom de la stack doit contenir uniquement des lettres minuscules, chiffres, tirets ou underscores (2 à 39 caractères).'
    );
  }

  const stackDir = path.join(os.homedir(), 'docker-stacks', slug);
  try {
    await fs.access(stackDir);
    throw new Error(`Le dossier ~/docker-stacks/${slug} existe déjà.`);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  await fs.mkdir(stackDir, { recursive: true, mode: 0o700 });
  const composePath = path.join(stackDir, 'docker-compose.yml');
  const envPath = path.join(stackDir, '.env');

  await fs.writeFile(composePath, String(composeContent || ''), { encoding: 'utf8', mode: 0o600 });
  if (String(envContent || '').trim()) {
    await fs.writeFile(envPath, String(envContent), { encoding: 'utf8', mode: 0o600 });
  }

  try {
    await runDockerCmd(['compose', '-f', composePath, 'config', '-q'], 10000, stackDir);
  } catch (err) {
    await fs.rm(stackDir, { recursive: true, force: true }).catch(() => {});
    const detail = err.stderr || err.message || 'YAML invalide';
    throw new Error(`Validation Docker Compose échouée : ${detail}`);
  }

  startDockerUpdateJob({ projectName: slug, pullImages: true });
  return listDockerContainers();
}

// =========================================================
// DOCKER PULL & RECREATE BACKGROUND JOB
// =========================================================
export function startDockerUpdateJob({ projectName = null, pullImages = true } = {}) {
  if (dockerJob.state === 'running') {
    throw new Error('Une opération Docker est déjà en cours.');
  }

  dockerJob.state = 'running';
  dockerJob.target = projectName || 'all';
  dockerJob.startedAt = Date.now();
  dockerJob.finishedAt = null;
  dockerJob.exitCode = null;
  dockerJob.logs = [
    projectName
      ? `[Runpier] Démarrage ${pullImages ? 'de la mise à jour (pull + up -d)' : 'du redéploiement (up -d)'} pour "${projectName}"...`
      : '[Runpier] Mise à jour de toutes les stacks Docker Compose...',
  ];

  (async () => {
    try {
      const { available, containers } = await listDockerContainers();
      if (!available) throw new Error('Docker indisponible.');
      const { stacksMap } = await discoverManagedStackDirs(containers);

      const targets = projectName
        ? [stacksMap.get(projectName)].filter(Boolean)
        : Array.from(stacksMap.values());

      if (!targets.length) {
        throw new Error('Aucune stack Docker Compose correspondante trouvée.');
      }

      let lastCode = 0;
      for (const st of targets) {
        appendJobLog(`\n--- Stack: ${st.project} (${st.workingDir}) ---`);
        if (pullImages) {
          const pullCode = await spawnDockerStep(
            ['compose', '-f', st.composeFile, 'pull'],
            st.workingDir
          );
          if (pullCode !== 0) {
            lastCode = pullCode;
            appendJobLog(`[Runpier] Échec du pull sur ${st.project} (code ${pullCode}).`);
            continue;
          }
        }

        const upCode = await spawnDockerStep(
          ['compose', '-f', st.composeFile, 'up', '-d', '--remove-orphans'],
          st.workingDir
        );
        if (upCode !== 0) {
          lastCode = upCode;
          appendJobLog(`[Runpier] Échec de up -d sur ${st.project} (code ${upCode}).`);
        } else {
          appendJobLog(`[Runpier] Stack ${st.project} opérationnelle.`);
        }
      }

      dockerJob.exitCode = lastCode;
      dockerJob.finishedAt = Date.now();
      dockerJob.state = lastCode === 0 ? 'succeeded' : 'failed';
      if (lastCode === 0) {
        appendJobLog('\n[Runpier] Opération Docker terminée avec succès.');
      }
    } catch (err) {
      dockerJob.state = 'failed';
      dockerJob.exitCode = 1;
      dockerJob.finishedAt = Date.now();
      appendJobLog(`[Runpier] Erreur Docker : ${err.message}`);
    }
  })();

  return getDockerJobStatus();
}
