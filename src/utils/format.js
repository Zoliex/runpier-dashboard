export function resolveAppHref(app, { tailscaleDns = '', tailscaleIp = '' } = {}) {
  if (app.customUrl && app.customUrl.trim()) {
    return app.customUrl.trim();
  }

  const host = window.location.hostname || 'localhost';
  const isTailscaleDomain = host.endsWith('.ts.net');
  const cleanPath = app.path && app.path.startsWith('/') ? app.path : `/${app.path || ''}`;

  if (isTailscaleDomain && app.tailscaleHttpsPort) {
    const portSuffix = Number(app.tailscaleHttpsPort) === 443 ? '' : `:${app.tailscaleHttpsPort}`;
    return `https://${host}${portSuffix}${cleanPath}`;
  }

  const proto = app.protocol === 'https' ? 'https' : 'http';
  const portPart = app.port ? `:${app.port}` : '';

  // Avoid browser HSTS SSL errors on *.ts.net when opening plain-HTTP apps without a Tailscale HTTPS proxy
  if (isTailscaleDomain && proto === 'http' && tailscaleIp) {
    return `http://${tailscaleIp}${portPart}${cleanPath}`;
  }

  return `${proto}://${host}${portPart}${cleanPath}`;
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 Go';
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return `${gb.toFixed(1)} Go`;
  const mb = bytes / (1024 ** 2);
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
