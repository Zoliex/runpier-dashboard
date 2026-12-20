import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  readAuthRecord,
  verifySessionFromRequest,
  initializeAdminAccount,
  authenticateCredentials,
  updateAdminCredentials,
  createSession,
  setSessionCookie,
  clearSessionCookie,
  revokeCurrentSession,
  revokeAllOtherSessions,
  listSanitizedSessions,
  securityHeadersMiddleware,
  csrfProtectionMiddleware,
  requireAuthMiddleware,
} from './auth.js';
import {
  readStore,
  addApp,
  updateApp,
  deleteApp,
  setPortIgnored,
  clearTailscalePortReferences,
  syncAppTailscalePort,
} from './store.js';
import { getSystemStatus } from './system.js';
import {
  getTailscaleStatus,
  upsertTailscaleProxy,
  deleteTailscaleProxy,
  suggestNextHttpsPort,
} from './tailscale.js';
import { checkAllAppsHealth } from './health.js';
import { searchLogos, extractFaviconData } from './logos.js';
import { discoverUnregisteredApps } from './discover.js';
import {
  listDockerContainers,
  performDockerAction,
  getDockerContainerLogs,
} from './docker.js';
import {
  listSanitizedPm2Processes,
  performPm2Action,
  getPm2ProcessLogs,
} from './pm2.js';
import {
  checkSystemUpdates,
  getUpgradeJobStatus,
  startSystemUpgrade,
} from './updates.js';
import { runSecurityAudit } from './audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3080);
const HOST = process.env.HOST || '127.0.0.1';

const app = express();
app.disable('x-powered-by');
app.use(securityHeadersMiddleware);
app.use(express.json({ limit: '256kb' }));
app.use('/api', csrfProtectionMiddleware);

