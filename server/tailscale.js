import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

let cachedStatus = null;
let cachedAt = 0;

export function invalidateTailscaleCache() {
  cachedStatus = null;
  cachedAt = 0;
}

async function runTailscaleCmd(args, timeout = 5000) {
  if (process.platform === 'linux') {
    try {
      const { stdout } = await execFileAsync('sudo', ['-n', 'tailscale', ...args], { timeout });
      return stdout;
    } catch {
      const { stdout } = await execFileAsync('tailscale', args, { timeout });
      return stdout;
    }
  }
  const { stdout } = await execFileAsync('tailscale', args, { timeout });
  return stdout;
}

async function runTailscaleJson(args) {
  const stdout = await runTailscaleCmd(args, 4000);
  return JSON.parse(stdout || '{}');
}

function parseServeConfig(serveJson, fallbackDns = '') {
  const mappings = [];
  const web = serveJson?.Web || {};

  for (const [hostPort, cfg] of Object.entries(web)) {
    const lastColon = hostPort.lastIndexOf(':');
    const host = lastColon !== -1 ? hostPort.slice(0, lastColon) : hostPort || fallbackDns;
    const httpsPort = lastColon !== -1 ? Number(hostPort.slice(lastColon + 1)) : 443;

    const handlers = cfg?.Handlers || {};
    for (const [mountPath, handler] of Object.entries(handlers)) {
      if (handler?.Proxy) {
        let targetPort = null;
        let targetHost = '127.0.0.1';
        let targetProtocol = 'http';
        try {
          const parsedTarget = new URL(handler.Proxy);
          targetPort = parsedTarget.port
            ? Number(parsedTarget.port)
            : parsedTarget.protocol === 'https:'
              ? 443
              : 80;
          targetHost = parsedTarget.hostname;
          targetProtocol = parsedTarget.protocol.replace(':', '');
        } catch {
          const m = String(handler.Proxy).match(/:(\d+)/);
          if (m) targetPort = Number(m[1]);
        }

        const portPart = httpsPort === 443 ? '' : `:${httpsPort}`;
        const cleanMount = mountPath === '/' ? '' : mountPath;

        mappings.push({
          httpsPort,
          host,
          mountPath,
          endpoint: `https://${host}${portPart}${cleanMount}`,
          target: handler.Proxy,
          targetHost,
          targetPort,
          targetProtocol,
          isDashboardRoot: httpsPort === 443 && mountPath === '/',
        });
      }
    }
  }

  mappings.sort((a, b) => a.httpsPort - b.httpsPort);
  return mappings;
}

async function readServeMappings(fallbackDns = '') {
  try {
    const serveJson = await runTailscaleJson(['serve', 'status', '--json']);
    return parseServeConfig(serveJson, fallbackDns);
  } catch {
    return [];
  }
}

export async function getTailscaleStatus({ force = false } = {}) {
  const now = Date.now();
  if (!force && cachedStatus && now - cachedAt < 3500) {
    return cachedStatus;
  }

  try {
    const raw = await runTailscaleJson(['status', '--json']);
    const selfNode = raw.Self || {};
    const dnsName = (selfNode.DNSName || '').replace(/\.$/, '');
    const serveMappings = await readServeMappings(dnsName);

    const ipv4 = (selfNode.TailscaleIPs || []).find((ip) => !ip.includes(':')) || null;
    const ipv6 = (selfNode.TailscaleIPs || []).find((ip) => ip.includes(':')) || null;

    const peers = Object.values(raw.Peer || {})
      .map((peer) => {
        const peerIpv4 = (peer.TailscaleIPs || []).find((ip) => !ip.includes(':')) || '';
        return {
          id: peer.ID,
          hostName: peer.HostName || '',
          dnsName: (peer.DNSName || '').replace(/\.$/, ''),
          os: peer.OS || '',
          ip: peerIpv4,
          online: Boolean(peer.Online),
          active: Boolean(peer.Active),
          direct: Boolean(peer.CurAddr),
          relay: peer.Relay || '',
          lastSeen: peer.LastSeen || null,
        };
      })
      .sort((a, b) => Number(b.online) - Number(a.online) || a.hostName.localeCompare(b.hostName));

    const onlinePeers = peers.filter((p) => p.online).length;

    cachedStatus = {
      installed: true,
      running: raw.BackendState === 'Running',
      backendState: raw.BackendState || 'Unknown',
      version: raw.Version || null,
      tailnetName: raw.CurrentTailnet?.Name || null,
      magicDnsEnabled: Boolean(raw.CurrentTailnet?.MagicDNSEnabled),
      self: {
        hostName: selfNode.HostName || '',
        dnsName,
        ipv4,
        ipv6,
        online: Boolean(selfNode.Online),
        relay: selfNode.Relay || '',
        rxBytes: selfNode.RxBytes || 0,
        txBytes: selfNode.TxBytes || 0,
      },
      peersSummary: {
        total: peers.length,
        online: onlinePeers,
      },
      peers,
      serve: serveMappings,
      timestamp: now,
    };
    cachedAt = now;
    return cachedStatus;
  } catch (err) {
    return {
      installed: err?.code !== 'ENOENT',
      running: false,
      backendState: 'Unavailable',
      error: err?.message || 'Tailscale indisponible',
      self: null,
      peersSummary: { total: 0, online: 0 },
      peers: [],
      serve: [],
      timestamp: now,
    };
  }
}

