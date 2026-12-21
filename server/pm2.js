import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { checkGitRepoStatus } from './git.js';

const execFileAsync = promisify(execFile);
const ALLOWED_ACTIONS = new Set(['start', 'stop', 'restart', 'reload', 'delete']);
const ALLOWED_PM2_FILES = new Set([
  '.env',
  'ecosystem.config.js',
  'ecosystem.config.cjs',
  'settings.json',
]);
const APP_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,38}$/;
const SAFE_GIT_URL_RE = /^https:\/\/[a-zA-Z0-9._-]+(\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]+)+$/;
const SAFE_REL_PATH_RE = /^[a-zA-Z0-9._/-]{1,80}$/;

const SYSTEM_ENV_IGNORE = new Set([
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'PWD',
  'OLDPWD',
  'SHLVL',
  'TERM',
  'LANG',
  'LC_ALL',
  'LS_COLORS',
  'SSH_CLIENT',
  'SSH_CONNECTION',
  'SSH_TTY',
  'XDG_SESSION_ID',
  'XDG_RUNTIME_DIR',
  'DBUS_SESSION_BUS_ADDRESS',
  'NVM_DIR',
  'NVM_BIN',
  'NVM_INC',
  'NVM_CD_FLAGS',
  '_',
  'PM2_HOME',
  'PM2_USAGE',
  'PM2_JSON_PROCESSING',
  'unique_id',
  'pm_id',
  'name',
  'namespace',
  'status',
  'pm_cwd',
  'pm_exec_path',
  'pm_out_log_path',
  'pm_err_log_path',
  'pm_pid_path',
  'pm_uptime',
  'restart_time',
  'unstable_restarts',
  'created_at',
  'axm_actions',
  'axm_monitor',
  'axm_options',
  'axm_dynamic',
  'vizion_running',
  'km_link',
  'node_version',
  'exec_interpreter',
  'exec_mode',
  'instances',
  'autorestart',
  'watch',
  'merge_logs',
  'vizion',
  'treekill',
  'automation',
  'pmx',
  'instance_var',
  'username',
  'windowsHide',
  'kill_retry_time',
  'exit_code',
  'prev_restart_delay',
  'version',
  'versioning',
]);

const pm2Job = {
  state: 'idle',
  target: null,
  startedAt: null,
  finishedAt: null,
  exitCode: null,
  logs: [],
};

function appendPm2JobLog(chunk) {
  const lines = String(chunk || '')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter(Boolean);
  for (const line of lines) {
    pm2Job.logs.push(line);
  }
  if (pm2Job.logs.length > 320) {
    pm2Job.logs = pm2Job.logs.slice(-320);
  }
}

export function getPm2JobStatus() {
  return { ...pm2Job };
}

async function runPm2Cmd(args, timeout = 20000, extraEnv = undefined) {
  const bin = process.platform === 'win32' ? 'pm2.cmd' : 'pm2';
  return execFileAsync(bin, args, {
    timeout,
    env: extraEnv ? { ...process.env, ...extraEnv } : process.env,
  });
}

function resolveProjectRootFromCwd(cwd) {
  if (!cwd) return '';
  const base = path.basename(cwd).toLowerCase();
  if (['dist', 'build'].includes(base)) {
    return path.dirname(cwd);
  }
  return cwd;
}

async function detectAppCapabilities(cwd, { forceGitFetch = false } = {}) {
  const rootDir = resolveProjectRootFromCwd(cwd);
  if (!rootDir) {
    return { projectDir: '', hasGit: false, gitStatus: null, configFiles: ['.env'] };
  }

  let hasGit = false;
  let gitStatus = null;
  try {
    await fs.access(path.join(rootDir, '.git'));
    hasGit = true;
    gitStatus = await checkGitRepoStatus(rootDir, { forceFetch: forceGitFetch });
  } catch {
    hasGit = false;
  }

  const foundFiles = [];
  for (const fname of ALLOWED_PM2_FILES) {
    try {
      await fs.access(path.join(rootDir, fname));
      foundFiles.push(fname);
    } catch {
      // absent
    }
  }
  if (!foundFiles.includes('.env')) {
    foundFiles.unshift('.env');
  }

  return { projectDir: rootDir, hasGit, gitStatus, configFiles: foundFiles };
}

