import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

const COOKIE_NAME = 'runpier_sid';
const SESSION_TTL_MS = 7 * 24 * 3600 * 1000; // 7 days
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 };
const KEY_LEN = 64;
const DUMMY_SALT = crypto.randomBytes(32);

// Rate-limiting store: ip -> { count, firstAttemptAt, lockedUntil }
const loginAttempts = new Map();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, KEY_LEN, SCRYPT_PARAMS, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

async function writeSecureJson(filePath, data) {
  await fs.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  const tmp = `${filePath}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    await fs.chmod(tmp, 0o600);
  } catch {
    // Windows chmod no-op
  }
  await fs.rename(tmp, filePath);
}

export async function readAuthRecord() {
  try {
    const raw = await fs.readFile(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && parsed.username && parsed.passwordHash && parsed.salt) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function readSessions() {
  try {
    const raw = await fs.readFile(SESSIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed.sessions) ? parsed.sessions : [];
    const now = Date.now();
    return list.filter((s) => s && s.tokenHash && s.expiresAt > now);
  } catch {
    return [];
  }
}

async function saveSessions(sessions) {
  await writeSecureJson(SESSIONS_FILE, { sessions });
}

export function getClientIp(req) {
  const remote = req.socket?.remoteAddress || '';
  const isLoopbackProxy =
    remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (isLoopbackProxy && req.headers['x-forwarded-for']) {
    return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  }
  return remote || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry) return { allowed: true };

  if (entry.lockedUntil && entry.lockedUntil > now) {
    const retrySeconds = Math.ceil((entry.lockedUntil - now) / 1000);
    return { allowed: false, retrySeconds };
  }

  if (now - entry.firstAttemptAt > WINDOW_MS) {
    loginAttempts.delete(ip);
    return { allowed: true };
  }

  return { allowed: true };
}

function recordFailedAttempt(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now - entry.firstAttemptAt > WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, firstAttemptAt: now, lockedUntil: 0 });
    return;
  }
  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_MS;
  }
}

function clearFailedAttempts(ip) {
  loginAttempts.delete(ip);
}

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function isHttpsRequest(req) {
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

export function setSessionCookie(req, res, rawToken) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req, res) {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export async function createSession(req, username) {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();
  const sessions = await readSessions();

  // Cap active sessions at 15 (evict oldest)
  const trimmed = sessions.slice(-14);
  trimmed.push({
    id: crypto.randomBytes(6).toString('hex'),
    tokenHash,
    username,
    ip: getClientIp(req),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 140),
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });

  await saveSessions(trimmed);
  return rawToken;
}

export async function verifySessionFromRequest(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken || rawToken.length < 32) return null;

  const tokenHash = sha256Hex(rawToken);
  const sessions = await readSessions();
  const match = sessions.find((s) => {
    const a = Buffer.from(s.tokenHash, 'hex');
    const b = Buffer.from(tokenHash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });

  if (!match) return null;
  return { session: match, activeSessionsCount: sessions.length };
}

export async function revokeCurrentSession(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken) return;
  const tokenHash = sha256Hex(rawToken);
  const sessions = await readSessions();
  const remaining = sessions.filter((s) => s.tokenHash !== tokenHash);
  await saveSessions(remaining);
}

export async function revokeAllOtherSessions(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  const currentHash = rawToken ? sha256Hex(rawToken) : '';
  const sessions = await readSessions();
  const kept = sessions.filter((s) => s.tokenHash === currentHash);
  await saveSessions(kept);
  return kept.length;
}

export async function listSanitizedSessions(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  const currentHash = rawToken ? sha256Hex(rawToken) : '';
  const sessions = await readSessions();
  return sessions.map((s) => ({
    id: s.id,
    username: s.username,
    ip: s.ip,
    userAgent: s.userAgent,
    createdAt: s.createdAt,
    expiresAt: s.expiresAt,
    current: s.tokenHash === currentHash,
  }));
}

function validateCredentialsFormat(username, password) {
  const cleanUser = String(username || '').trim();
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUser)) {
    throw new Error(
      'L’identifiant doit contenir entre 3 et 32 caractères (lettres, chiffres, . _ -).'
    );
  }
  const passStr = String(password || '');
  if (passStr.length < 10) {
    throw new Error('Le mot de passe doit contenir au moins 10 caractères.');
  }
  if (passStr.length > 256) {
    throw new Error('Le mot de passe est trop long.');
  }
  return { cleanUser, passStr };
}

export async function initializeAdminAccount({ username, password }) {
  const existing = await readAuthRecord();
  if (existing) {
    throw new Error('Un compte administrateur est déjà configuré.');
  }

  const { cleanUser, passStr } = validateCredentialsFormat(username, password);
  const salt = crypto.randomBytes(32);
  const derived = await scryptAsync(passStr, salt);

  const record = {
    username: cleanUser,
    salt: salt.toString('hex'),
    passwordHash: derived.toString('hex'),
    algorithm: 'scrypt-16384-8-1',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await writeSecureJson(AUTH_FILE, record);
  return { username: cleanUser };
}

export async function authenticateCredentials(req, { username, password }) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(ip);
  if (!rl.allowed) {
    const err = new Error(
      `Trop de tentatives échouées. Réessayez dans ${Math.ceil(rl.retrySeconds / 60)} min (${rl.retrySeconds}s).`
    );
    err.statusCode = 429;
    throw err;
  }

  const record = await readAuthRecord();
  if (!record) {
    throw new Error('Aucun compte configuré. Initialisez d’abord le compte administrateur.');
  }

  const inputUser = String(username || '').trim();
  const inputPass = String(password || '');

  const userMatches =
    inputUser.length === record.username.length &&
    crypto.timingSafeEqual(Buffer.from(inputUser), Buffer.from(record.username));

  const saltBuf = userMatches ? Buffer.from(record.salt, 'hex') : DUMMY_SALT;
  const derived = await scryptAsync(inputPass, saltBuf);
  const expectedBuf = userMatches
    ? Buffer.from(record.passwordHash, 'hex')
    : Buffer.alloc(KEY_LEN, 0);

  const passMatches =
    derived.length === expectedBuf.length && crypto.timingSafeEqual(derived, expectedBuf);

  if (!userMatches || !passMatches) {
    recordFailedAttempt(ip);
    const err = new Error('Identifiant ou mot de passe incorrect.');
    err.statusCode = 401;
    throw err;
  }

  clearFailedAttempts(ip);
  return { username: record.username };
}

export async function updateAdminCredentials({ currentPassword, newUsername, newPassword }) {
  const record = await readAuthRecord();
  if (!record) {
    throw new Error('Compte introuvable.');
  }

  const saltBuf = Buffer.from(record.salt, 'hex');
  const currentDerived = await scryptAsync(String(currentPassword || ''), saltBuf);
  const expectedBuf = Buffer.from(record.passwordHash, 'hex');

  if (
    currentDerived.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(currentDerived, expectedBuf)
  ) {
    const err = new Error('Le mot de passe actuel est incorrect.');
    err.statusCode = 401;
    throw err;
  }

  const targetUser = newUsername ? String(newUsername).trim() : record.username;
  const { cleanUser, passStr } = validateCredentialsFormat(targetUser, newPassword);

  const nextSalt = crypto.randomBytes(32);
  const nextHash = await scryptAsync(passStr, nextSalt);

  const updated = {
    ...record,
    username: cleanUser,
    salt: nextSalt.toString('hex'),
    passwordHash: nextHash.toString('hex'),
    updatedAt: Date.now(),
  };

  await writeSecureJson(AUTH_FILE, updated);
  return { username: cleanUser };
}

export function securityHeadersMiddleware(req, res, next) {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https://cdn.jsdelivr.net https://api.iconify.design",
      "font-src 'self' data:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; ')
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  if (isHttpsRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  }

  if (req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }

  next();
}

export function csrfProtectionMiddleware(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }

  // Require custom header to block simple HTML form / cross-site fetch attacks
  const xrw = req.headers['x-requested-with'];
  if (xrw !== 'Runpier') {
    res.status(403).json({ error: 'Requête rejetée (protection CSRF : en-tête manquant).' });
    return;
  }

  const secFetchSite = req.headers['sec-fetch-site'];
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    res.status(403).json({ error: 'Requête cross-site rejetée (Sec-Fetch-Site).' });
    return;
  }

  const origin = req.headers.origin;
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      const remote = req.socket?.remoteAddress || '';
      const isLoopbackPeer =
        remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';

      const allowedHosts = new Set();
      if (req.headers.host) allowedHosts.add(String(req.headers.host).trim());
      if (isLoopbackPeer && req.headers['x-forwarded-host']) {
        for (const h of String(req.headers['x-forwarded-host']).split(',')) {
          if (h.trim()) allowedHosts.add(h.trim());
        }
      }

      if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
        res.status(403).json({ error: 'Origine non autorisée (CSRF Origin mismatch).' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'En-tête Origin invalide.' });
      return;
    }
  }

  next();
}

export async function requireAuthMiddleware(req, res, next) {
  try {
    const verified = await verifySessionFromRequest(req);
    if (!verified) {
      res.status(401).json({ error: 'Authentification requise.', authenticated: false });
      return;
    }
    req.auth = verified.session;
    next();
  } catch {
    res.status(401).json({ error: 'Session invalide.', authenticated: false });
  }
}
