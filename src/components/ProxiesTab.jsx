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
    <div className="space-y-4">
      {/* Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl badge-accent border flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Proxies HTTPS Tailscale Serve ({proxies.length} actifs)
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Terminaison TLS automatique sur <span className="font-mono">{dnsName}</span> — aucune application sans HTTPS n’est exposée
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-xl text-xs font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Unproxied Apps Quick Action */}
      {unproxiedApps.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-2.5">
          <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
            Applications verrouillées (aucun proxy HTTPS actif détecté) :
          </div>
          <div className="flex flex-wrap gap-2">
            {unproxiedApps.map((app, idx) => (
              <button
                key={app.id}
                type="button"
                disabled={busy}
                onClick={() => handleQuickProvision(app, idx)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/15 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  Créer HTTPS pour {app.name} (:{app.port})
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Create / Edit Proxy Form */}
      <form
        onSubmit={handleSubmit}
        className="p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 space-y-3"
      >
        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          {editingFromPort
            ? `Modifier la route HTTPS :${editingFromPort}`
            : 'Ajouter une nouvelle route HTTPS Tailscale Serve'}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Port HTTPS externe (Tailnet)
            </label>
            <input
              type="number"
              min="1"
              max="65535"
              required
              disabled={editingFromPort === 443}
              placeholder="3500"
              value={httpsPort}
              onChange={(e) => setHttpsPort(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Port local cible (127.0.0.1)
            </label>
            <input
              type="number"
              min="1"
              max="65535"
              required
              placeholder="8055"
              value={targetPort}
              onChange={(e) => setTargetPort(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
          </div>

          <div className="sm:col-span-4 flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold btn-accent shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : editingFromPort ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{editingFromPort ? 'Enregistrer' : 'Créer le proxy'}</span>
            </button>

            {editingFromPort && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Annuler
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Active Routes List */}
      <div className="space-y-2.5">
        {proxies.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-500">
            Aucun proxy HTTPS Tailscale Serve actif sur cet hôte.
          </div>
        ) : (
          proxies.map((proxy) => {
            const linkedApp = proxy.targetPort ? appsByLocalPort.get(Number(proxy.targetPort)) : null;
            const isRoot = proxy.httpsPort === 443;

            return (
              <div
                key={`${proxy.httpsPort}-${proxy.mountPath}`}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10"
              >
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <a
                    href={proxy.endpoint}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold hover:underline tabular-nums"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>
                      {proxy.host}
                      {proxy.httpsPort === 443 ? ' (443)' : `:${proxy.httpsPort}`}
                    </span>
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </a>

                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />

                  <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    127.0.0.1:{proxy.targetPort}
                  </span>

                  {isRoot && (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold badge-accent border">
                      Dashboard principal
                    </span>
                  )}
                  {linkedApp && !isRoot && (
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-white/10">
                      {linkedApp.name}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(proxy)}
                    title="Modifier"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {!isRoot && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemove(proxy.httpsPort)}
                      title="Supprimer ce proxy"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
