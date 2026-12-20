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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl badge-accent border flex items-center justify-center">
              <Radar className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Services actifs non enregistrés
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ports ouverts, Docker & PM2 — ajout direct avec création de proxy HTTPS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Scanner</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
          {loading && visibleItems.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Analyse des ports et services en cours...
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Aucune application non enregistrée détectée.
            </div>
          ) : (
            visibleItems.map((item) => (
              <div
                key={item.port}
                className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border ${
                  item.ignored
                    ? 'bg-slate-50/50 dark:bg-slate-950/30 border-slate-200/50 dark:border-white/5 opacity-60'
                    : 'bg-slate-50/90 dark:bg-slate-950/60 border-slate-200/80 dark:border-white/10'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <AppIcon icon={item.suggestedIcon} name={item.name} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md text-[11px] font-mono bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 tabular-nums">
                        :{item.port}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {item.source}
                      </span>
                      {item.tailscaleProxy && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold badge-accent border">
                          <Lock className="w-2.5 h-2.5" />
                          HTTPS :{item.tailscaleProxy.httpsPort}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.processName || 'Service TCP'}
                      {item.localOnly ? ' · Écoute sur 127.0.0.1' : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleIgnore(item.port, !item.ignored)}
                    title={item.ignored ? 'Réafficher' : 'Ignorer'}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {item.ignored ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>Configurer</span>
                  </button>

                  <button
                    type="button"
                    disabled={addingPort === item.port}
                    onClick={() => handleInstantAddHttps(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold btn-accent shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{item.tailscaleProxy ? 'Ajouter' : 'Ajouter + HTTPS'}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {ignoredItems.length > 0 && (
          <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              {ignoredItems.length} port{ignoredItems.length > 1 ? 's' : ''} ignoré
              {ignoredItems.length > 1 ? 's' : ''}
            </span>
            <button
              type="button"
              onClick={() => setShowIgnored((v) => !v)}
              className="font-medium hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {showIgnored ? 'Masquer les ignorés' : 'Afficher les ignorés'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
