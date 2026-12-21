import fs from 'node:fs/promises';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

let cachedUpdateCheck = null;

const upgradeJob = {
  state: 'idle', // 'idle' | 'running' | 'succeeded' | 'failed'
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
    upgradeJob.logs.push(line);
  }
  if (upgradeJob.logs.length > 350) {
    upgradeJob.logs = upgradeJob.logs.slice(-350);
  }
}

async function isRebootRequired() {
  if (process.platform !== 'linux') return false;
  try {
    await fs.access('/var/run/reboot-required');
    return true;
  } catch {
    return false;
  }
}

function parseAptUpgradable(stdout) {
  const packages = [];
  for (const rawLine of String(stdout || '').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('Listing') || line.startsWith('En train de lister')) continue;
    // Format: pkg/suite1,suite2 newVer arch [upgradable from: oldVer]
    const m = line.match(/^([^\s/]+)\/([^\s]+)\s+([^\s]+)\s+([^\s]+)\s+\[.*?:\s*([^\]]+)\]/);
    if (m) {
      const suite = m[2];
      packages.push({
        name: m[1],
        suite,
        newVersion: m[3],
        arch: m[4],
        currentVersion: m[5].trim(),
        isSecurity: suite.toLowerCase().includes('security'),
      });
    }
  }
  packages.sort((a, b) => Number(b.isSecurity) - Number(a.isSecurity) || a.name.localeCompare(b.name));
  return packages;
}

export async function checkSystemUpdates({ refreshIndex = false } = {}) {
  if (process.platform !== 'linux') {
    return {
      supported: false,
      platform: process.platform,
      upToDate: true,
      packages: [],
      securityCount: 0,
      rebootRequired: false,
      lastCheckedAt: Date.now(),
      job: getUpgradeJobStatus(),
    };
  }

  if (refreshIndex && upgradeJob.state !== 'running') {
    await execFileAsync('sudo', ['-n', 'apt-get', 'update', '-q'], {
      timeout: 90000,
      env: { ...process.env, LC_ALL: 'C', DEBIAN_FRONTEND: 'noninteractive' },
    });
  }

  const [{ stdout }, rebootRequired] = await Promise.all([
    execFileAsync('apt', ['list', '--upgradable'], {
      timeout: 15000,
      env: { ...process.env, LC_ALL: 'C' },
    }),
    isRebootRequired(),
  ]);

  const packages = parseAptUpgradable(stdout);
  const securityCount = packages.filter((p) => p.isSecurity).length;

  cachedUpdateCheck = {
    supported: true,
    platform: process.platform,
    upToDate: packages.length === 0,
    packages,
    securityCount,
    rebootRequired,
    lastCheckedAt: Date.now(),
  };

  return {
    ...cachedUpdateCheck,
    job: getUpgradeJobStatus(),
  };
}

export function getCachedUpdatesSummary() {
  return cachedUpdateCheck;
}

export function getUpgradeJobStatus() {
  return {
    state: upgradeJob.state,
    startedAt: upgradeJob.startedAt,
    finishedAt: upgradeJob.finishedAt,
    exitCode: upgradeJob.exitCode,
    logs: upgradeJob.logs,
  };
}

export function startSystemUpgrade() {
  if (process.platform !== 'linux') {
    throw new Error('La mise à jour APT n’est disponible que sur le Raspberry Pi (Linux).');
  }
  if (upgradeJob.state === 'running') {
    throw new Error('Une mise à jour système est déjà en cours.');
  }

  upgradeJob.state = 'running';
  upgradeJob.startedAt = Date.now();
  upgradeJob.finishedAt = null;
  upgradeJob.exitCode = null;
  upgradeJob.logs = ['[Runpier] Synchronisation des dépôts APT (apt-get update)...'];

  const runStep = (cmd, args) =>
    new Promise((resolve, reject) => {
      const child = spawn(cmd, args, {
        shell: false,
        env: {
          ...process.env,
          LC_ALL: 'C',
          DEBIAN_FRONTEND: 'noninteractive',
          APT_LISTCHANGES_FRONTEND: 'none',
        },
      });
      child.stdout.on('data', appendJobLog);
      child.stderr.on('data', appendJobLog);
      child.on('error', reject);
      child.on('close', (code) => resolve(code ?? 1));
    });

  (async () => {
    try {
      const updateCode = await runStep('sudo', ['-n', 'apt-get', 'update', '-q']);
      if (updateCode !== 0) {
        upgradeJob.state = 'failed';
        upgradeJob.exitCode = updateCode;
        upgradeJob.finishedAt = Date.now();
        appendJobLog(`[Runpier] Échec de apt-get update (code ${updateCode}).`);
        return;
      }

      appendJobLog('[Runpier] Installation des mises à jour (apt-get full-upgrade -y)...');
      const upgradeCode = await runStep('sudo', [
        '-n',
        'env',
        'DEBIAN_FRONTEND=noninteractive',
        'APT_LISTCHANGES_FRONTEND=none',
        'apt-get',
        'full-upgrade',
        '-y',
        '-o',
        'Dpkg::Options::=--force-confdef',
        '-o',
        'Dpkg::Options::=--force-confold',
      ]);

      upgradeJob.exitCode = upgradeCode;
      upgradeJob.finishedAt = Date.now();
      if (upgradeCode === 0) {
        upgradeJob.state = 'succeeded';
        appendJobLog('[Runpier] Mise à jour du Raspberry Pi terminée avec succès.');
        await checkSystemUpdates({ refreshIndex: false }).catch(() => {});
      } else {
        upgradeJob.state = 'failed';
        appendJobLog(`[Runpier] apt-get upgrade s’est terminé avec le code ${upgradeCode}.`);
      }
    } catch (err) {
      upgradeJob.state = 'failed';
      upgradeJob.exitCode = 1;
      upgradeJob.finishedAt = Date.now();
      appendJobLog(`[Runpier] Erreur système : ${err.message}`);
    }
  })();

  return getUpgradeJobStatus();
}
