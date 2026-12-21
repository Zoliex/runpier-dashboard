import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// Cache repoDir -> { data, fetchedAt }
const repoStatusCache = new Map();
const FETCH_TTL_MS = 10 * 60 * 1000; // 10 minutes

const selfUpdateJob = {
  state: 'idle',
  startedAt: null,
  finishedAt: null,
  exitCode: null,
  logs: [],
};

function appendSelfLog(chunk) {
  const lines = String(chunk || '')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter(Boolean);
  for (const line of lines) {
    selfUpdateJob.logs.push(line);
  }
  if (selfUpdateJob.logs.length > 250) {
    selfUpdateJob.logs = selfUpdateJob.logs.slice(-250);
  }
}

export function getSelfUpdateJobStatus() {
  return { ...selfUpdateJob };
}

async function runGit(repoDir, args, timeout = 12000) {
  return execFileAsync('git', args, {
    cwd: repoDir,
    timeout,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      LC_ALL: 'C',
    },
  });
}

function sanitizeRemoteUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    parsed.username = '';
    parsed.password = '';
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export async function checkGitRepoStatus(repoDir, { forceFetch = false } = {}) {
  if (!repoDir) return null;

  try {
    await fs.access(path.join(repoDir, '.git'));
  } catch {
    return null;
  }

  const now = Date.now();
  const cached = repoStatusCache.get(repoDir);
  const shouldFetch = forceFetch || !cached || now - cached.fetchedAt > FETCH_TTL_MS;

  let fetchError = null;
  if (shouldFetch) {
    try {
      await runGit(repoDir, ['fetch', '--quiet'], 14000);
    } catch (err) {
      fetchError = err.message;
    }
  }

  try {
    const [{ stdout: branchOut }, { stdout: localOut }, remoteUrlRes] = await Promise.all([
      runGit(repoDir, ['rev-parse', '--abbrev-ref', 'HEAD'], 4000),
      runGit(repoDir, ['rev-parse', '--short', 'HEAD'], 4000),
      runGit(repoDir, ['config', '--get', 'remote.origin.url'], 4000).catch(() => ({ stdout: '' })),
    ]);

    const branch = branchOut.trim();
    const localCommit = localOut.trim();
    const remoteUrl = sanitizeRemoteUrl(remoteUrlRes.stdout);

    let remoteCommit = null;
    let ahead = 0;
    let behind = 0;
    let latestRemoteMessage = null;
    let hasUpstream = false;

    try {
      const [{ stdout: upHash }, { stdout: countsOut }, { stdout: msgOut }] = await Promise.all([
        runGit(repoDir, ['rev-parse', '--short', '@{u}'], 4000),
        runGit(repoDir, ['rev-list', '--left-right', '--count', 'HEAD...@{u}'], 4000),
        runGit(repoDir, ['log', '-1', '--format=%s', '@{u}'], 4000),
      ]);
      hasUpstream = true;
      remoteCommit = upHash.trim();
      const parts = countsOut.trim().split(/\s+/);
      ahead = Number(parts[0] || 0);
      behind = Number(parts[1] || 0);
      latestRemoteMessage = msgOut.trim() || null;
    } catch {
      hasUpstream = false;
    }

    const result = {
      isGit: true,
      branch,
      localCommit,
      remoteCommit,
      remoteUrl,
      hasUpstream,
      ahead,
      behind,
      updateAvailable: hasUpstream && behind > 0,
      upToDate: hasUpstream && behind === 0,
      latestRemoteMessage,
      fetchError,
      checkedAt: shouldFetch ? now : cached?.fetchedAt || now,
    };

    repoStatusCache.set(repoDir, {
      data: result,
      fetchedAt: shouldFetch ? now : cached?.fetchedAt || now,
    });

    return result;
  } catch {
    return null;
  }
}

export async function checkSelfRepoStatus({ forceFetch = false } = {}) {
  const rootDir = process.cwd();
  const status = await checkGitRepoStatus(rootDir, { forceFetch });
  return {
    repo: status,
    job: getSelfUpdateJobStatus(),
  };
}

function spawnStep(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      shell: false,
      cwd,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    child.stdout.on('data', appendSelfLog);
    child.stderr.on('data', appendSelfLog);
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

export function startSelfRepoUpdate() {
  if (selfUpdateJob.state === 'running') {
    throw new Error('Une mise à jour de Runpier est déjà en cours.');
  }

  const rootDir = process.cwd();
  selfUpdateJob.state = 'running';
  selfUpdateJob.startedAt = Date.now();
  selfUpdateJob.finishedAt = null;
  selfUpdateJob.exitCode = null;
  selfUpdateJob.logs = ['[Runpier] Récupération de la dernière version Git (git pull --ff-only)...'];

  (async () => {
    try {
      const pullCode = await spawnStep('git', ['pull', '--ff-only'], rootDir);
      if (pullCode !== 0) {
        selfUpdateJob.state = 'failed';
        selfUpdateJob.exitCode = pullCode;
        selfUpdateJob.finishedAt = Date.now();
        appendSelfLog(`[Runpier] git pull a échoué (code ${pullCode}).`);
        return;
      }

      const pnpmBin = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
      appendSelfLog('[Runpier] Mise à jour des dépendances & compilation Vite (pnpm)...');
      await spawnStep(pnpmBin, ['install'], rootDir);
      const buildCode = await spawnStep(pnpmBin, ['run', 'build'], rootDir);
      if (buildCode !== 0) {
        selfUpdateJob.state = 'failed';
        selfUpdateJob.exitCode = buildCode;
        selfUpdateJob.finishedAt = Date.now();
        appendSelfLog(`[Runpier] Échec du build Vite (code ${buildCode}).`);
        return;
      }

      repoStatusCache.delete(rootDir);
      selfUpdateJob.state = 'succeeded';
      selfUpdateJob.exitCode = 0;
      selfUpdateJob.finishedAt = Date.now();
      appendSelfLog('[Runpier] Build terminé ! Redémarrage du service...');

      if (process.platform === 'linux') {
        setTimeout(() => {
          spawn('sudo', ['-n', 'systemctl', 'restart', 'runpier-dashboard.service'], {
            detached: true,
            stdio: 'ignore',
          }).unref();
        }, 900);
      }
    } catch (err) {
      selfUpdateJob.state = 'failed';
      selfUpdateJob.exitCode = 1;
      selfUpdateJob.finishedAt = Date.now();
      appendSelfLog(`[Runpier] Erreur : ${err.message}`);
    }
  })();

  return getSelfUpdateJobStatus();
}
