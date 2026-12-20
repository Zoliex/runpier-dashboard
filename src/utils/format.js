/**
 * Resolves an app's HTTPS link strictly using active Tailscale Serve HTTPS proxies
 * or explicit https:// endpoints. Plain HTTP apps without an active HTTPS proxy
 * are marked httpsReady: false (disabled) per security policy.
 */
export function resolveAppSecurity(app, tailscale = null) {
  const serveList = Array.isArray(tailscale?.serve) ? tailscale.serve : [];
  const cleanPath = app.path && app.path.startsWith('/') ? app.path : `/${app.path || ''}`;
  const pathSuffix = cleanPath === '/' ? '/' : cleanPath;

  // 1. Prefer an active Tailscale Serve HTTPS proxy matching the app's local port
  if (app.port) {
    const byTarget = serveList.find((s) => Number(s.targetPort) === Number(app.port));
    if (byTarget) {
      const base = byTarget.endpoint.replace(/\/$/, '');
      return {
        httpsReady: true,
        href: `${base}${pathSuffix}`,
        httpsPort: byTarget.httpsPort,
        source: 'tailscale-proxy',
        badge: `HTTPS :${byTarget.httpsPort}`,
      };
    }
  }

  // 2. Or an active Tailscale Serve HTTPS proxy matching app.tailscaleHttpsPort
  if (app.tailscaleHttpsPort) {
    const byExt = serveList.find((s) => Number(s.httpsPort) === Number(app.tailscaleHttpsPort));
    if (byExt) {
      const base = byExt.endpoint.replace(/\/$/, '');
      return {
        httpsReady: true,
        href: `${base}${pathSuffix}`,
        httpsPort: byExt.httpsPort,
        source: 'tailscale-proxy',
        badge: `HTTPS :${byExt.httpsPort}`,
      };
    }
  }

  // 3. Explicit custom https:// URL
  if (app.customUrl && app.customUrl.trim().toLowerCase().startsWith('https://')) {
    return {
      httpsReady: true,
      href: app.customUrl.trim(),
      httpsPort: 443,
      source: 'custom-https',
      badge: 'HTTPS',
    };
  }

  // 4. Native HTTPS app on its own TLS port
  if (app.protocol === 'https' && app.port) {
    const host = tailscale?.self?.dnsName || window.location.hostname || 'localhost';
    return {
      httpsReady: true,
      href: `https://${host}:${app.port}${pathSuffix}`,
      httpsPort: Number(app.port),
      source: 'native-https',
      badge: `TLS :${app.port}`,
    };
  }

  // 5. Plain HTTP without active Tailscale HTTPS proxy -> Disabled!
  return {
    httpsReady: false,
    href: null,
    httpsPort: null,
    source: 'disabled-http',
    badge: 'Sans HTTPS',
  };
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 Go';
  const tb = bytes / 1024 ** 4;
  if (tb >= 1) return `${tb.toFixed(2)} To`;
  const gb = bytes / 1024 ** 3;
  if (gb >= 100) return `${Math.round(gb)} Go`;
  if (gb >= 1) return `${gb.toFixed(1)} Go`;
  const mb = bytes / 1024 ** 2;
  return `${Math.round(mb)} Mo`;
}

export function formatUptime(seconds) {
  if (!seconds || seconds < 0) return '—';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}j ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}
