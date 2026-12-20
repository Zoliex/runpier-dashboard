import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ALLOWED_ACTIONS = new Set(['start', 'stop', 'restart', 'reload']);

async function runPm2Cmd(args, timeout = 15000) {
  const bin = process.platform === 'win32' ? 'pm2.cmd' : 'pm2';
  return execFileAsync(bin, args, { timeout });
}

export async function listPm2Processes() {
  try {
    const { stdout } = await runPm2Cmd(['jlist'], 5000);
    const parsed = JSON.parse(stdout || '[]');
    if (!Array.isArray(parsed)) {
      return { available: true, processes: [] };
    }

    const processes = parsed.map((proc) => ({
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
      cwd: proc.pm2_env?.pm_cwd || '',
      outLogPath: proc.pm2_env?.pm_out_log_path || null,
      errLogPath: proc.pm2_env?.pm_err_log_path || null,
    }));

    return { available: true, processes };
  } catch (err) {
    return {
      available: false,
      error:
        err?.code === 'ENOENT' || err?.code === 'EINVAL'
          ? 'PM2 non installé sur cet hôte'
          : err.message,
      processes: [],
    };
  }
}

async function resolveVerifiedPm2Process(pmIdInput) {
  const id = Number(pmIdInput);
  if (!Number.isInteger(id) || id < 0 || id > 1000) {
    throw new Error('Identifiant PM2 invalide.');
  }
  const { available, processes } = await listPm2Processes();
  if (!available) {
    throw new Error('PM2 n’est pas disponible sur cet hôte.');
  }
  const target = processes.find((p) => p.pmId === id);
  if (!target) {
    throw new Error('Processus PM2 introuvable.');
  }
  return target;
}

export async function performPm2Action(pmId, action) {
  const act = String(action || '').trim().toLowerCase();
  if (!ALLOWED_ACTIONS.has(act)) {
    throw new Error('Action PM2 non autorisée.');
  }
  const target = await resolveVerifiedPm2Process(pmId);
  await runPm2Cmd([act, String(target.pmId)], 25000);
  const next = await listPm2Processes();
  return {
    ...next,
    processes: next.processes.map(({ outLogPath, errLogPath, ...rest }) => rest),
  };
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

export async function listSanitizedPm2Processes() {
  const res = await listPm2Processes();
  return {
    ...res,
    processes: res.processes.map(({ outLogPath, errLogPath, ...rest }) => rest),
  };
}
