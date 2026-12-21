import { useState, useEffect } from 'react';
import {
  X,
  Radar,
  Plus,
  SlidersHorizontal,
  EyeOff,
  Eye,
  RefreshCw,
  Lock,
} from 'lucide-react';
import AppIcon from './AppIcon.jsx';

export default function DiscoverModal({
  isOpen,
  discovered,
  loading,
  suggestedNextPort,
  onRefresh,
  onQuickAdd,
  onCustomizeAdd,
  onToggleIgnore,
  onClose,
}) {
  const [showIgnored, setShowIgnored] = useState(false);
  const [addingPort, setAddingPort] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const ignoredItems = discovered.filter((d) => d.ignored);
  const visibleItems = showIgnored ? discovered : discovered.filter((d) => !d.ignored);

  const handleInstantAddHttps = async (item) => {
    setAddingPort(item.port);
    try {
      const existingHttpsPort = item.tailscaleProxy?.httpsPort || null;
      const targetHttpsPort = existingHttpsPort || suggestedNextPort || 3700;
      await onQuickAdd({
        name: item.name,
        description:
          item.pageTitle && item.pageTitle !== item.name ? item.pageTitle : `Service ${item.source}`,
        category: item.category || 'Services',
        protocol: 'http',
        port: item.port,
        path: '/',
        tailscaleHttpsPort: targetHttpsPort,
        createTailscaleProxy: !existingHttpsPort,
        icon: item.suggestedIcon || '',
      });
    } finally {
      setAddingPort(null);
    }
  };

  return (
    <div className="m3-modal-backdrop" onClick={onClose}>
      <div className="m3-dialog-box" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--tertiary-container)',
                color: 'var(--on-tertiary-container)',
              }}
            >
              <Radar size={20} />
            </div>
            <div>
              <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.1rem' }}>
                Services actifs non enregistrés
              </h5>
              <div style={{ fontSize: '0.78rem', opacity: 0.72 }}>
                Ports ouverts, Docker & PM2 — ajout direct avec proxy HTTPS Tailscale
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <button
              type="button"
              className="small tonal round"
              onClick={onRefresh}
              disabled={loading}
              style={{ margin: 0 }}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} />
              <span>Scanner</span>
            </button>
            <button type="button" className="circle transparent" onClick={onClose} style={{ margin: 0 }}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {loading && visibleItems.length === 0 ? (
            <div style={{ padding: '2.5rem 1rem', textAlign: 'center', opacity: 0.75 }}>
              Analyse des services actifs...
            </div>
          ) : visibleItems.length === 0 ? (
            <div style={{ padding: '2.5rem 1rem', textAlign: 'center', opacity: 0.78 }}>
              Aucune application non enregistrée détectée.
            </div>
          ) : (
            visibleItems.map((item) => (
              <div
                key={item.port}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  padding: '0.8rem 0.95rem',
                  borderRadius: 18,
                  background: 'var(--surface-container)',
                  border: '1px solid color-mix(in srgb, var(--outline-variant) 45%, transparent)',
                  opacity: item.ignored ? 0.6 : 1,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: 1 }}>
                  <AppIcon icon={item.suggestedIcon} name={item.name} size="sm" />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                      <strong style={{ fontSize: '0.9rem' }}>{item.name}</strong>
                      <span className="chip small round mono tabular-nums" style={{ margin: 0 }}>
                        :{item.port}
                      </span>
                      <span className="chip small round" style={{ margin: 0 }}>
                        {item.source}
                      </span>
                      {item.tailscaleProxy && (
                        <span
                          className="chip small round fill"
                          style={{ margin: 0 }}
                          title={item.tailscaleProxy.endpoint}
                        >
                          <Lock size={11} />
                          <span className="mono">HTTPS :{item.tailscaleProxy.httpsPort}</span>
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.75rem', opacity: 0.7, marginTop: 2 }}>
                      {item.processName || 'Service TCP'}
                      {item.localOnly ? ' · Écoute sur 127.0.0.1' : ''}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <button
                    type="button"
                    className="circle small transparent"
                    title={item.ignored ? 'Réafficher' : 'Ignorer ce port'}
                    onClick={() => onToggleIgnore(item.port, !item.ignored)}
                    style={{ margin: 0 }}
                  >
                    {item.ignored ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>

                  <button
                    type="button"
                    className="small border round"
                    style={{ margin: 0 }}
                    onClick={() =>
                      onCustomizeAdd({
                        name: item.name,
                        description:
                          item.pageTitle && item.pageTitle !== item.name ? item.pageTitle : '',
                        category: item.category || 'Services',
                        protocol: 'http',
                        port: item.port,
                        path: '/',
                        tailscaleHttpsPort:
                          item.tailscaleProxy?.httpsPort || suggestedNextPort || 3700,
                        icon: item.suggestedIcon || '',
                      })
                    }
                  >
                    <SlidersHorizontal size={13} />
                    <span>Configurer</span>
                  </button>

                  <button
                    type="button"
                    disabled={addingPort === item.port}
                    className="small fill round"
                    style={{ margin: 0 }}
                    onClick={() => handleInstantAddHttps(item)}
                  >
                    <Plus size={14} />
                    <span>{item.tailscaleProxy ? 'Ajouter' : 'Ajouter + HTTPS'}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {ignoredItems.length > 0 && (
          <div
            style={{
              marginTop: '1rem',
              paddingTop: '0.75rem',
              borderTop: '1px solid color-mix(in srgb, var(--outline-variant) 40%, transparent)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.78rem',
            }}
          >
            <span style={{ opacity: 0.7 }}>
              {ignoredItems.length} port{ignoredItems.length > 1 ? 's' : ''} ignoré
              {ignoredItems.length > 1 ? 's' : ''}
            </span>
            <button
              type="button"
              className="small transparent round"
              onClick={() => setShowIgnored((v) => !v)}
              style={{ margin: 0 }}
            >
              {showIgnored ? 'Masquer les ignorés' : 'Afficher les ignorés'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