function extractCustomEnvVars(pm2Env = {}) {
  const source = pm2Env.env && typeof pm2Env.env === 'object' ? pm2Env.env : pm2Env;
  const custom = {};
  for (const [k, v] of Object.entries(source)) {
    if (SYSTEM_ENV_IGNORE.has(k)) continue;
    if (k.startsWith('npm_') || k.startsWith('axm_')) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      custom[k] = String(v);
    }
  }
  return custom;
}

export async function listPm2Processes({ forceGitFetch = false } = {}) {
  try {
    const { stdout } = await runPm2Cmd(['jlist'], 5000);
    const parsed = JSON.parse(stdout || '[]');
    if (!Array.isArray(parsed)) {
      return { available: true, processes: [], updatesCount: 0, job: getPm2JobStatus() };
    }

    const processes = await Promise.all(
      parsed.map(async (proc) => {
        const cwd = proc.pm2_env?.pm_cwd || '';
        const caps = await detectAppCapabilities(cwd, { forceGitFetch });
        return {
          pmId: Number(proc.pm_id),
          name: String(proc.name || `app-${proc.pm_id}`),
          namespace: String(proc.pm2_env?.namespace || 'default'),
          status: String(proc.pm2_env?.status || 'unknown'),
          pid: proc.pid || null,
          cpu: Number(proc.monit?.cpu || 0),
          memoryBytes: Number(proc.monit?.memory || 0),
          restarts: Number(proc.pm2_env?.restart_time || 0),
          uptimeSince: proc.pm2_env?.pm_uptime || null,
          mode: String(proc.pm2_env?.exec_mode || 'fork').replace('_mode', ''),
          version: proc.pm2_env?.version || null,
          script: proc.pm2_env?.pm_exec_path || '',
          args: Array.isArray(proc.pm2_env?.args) ? proc.pm2_env.args.join(' ') : '',
          cwd,
          projectDir: caps.projectDir,
          hasGit: caps.hasGit,
          gitStatus: caps.gitStatus,
          configFiles: caps.configFiles,
          customEnv: extractCustomEnvVars(proc.pm2_env),
          outLogPath: proc.pm2_env?.pm_out_log_path || null,
          errLogPath: proc.pm2_env?.pm_err_log_path || null,
        };
      })
    );

    const updatesCount = processes.filter((p) => p.gitStatus?.updateAvailable).length;

    return {
      available: true,
      processes,
      updatesCount,
      job: getPm2JobStatus(),
    };
  } catch (err) {
    return {
      available: false,
      error:
        err?.code === 'ENOENT' || err?.code === 'EINVAL'
          ? 'PM2 non installé sur cet hôte'
          : err.message,
      processes: [],
      updatesCount: 0,
      job: getPm2JobStatus(),
    };
  }
}

export async function listSanitizedPm2Processes({ forceGitFetch = false } = {}) {
  const res = await listPm2Processes({ forceGitFetch });
  return {
    ...res,
    processes: res.processes.map(({ outLogPath, errLogPath, ...rest }) => rest),
  };
}

async function resolveVerifiedPm2Process(pmIdInput) {
  const id = Number(pmIdInput);
  if (!Number.isInteger(id) || id < 0 || id > 1000) {
    throw new Error('Identifiant PM2 invalide.');
  }
  const { available, processes } = await listPm2Processes();
  if (!available) throw new Error('PM2 n’est pas disponible sur cet hôte.');
  const target = processes.find((p) => p.pmId === id);
  if (!target) throw new Error('Processus PM2 introuvable.');
  return target;
}

export async function performPm2Action(pmId, action) {
  const act = String(action || '').trim().toLowerCase();
  if (!ALLOWED_ACTIONS.has(act)) {
    throw new Error('Action PM2 non autorisée.');
  }
  const target = await resolveVerifiedPm2Process(pmId);
  const args =
    act === 'restart'
      ? ['restart', String(target.pmId), '--update-env']
      : [act, String(target.pmId)];
  await runPm2Cmd(args, 25000);
  if (act === 'delete') {
    await runPm2Cmd(['save'], 10000).catch(() => {});
  }
  return listSanitizedPm2Processes();
}

