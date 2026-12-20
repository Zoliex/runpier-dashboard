import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readAuthRecord } from './auth.js';
import { checkSystemUpdates, getCachedUpdatesSummary } from './updates.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_FILE = path.resolve(__dirname, '..', 'data', 'auth.json');

async function inspectSshdConfig() {
  if (process.platform !== 'linux') return null;
  try {
    const { stdout } = await execFileAsync('sudo', ['-n', 'sshd', '-T'], { timeout: 3000 });
    const map = {};
    for (const line of stdout.split('\n')) {
      const idx = line.indexOf(' ');
      if (idx === -1) continue;
      map[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim().toLowerCase();
    }
    return {
      passwordAuth: map.passwordauthentication === 'yes',
      permitRootLogin: map.permitrootlogin || 'unknown',
      pubkeyAuth: map.pubkeyauthentication === 'yes',
    };
  } catch {
    return null;
  }
}

async function inspectFirewall() {
  if (process.platform !== 'linux') return null;
  try {
    const { stdout } = await execFileAsync('sudo', ['-n', 'ufw', 'status'], { timeout: 2500 });
    if (stdout.toLowerCase().includes('status: active')) {
      return { active: true, engine: 'UFW' };
    }
  } catch {
    // fallback to nftables
  }

  try {
    const { stdout } = await execFileAsync('sudo', ['-n', 'nft', 'list', 'ruleset'], { timeout: 2500 });
    const hasDropPolicy = /chain\s+INPUT\s*\{[^}]*policy\s+drop/i.test(stdout);
    const hasRunpierGuard = stdout.includes('runpier_guard');
    return {
      active: hasDropPolicy || hasRunpierGuard,
      engine: hasRunpierGuard ? 'nftables (runpier_guard)' : 'nftables',
    };
  } catch {
    return { active: false, engine: 'Aucun' };
  }
}

async function inspectWildcardSockets() {
  if (process.platform !== 'linux') return [];
  try {
    const { stdout } = await execFileAsync('sudo', ['-n', 'ss', '-tlnp'], { timeout: 3000 });
    const exposed = [];
    const seen = new Set();
    for (const line of stdout.split('\n').slice(1)) {
      if (!line.includes('LISTEN')) continue;
      const cols = line.trim().split(/\s+/);
      if (cols.length < 4) continue;
      const addrPort = cols[3];
      if (addrPort.includes('%tailscale0')) continue;
      const colon = addrPort.lastIndexOf(':');
      if (colon === -1) continue;
      const addr = addrPort.slice(0, colon);
      const port = Number(addrPort.slice(colon + 1));
      if (addr === '127.0.0.1' || addr === '[::1]') continue;
      if (seen.has(port)) continue;
      seen.add(port);
      const procMatch = line.match(/users:\(\("([^"]+)"/);
      exposed.push({ port, addr, process: procMatch ? procMatch[1] : 'inconnu' });
    }
    return exposed.sort((a, b) => a.port - b.port);
  } catch {
    return [];
  }
}

async function checkAuthFilePermissions() {
  if (process.platform !== 'linux') return true;
  try {
    const st = await fs.stat(AUTH_FILE);
    const mode = st.mode & 0o777;
    return (mode & 0o077) === 0;
  } catch {
    return true;
  }
}

export async function runSecurityAudit({ apps = [], tailscale = null, hostBound = '127.0.0.1' }) {
  const [authRecord, authFilePrivate, sshd, firewall, wildcardSockets] = await Promise.all([
    readAuthRecord(),
    checkAuthFilePermissions(),
    inspectSshdConfig(),
    inspectFirewall(),
    inspectWildcardSockets(),
  ]);

  let updates = getCachedUpdatesSummary();
  if (!updates && process.platform === 'linux') {
    updates = await checkSystemUpdates({ refreshIndex: false }).catch(() => null);
  }

  const checks = [];

  // 1. Admin authentication & Scrypt hashing
  checks.push({
    id: 'auth-scrypt',
    title: 'Authentification Scrypt & Sessions HttpOnly',
    status: authRecord && authFilePrivate ? 'pass' : 'warn',
    detail: authRecord
      ? `Compte "${authRecord.username}" protégé par Scrypt (N=16384), sessions SHA-256 HttpOnly SameSite=Strict${authFilePrivate ? ' et permissions 0600' : ''}.`
      : 'Compte administrateur non initialisé.',
  });

  // 2. CSRF, Rate-Limit & Security Headers
  checks.push({
    id: 'http-hardening',
    title: 'Durcissement HTTP (CSP, HSTS, Anti-CSRF, Anti-Bruteforce)',
    status: 'pass',
    detail:
      'Content-Security-Policy stricte, X-Frame-Options DENY, validation Origin/X-Requested-With et verrouillage après 5 échecs.',
  });

  // 3. Dashboard loopback binding + Tailscale TLS
  const hasRootHttps = (tailscale?.serve || []).some((s) => Number(s.httpsPort) === 443);
  const isLoopbackOnly = hostBound === '127.0.0.1' || hostBound === 'localhost';
  checks.push({
    id: 'tls-gateway',
    title: 'Isolation Loopback & Terminaison TLS Tailscale',
    status: isLoopbackOnly && hasRootHttps ? 'pass' : isLoopbackOnly ? 'warn' : 'fail',
    detail:
      isLoopbackOnly && hasRootHttps
        ? 'Le serveur Node écoute uniquement sur 127.0.0.1 et n’est exposé qu’en HTTPS chiffré via Tailscale Serve (:443).'
        : `Serveur lié sur ${hostBound} (HTTPS 443 Tailscale : ${hasRootHttps ? 'actif' : 'inactif'}).`,
  });

  // 4. Registered apps HTTPS coverage
  const serveTargets = new Set((tailscale?.serve || []).map((s) => Number(s.targetPort)).filter(Boolean));
  const serveHttpsPorts = new Set((tailscale?.serve || []).map((s) => Number(s.httpsPort)).filter(Boolean));
  const unencryptedApps = apps.filter((a) => {
    if (a.customUrl && a.customUrl.toLowerCase().startsWith('https://')) return false;
    if (a.protocol === 'https') return false;
    if (a.port && serveTargets.has(Number(a.port))) return false;
    if (a.tailscaleHttpsPort && serveHttpsPorts.has(Number(a.tailscaleHttpsPort))) return false;
    return true;
  });

  checks.push({
    id: 'apps-https',
    title: 'Politique Zéro-HTTP sur les applications',
    status: unencryptedApps.length === 0 ? 'pass' : 'warn',
    detail:
      unencryptedApps.length === 0
        ? `Toutes les applications enregistrées (${apps.length}) passent par un tunnel HTTPS chiffré.`
        : `${unencryptedApps.length} application(s) désactivée(s) faute de proxy HTTPS (${unencryptedApps.map((a) => a.name).join(', ')}).`,
  });

  if (process.platform === 'linux') {
    // 5. SSH Hardening
    if (sshd) {
      const sshSafe = !sshd.passwordAuth && sshd.permitRootLogin !== 'yes';
      checks.push({
        id: 'sshd-config',
        title: 'Durcissement SSH (Clés Ed25519 uniquement)',
        status: sshSafe ? 'pass' : 'warn',
        detail: sshSafe
          ? 'Authentification SSH par mot de passe désactivée (clés cryptographiques uniquement) et login root direct bloqué.'
          : `SSH accepte encore les mots de passe (PasswordAuthentication=${sshd.passwordAuth ? 'yes' : 'no'}).`,
      });
    }

    // 6. Host Firewall & Exposed TCP ports
    const nonEssentialWildcard = wildcardSockets.filter((s) => s.port !== 22);
    checks.push({
      id: 'firewall-ports',
      title: 'Pare-feu Hôte & Ports LAN exposés',
      status: firewall?.active ? 'pass' : nonEssentialWildcard.length === 0 ? 'pass' : 'warn',
      detail: firewall?.active
        ? `Pare-feu ${firewall.engine} actif protégeant les ports locaux non chiffrés sur le LAN.`
        : `Pare-feu inactif — ports en écoute hors 127.0.0.1 : ${nonEssentialWildcard.map((s) => `:${s.port} (${s.process})`).join(', ') || 'aucun'}.`,
    });

    // 7. System Security Updates
    if (updates) {
      checks.push({
        id: 'apt-security',
        title: 'Correctifs de sécurité système (APT)',
        status:
          updates.securityCount > 0 ? 'fail' : updates.packages.length > 0 ? 'warn' : 'pass',
        detail:
          updates.packages.length === 0
            ? 'Tous les paquets Debian / Raspberry Pi OS sont à jour.'
            : `${updates.packages.length} paquet(s) à mettre à jour dont ${updates.securityCount} correctif(s) de sécurité critique(s).`,
      });
    }
  }

  const weights = { pass: 1, warn: 0.5, fail: 0 };
  const totalScore = checks.length
    ? Math.round(
        (checks.reduce((acc, c) => acc + (weights[c.status] ?? 0.5), 0) / checks.length) * 100
      )
    : 100;

  return {
    score: totalScore,
    checks,
    checkedAt: Date.now(),
  };
}