export async function upsertTailscaleProxy({
  httpsPort,
  targetPort,
  targetProtocol = 'http',
  mountPath = '/',
  previousHttpsPort = null,
}) {
  const extPort = Number(httpsPort);
  const locPort = Number(targetPort);

  if (!Number.isInteger(extPort) || extPort < 1 || extPort > 65535) {
    throw new Error('Le port HTTPS externe doit être compris entre 1 et 65535.');
  }
  if (!Number.isInteger(locPort) || locPort < 1 || locPort > 65535) {
    throw new Error('Le port local cible doit être compris entre 1 et 65535.');
  }

  const proto = targetProtocol === 'https' ? 'https+insecure' : 'http';
  let cleanPath = String(mountPath || '/').trim() || '/';
  if (!cleanPath.startsWith('/')) cleanPath = `/${cleanPath}`;

  if (
    previousHttpsPort !== null &&
    previousHttpsPort !== undefined &&
    Number(previousHttpsPort) !== extPort
  ) {
    const prev = Number(previousHttpsPort);
    if (prev === 443) {
      throw new Error('Le port 443 principal du dashboard ne peut pas être déplacé.');
    }
    if (Number.isInteger(prev) && prev >= 1 && prev <= 65535) {
      await runTailscaleCmd(['serve', `--https=${prev}`, 'off'], 6000);
    }
  }

  const args = ['serve', '--bg', `--https=${extPort}`, '--yes'];
  if (cleanPath !== '/') {
    args.push(`--set-path=${cleanPath}`);
  }
  args.push(`${proto}://127.0.0.1:${locPort}`);

  await runTailscaleCmd(args, 8000);
  invalidateTailscaleCache();
  return getTailscaleStatus({ force: true });
}

export async function deleteTailscaleProxy(httpsPort) {
  const extPort = Number(httpsPort);
  if (!Number.isInteger(extPort) || extPort < 1 || extPort > 65535) {
    throw new Error('Port HTTPS invalide.');
  }
  if (extPort === 443) {
    throw new Error('Impossible de supprimer le proxy HTTPS principal (port 443) du dashboard.');
  }

  await runTailscaleCmd(['serve', `--https=${extPort}`, 'off'], 6000);
  invalidateTailscaleCache();
  return getTailscaleStatus({ force: true });
}

export function suggestNextHttpsPort(serveList = [], apps = []) {
  const used = new Set([
    80,
    443,
    ...serveList.map((s) => Number(s.httpsPort)),
    ...apps.map((a) => Number(a.tailscaleHttpsPort)).filter(Boolean),
  ]);
  for (let candidate = 3100; candidate <= 3900; candidate += 100) {
    if (!used.has(candidate)) return candidate;
  }
  for (let candidate = 8443; candidate <= 8499; candidate += 1) {
    if (!used.has(candidate)) return candidate;
  }
  return 3950;
}