export async function savePm2Dump() {
  await runPm2Cmd(['save'], 12000);
  return { saved: true };
}

async function assertSafePm2DirForDeletion(targetDir) {
  const realHome = await fs.realpath(os.homedir());
  const realSelf = await fs.realpath(process.cwd()).catch(() => process.cwd());
  const realTarget = await fs.realpath(targetDir);
  if (!realTarget.startsWith(realHome + path.sep)) {
    throw new Error('Suppression refusée : le dossier est hors du répertoire personnel.');
  }
  const forbidden = new Set([
    realHome,
    realSelf,
    path.join(realHome, 'docker-stacks'),
    path.join(realHome, 'pm2-apps'),
  ]);
  if (forbidden.has(realTarget)) {
    throw new Error('Suppression refusée pour ce répertoire protégé.');
  }
  return realTarget;
}

export async function deletePm2Process(pmId, { deleteFiles = false } = {}) {
  const target = await resolveVerifiedPm2Process(pmId);
  let safeDir = null;
  if (deleteFiles && target.projectDir) {
    safeDir = await assertSafePm2DirForDeletion(target.projectDir);
  }

  await runPm2Cmd(['delete', String(target.pmId)], 25000);
  await runPm2Cmd(['save'], 12000).catch(() => {});

  if (deleteFiles && safeDir) {
    await fs.rm(safeDir, { recursive: true, force: true });
  }

  return listSanitizedPm2Processes();
}

export async function readPm2ConfigFile(pmId, fileName = '.env') {
  const target = await resolveVerifiedPm2Process(pmId);
  const cleanFile = String(fileName || '.env').trim();
  if (!ALLOWED_PM2_FILES.has(cleanFile)) {
    throw new Error('Fichier de configuration PM2 non autorisé.');
  }
  if (!target.projectDir) {
    throw new Error('Répertoire du projet PM2 introuvable.');
  }

  const realDir = await fs.realpath(target.projectDir);
  const filePath = path.join(realDir, cleanFile);
  if (path.dirname(filePath) !== realDir) {
    throw new Error('Chemin invalide.');
  }

  try {
    const content = await fs.readFile(filePath, 'utf8');
    return {
      pmId: target.pmId,
      name: target.name,
      fileName: cleanFile,
      content,
      exists: true,
      customEnv: target.customEnv,
    };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return {
        pmId: target.pmId,
        name: target.name,
        fileName: cleanFile,
        content: '',
        exists: false,
        customEnv: target.customEnv,
      };
    }
    throw err;
  }
}

export async function writePm2ConfigFile(
  pmId,
  { fileName = '.env', content = '', envOverrides = null, restart = true }
) {
  const target = await resolveVerifiedPm2Process(pmId);
  const cleanFile = String(fileName || '.env').trim();
  if (!ALLOWED_PM2_FILES.has(cleanFile)) {
    throw new Error('Fichier de configuration PM2 non autorisé.');
  }
  const text = String(content ?? '');
  if (text.length > 64 * 1024) {
    throw new Error('Fichier trop volumineux (max 64 Ko).');
  }

  const realDir = await fs.realpath(target.projectDir);
  const filePath = path.join(realDir, cleanFile);
  if (path.dirname(filePath) !== realDir) {
    throw new Error('Chemin invalide.');
  }

  if (cleanFile === 'settings.json' && text.trim()) {
    try {
      JSON.parse(text);
    } catch {
      throw new Error('Syntaxe JSON invalide dans settings.json.');
    }
  }

  try {
    await fs.copyFile(filePath, `${filePath}.bak`);
    await fs.chmod(`${filePath}.bak`, 0o600).catch(() => {});
  } catch {
    // didn't exist yet
  }

  const tmpPath = `${filePath}.runpier-tmp`;
  await fs.writeFile(tmpPath, text, { encoding: 'utf8', mode: 0o600 });
  await fs.chmod(tmpPath, 0o600).catch(() => {});
  await fs.rename(tmpPath, filePath);

  const sanitizedEnv = {};
  if (envOverrides && typeof envOverrides === 'object') {
    for (const [k, v] of Object.entries(envOverrides)) {
      if (/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(k) && !SYSTEM_ENV_IGNORE.has(k)) {
        sanitizedEnv[k] = String(v ?? '');
      }
    }
  }

  if (restart) {
    await runPm2Cmd(
      ['restart', String(target.pmId), '--update-env'],
      25000,
      Object.keys(sanitizedEnv).length > 0 ? sanitizedEnv : undefined
    );
    await runPm2Cmd(['save'], 10000).catch(() => {});
  }

  return listSanitizedPm2Processes();
}

