import net from 'node:net';
import http from 'node:http';
import https from 'node:https';

export function probeTcpPort(host, port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = new net.Socket();
    let settled = false;

    const finish = (online) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ online, latencyMs: Date.now() - start });
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

export function probeHttpUrl(urlStr, timeoutMs = 2200) {
  return new Promise((resolve) => {
    const start = Date.now();
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch {
      resolve({ online: false, statusCode: null, latencyMs: 0 });
      return;
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.request(
      parsed,
      {
        method: 'GET',
        timeout: timeoutMs,
        rejectUnauthorized: false,
        headers: {
          'User-Agent': 'Runpier-Dashboard/1.0',
          Accept: 'text/html,application/json,*/*',
        },
      },
      (res) => {
        res.resume();
        const statusCode = res.statusCode || 0;
        resolve({
          online: statusCode > 0 && statusCode < 502,
          statusCode,
          latencyMs: Date.now() - start,
        });
      }
    );

    req.once('timeout', () => {
      req.destroy();
      resolve({ online: false, statusCode: null, latencyMs: Date.now() - start });
    });

    req.once('error', () => {
      resolve({ online: false, statusCode: null, latencyMs: Date.now() - start });
    });

    req.end();
  });
}

export async function checkAppHealth(app) {
  if (app.port) {
    const proto = app.protocol === 'https' ? 'https' : 'http';
    const pathPart = app.path || '/';
    const localUrl = `${proto}://127.0.0.1:${app.port}${pathPart}`;
    const httpRes = await probeHttpUrl(localUrl, 2000);
    if (httpRes.online) {
      return {
        id: app.id,
        online: true,
        method: 'http',
        statusCode: httpRes.statusCode,
        latencyMs: httpRes.latencyMs,
      };
    }

    const tcpRes = await probeTcpPort('127.0.0.1', app.port, 1200);
    return {
      id: app.id,
      online: tcpRes.online,
      method: tcpRes.online ? 'tcp' : 'none',
      statusCode: null,
      latencyMs: tcpRes.online ? tcpRes.latencyMs : null,
    };
  }

  if (app.customUrl) {
    const httpRes = await probeHttpUrl(app.customUrl, 2500);
    return {
      id: app.id,
      online: httpRes.online,
      method: 'http',
      statusCode: httpRes.statusCode,
      latencyMs: httpRes.online ? httpRes.latencyMs : null,
    };
  }

  return { id: app.id, online: false, method: 'none', statusCode: null, latencyMs: null };
}

export async function checkAllAppsHealth(apps) {
  const results = await Promise.all(apps.map((app) => checkAppHealth(app)));
  const map = {};
  for (const item of results) {
    map[item.id] = item;
  }
  return map;
}
