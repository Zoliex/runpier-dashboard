import os from 'node:os';
import fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

function snapshotCpuTimes() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const type of Object.keys(cpu.times)) {
      total += cpu.times[type];
    }
    idle += cpu.times.idle;
  }
  return { idle, total, cores: cpus.length, model: cpus[0]?.model || 'ARM Cortex-A72' };
}

let prevCpu = snapshotCpuTimes();
let currentCpuPercent = 0;

setInterval(() => {
  const next = snapshotCpuTimes();
  const idleDelta = next.idle - prevCpu.idle;
  const totalDelta = next.total - prevCpu.total;
  if (totalDelta > 0) {
    currentCpuPercent = Math.max(0, Math.min(100, Math.round((1 - idleDelta / totalDelta) * 1000) / 10));
  }
  prevCpu = next;
}, 2500).unref();

async function readDeviceModel() {
  if (process.platform === 'linux') {
    for (const p of ['/proc/device-tree/model', '/sys/firmware/devicetree/base/model']) {
      try {
        const raw = await fs.readFile(p, 'utf8');
        const cleaned = raw.replace(/\0/g, '').trim();
        if (cleaned) return cleaned;
      } catch {
        // ignore
      }
    }
  }
  return `${os.type()} ${os.arch()}`;
}

async function readCpuTemperature() {
  if (process.platform === 'linux') {
    try {
      const raw = await fs.readFile('/sys/class/thermal/thermal_zone0/temp', 'utf8');
      const milli = Number(raw.trim());
      if (!Number.isNaN(milli) && milli > 0) {
        return Math.round((milli / 100) ) / 10;
      }
    } catch {
      // fallback to vcgencmd
    }
    try {
      const { stdout } = await execFileAsync('vcgencmd', ['measure_temp'], { timeout: 1500 });
      const m = stdout.match(/temp=([\d.]+)/);
      if (m) return Number(m[1]);
    } catch {
      // ignore
    }
  }
  return null;
}

async function readThrottleState() {
  if (process.platform !== 'linux') return null;
  try {
    const { stdout } = await execFileAsync('vcgencmd', ['get_throttled'], { timeout: 1500 });
    const m = stdout.match(/throttled=(0x[0-9a-fA-F]+)/);
    if (!m) return null;
    const flags = parseInt(m[1], 16);
    return {
      raw: m[1],
      underVoltageNow: Boolean(flags & 0x1),
      throttledNow: Boolean(flags & 0x4),
      underVoltageOccurred: Boolean(flags & 0x10000),
      healthy: flags === 0,
    };
  } catch {
    return null;
  }
}

async function readMemory() {
  if (process.platform === 'linux') {
    try {
      const meminfo = await fs.readFile('/proc/meminfo', 'utf8');
      const map = {};
      for (const line of meminfo.split('\n')) {
        const m = line.match(/^(\w+):\s+(\d+)/);
        if (m) map[m[1]] = Number(m[2]) * 1024;
      }
      if (map.MemTotal && map.MemAvailable !== undefined) {
        const total = map.MemTotal;
        const used = Math.max(0, total - map.MemAvailable);
        return {
          totalBytes: total,
          usedBytes: used,
          percent: Math.round((used / total) * 1000) / 10,
        };
      }
    } catch {
      // fallback below
    }
  }
  const total = os.totalmem();
  const used = total - os.freemem();
  return {
    totalBytes: total,
    usedBytes: used,
    percent: Math.round((used / total) * 1000) / 10,
  };
}

async function readDiskUsage() {
  try {
    const targetPath = process.platform === 'win32' ? process.cwd() : '/';
    const stats = await fs.statfs(targetPath);
    const total = stats.blocks * stats.bsize;
    const free = stats.bavail * stats.bsize;
    const used = Math.max(0, total - free);
    return {
      totalBytes: total,
      usedBytes: used,
      freeBytes: free,
      percent: total > 0 ? Math.round((used / total) * 1000) / 10 : 0,
    };
  } catch {
    return null;
  }
}

function readNetworkAddresses() {
  const nets = os.networkInterfaces();
  const lanIps = [];
  const tailscaleIps = [];

  for (const [iface, addrs] of Object.entries(nets)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.internal || addr.family !== 'IPv4') continue;
      if (
        iface.toLowerCase().includes('tailscale') ||
        addr.address.startsWith('100.')
      ) {
        tailscaleIps.push(addr.address);
      } else if (!iface.startsWith('docker') && !iface.startsWith('br-') && !iface.startsWith('veth')) {
        lanIps.push(addr.address);
      }
    }
  }

  return { lanIps, tailscaleIps };
}

let cachedModelPromise = null;

export async function getSystemStatus() {
  if (!cachedModelPromise) {
    cachedModelPromise = readDeviceModel();
  }

  const [model, tempC, throttle, memory, disk] = await Promise.all([
    cachedModelPromise,
    readCpuTemperature(),
    readThrottleState(),
    readMemory(),
    readDiskUsage(),
  ]);

  const loadAvg = os.loadavg();
  const network = readNetworkAddresses();

  return {
    hostname: os.hostname(),
    model,
    platform: process.platform,
    arch: os.arch(),
    uptimeSeconds: Math.floor(os.uptime()),
    cpu: {
      percent: currentCpuPercent,
      cores: prevCpu.cores,
      model: prevCpu.model,
      loadAvg: process.platform === 'win32' ? null : loadAvg.map((n) => Math.round(n * 100) / 100),
      tempC,
      throttle,
    },
    memory,
    disk,
    network,
    timestamp: Date.now(),
  };
}