function spawnStep(cmd, args, cwd, extraEnv = undefined) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      shell: false,
      cwd,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
        ...(extraEnv || {}),
      },
    });
    child.stdout.on('data', appendPm2JobLog);
    child.stderr.on('data', appendPm2JobLog);
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

// =========================================================
// CREATE & DEPLOY NEW PM2 APPLICATION (GIT CLONE OR LOCAL DIR)
// =========================================================
export async function startCreatePm2AppJob({
  name,
  sourceType = 'git', // 'git' | 'local'
  gitUrl = '',
  localDir = '',
  launchMode = 'npm-start', // 'npm-start' | 'static-serve' | 'script'
  scriptPath = 'index.js',
  serveFolder = 'dist',
  port = null,
  envContent = '',
  onSuccess = null,
}) {
  if (pm2Job.state === 'running') {
    throw new Error('Une opération PM2 est déjà en cours.');
  }

  const cleanName = String(name || '').trim();
  if (!APP_NAME_RE.test(cleanName)) {
    throw new Error(
      'Le nom PM2 doit contenir entre 2 et 39 caractères (lettres, chiffres, tirets ou underscores).'
    );
  }

  const numPort =
    port !== null && port !== undefined && port !== '' ? Number(port) : null;
  if (numPort !== null && (!Number.isInteger(numPort) || numPort < 1 || numPort > 65535)) {
    throw new Error('Le port local doit être compris entre 1 et 65535.');
  }

  const homeReal = await fs.realpath(os.homedir());
  let projectDir = '';

  if (sourceType === 'git') {
    const cleanUrl = String(gitUrl || '').trim();
    if (!SAFE_GIT_URL_RE.test(cleanUrl)) {
      throw new Error('Veuillez fournir une URL Git HTTPS valide (https://...).');
    }
    const appsRoot = path.join(homeReal, 'pm2-apps');
    await fs.mkdir(appsRoot, { recursive: true, mode: 0o700 });
    projectDir = path.join(appsRoot, cleanName);
    try {
      await fs.access(projectDir);
      throw new Error(`Le dossier ~/pm2-apps/${cleanName} existe déjà.`);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  } else {
    const rawLocal = String(localDir || '').trim().replace(/^~(?=$|[\\/])/, homeReal);
    if (!rawLocal) {
      throw new Error('Veuillez indiquer le chemin du dossier local sur le RPi.');
    }
    const resolved = path.resolve(homeReal, rawLocal);
    let realTarget;
    try {
      realTarget = await fs.realpath(resolved);
    } catch {
      throw new Error(`Le dossier "${rawLocal}" n’existe pas.`);
    }
    if (realTarget !== homeReal && !realTarget.startsWith(`${homeReal}${path.sep}`)) {
      throw new Error('Pour des raisons de sécurité, le dossier doit se trouver dans le répertoire utilisateur (~).');
    }
    projectDir = realTarget;
  }

  if (launchMode === 'static-serve') {
    if (!numPort) {
      throw new Error('Un port local est requis pour servir un dossier statique (pm2 serve).');
    }
    if (!SAFE_REL_PATH_RE.test(serveFolder) || serveFolder.includes('..')) {
      throw new Error('Dossier statique invalide.');
    }
  } else if (launchMode === 'script') {
    if (!SAFE_REL_PATH_RE.test(scriptPath) || scriptPath.includes('..')) {
      throw new Error('Chemin de script invalide.');
    }
  }

  pm2Job.state = 'running';
  pm2Job.target = cleanName;
  pm2Job.startedAt = Date.now();
  pm2Job.finishedAt = null;
  pm2Job.exitCode = null;
  pm2Job.logs = [`[Runpier] Déploiement de la nouvelle application PM2 "${cleanName}"...`];

  (async () => {
    try {
      if (sourceType === 'git') {
        appendPm2JobLog(`[Runpier] Clonage Git depuis ${gitUrl.trim()}...`);
        const cloneCode = await spawnStep('git', ['clone', gitUrl.trim(), projectDir], homeReal);
        if (cloneCode !== 0) {
          throw new Error(`Échec de git clone (code ${cloneCode}).`);
        }
      }

      if (String(envContent || '').trim()) {
        await fs.writeFile(path.join(projectDir, '.env'), String(envContent), {
          encoding: 'utf8',
          mode: 0o600,
        });
        appendPm2JobLog('[Runpier] Fichier .env enregistré (permissions 0600).');
      }

      // Detect Node project & package manager
      let hasPkgJson = false;
      let hasBuildScript = false;
      try {
        const pkgRaw = await fs.readFile(path.join(projectDir, 'package.json'), 'utf8');
        const pkg = JSON.parse(pkgRaw);
        hasPkgJson = true;
        hasBuildScript = Boolean(pkg?.scripts?.build);
      } catch {
        // non-Node project
      }

      const pkgMgr = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

      if (hasPkgJson && (sourceType === 'git' || launchMode !== 'script')) {
        appendPm2JobLog(`[Runpier] Installation des dépendances (${pkgMgr} install)...`);
        const instCode = await spawnStep(pkgMgr, ['install'], projectDir);
        if (instCode !== 0) {
          throw new Error(`Échec de ${pkgMgr} install (code ${instCode}).`);
        }
        if (hasBuildScript) {
          appendPm2JobLog(`[Runpier] Compilation (${pkgMgr} run build)...`);
          const buildCode = await spawnStep(pkgMgr, ['run', 'build'], projectDir);
          if (buildCode !== 0) {
            throw new Error(`Échec de ${pkgMgr} run build (code ${buildCode}).`);
          }
        }
      }

      const pm2Bin = process.platform === 'win32' ? 'pm2.cmd' : 'pm2';
      const extraEnv = numPort ? { PORT: String(numPort) } : {};
      let startArgs = [];

      if (launchMode === 'static-serve') {
        startArgs = [
          'serve',
          serveFolder,
          String(numPort),
          '--name',
          cleanName,
          '--spa',
        ];
      } else if (launchMode === 'script') {
        const isPy = scriptPath.endsWith('.py');
        startArgs = isPy
          ? ['start', scriptPath, '--name', cleanName, '--interpreter', 'python3']
          : ['start', scriptPath, '--name', cleanName];
      } else {
        startArgs = ['start', 'pnpm', '--name', cleanName, '--', 'start'];
      }

      appendPm2JobLog(`[Runpier] Démarrage dans PM2 (${startArgs.join(' ')})...`);
      const pm2Code = await spawnStep(pm2Bin, startArgs, projectDir, extraEnv);
      if (pm2Code !== 0) {
        throw new Error(`Échec du démarrage PM2 (code ${pm2Code}).`);
      }

      await spawnStep(pm2Bin, ['save'], projectDir);
      if (typeof onSuccess === 'function') {
        await onSuccess().catch((e) =>
          appendPm2JobLog(`[Runpier] Avertissement post-déploiement : ${e.message}`)
        );
      }

      pm2Job.state = 'succeeded';
      pm2Job.exitCode = 0;
      pm2Job.finishedAt = Date.now();
      appendPm2JobLog(`[Runpier] Application PM2 "${cleanName}" créée et sauvegardée avec succès !`);
    } catch (err) {
      pm2Job.state = 'failed';
      pm2Job.exitCode = 1;
      pm2Job.finishedAt = Date.now();
      appendPm2JobLog(`[Runpier] Erreur : ${err.message}`);
    }
  })();

  return getPm2JobStatus();
}

export async function startPm2GitUpdateJob(pmId) {
  if (pm2Job.state === 'running') {
    throw new Error('Une mise à jour PM2 est déjà en cours.');
  }
  const target = await resolveVerifiedPm2Process(pmId);
  if (!target.hasGit || !target.projectDir) {
    throw new Error(`Le projet "${target.name}" ne possède pas de dépôt Git détecté.`);
  }

  pm2Job.state = 'running';
  pm2Job.target = target.name;
  pm2Job.startedAt = Date.now();
  pm2Job.finishedAt = null;
  pm2Job.exitCode = null;
  pm2Job.logs = [
    `[Runpier] Mise à jour Git & redémarrage de "${target.name}" (${target.projectDir})...`,
  ];

  (async () => {
    try {
      const pullCode = await spawnStep('git', ['pull', '--ff-only'], target.projectDir);
      if (pullCode !== 0) {
        pm2Job.state = 'failed';
        pm2Job.exitCode = pullCode;
        pm2Job.finishedAt = Date.now();
        appendPm2JobLog(`[Runpier] git pull a échoué (code ${pullCode}).`);
        return;
      }

      let hasBuildScript = false;
      try {
        const pkgRaw = await fs.readFile(path.join(target.projectDir, 'package.json'), 'utf8');
        const pkg = JSON.parse(pkgRaw);
        hasBuildScript = Boolean(pkg?.scripts?.build);
      } catch {
        // ignore
      }

      if (hasBuildScript) {
        const pkgMgr = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
        appendPm2JobLog(`[Runpier] Installation & compilation (${pkgMgr} run build)...`);
        await spawnStep(pkgMgr, ['install'], target.projectDir);
        const buildCode = await spawnStep(pkgMgr, ['run', 'build'], target.projectDir);
        if (buildCode !== 0) {
          pm2Job.state = 'failed';
          pm2Job.exitCode = buildCode;
          pm2Job.finishedAt = Date.now();
          appendPm2JobLog(`[Runpier] Échec du build (code ${buildCode}).`);
          return;
        }
      }

      appendPm2JobLog(`[Runpier] Redémarrage PM2 de ${target.name}...`);
      const pm2Bin = process.platform === 'win32' ? 'pm2.cmd' : 'pm2';
      const restartCode = await spawnStep(
        pm2Bin,
        ['restart', String(target.pmId), '--update-env'],
        target.projectDir
      );

      // Refresh git cache after successful pull
      await checkGitRepoStatus(target.projectDir, { forceFetch: true }).catch(() => {});

      pm2Job.exitCode = restartCode;
      pm2Job.finishedAt = Date.now();
      pm2Job.state = restartCode === 0 ? 'succeeded' : 'failed';
      appendPm2JobLog(
        restartCode === 0
          ? `[Runpier] ${target.name} mis à jour et redémarré avec succès.`
          : `[Runpier] Échec du redémarrage PM2 (code ${restartCode}).`
      );
    } catch (err) {
      pm2Job.state = 'failed';
      pm2Job.exitCode = 1;
      pm2Job.finishedAt = Date.now();
      appendPm2JobLog(`[Runpier] Erreur : ${err.message}`);
    }
  })();

  return getPm2JobStatus();
}

async function readTailFile(filePath, maxLines = 60) {
  if (!filePath) return '';
  try {
    const handle = await fs.open(filePath, 'r');
    try {
      const stat = await handle.stat();
      const readSize = Math.min(stat.size, 32 * 1024);
      if (readSize <= 0) return '';
      const buf = Buffer.alloc(readSize);
      await handle.read(buf, 0, readSize, stat.size - readSize);
      const lines = buf.toString('utf8').split('\n');
      return lines.slice(-maxLines).join('\n').trim();
    } finally {
      await handle.close();
    }
  } catch {
    return '';
  }
}

export async function getPm2ProcessLogs(pmId, lines = 60) {
  const target = await resolveVerifiedPm2Process(pmId);
  const clamped = Math.max(10, Math.min(200, Number(lines) || 60));
  const [outLogs, errLogs] = await Promise.all([
    readTailFile(target.outLogPath, clamped),
    readTailFile(target.errLogPath, Math.min(40, clamped)),
  ]);

  const sections = [];
  if (outLogs) sections.push(`=== STDOUT ===\n${outLogs}`);
  if (errLogs) sections.push(`=== STDERR ===\n${errLogs}`);

  return {
    pmId: target.pmId,
    name: target.name,
    logs: sections.join('\n\n') || '(Aucun journal disponible)',
  };
}
