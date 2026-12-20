import { useState, useEffect } from 'react';
import {
  X,
  Radar,
  Plus,
  SlidersHorizontal,
  EyeOff,
  Eye,
  RefreshCw,
  AlertCircle,
  Globe,
  Container,
} from 'lucide-react';
import AppIcon from './AppIcon.jsx';

export default function DiscoverModal({
  isOpen,
  discovered,
  loading,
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

  const handleInstantAdd = async (item) => {
    setAddingPort(item.port);
    try {
      await onQuickAdd({
        name: item.name,
        description: item.pageTitle && item.pageTitle !== item.name ? item.pageTitle : `Service ${item.source}`,
        category: item.category || 'Services',
        protocol: 'http',
        port: item.port,
        path: '/',
        icon: item.suggestedIcon || '',
      });
    } finally {
      setAddingPort(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Radar className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Applications actives non enregistrées
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scan en direct des ports ouverts, conteneurs Docker et processus PM2
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Relancer le scan"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-500' : ''}`} />
              Scanner
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-3 flex-1">
          {loading && visibleItems.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <RefreshCw className="w-6 h-6 text-sky-500 animate-spin mx-auto" />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Analyse des ports et services en cours...
              </p>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
                <Radar className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Aucune application non enregistrée détectée
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tous les services web actifs sur ce système figurent déjà sur le dashboard.
              </p>
            </div>
          ) : (
            visibleItems.map((item) => (
              <div
                key={item.port}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                  item.ignored
                    ? 'bg-slate-50/50 dark:bg-slate-800/20 border-slate-200/60 dark:border-white/5 opacity-65'
                    : 'bg-slate-50/90 dark:bg-slate-800/50 border-slate-200/80 dark:border-white/10'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AppIcon icon={item.suggestedIcon} name={item.name} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md text-[11px] font-mono bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 border border-slate-200 dark:border-white/10 tabular-nums">
                        :{item.port}
                      </span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-slate-200/70 dark:bg-slate-700/70 text-slate-700 dark:text-slate-300">
                        <Container className="w-2.5 h-2.5" />
                        {item.source}
                      </span>
                      {item.httpReachable && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          <Globe className="w-2.5 h-2.5" />
                          HTTP
                        </span>
                      )}
                      {item.localOnly && (
                        <span
                          title="Ce service n’écoute que sur 127.0.0.1 (localhost) et ne sera pas accessible directement depuis un autre appareil sans reverse-proxy."
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                        >
                          <AlertCircle className="w-2.5 h-2.5" />
                          127.0.0.1 uniquement
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.processName ? `Processus : ${item.processName}` : 'Port TCP actif'}
                      {item.pageTitle ? ` · Titre : "${item.pageTitle}"` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => onToggleIgnore(item.port, !item.ignored)}
                    title={item.ignored ? 'Ne plus ignorer' : 'Ignorer ce port'}
                    className="p-2 rounded-lg text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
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
                        icon: item.suggestedIcon || '',
                      })
                    }
                    title="Configurer avant d’ajouter"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    Configurer
                  </button>

                  <button
                    type="button"
                    disabled={addingPort === item.port}
                    onClick={() => handleInstantAdd(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {ignoredItems.length > 0 && (
          <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {ignoredItems.length} port{ignoredItems.length > 1 ? 's' : ''} ignoré
              {ignoredItems.length > 1 ? 's' : ''}
            </span>
            <button
              type="button"
              onClick={() => setShowIgnored((v) => !v)}
              className="font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              {showIgnored ? 'Masquer les ports ignorés' : 'Afficher les ports ignorés'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
