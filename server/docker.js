import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ALLOWED_ACTIONS = new Set(['start', 'stop', 'restart']);
const CONTAINER_ID_RE = /^[a-f0-9]{12,64}$/;

async function runDockerCmd(args, timeout = 12000) {
  try {
    return await execFileAsync('docker', args, { timeout });
  } catch (err) {
    if (process.platform === 'linux') {
      return await execFileAsync('sudo', ['-n', 'docker', ...args], { timeout });
    }
    throw err;
  }
}

export async function listDockerContainers() {
  try {
    const { stdout } = await runDockerCmd(['ps', '-a', '--no-trunc', '--format', '{{json .}}'], 6000);
    const containers = stdout
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          const raw = JSON.parse(line);
          const labelsStr = String(raw.Labels || '');
          const projMatch = labelsStr.match(/com\.docker\.compose\.project=([^,]+)/);
          return {
            id: String(raw.ID || '').slice(0, 12),
            fullId: String(raw.ID || ''),
            name: String(raw.Names || ''),
            image: String(raw.Image || ''),
            state: String(raw.State || '').toLowerCase(),
            status: String(raw.Status || ''),
            ports: String(raw.Ports || ''),
            networks: String(raw.Networks || ''),
            composeProject: projMatch ? projMatch[1] : null,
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

    return { available: true, containers };
  } catch (err) {
    return {
      available: false,
      error: process.platform === 'win32' ? 'Docker Desktop non actif en local' : err.message,
      containers: [],
    };
  }
}

async function resolveVerifiedContainer(idInput) {
  const clean = String(idInput || '').trim().toLowerCase();
  if (!CONTAINER_ID_RE.test(clean)) {
    throw new Error('Identifiant de conteneur invalide.');
  }
  const { available, containers } = await listDockerContainers();
  if (!available) {
    throw new Error('Docker n’est pas disponible sur cet hôte.');
  }
  const target = containers.find((c) => c.id === clean || c.fullId === clean);
  if (!target) {
    throw new Error('Conteneur introuvable.');
  }
  return target;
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
