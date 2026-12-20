import { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Plus,
  Pencil,
  Trash2,
  Check,
  Loader2,
  Lock,
  ArrowRight,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';

export default function ProxyManagerModal({
  isOpen,
  tailscale,
  apps,
  suggestedNextPort,
  onSaveProxy,
  onDeleteProxy,
  onClose,
}) {
  const [httpsPort, setHttpsPort] = useState('');
  const [targetPort, setTargetPort] = useState('');
  const [editingFromPort, setEditingFromPort] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const proxies = Array.isArray(tailscale?.serve) ? tailscale.serve : [];
  const dnsName = tailscale?.self?.dnsName || 'rpi4.ts.net';

  useEffect(() => {
    if (!isOpen) return;
    setHttpsPort(suggestedNextPort ? String(suggestedNextPort) : '3700');
    setTargetPort('');
    setEditingFromPort(null);
    setError('');
  }, [isOpen, suggestedNextPort]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const appsByLocalPort = new Map();
  for (const a of apps) {
    if (a.port) appsByLocalPort.set(Number(a.port), a);
  }

  const proxiedTargetPorts = new Set(proxies.map((p) => Number(p.targetPort)).filter(Boolean));
  const unproxiedApps = apps.filter(
    (a) =>
      a.port &&
      a.protocol !== 'https' &&
      !(a.customUrl && a.customUrl.toLowerCase().startsWith('https://')) &&
      !proxiedTargetPorts.has(Number(a.port))
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSaveProxy({
        httpsPort: Number(httpsPort),
        targetPort: Number(targetPort),
        previousHttpsPort: editingFromPort,
      });
      setEditingFromPort(null);
      setTargetPort('');
      setHttpsPort(String(Number(httpsPort) + 100));
    } catch (err) {
      setError(err.message || 'Échec de mise à jour du proxy Tailscale.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartEdit = (proxy) => {
    setEditingFromPort(proxy.httpsPort);
    setHttpsPort(String(proxy.httpsPort));
    setTargetPort(proxy.targetPort ? String(proxy.targetPort) : '');
    setError('');
  };

  const handleCancelEdit = () => {
    setEditingFromPort(null);
    setHttpsPort(suggestedNextPort ? String(suggestedNextPort) : '3700');
    setTargetPort('');
    setError('');
  };

  const handleQuickProvision = async (app, indexOffset = 0) => {
    setError('');
    setBusy(true);
    try {
      const candidate = Number(app.tailscaleHttpsPort) || (suggestedNextPort || 3500) + indexOffset * 100;
      await onSaveProxy({
        httpsPort: candidate,
        targetPort: Number(app.port),
        previousHttpsPort: null,
      });
    } catch (err) {
      setError(err.message || 'Échec de création du proxy HTTPS.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (port) => {
    setError('');
    setBusy(true);
    try {
      await onDeleteProxy(port);
      if (editingFromPort === port) {
        handleCancelEdit();
      }
    } catch (err) {
      setError(err.message || 'Échec de suppression du proxy.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="m3-modal-backdrop" onClick={onClose}>
      <div className="m3-dialog-box" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
        {/* Dialog Header */}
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
                background: 'var(--primary-container)',
                color: 'var(--on-primary-container)',
              }}
            >
              <ShieldCheck size={20} />
            </div>
            <div>
              <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.1rem' }}>
                Proxies HTTPS Tailscale Serve
              </h5>
              <div style={{ fontSize: '0.8rem', opacity: 0.75 }}>
                Certificats TLS automatiques sur <span className="mono">{dnsName}</span>
              </div>
            </div>
          </div>

          <button type="button" className="circle transparent" onClick={onClose} title="Fermer">
            <X size={18} />
          </button>
        </div>

        {error && (
          <div
            style={{
              padding: '0.75rem 1rem',
              borderRadius: 16,
              marginBottom: '1rem',
              background: 'var(--error-container)',
              color: 'var(--on-error-container)',
              fontSize: '0.83rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Apps missing HTTPS banner */}
        {unproxiedApps.length > 0 && (
          <div
            style={{
              padding: '0.9rem 1rem',
              borderRadius: 18,
              marginBottom: '1rem',
              background: 'color-mix(in srgb, var(--tertiary-container) 60%, var(--surface-container))',
              color: 'var(--on-surface)',
              border: '1px solid color-mix(in srgb, var(--tertiary) 35%, transparent)',
            }}
          >
            <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.55rem' }}>
              Applications désactivées (sans proxy HTTPS actif) :
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {unproxiedApps.map((app, idx) => (
                <button
                  key={app.id}
                  type="button"
                  disabled={busy}
                  className="small tonal round"
                  onClick={() => handleQuickProvision(app, idx)}
                >
                  <Lock size={14} />
                  <span>
                    Activer HTTPS pour {app.name} (:{app.port})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Add / Edit Proxy Form */}
        <form
          onSubmit={handleSubmit}
          style={{
            padding: '1rem',
            borderRadius: 20,
            background: 'var(--surface-container)',
            border: '1px solid color-mix(in srgb, var(--outline-variant) 50%, transparent)',
            marginBottom: '1.1rem',
          }}
        >
          <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.75rem' }}>
            {editingFromPort
              ? `Modifier le proxy HTTPS :${editingFromPort}`
              : 'Créer un nouveau proxy HTTPS'}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '0.75rem',
              alignItems: 'end',
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.75, marginBottom: 4 }}>
                Port HTTPS externe (Tailscale)
              </label>
              <div className="field border round small" style={{ margin: 0 }}>
                <input
                  type="number"
                  min="1"
                  max="65535"
                  required
                  disabled={editingFromPort === 443}
                  placeholder="3500"
                  value={httpsPort}
                  onChange={(e) => setHttpsPort(e.target.value)}
                  className="mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.75, marginBottom: 4 }}>
                Port local cible (127.0.0.1)
              </label>
              <div className="field border round small" style={{ margin: 0 }}>
                <input
                  type="number"
                  min="1"
                  max="65535"
                  required
                  placeholder="8055"
                  value={targetPort}
                  onChange={(e) => setTargetPort(e.target.value)}
                  className="mono tabular-nums"
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button type="submit" disabled={busy} className="fill round" style={{ flex: 1, margin: 0 }}>
                {busy ? <Loader2 size={16} className="spin" /> : editingFromPort ? <Check size={16} /> : <Plus size={16} />}
                <span>{editingFromPort ? 'Mettre à jour' : 'Ajouter'}</span>
              </button>
              {editingFromPort && (
                <button type="button" className="tonal round" onClick={handleCancelEdit} style={{ margin: 0 }}>
                  Annuler
                </button>
              )}
            </div>
          </div>
        </form>

        {/* Active Proxies List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Routes HTTPS actives ({proxies.length})
          </div>

          {proxies.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', opacity: 0.65, fontSize: '0.88rem' }}>
              Aucun proxy Tailscale Serve actif sur cet hôte.
            </div>
          ) : (
            proxies.map((proxy) => {
              const linkedApp = proxy.targetPort ? appsByLocalPort.get(Number(proxy.targetPort)) : null;
              const isRoot = proxy.httpsPort === 443;

              return (
                <div
                  key={`${proxy.httpsPort}-${proxy.mountPath}`}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    padding: '0.75rem 1rem',
                    borderRadius: 18,
                    background: 'var(--surface-container)',
                    border: '1px solid color-mix(in srgb, var(--outline-variant) 45%, transparent)',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.45rem' }}>
                      <a
                        href={proxy.endpoint}
                        target="_blank"
                        rel="noreferrer"
                        className="mono tabular-nums"
                        style={{
                          fontWeight: 600,
                          fontSize: '0.85rem',
                          color: 'var(--primary)',
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Lock size={13} />
                        <span>
                          {proxy.host}
                          {proxy.httpsPort === 443 ? ' (443)' : `:${proxy.httpsPort}`}
                        </span>
                        <ExternalLink size={12} />
                      </a>

                      <ArrowRight size={13} style={{ opacity: 0.5 }} />

                      <span className="mono tabular-nums" style={{ fontSize: '0.82rem', opacity: 0.85 }}>
                        127.0.0.1:{proxy.targetPort}
                      </span>

                      {isRoot && (
                        <span className="chip small fill" style={{ margin: 0 }}>
                          Dashboard
                        </span>
                      )}
                      {linkedApp && !isRoot && (
                        <span className="chip small" style={{ margin: 0 }}>
                          {linkedApp.name}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <button
                      type="button"
                      className="circle small transparent"
                      title="Modifier ce proxy"
                      onClick={() => handleStartEdit(proxy)}
                    >
                      <Pencil size={15} />
                    </button>
                    {!isRoot && (
                      <button
                        type="button"
                        disabled={busy}
                        className="circle small transparent"
                        title="Supprimer ce proxy HTTPS"
                        onClick={() => handleRemove(proxy.httpsPort)}
                        style={{ color: 'var(--error)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
