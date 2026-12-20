import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { extractFaviconData, suggestBestLogoUrl } from './logos.js';

const execFileAsync = promisify(execFile);

const SYSTEM_EXCLUDED_PORTS = new Set([22, 53, 67, 68, 111, 123, 137, 138, 139, 445, 5353]);

const KNOWN_PORT_HINTS = {
  631: { name: 'CUPS Serveur d’impression', category: 'Système', logoQuery: 'cups' },
  1880: { name: 'Node-RED', category: 'Domotique', logoQuery: 'node-red' },
  1883: { name: 'Mosquitto MQTT', category: 'Domotique', logoQuery: 'mosquitto' },
  1984: { name: 'go2rtc', category: 'Média & Flux', logoQuery: 'go2rtc' },
  3000: { name: 'Service Web (3000)', category: 'Applications', logoQuery: 'nodejs' },
  5580: { name: 'Matter Server', category: 'Domotique', logoQuery: 'matter' },
  8055: { name: 'Directus', category: 'Données', logoQuery: 'directus' },
  8080: { name: 'Service Web (8080)', category: 'Applications', logoQuery: 'nginx' },
  8096: { name: 'Jellyfin', category: 'Média', logoQuery: 'jellyfin' },
  8123: { name: 'Home Assistant', category: 'Domotique', logoQuery: 'home-assistant' },
  9000: { name: 'Portainer', category: 'Infrastructure', logoQuery: 'portainer' },
  9090: { name: 'Prometheus / Cockpit', category: 'Monitoring', logoQuery: 'prometheus' },
  11434: { name: 'Ollama API', category: 'IA Locale', logoQuery: 'ollama' },
  18554: { name: 'go2rtc RTSP', category: 'Média & Flux', logoQuery: 'go2rtc' },
  18555: { name: 'go2rtc WebRTC', category: 'Média & Flux', logoQuery: 'go2rtc' },
};

async function getDockerContainers() {
  const tryCmd = async (bin, args) => {
    const { stdout } = await execFileAsync(bin, args, { timeout: 3000 });
    return stdout
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  };

  try {
    return await tryCmd('docker', ['ps', '--format', '{{json .}}']);
  } catch {
    if (process.platform === 'linux') {
      try {
        return await tryCmd('sudo', ['-n', 'docker', 'ps', '--format', '{{json .}}']);
      } catch {
        return [];
      }
    }
    return [];
  }
}

