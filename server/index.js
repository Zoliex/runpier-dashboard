import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readStore, addApp, updateApp, deleteApp, setPortIgnored } from './store.js';
import { getSystemStatus } from './system.js';
import { getTailscaleStatus } from './tailscale.js';
import { checkAllAppsHealth } from './health.js';
import { searchLogos, extractFaviconData } from './logos.js';
import { discoverUnregisteredApps } from './discover.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const PORT = Number(process.env.PORT || 3080);
const HOST = process.env.HOST || '0.0.0.0';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Overview endpoint returning apps + system + tailscale in one fast parallel call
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
    const created = await addApp(req.body || {});
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/apps/:id', async (req, res) => {
  try {
    const updated = await updateApp(req.params.id, req.body || {});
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
    const data = await extractFaviconData({ port, protocol, path: appPath, url });
    if (!data || !data.iconDataUrl) {
      res.status(404).json({ error: 'Aucun favicon détecté sur cette application.', pageTitle: data?.pageTitle || null });
      return;
    }
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/discover', async (_req, res) => {
  try {
    const store = await readStore();
    const discovered = await discoverUnregisteredApps({
      registeredApps: store.apps,
      ignoredPorts: store.ignoredPorts,
      selfPort: PORT,
    });
    res.json({
      discovered,
      unignoredCount: discovered.filter((d) => !d.ignored).length,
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
