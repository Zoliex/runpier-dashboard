import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

let cachedStatus = null;
let cachedAt = 0;

async function runTailscaleJson(args) {
  try {
    const { stdout } = await execFileAsync('tailscale', args, { timeout: 3500 });
    return JSON.parse(stdout);
  } catch (err) {
    if (process.platform === 'linux') {
      try {
        const { stdout } = await execFileAsync('sudo', ['-n', 'tailscale', ...args], {
          timeout: 3500,
        });
        return JSON.parse(stdout);
      } catch {
        // ignore
      }
    }
    throw err;
  }
}

async function readServeMappings() {
  try {
    const serveJson = await runTailscaleJson(['serve', 'status', '--json']);
    const mappings = [];
    const web = serveJson?.Web || {};
    for (const [hostPort, cfg] of Object.entries(web)) {
      const handlers = cfg?.Handlers || {};
      for (const [mountPath, handler] of Object.entries(handlers)) {
        if (handler?.Proxy) {
          mappings.push({
            endpoint: `https://${hostPort}${mountPath === '/' ? '' : mountPath}`,
            target: handler.Proxy,
          });
        }
      }
    }
    return mappings;
  } catch {
    return [];
  }
}

export async function getTailscaleStatus() {
  const now = Date.now();
  if (cachedStatus && now - cachedAt < 4000) {
    return cachedStatus;
  }

  try {
    const [raw, serveMappings] = await Promise.all([
      runTailscaleJson(['status', '--json']),
      readServeMappings(),
    ]);

    const selfNode = raw.Self || {};
    const dnsName = (selfNode.DNSName || '').replace(/\.$/, '');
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
