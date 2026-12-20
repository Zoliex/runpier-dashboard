import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const APPS_FILE = path.join(DATA_DIR, 'apps.json');
const DEFAULT_FILE = path.join(DATA_DIR, 'apps.default.json');

let writeChain = Promise.resolve();

async function ensureStoreFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(APPS_FILE);
  } catch {
    try {
      const seed = await fs.readFile(DEFAULT_FILE, 'utf8');
      await fs.writeFile(APPS_FILE, seed, 'utf8');
    } catch {
      await fs.writeFile(APPS_FILE, JSON.stringify({ apps: [], ignoredPorts: [] }, null, 2), 'utf8');
    }
  }
}

export async function readStore() {
  await ensureStoreFile();
  const raw = await fs.readFile(APPS_FILE, 'utf8');
  const parsed = JSON.parse(raw);
  return {
    apps: Array.isArray(parsed.apps) ? parsed.apps : [],
    ignoredPorts: Array.isArray(parsed.ignoredPorts) ? parsed.ignoredPorts : [],
  };
}

function saveStore(data) {
  writeChain = writeChain.then(async () => {
    await ensureStoreFile();
    const tmp = `${APPS_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    try {
      await fs.chmod(tmp, 0o600);
    } catch {
      // Windows chmod no-op
    }
    await fs.rename(tmp, APPS_FILE);
  });
  return writeChain;
}

export function sanitizeApp(input, existingId = null) {
  const name = String(input.name || '').trim();
  if (!name) {
    throw new Error('Le nom de l’application est requis.');
  }

  const rawPort = input.port !== undefined && input.port !== null && input.port !== ''
    ? Number(input.port)
    : null;
  if (rawPort !== null && (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535)) {
    throw new Error('Le port doit être un entier compris entre 1 et 65535.');
  }

  const rawTsPort =
    input.tailscaleHttpsPort !== undefined &&
    input.tailscaleHttpsPort !== null &&
    input.tailscaleHttpsPort !== ''
      ? Number(input.tailscaleHttpsPort)
      : null;
  if (rawTsPort !== null && (!Number.isInteger(rawTsPort) || rawTsPort < 1 || rawTsPort > 65535)) {
    throw new Error('Le port HTTPS Tailscale doit être compris entre 1 et 65535.');
  }

  const customUrl = String(input.customUrl || '').trim();
  if (rawPort === null && !customUrl) {
    throw new Error('Indiquez un port ou une URL personnalisée.');
  }

  let appPath = String(input.path || '/').trim() || '/';
  if (!appPath.startsWith('/')) {
    appPath = `/${appPath}`;
  }

  const protocol = input.protocol === 'https' ? 'https' : 'http';
  const slugBase = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return {
    id: existingId || `${slugBase || 'app'}-${crypto.randomBytes(3).toString('hex')}`,
    name,
    description: String(input.description || '').trim(),
    category: String(input.category || 'Services').trim() || 'Services',
    protocol,
    port: rawPort,
    path: appPath,
    tailscaleHttpsPort: rawTsPort,
    customUrl,
    icon: String(input.icon || '').trim(),
  };
}

export async function addApp(input) {
  const store = await readStore();
  const app = sanitizeApp(input);
  store.apps.push(app);
  if (app.port) {
    store.ignoredPorts = store.ignoredPorts.filter((p) => p !== app.port);
  }
  await saveStore(store);
  return app;
}

export async function updateApp(id, input) {
  const store = await readStore();
  const idx = store.apps.findIndex((a) => a.id === id);
  if (idx === -1) {
    return null;
  }
  const updated = sanitizeApp(input, id);
  store.apps[idx] = updated;
  await saveStore(store);
  return updated;
}

export async function deleteApp(id) {
  const store = await readStore();
  const before = store.apps.length;
  store.apps = store.apps.filter((a) => a.id !== id);
  if (store.apps.length === before) {
    return false;
  }
  await saveStore(store);
  return true;
}

export async function clearTailscalePortReferences(httpsPort) {
  const numPort = Number(httpsPort);
  const store = await readStore();
  let changed = false;
  for (const app of store.apps) {
    if (Number(app.tailscaleHttpsPort) === numPort) {
      app.tailscaleHttpsPort = null;
      changed = true;
    }
  }
  if (changed) {
    await saveStore(store);
  }
}

export async function syncAppTailscalePort(localPort, httpsPort) {
  const loc = Number(localPort);
  const ext = Number(httpsPort);
  if (!loc || !ext) return;
  const store = await readStore();
  let changed = false;
  for (const app of store.apps) {
    if (Number(app.port) === loc && Number(app.tailscaleHttpsPort) !== ext) {
      app.tailscaleHttpsPort = ext;
      changed = true;
    }
  }
  if (changed) {
    await saveStore(store);
  }
}

export async function setPortIgnored(port, ignored) {
  const numPort = Number(port);
  if (!Number.isInteger(numPort) || numPort < 1 || numPort > 65535) {
    throw new Error('Port invalide.');
  }
  const store = await readStore();
  const set = new Set(store.ignoredPorts);
  if (ignored) {
    set.add(numPort);
  } else {
    set.delete(numPort);
  }
  store.ignoredPorts = Array.from(set).sort((a, b) => a - b);
  await saveStore(store);
  return store.ignoredPorts;
}
