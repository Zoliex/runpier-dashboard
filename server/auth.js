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

/**
 * Reads multi-user auth config, seamlessly migrating legacy single-user format if present.
 */
export async function readAuthConfig() {
  try {
    const raw = await fs.readFile(AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed?.users)) {
      return {
        allowGuestSimple:
          parsed.allowGuestSimple !== undefined ? Boolean(parsed.allowGuestSimple) : true,
        users: parsed.users,
      };
    }

    // Migrate legacy single-user record
    if (parsed && parsed.username && parsed.passwordHash && parsed.salt) {
      const migrated = {
        allowGuestSimple: true,
        users: [
          {
            id: `usr_${crypto.randomBytes(5).toString('hex')}`,
            username: parsed.username,
            role: 'admin',
            salt: parsed.salt,
            passwordHash: parsed.passwordHash,
            algorithm: parsed.algorithm || 'scrypt-16384-8-1',
            createdAt: parsed.createdAt || Date.now(),
            updatedAt: parsed.updatedAt || Date.now(),
          },
        ],
      };
      await writeSecureJson(AUTH_FILE, migrated);
      return migrated;
    }

    return { allowGuestSimple: true, users: [] };
  } catch {
    return { allowGuestSimple: true, users: [] };
  }
}

async function saveAuthConfig(config) {
  await writeSecureJson(AUTH_FILE, config);
}

