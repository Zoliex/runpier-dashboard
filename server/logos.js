import http from 'node:http';
import https from 'node:https';

const SELFHST_INDEX_URL = 'https://raw.githubusercontent.com/selfhst/icons/main/index.json';
const SELFHST_CDN_BASE = 'https://cdn.jsdelivr.net/gh/selfhst/icons';

let selfhstCatalog = null;
let selfhstFetchedAt = 0;
let selfhstInFlight = null;

async function getSelfhstCatalog() {
  const now = Date.now();
  if (selfhstCatalog && now - selfhstFetchedAt < 6 * 3600 * 1000) {
    return selfhstCatalog;
  }
  if (selfhstInFlight) {
    return selfhstInFlight;
  }

  selfhstInFlight = (async () => {
    try {
      const res = await fetch(SELFHST_INDEX_URL, {
        signal: AbortSignal.timeout(6000),
        headers: { 'User-Agent': 'Runpier-Dashboard/1.0' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (Array.isArray(json)) {
        selfhstCatalog = json;
        selfhstFetchedAt = Date.now();
      }
      return selfhstCatalog || [];
    } catch {
      return selfhstCatalog || [];
    } finally {
      selfhstInFlight = null;
    }
  })();

  return selfhstInFlight;
}

function normalizeQuery(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim();
}

async function searchSelfhst(query, limit = 16) {
  const catalog = await getSelfhstCatalog();
  const q = normalizeQuery(query);
  if (!q || !catalog.length) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = [];

  for (const item of catalog) {
    const name = String(item.Name || '');
    const ref = String(item.Reference || '');
    const tags = String(item.Tags || '');
    const normName = normalizeQuery(name);
    const normRef = normalizeQuery(ref);
    const normTags = normalizeQuery(tags);

    let score = 0;
    if (normName === q || normRef === q) score += 100;
    else if (normName.startsWith(q) || normRef.startsWith(q)) score += 70;
    else if (normName.includes(q) || normRef.includes(q)) score += 45;
    else if (tokens.every((t) => normName.includes(t) || normRef.includes(t) || normTags.includes(t))) {
      score += 25;
    }

    if (score > 0) {
      const hasSvg = item.SVG === 'Yes';
      const hasPng = item.PNG === 'Yes';
      const primaryUrl = hasSvg
        ? `${SELFHST_CDN_BASE}/svg/${ref}.svg`
        : hasPng
          ? `${SELFHST_CDN_BASE}/png/${ref}.png`
          : null;

      if (!primaryUrl) continue;

      const variants = [{ label: 'Défaut', url: primaryUrl }];
      if (item.Light === 'Yes') {
        variants.push({
          label: 'Clair',
          url: hasSvg
            ? `${SELFHST_CDN_BASE}/svg/${ref}-light.svg`
            : `${SELFHST_CDN_BASE}/png/${ref}-light.png`,
        });
      }
      if (item.Dark === 'Yes') {
        variants.push({
          label: 'Sombre',
          url: hasSvg
            ? `${SELFHST_CDN_BASE}/svg/${ref}-dark.svg`
            : `${SELFHST_CDN_BASE}/png/${ref}-dark.png`,
        });
      }

      scored.push({
        score,
        id: `selfhst:${ref}`,
        name,
        source: 'selfh.st',
        format: hasSvg ? 'SVG' : 'PNG',
        url: primaryUrl,
        variants,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return scored.slice(0, limit).map(({ score, ...rest }) => rest);
}

async function searchIconify(query, limit = 16) {
  const q = String(query || '').trim();
  if (!q) return [];

  try {
    const apiUrl = new URL('https://api.iconify.design/search');
    apiUrl.searchParams.set('query', q);
    apiUrl.searchParams.set('limit', String(limit));
    apiUrl.searchParams.set(
      'prefixes',
      'logos,devicon,vscode-icons,fluent-color,flat-color-icons,simple-icons,lucide,mdi,tabler'
    );

    const res = await fetch(apiUrl, {
      signal: AbortSignal.timeout(4500),
      headers: { 'User-Agent': 'Runpier-Dashboard/1.0' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const icons = Array.isArray(data.icons) ? data.icons : [];

    return icons.map((iconId) => {
      const [prefix, iconName] = iconId.split(':');
      const isMono = ['simple-icons', 'lucide', 'mdi', 'tabler'].includes(prefix);
      const url = isMono
        ? `https://api.iconify.design/${prefix}/${iconName}.svg?color=%23e2e8f0`
        : `https://api.iconify.design/${prefix}/${iconName}.svg`;

      return {
        id: `iconify:${iconId}`,
        name: iconName.replace(/-/g, ' '),
        source: prefix,
        format: 'SVG',
        url,
        variants: isMono
          ? [
              { label: 'Clair', url: `https://api.iconify.design/${prefix}/${iconName}.svg?color=%23f8fafc` },
              { label: 'Bleu', url: `https://api.iconify.design/${prefix}/${iconName}.svg?color=%2338bdf8` },
              { label: 'Émeraude', url: `https://api.iconify.design/${prefix}/${iconName}.svg?color=%2310b981` },
              { label: 'Ambre', url: `https://api.iconify.design/${prefix}/${iconName}.svg?color=%23f59e0b` },
            ]
          : [{ label: 'Couleur', url }],
      };
    });
  } catch {
    return [];
  }
}

export async function searchLogos(query) {
  const q = String(query || '').trim();
  if (!q) return [];

  const [selfhstResults, iconifyResults] = await Promise.all([
    searchSelfhst(q, 16),
    searchIconify(q, 16),
  ]);

  return [...selfhstResults, ...iconifyResults].slice(0, 28);
}

export async function suggestBestLogoUrl(appName) {
  const results = await searchSelfhst(appName, 1);
  if (results.length > 0) {
    return results[0].url;
  }
  return null;
}

function fetchRawBuffer(urlStr, timeoutMs = 2500, maxRedirects = 3) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(urlStr);
    } catch (e) {
      reject(e);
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
          Accept: 'text/html,image/svg+xml,image/png,image/webp,image/x-icon,*/*',
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location && maxRedirects > 0) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsed).toString();
          resolve(fetchRawBuffer(nextUrl, timeoutMs, maxRedirects - 1));
          return;
        }

        const chunks = [];
        let total = 0;
        const maxBytes = 512 * 1024;

        res.on('data', (chunk) => {
          total += chunk.length;
          if (total <= maxBytes) {
            chunks.push(chunk);
          } else {
            req.destroy();
          }
        });

        res.on('end', () => {
          resolve({
            status,
            finalUrl: parsed.toString(),
            contentType: String(res.headers['content-type'] || '').toLowerCase(),
            buffer: Buffer.concat(chunks),
          });
        });
      }
    );

    req.once('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
    req.once('error', reject);
    req.end();
  });
}

function extractIconCandidatesFromHtml(html, baseUrl) {
  const candidates = [];
  const linkRegex = /<link\b[^>]*>/gi;
  let match;
  while ((match = linkRegex.exec(html)) !== null) {
    const tag = match[0];
    const relMatch = tag.match(/\brel=["']([^"']+)["']/i);
    const hrefMatch = tag.match(/\bhref=["']([^"']+)["']/i);
    if (!relMatch || !hrefMatch) continue;
    const rel = relMatch[1].toLowerCase();
    if (rel.includes('icon')) {
      try {
        const resolved = new URL(hrefMatch[1], baseUrl).toString();
        const priority = rel.includes('apple-touch-icon')
          ? 3
          : resolved.endsWith('.svg')
            ? 4
            : resolved.endsWith('.png')
              ? 2
              : 1;
        candidates.push({ url: resolved, priority });
      } catch {
        // ignore invalid URL
      }
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  try {
    candidates.push({ url: new URL('/favicon.svg', baseUrl).toString(), priority: 0 });
    candidates.push({ url: new URL('/favicon.png', baseUrl).toString(), priority: 0 });
    candidates.push({ url: new URL('/favicon.ico', baseUrl).toString(), priority: 0 });
  } catch {
    // ignore
  }

  const seen = new Set();
  return candidates.filter((c) => {
    if (seen.has(c.url)) return false;
    seen.add(c.url);
    return true;
  });
}

function guessMimeFromUrlOrType(contentType, urlStr, buf) {
  if (contentType.includes('image/svg')) return 'image/svg+xml';
  if (contentType.includes('image/png')) return 'image/png';
  if (contentType.includes('image/webp')) return 'image/webp';
  if (contentType.includes('image/x-icon') || contentType.includes('image/vnd.microsoft.icon')) {
    return 'image/x-icon';
  }
  const head = buf.subarray(0, 64).toString('utf8').trim();
  if (head.startsWith('<svg') || head.includes('<svg')) return 'image/svg+xml';
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  if (buf.length >= 4 && buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) {
    return 'image/x-icon';
  }
  if (urlStr.endsWith('.svg')) return 'image/svg+xml';
  if (urlStr.endsWith('.png')) return 'image/png';
  if (urlStr.endsWith('.ico')) return 'image/x-icon';
  return null;
}

function isSafeExternalHttpsUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    const h = parsed.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h.endsWith('.local') ||
      h.startsWith('127.') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      h === '0.0.0.0' ||
      h === '[::1]' ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function extractFaviconData({ port, protocol = 'http', path = '/', url, selfPort = 3080 }) {
  let targetUrl = '';
  if (url) {
    if (!isSafeExternalHttpsUrl(url)) {
      return null;
    }
    targetUrl = url;
  } else if (port) {
    const numPort = Number(port);
    if (!Number.isInteger(numPort) || numPort < 1 || numPort > 65535 || numPort === Number(selfPort)) {
      return null;
    }
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    targetUrl = `${protocol === 'https' ? 'https' : 'http'}://127.0.0.1:${numPort}${cleanPath}`;
  }
  if (!targetUrl) {
    return null;
  }

  try {
    const page = await fetchRawBuffer(targetUrl, 2500);
    const html = page.contentType.includes('html') || page.buffer.subarray(0, 200).toString('utf8').includes('<')
      ? page.buffer.toString('utf8')
      : '';

    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : null;

    const candidates = extractIconCandidatesFromHtml(html, page.finalUrl || targetUrl);

    for (const candidate of candidates.slice(0, 5)) {
      if (candidate.url.startsWith('data:image/')) {
        return { iconDataUrl: candidate.url, sourceUrl: candidate.url, pageTitle };
      }
      try {
        const imgRes = await fetchRawBuffer(candidate.url, 2000);
        if (imgRes.status >= 200 && imgRes.status < 300 && imgRes.buffer.length > 32) {
          const mime = guessMimeFromUrlOrType(imgRes.contentType, candidate.url, imgRes.buffer);
          if (mime && imgRes.buffer.length <= 180 * 1024) {
            const b64 = imgRes.buffer.toString('base64');
            return {
              iconDataUrl: `data:${mime};base64,${b64}`,
              sourceUrl: candidate.url,
              pageTitle,
            };
          }
        }
      } catch {
        // try next candidate
      }
    }

    return { iconDataUrl: null, sourceUrl: null, pageTitle };
  } catch {
    return null;
  }
}