// =========================================================
// PUBLIC AUTHENTICATION ENDPOINTS
// =========================================================
app.get('/api/auth/status', async (req, res) => {
  try {
    const [record, verified] = await Promise.all([
      readAuthRecord(),
      verifySessionFromRequest(req),
    ]);
    res.json({
      initialized: Boolean(record),
      authenticated: Boolean(verified),
      username: verified ? verified.session.username : null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Erreur serveur' });
  }
});

app.post('/api/auth/setup', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const created = await initializeAdminAccount({ username, password });
    const token = await createSession(req, created.username);
    setSessionCookie(req, res, token);
    res.status(201).json({ authenticated: true, username: created.username });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Impossible de créer le compte.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const user = await authenticateCredentials(req, { username, password });
    const token = await createSession(req, user.username);
    setSessionCookie(req, res, token);
    res.json({ authenticated: true, username: user.username });
  } catch (err) {
    res.status(err.statusCode || 401).json({ error: err.message || 'Échec de connexion.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    await revokeCurrentSession(req);
    clearSessionCookie(req, res);
    res.json({ authenticated: false });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =========================================================
// PROTECTED API ENDPOINTS (AUTHENTICATION MANDATORY)
// =========================================================
app.use('/api', requireAuthMiddleware);

app.put('/api/auth/password', async (req, res) => {
  try {
    const { currentPassword, newUsername, newPassword } = req.body || {};
    const updated = await updateAdminCredentials({
      currentPassword,
      newUsername,
      newPassword,
    });
    res.json({ updated: true, username: updated.username });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

app.get('/api/auth/sessions', async (req, res) => {
  try {
    res.json({ sessions: await listSanitizedSessions(req) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/sessions/revoke-others', async (req, res) => {
  try {
    await revokeAllOtherSessions(req);
    res.json({ sessions: await listSanitizedSessions(req) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/overview', async (_req, res) => {
  try {
    const [store, system, tailscale] = await Promise.all([
      readStore(),
      getSystemStatus(),
      getTailscaleStatus(),
    ]);
    const health = await checkAllAppsHealth(store.apps);
    res.json({
      apps: store.apps,
      ignoredPorts: store.ignoredPorts,
      health,
      system,
      tailscale,
      suggestedNextHttpsPort: suggestNextHttpsPort(tailscale.serve, store.apps),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Erreur serveur' });
  }
});

app.get('/api/system', async (_req, res) => {
  try {
    res.json(await getSystemStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/tailscale', async (_req, res) => {
  try {
    res.json(await getTailscaleStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Tailscale Serve HTTPS Proxy CRUD
app.get('/api/tailscale/proxies', async (_req, res) => {
  try {
    const [ts, store] = await Promise.all([
      getTailscaleStatus({ force: true }),
      readStore(),
    ]);
    res.json({
      dnsName: ts.self?.dnsName || '',
      proxies: ts.serve || [],
      suggestedNextHttpsPort: suggestNextHttpsPort(ts.serve, store.apps),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/tailscale/proxies', async (req, res) => {
  try {
    const { httpsPort, targetPort, targetProtocol, mountPath, previousHttpsPort } = req.body || {};
    const ts = await upsertTailscaleProxy({
      httpsPort,
      targetPort,
      targetProtocol,
      mountPath,
      previousHttpsPort,
    });
    if (previousHttpsPort && Number(previousHttpsPort) !== Number(httpsPort)) {
      await clearTailscalePortReferences(previousHttpsPort);
    }
    await syncAppTailscalePort(targetPort, httpsPort);
    res.json({ proxies: ts.serve || [], dnsName: ts.self?.dnsName || '' });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Impossible de configurer le proxy Tailscale Serve.' });
  }
});

app.delete('/api/tailscale/proxies/:httpsPort', async (req, res) => {
  try {
    const httpsPort = Number(req.params.httpsPort);
    const ts = await deleteTailscaleProxy(httpsPort);
    await clearTailscalePortReferences(httpsPort);
    res.json({ proxies: ts.serve || [], dnsName: ts.self?.dnsName || '' });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Impossible de supprimer ce proxy Tailscale.' });
  }
});

// Registered Apps CRUD
app.get('/api/apps', async (_req, res) => {
  try {
    const store = await readStore();
    const health = await checkAllAppsHealth(store.apps);
    res.json({ apps: store.apps, health });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/apps', async (req, res) => {
  try {
    const body = req.body || {};
    if (body.createTailscaleProxy && body.port && body.tailscaleHttpsPort) {
      await upsertTailscaleProxy({
        httpsPort: body.tailscaleHttpsPort,
        targetPort: body.port,
        targetProtocol: body.protocol || 'http',
        mountPath: '/',
      });
    }
    const created = await addApp(body);
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/apps/:id', async (req, res) => {
  try {
    const body = req.body || {};
    if (body.createTailscaleProxy && body.port && body.tailscaleHttpsPort) {
      await upsertTailscaleProxy({
        httpsPort: body.tailscaleHttpsPort,
        targetPort: body.port,
        targetProtocol: body.protocol || 'http',
        mountPath: '/',
      });
    }
    const updated = await updateApp(req.params.id, body);
    if (!updated) {
      res.status(404).json({ error: 'Application introuvable.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/apps/:id', async (req, res) => {
  try {
    const ok = await deleteApp(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Application introuvable.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Logos & Auto-discovery
app.get('/api/logos/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      res.json({ results: [] });
      return;
    }
    const results = await searchLogos(q);
    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/logos/favicon', async (req, res) => {
  try {
    const port = req.query.port ? Number(req.query.port) : null;
    const protocol = req.query.protocol === 'https' ? 'https' : 'http';
    const appPath = String(req.query.path || '/');
    const url = req.query.url ? String(req.query.url) : '';
    const data = await extractFaviconData({
      port,
      protocol,
      path: appPath,
      url,
      selfPort: PORT,
    });
    if (!data || !data.iconDataUrl) {
      res.status(404).json({
        error: 'Aucun favicon détecté sur cette application.',
        pageTitle: data?.pageTitle || null,
      });
      return;
    }
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/discover', async (_req, res) => {
  try {
    const [store, ts] = await Promise.all([readStore(), getTailscaleStatus()]);
    const discovered = await discoverUnregisteredApps({
      registeredApps: store.apps,
      ignoredPorts: store.ignoredPorts,
      selfPort: PORT,
    });

    const proxyByTargetPort = new Map();
    for (const p of ts.serve || []) {
      if (p.targetPort) proxyByTargetPort.set(Number(p.targetPort), p);
    }

    const withProxies = discovered.map((item) => ({
      ...item,
      tailscaleProxy: proxyByTargetPort.get(Number(item.port)) || null,
    }));

    res.json({
      discovered: withProxies,
      unignoredCount: withProxies.filter((d) => !d.ignored).length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/discover/ignore', async (req, res) => {
  try {
    const { port, ignored } = req.body || {};
    const ignoredPorts = await setPortIgnored(port, Boolean(ignored));
    res.json({ ignoredPorts });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Docker Management
app.get('/api/docker/containers', async (_req, res) => {
  try {
    res.json(await listDockerContainers());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/docker/containers/:id/:action', async (req, res) => {
  try {
    const result = await performDockerAction(req.params.id, req.params.action);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/docker/containers/:id/logs', async (req, res) => {
  try {
    const lines = Number(req.query.lines || 80);
    res.json(await getDockerContainerLogs(req.params.id, lines));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PM2 Process Management
app.get('/api/pm2/processes', async (_req, res) => {
  try {
    res.json(await listSanitizedPm2Processes());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pm2/processes/:pmId/:action', async (req, res) => {
  try {
    const result = await performPm2Action(req.params.pmId, req.params.action);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/pm2/processes/:pmId/logs', async (req, res) => {
  try {
    const lines = Number(req.query.lines || 60);
    res.json(await getPm2ProcessLogs(req.params.pmId, lines));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// System APT Updates
app.get('/api/updates/status', async (_req, res) => {
  try {
    res.json(await checkSystemUpdates({ refreshIndex: false }));
  } catch (err) {
    res.status(500).json({ error: err.message, job: getUpgradeJobStatus() });
  }
});

app.post('/api/updates/check', async (_req, res) => {
  try {
    res.json(await checkSystemUpdates({ refreshIndex: true }));
  } catch (err) {
    res.status(500).json({ error: err.message, job: getUpgradeJobStatus() });
  }
});

app.post('/api/updates/upgrade', (_req, res) => {
  try {
    res.json({ job: startSystemUpgrade() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Live Security Audit
app.get('/api/security/audit', async (_req, res) => {
  try {
    const [store, tailscale] = await Promise.all([readStore(), getTailscaleStatus()]);
    res.json(await runSecurityAudit({ apps: store.apps, tailscale, hostBound: HOST }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
      return;
    }
    next();
  });
}

app.listen(PORT, HOST, () => {
  console.log(`[Runpier Dashboard] Server listening on http://${HOST}:${PORT}`);
});