export async function readAuthRecord() {
  const cfg = await readAuthConfig();
  return cfg.users.find((u) => u.role === 'admin') || cfg.users[0] || null;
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
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Strict', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export async function createSession(req, user) {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();
  const sessions = await readSessions();

  const trimmed = sessions.slice(-24);
  trimmed.push({
    id: crypto.randomBytes(6).toString('hex'),
    tokenHash,
    userId: user.id,
    username: user.username,
    role: user.role,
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
  const [sessions, cfg] = await Promise.all([readSessions(), readAuthConfig()]);
  const match = sessions.find((s) => {
    const a = Buffer.from(s.tokenHash, 'hex');
    const b = Buffer.from(tokenHash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });

  if (!match) return null;

  // Always cross-check user still exists and synchronize current role/username from auth.json
  const liveUser =
    cfg.users.find((u) => u.id === match.userId) ||
    cfg.users.find((u) => u.username === match.username);
  if (!liveUser) {
    return null;
  }

  return {
    session: {
      ...match,
      userId: liveUser.id,
      username: liveUser.username,
      role: liveUser.role,
    },
    activeSessionsCount: sessions.length,
  };
}

export async function revokeCurrentSession(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken) return;
  const tokenHash = sha256Hex(rawToken);
  const sessions = await readSessions();
  await saveSessions(sessions.filter((s) => s.tokenHash !== tokenHash));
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

export async function revokeUserSessions(userId) {
  const sessions = await readSessions();
  await saveSessions(sessions.filter((s) => s.userId !== userId));
}

export async function listSanitizedSessions(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  const currentHash = rawToken ? sha256Hex(rawToken) : '';
  const sessions = await readSessions();
  return sessions.map((s) => ({
    id: s.id,
    userId: s.userId || null,
    username: s.username,
    role: s.role || 'admin',
    ip: s.ip,
    userAgent: s.userAgent,
    createdAt: s.createdAt,
    expiresAt: s.expiresAt,
    current: s.tokenHash === currentHash,
  }));
}

function validateUsername(username) {
  const cleanUser = String(username || '').trim();
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(cleanUser)) {
    throw new Error(
      'L’identifiant doit contenir entre 3 et 32 caractères (lettres, chiffres, . _ -).'
    );
  }
  return cleanUser;
}

function validatePassword(password) {
  const passStr = String(password || '');
  if (passStr.length < 10) {
    throw new Error('Le mot de passe doit contenir au moins 10 caractères.');
  }
  if (passStr.length > 256) {
    throw new Error('Le mot de passe est trop long.');
  }
  return passStr;
}

function normalizeRole(role) {
  return role === 'viewer' ? 'viewer' : 'admin';
}

export async function initializeAdminAccount({ username, password, allowGuestSimple = true }) {
  const cfg = await readAuthConfig();
  if (cfg.users.length > 0) {
    throw new Error('Un compte administrateur est déjà configuré.');
  }

  const cleanUser = validateUsername(username);
  const passStr = validatePassword(password);
  const salt = crypto.randomBytes(32);
  const derived = await scryptAsync(passStr, salt);
  const now = Date.now();

  const adminUser = {
    id: `usr_${crypto.randomBytes(5).toString('hex')}`,
    username: cleanUser,
    role: 'admin',
    salt: salt.toString('hex'),
    passwordHash: derived.toString('hex'),
    algorithm: 'scrypt-16384-8-1',
    createdAt: now,
    updatedAt: now,
  };

  await saveAuthConfig({
    allowGuestSimple: Boolean(allowGuestSimple),
    users: [adminUser],
  });

  return {
    id: adminUser.id,
    username: adminUser.username,
    role: adminUser.role,
  };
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

  const cfg = await readAuthConfig();
  if (!cfg.users.length) {
    throw new Error('Aucun compte configuré. Initialisez d’abord le compte administrateur.');
  }

  const inputUser = String(username || '').trim();
  const inputPass = String(password || '');

  // Constant-time user scan to prevent username enumeration timing leaks
  let matchedUser = null;
  for (const u of cfg.users) {
    if (
      inputUser.length === u.username.length &&
      crypto.timingSafeEqual(Buffer.from(inputUser), Buffer.from(u.username))
    ) {
      matchedUser = u;
    }
  }

  const saltBuf = matchedUser ? Buffer.from(matchedUser.salt, 'hex') : DUMMY_SALT;
  const derived = await scryptAsync(inputPass, saltBuf);
  const expectedBuf = matchedUser
    ? Buffer.from(matchedUser.passwordHash, 'hex')
    : Buffer.alloc(KEY_LEN, 0);

  const passMatches =
    derived.length === expectedBuf.length && crypto.timingSafeEqual(derived, expectedBuf);

  if (!matchedUser || !passMatches) {
    recordFailedAttempt(ip);
    const err = new Error('Identifiant ou mot de passe incorrect.');
    err.statusCode = 401;
    throw err;
  }

  clearFailedAttempts(ip);
  return {
    id: matchedUser.id,
    username: matchedUser.username,
    role: matchedUser.role,
  };
}

export async function updateOwnPassword(userId, { currentPassword, newPassword }) {
  const cfg = await readAuthConfig();
  const idx = cfg.users.findIndex((u) => u.id === userId);
  if (idx === -1) throw new Error('Utilisateur introuvable.');

  const user = cfg.users[idx];
  const saltBuf = Buffer.from(user.salt, 'hex');
  const currentDerived = await scryptAsync(String(currentPassword || ''), saltBuf);
  const expectedBuf = Buffer.from(user.passwordHash, 'hex');

  if (
    currentDerived.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(currentDerived, expectedBuf)
  ) {
    const err = new Error('Le mot de passe actuel est incorrect.');
    err.statusCode = 401;
    throw err;
  }

  const passStr = validatePassword(newPassword);
  const nextSalt = crypto.randomBytes(32);
  const nextHash = await scryptAsync(passStr, nextSalt);

  cfg.users[idx] = {
    ...user,
    salt: nextSalt.toString('hex'),
    passwordHash: nextHash.toString('hex'),
    updatedAt: Date.now(),
  };

  await saveAuthConfig(cfg);
  return { id: user.id, username: user.username, role: user.role };
}

// =========================================================
// ADMIN MULTI-USER & GUEST ACCESS MANAGEMENT
// =========================================================
export async function listUsersForAdmin() {
  const [cfg, sessions] = await Promise.all([readAuthConfig(), readSessions()]);
  const sessionCounts = new Map();
  for (const s of sessions) {
    const key = s.userId || s.username;
    sessionCounts.set(key, (sessionCounts.get(key) || 0) + 1);
  }

  return {
    allowGuestSimple: cfg.allowGuestSimple,
    users: cfg.users.map((u) => ({
      id: u.id,
      username: u.username,
      role: u.role,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      activeSessions: sessionCounts.get(u.id) || sessionCounts.get(u.username) || 0,
    })),
  };
}

export async function updateGuestSetting(allowGuestSimple) {
  const cfg = await readAuthConfig();
  cfg.allowGuestSimple = Boolean(allowGuestSimple);
  await saveAuthConfig(cfg);
  return { allowGuestSimple: cfg.allowGuestSimple };
}

export async function createUserByAdmin({ username, password, role = 'viewer' }) {
  const cfg = await readAuthConfig();
  const cleanUser = validateUsername(username);
  const passStr = validatePassword(password);
  const cleanRole = normalizeRole(role);

  if (cfg.users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
    throw new Error('Cet identifiant est déjà utilisé.');
  }

  const salt = crypto.randomBytes(32);
  const derived = await scryptAsync(passStr, salt);
  const now = Date.now();

  const newUser = {
    id: `usr_${crypto.randomBytes(5).toString('hex')}`,
    username: cleanUser,
    role: cleanRole,
    salt: salt.toString('hex'),
    passwordHash: derived.toString('hex'),
    algorithm: 'scrypt-16384-8-1',
    createdAt: now,
    updatedAt: now,
  };

  cfg.users.push(newUser);
  await saveAuthConfig(cfg);
  return listUsersForAdmin();
}

export async function updateUserByAdmin(targetId, { username, role, newPassword }) {
  const cfg = await readAuthConfig();
  const idx = cfg.users.findIndex((u) => u.id === targetId);
  if (idx === -1) {
    throw new Error('Utilisateur introuvable.');
  }

  const target = cfg.users[idx];
  const nextUser = username !== undefined ? validateUsername(username) : target.username;
  const nextRole = role !== undefined ? normalizeRole(role) : target.role;

  if (
    cfg.users.some(
      (u, i) => i !== idx && u.username.toLowerCase() === nextUser.toLowerCase()
    )
  ) {
    throw new Error('Cet identifiant est déjà utilisé par un autre compte.');
  }

  if (target.role === 'admin' && nextRole !== 'admin') {
    const adminCount = cfg.users.filter((u) => u.role === 'admin').length;
    if (adminCount <= 1) {
      throw new Error('Impossible de rétrograder le dernier administrateur.');
    }
  }

  let nextSalt = target.salt;
  let nextHash = target.passwordHash;
  if (newPassword && String(newPassword).trim()) {
    const passStr = validatePassword(newPassword);
    const saltBuf = crypto.randomBytes(32);
    const hashBuf = await scryptAsync(passStr, saltBuf);
    nextSalt = saltBuf.toString('hex');
    nextHash = hashBuf.toString('hex');
  }

  cfg.users[idx] = {
    ...target,
    username: nextUser,
    role: nextRole,
    salt: nextSalt,
    passwordHash: nextHash,
    updatedAt: Date.now(),
  };

  await saveAuthConfig(cfg);
  return listUsersForAdmin();
}

export async function deleteUserByAdmin(targetId, actingUserId) {
  if (targetId === actingUserId) {
    throw new Error('Vous ne pouvez pas supprimer votre propre compte actif.');
  }
  const cfg = await readAuthConfig();
  const target = cfg.users.find((u) => u.id === targetId);
  if (!target) {
    throw new Error('Utilisateur introuvable.');
  }

  if (target.role === 'admin') {
    const adminCount = cfg.users.filter((u) => u.role === 'admin').length;
    if (adminCount <= 1) {
      throw new Error('Impossible de supprimer le dernier compte administrateur.');
    }
  }

  cfg.users = cfg.users.filter((u) => u.id !== targetId);
  await saveAuthConfig(cfg);
  await revokeUserSessions(targetId);
  return listUsersForAdmin();
}

// =========================================================
// HTTP SECURITY & RBAC MIDDLEWARES
// =========================================================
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

export function requireAdminMiddleware(req, res, next) {
  if (!req.auth || req.auth.role !== 'admin') {
    res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
    return;
  }
  next();
}