async function getPm2Processes() {
  try {
    const bin = process.platform === 'win32' ? 'pm2.cmd' : 'pm2';
    const { stdout } = await execFileAsync(bin, ['jlist'], { timeout: 3000 });
    const list = JSON.parse(stdout);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function listListeningSocketsLinux() {
  let stdout = '';
  try {
    ({ stdout } = await execFileAsync('sudo', ['-n', 'ss', '-tlnp'], { timeout: 3000 }));
  } catch {
    try {
      ({ stdout } = await execFileAsync('ss', '-tlnp'.split(' '), { timeout: 3000 }));
    } catch {
      return [];
    }
  }

  const byPort = new Map();
  for (const line of stdout.split('\n').slice(1)) {
    if (!line.includes('LISTEN')) continue;
    const cols = line.trim().split(/\s+/);
    if (cols.length < 4) continue;
    const localAddrPort = cols[3];

    // Skip internal Tailscale Serve proxy sockets bound explicitly to %tailscale0
    if (localAddrPort.includes('%tailscale0')) continue;

    const lastColon = localAddrPort.lastIndexOf(':');
    if (lastColon === -1) continue;
    const hostPart = localAddrPort.slice(0, lastColon);
    const port = Number(localAddrPort.slice(lastColon + 1));
    if (!Number.isInteger(port) || port <= 0) continue;

    const procMatch = line.match(/users:\(\("([^"]+)",pid=(\d+)/);
    const processName = procMatch ? procMatch[1] : '';
    const pid = procMatch ? Number(procMatch[2]) : null;
    const isLocalOnly = hostPart === '127.0.0.1' || hostPart === '[::1]';

    const existing = byPort.get(port);
    if (!existing) {
      byPort.set(port, {
        port,
        host: hostPart,
        localOnly: isLocalOnly,
        processName,
        pid,
      });
    } else {
      if (!isLocalOnly) existing.localOnly = false;
      if (!existing.processName && processName) existing.processName = processName;
      if (!existing.pid && pid) existing.pid = pid;
    }
  }

  return Array.from(byPort.values());
}

async function listListeningSocketsWindows() {
  try {
    const { stdout } = await execFileAsync('netstat', ['-ano', '-p', 'TCP'], { timeout: 3500 });
    const byPort = new Map();

    for (const rawLine of stdout.split('\n')) {
      const line = rawLine.trim();
      if (!line.startsWith('TCP')) continue;
      const cols = line.split(/\s+/);
      if (cols.length < 5) continue;
      const state = cols[3];
      if (state !== 'LISTENING') continue;

      const localAddr = cols[1];
      const lastColon = localAddr.lastIndexOf(':');
      if (lastColon === -1) continue;
      const hostPart = localAddr.slice(0, lastColon);
      const port = Number(localAddr.slice(lastColon + 1));
      const pid = Number(cols[4]);
      if (!Number.isInteger(port) || port <= 0 || port >= 49152) continue;

      const isLocalOnly = hostPart === '127.0.0.1';
      const existing = byPort.get(port);
      if (!existing) {
        byPort.set(port, { port, host: hostPart, localOnly: isLocalOnly, processName: '', pid });
      } else if (!isLocalOnly) {
        existing.localOnly = false;
      }
    }

    return Array.from(byPort.values());
  } catch {
    return [];
  }
}

async function resolveLinuxPidProjectName(pid) {
  if (process.platform !== 'linux' || !pid) return null;
  try {
    const cwd = await fs.readlink(`/proc/${pid}/cwd`);
    if (!cwd || cwd === '/' || cwd === '/root' || cwd.startsWith('/usr') || cwd.startsWith('/var')) {
      return null;
    }
    let dirName = path.basename(cwd);
    if (['dist', 'build', 'server', 'src', 'app'].includes(dirName.toLowerCase())) {
      dirName = path.basename(path.dirname(cwd));
    }
    if (!dirName || dirName === 'enzo' || dirName === 'pi' || dirName === 'home') return null;
    return dirName;
  } catch {
    return null;
  }
}

function cleanHumanName(raw) {
  return String(raw || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(proxy|server|container|service|app|1)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function discoverUnregisteredApps({ registeredApps, ignoredPorts = [], selfPort }) {
  const registeredPorts = new Set(
    registeredApps.map((a) => Number(a.port)).filter((p) => Number.isInteger(p) && p > 0)
  );
  const ignoredSet = new Set(ignoredPorts.map((p) => Number(p)));

  const [sockets, dockerContainers, pm2List] = await Promise.all([
    process.platform === 'win32' ? listListeningSocketsWindows() : listListeningSocketsLinux(),
    getDockerContainers(),
    getPm2Processes(),
  ]);

  // Map Docker host ports -> container info
  const dockerByPort = new Map();
  for (const c of dockerContainers) {
    const portsStr = String(c.Ports || '');
    const regex = /:(\d+)->(\d+)\/tcp/g;
    let m;
    while ((m = regex.exec(portsStr)) !== null) {
      dockerByPort.set(Number(m[1]), {
        name: c.Names,
        image: c.Image,
        internalPort: Number(m[2]),
      });
    }
  }

  // Map PM2 PID -> PM2 app info
  const pm2ByPid = new Map();
  for (const proc of pm2List) {
    if (proc.pid) {
      pm2ByPid.set(Number(proc.pid), {
        name: proc.name,
        cwd: proc.pm2_env?.pm_cwd || '',
      });
    }
  }

  const candidates = sockets.filter((sock) => {
    if (sock.port === Number(selfPort)) return false;
    if (SYSTEM_EXCLUDED_PORTS.has(sock.port)) return false;
    if (registeredPorts.has(sock.port)) return false;
    // Filter ephemeral high ports (>32767) unless mapped to Docker or PM2
    if (sock.port >= 32768 && !dockerByPort.has(sock.port) && !pm2ByPid.has(sock.pid)) {
      return false;
    }
    return true;
  });

  const enriched = await Promise.all(
    candidates.map(async (sock) => {
      const dockerInfo = dockerByPort.get(sock.port);
      const pm2Info = sock.pid ? pm2ByPid.get(sock.pid) : null;
      const hint = KNOWN_PORT_HINTS[sock.port];

      const probe = await extractFaviconData({ port: sock.port, protocol: 'http', path: '/' });
      const cwdProject = await resolveLinuxPidProjectName(sock.pid);

      let source = 'Système';
      if (dockerInfo) source = 'Docker';
      else if (pm2Info || cwdProject) source = 'PM2 / Node';

      let guessedName = '';
      if (pm2Info?.name) {
        guessedName = pm2Info.name.replace(/_/g, ' ');
      } else if (cwdProject) {
        guessedName = cwdProject.replace(/_/g, ' ');
      } else if (dockerInfo?.name) {
        const baseDocker = dockerInfo.name.split(/[-_]/)[0];
        guessedName = cleanHumanName(dockerInfo.name) || cleanHumanName(baseDocker);
      } else if (probe?.pageTitle && probe.pageTitle.length <= 42 && !/^(error|404|redirect)/i.test(probe.pageTitle)) {
        guessedName = probe.pageTitle;
      } else if (hint?.name) {
        guessedName = hint.name;
      } else if (sock.processName) {
        guessedName = `${cleanHumanName(sock.processName) || sock.processName} (${sock.port})`;
      } else {
        guessedName = `Service :${sock.port}`;
      }

      const logoQuery =
        hint?.logoQuery ||
        (dockerInfo?.name ? dockerInfo.name.split(/[-_]/)[0] : '') ||
        guessedName;

      let suggestedIcon = await suggestBestLogoUrl(logoQuery);
      if (!suggestedIcon && probe?.iconDataUrl) {
        suggestedIcon = probe.iconDataUrl;
      }

      return {
        port: sock.port,
        name: guessedName,
        pageTitle: probe?.pageTitle || null,
        processName: dockerInfo?.name || pm2Info?.name || sock.processName || null,
        image: dockerInfo?.image || null,
        source,
        localOnly: sock.localOnly,
        httpReachable: Boolean(probe),
        category: hint?.category || (dockerInfo ? 'Conteneurs' : 'Services'),
        suggestedIcon: suggestedIcon || '',
        ignored: ignoredSet.has(sock.port),
      };
    })
  );

  enriched.sort((a, b) => {
    if (a.ignored !== b.ignored) return Number(a.ignored) - Number(b.ignored);
    if (a.localOnly !== b.localOnly) return Number(a.localOnly) - Number(b.localOnly);
    return a.port - b.port;
  });

  return enriched;
}
