import { Lock, ShieldAlert, Pencil, Trash2, ExternalLink, Plus } from 'lucide-react';
import AppIcon from './AppIcon.jsx';
import { resolveAppSecurity } from '../utils/format.js';

export default function AppCard({
  app,
  status,
  tailscale,
  variant = 'simple',
  onEdit,
  onDelete,
  onRequestProxy,
}) {
  const security = resolveAppSecurity(app, tailscale);
  const isOnline = Boolean(status?.online);
  const isChecking = status === undefined;

  // Minimalist Simple Mode Tile (Apps Only on Noisy Gradient)
  if (variant === 'simple') {
    if (!security.httpsReady) {
      return (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onRequestProxy(app)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onRequestProxy(app);
          }}
          title={`${app.name} est désactivée (aucun proxy HTTPS actif). Cliquez pour configurer un proxy HTTPS.`}
          className="m3-simple-tile is-disabled"
        >
          <span className="m3-status-pip locked" />
          <AppIcon icon={app.icon} name={app.name} size="lg" />
          <div style={{ textAlign: 'center', minWidth: 0, width: '100%' }}>
            <div
              style={{
                fontWeight: 600,
                fontSize: '0.94rem',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {app.name}
            </div>
            <div
              style={{
                fontSize: '0.72rem',
                opacity: 0.8,
                marginTop: 3,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <ShieldAlert size={12} />
              <span>HTTPS requis</span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <a
        href={security.href}
        target="_blank"
        rel="noreferrer"
        className="m3-simple-tile wave"
        title={`${app.name} (${security.badge})`}
      >
        <span
          className={`m3-status-pip ${
            isChecking ? '' : isOnline ? 'online' : 'offline'
          }`}
        />
        <AppIcon icon={app.icon} name={app.name} size="lg" />
        <div
          style={{
            fontWeight: 600,
            fontSize: '0.95rem',
            textAlign: 'center',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            width: '100%',
          }}
        >
          {app.name}
        </div>
      </a>
    );
  }

  // Complete Mode Card (Full details, HTTPS proxy chip, latency, Edit/Delete)
  return (
    <article className={`m3-glass-card m3-full-card ${!security.httpsReady ? 'is-disabled' : ''}`}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0, flex: 1 }}>
          <AppIcon icon={app.icon} name={app.name} size="md" />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {security.httpsReady ? (
                <a
                  href={security.href}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    fontWeight: 700,
                    fontSize: '0.98rem',
                    color: 'var(--on-surface)',
                    textDecoration: 'none',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <span>{app.name}</span>
                  <ExternalLink size={13} style={{ opacity: 0.6 }} />
                </a>
              ) : (
                <span
                  style={{
                    fontWeight: 700,
                    fontSize: '0.98rem',
                    opacity: 0.65,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {app.name}
                </span>
              )}
            </div>
            <div
              style={{
                fontSize: '0.79rem',
                opacity: 0.72,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                marginTop: 2,
              }}
            >
              {app.description || app.category || 'Service hébergé'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <button
            type="button"
            className="circle small transparent"
            title="Modifier l’application"
            onClick={() => onEdit(app)}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="circle small transparent"
            title="Supprimer l’application"
            onClick={() => onDelete(app)}
            style={{ color: 'var(--error)' }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem',
          paddingTop: '0.75rem',
          borderTop: '1px solid color-mix(in srgb, var(--outline-variant) 38%, transparent)',
        }}
      >
        {/* Local health */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem' }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: 99,
              background: isChecking ? '#94a3b8' : isOnline ? '#22c55e' : '#ef4444',
            }}
          />
          <span style={{ fontWeight: 600 }}>
            {isChecking ? 'Vérification...' : isOnline ? 'Service actif' : 'Hors ligne'}
          </span>
          {isOnline && status?.latencyMs !== null && status?.latencyMs !== undefined && (
            <span className="tabular-nums" style={{ opacity: 0.6 }}>
              · {status.latencyMs} ms
            </span>
          )}
        </div>

        {/* HTTPS Proxy Badge or 1-click Create HTTPS Proxy */}
        {security.httpsReady ? (
          <a
            href={security.href}
            target="_blank"
            rel="noreferrer"
            className="chip small round"
            style={{
              margin: 0,
              textDecoration: 'none',
              background: 'var(--primary-container)',
              color: 'var(--on-primary-container)',
              border: 'none',
              fontWeight: 600,
            }}
            title={`Ouverture sécurisée via ${security.href}`}
          >
            <Lock size={12} />
            <span className="mono tabular-nums">{security.badge}</span>
          </a>
        ) : (
          <button
            type="button"
            className="small round tonal"
            onClick={() => onRequestProxy(app)}
            style={{ margin: 0, height: '1.85rem', padding: '0 0.7rem', fontSize: '0.75rem' }}
            title="Cette application n’a pas de HTTPS et est désactivée. Cliquez pour créer un proxy HTTPS Tailscale."
          >
            <Plus size={13} />
            <span>Créer proxy HTTPS</span>
          </button>
        )}
      </div>
    </article>
  );
}
