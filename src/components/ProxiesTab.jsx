import { useState, useEffect } from 'react';
import {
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

export default function ProxiesTab({
  tailscale,
  apps,
  suggestedNextPort,
  onSaveProxy,
  onDeleteProxy,
}) {
  const [httpsPort, setHttpsPort] = useState('');
  const [targetPort, setTargetPort] = useState('');
  const [editingFromPort, setEditingFromPort] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const proxies = Array.isArray(tailscale?.serve) ? tailscale.serve : [];
  const dnsName = tailscale?.self?.dnsName || 'rpi4.ts.net';

  useEffect(() => {
    if (!editingFromPort) {
      setHttpsPort(suggestedNextPort ? String(suggestedNextPort) : '3700');
    }
  }, [suggestedNextPort, editingFromPort]);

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
      const candidate =
        Number(app.tailscaleHttpsPort) || (suggestedNextPort || 3500) + indexOffset * 100;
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
      if (editingFromPort === port) handleCancelEdit();
    } catch (err) {
      setError(err.message || 'Échec de suppression du proxy.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <article className="m3-glass-card">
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
            <ShieldCheck size={19} />
          </div>
          <div>
            <strong style={{ fontSize: '0.96rem' }}>
              Proxies HTTPS Tailscale Serve ({proxies.length} actifs)
            </strong>
            <div style={{ fontSize: '0.77rem', opacity: 0.74 }}>
              Terminaison TLS automatique sur <span className="mono">{dnsName}</span>
            </div>
          </div>
        </div>
      </article>

      {error && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: 16,
            background: 'var(--error-container)',
            color: 'var(--on-error-container)',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      )}

      {unproxiedApps.length > 0 && (
        <article
          className="m3-glass-card"
          style={{
            background: 'color-mix(in srgb, var(--tertiary-container) 55%, var(--surface-container)) !important',
          }}
        >
          <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.6rem' }}>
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
                style={{ margin: 0 }}
              >
                <Lock size={14} />
                <span>
                  Activer HTTPS pour {app.name} (:{app.port})
                </span>
              </button>
            ))}
          </div>
        </article>
      )}

      {/* Create / Edit Proxy Form */}
      <article className="m3-glass-card">
        <form onSubmit={handleSubmit}>
          <div style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: '0.75rem' }}>
            {editingFromPort
              ? `Modifier la route HTTPS :${editingFromPort}`
              : 'Créer une nouvelle route HTTPS'}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '0.75rem',
              alignItems: 'end',
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', opacity: 0.75, marginBottom: 4 }}>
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
              <label style={{ display: 'block', fontSize: '0.74rem', opacity: 0.75, marginBottom: 4 }}>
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
              <button
                type="submit"
                disabled={busy}
                className="fill round"
                style={{ flex: 1, margin: 0, height: '2.5rem' }}
              >
                {busy ? (
                  <Loader2 size={16} className="spin" />
                ) : editingFromPort ? (
                  <Check size={16} />
                ) : (
                  <Plus size={16} />
                )}
                <span>{editingFromPort ? 'Enregistrer' : 'Créer le proxy'}</span>
              </button>

              {editingFromPort && (
                <button
                  type="button"
                  className="tonal round"
                  onClick={handleCancelEdit}
                  style={{ margin: 0, height: '2.5rem' }}
                >
                  Annuler
                </button>
              )}
            </div>
          </div>
        </form>
      </article>

      {/* Active Proxies */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        {proxies.length === 0 ? (
          <article className="m3-glass-card" style={{ textAlign: 'center', opacity: 0.7 }}>
            Aucun proxy HTTPS Tailscale Serve actif sur cet hôte.
          </article>
        ) : (
          proxies.map((proxy) => {
            const linkedApp = proxy.targetPort ? appsByLocalPort.get(Number(proxy.targetPort)) : null;
            const isRoot = proxy.httpsPort === 443;

            return (
              <article key={`${proxy.httpsPort}-${proxy.mountPath}`} className="m3-glass-card">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                    <a
                      href={proxy.endpoint}
                      target="_blank"
                      rel="noreferrer"
                      className="mono tabular-nums"
                      style={{
                        fontWeight: 700,
                        fontSize: '0.86rem',
                        color: 'var(--primary)',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}
                    >
                      <Lock size={14} />
                      <span>
                        {proxy.host}
                        {proxy.httpsPort === 443 ? ' (443)' : `:${proxy.httpsPort}`}
                      </span>
                      <ExternalLink size={12} />
                    </a>

                    <ArrowRight size={14} style={{ opacity: 0.5 }} />

                    <span className="mono tabular-nums" style={{ fontSize: '0.84rem', opacity: 0.85 }}>
                      127.0.0.1:{proxy.targetPort}
                    </span>

                    {isRoot && (
                      <span className="chip small round fill" style={{ margin: 0, height: '1.45rem' }}>
                        Dashboard
                      </span>
                    )}
                    {linkedApp && !isRoot && (
                      <span className="chip small round" style={{ margin: 0, height: '1.45rem' }}>
                        {linkedApp.name}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <button
                      type="button"
                      className="circle small transparent"
                      title="Modifier"
                      onClick={() => handleStartEdit(proxy)}
                      style={{ margin: 0 }}
                    >
                      <Pencil size={15} />
                    </button>
                    {!isRoot && (
                      <button
                        type="button"
                        disabled={busy}
                        className="circle small transparent"
                        title="Supprimer ce proxy"
                        onClick={() => handleRemove(proxy.httpsPort)}
                        style={{ margin: 0, color: 'var(--error)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
