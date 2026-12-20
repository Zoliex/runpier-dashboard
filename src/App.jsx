import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Plus,
  Radar,
  RefreshCw,
  Search,
  Sun,
  Moon,
  Settings2,
  LayoutGrid,
  Trash2,
} from 'lucide-react';
import SystemPanels from './components/SystemPanels.jsx';
import AppCard from './components/AppCard.jsx';
import AppModal from './components/AppModal.jsx';
import DiscoverModal from './components/DiscoverModal.jsx';

export default function App() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('runpier-theme');
    return saved ? saved === 'dark' : true;
  });

  const [apps, setApps] = useState([]);
  const [health, setHealth] = useState({});
  const [system, setSystem] = useState(null);
  const [tailscale, setTailscale] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Discovery state
  const [discovered, setDiscovered] = useState([]);
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const [discoverModalOpen, setDiscoverModalOpen] = useState(false);

  // App CRUD modals
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState(null);
  const [deletingApp, setDeletingApp] = useState(null);
  const [editMode, setEditMode] = useState(false);

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('Toutes');
  const searchInputRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      localStorage.setItem('runpier-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('runpier-theme', 'light');
    }
  }, [dark]);

  // Press '/' to focus search
  useEffect(() => {
    const onKey = (e) => {
      if (
        e.key === '/' &&
        !appModalOpen &&
        !discoverModalOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [appModalOpen, discoverModalOpen]);

  const fetchOverview = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await fetch('/api/overview');
      if (!res.ok) throw new Error('Erreur réseau');
      const data = await res.json();
      setApps(Array.isArray(data.apps) ? data.apps : []);
      setHealth(data.health || {});
      setSystem(data.system || null);
      setTailscale(data.tailscale || null);
    } catch {
      // keep previous state on transient network glitch
    } finally {
      setLoadingOverview(false);
      if (isManual) setRefreshing(false);
    }
  }, []);

  const fetchDiscovery = useCallback(async () => {
    setLoadingDiscover(true);
    try {
      const res = await fetch('/api/discover');
      if (!res.ok) return;
      const data = await res.json();
      setDiscovered(Array.isArray(data.discovered) ? data.discovered : []);
    } catch {
      // ignore
    } finally {
      setLoadingDiscover(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
    fetchDiscovery();
    const interval = setInterval(() => {
      fetchOverview(false);
    }, 10000);
    return () => clearInterval(interval);
  }, [fetchOverview, fetchDiscovery]);

  const handleSaveApp = async (payload) => {
    const isUpdate = Boolean(payload.id);
    const url = isUpdate ? `/api/apps/${encodeURIComponent(payload.id)}` : '/api/apps';
    const method = isUpdate ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Échec de sauvegarde');
    }

    await Promise.all([fetchOverview(), fetchDiscovery()]);
  };

  const handleConfirmDelete = async () => {
    if (!deletingApp) return;
    try {
      await fetch(`/api/apps/${encodeURIComponent(deletingApp.id)}`, { method: 'DELETE' });
      setDeletingApp(null);
      await Promise.all([fetchOverview(), fetchDiscovery()]);
    } catch {
      setDeletingApp(null);
    }
  };

  const handleToggleIgnorePort = async (port, ignored) => {
    try {
      await fetch('/api/discover/ignore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ port, ignored }),
      });
      await fetchDiscovery();
    } catch {
      // ignore
    }
  };

  const categories = useMemo(() => {
    const unique = Array.from(new Set(apps.map((a) => a.category || 'Services').filter(Boolean)));
    return ['Toutes', ...unique];
  }, [apps]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      const catMatch =
        activeCategory === 'Toutes' || (app.category || 'Services') === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        (app.description || '').toLowerCase().includes(q) ||
        (app.category || '').toLowerCase().includes(q) ||
        String(app.port || '').includes(q)
      );
    });
  }, [apps, activeCategory, searchQuery]);

  const unignoredCount = useMemo(
    () => discovered.filter((d) => !d.ignored).length,
    [discovered]
  );

  const onlineAppsCount = useMemo(
    () => apps.filter((a) => health[a.id]?.online).length,
    [apps, health]
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-[#0b0f17]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <img src="/favicon.svg" alt="Runpier" className="w-9 h-9 rounded-xl shadow-xs shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  Runpier
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-white/10 tabular-nums">
                  {onlineAppsCount}/{apps.length} en ligne
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                Portail local & Tailscale · {system?.hostname || 'rpi4'}
              </p>
            </div>
          </div>

          {/* Search & Actions */}
          <div className="flex items-center gap-2">
            <div className="relative hidden md:block w-56 lg:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Filtrer les applis... (/)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              />
            </div>

            {/* Discover Running Apps Button */}
            <button
              type="button"
              onClick={() => {
                setDiscoverModalOpen(true);
                fetchDiscovery();
              }}
              className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
            >
              <Radar className={`w-3.5 h-3.5 ${unignoredCount > 0 ? 'text-amber-500' : 'text-sky-500'}`} />
              <span className="hidden sm:inline">Détecter</span>
              {unignoredCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950 tabular-nums">
                  {unignoredCount}
                </span>
              )}
            </button>

            {/* Add App Button */}
            <button
              type="button"
              onClick={() => {
                setEditingApp(null);
                setAppModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>

            {/* Edit Mode Toggle */}
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              title="Activer/désactiver le mode édition"
              className={`p-2 rounded-xl border text-xs transition-colors cursor-pointer ${
                editMode
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40'
                  : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10'
              }`}
            >
              <Settings2 className="w-4 h-4" />
            </button>

            {/* Manual Refresh */}
            <button
              type="button"
              onClick={() => {
                fetchOverview(true);
                fetchDiscovery();
              }}
              title="Rafraîchir l’état"
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-sky-500' : ''}`} />
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              title={dark ? 'Passer en thème clair' : 'Passer en thème sombre'}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Hardware + Tailscale Panels */}
        <SystemPanels system={system} tailscale={tailscale} />

        {/* Mobile Search Bar */}
        <div className="md:hidden relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Rechercher une application..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10"
          />
        </div>

        {/* Category Filter & Edit Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categories.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-2xs'
                      : 'bg-white dark:bg-slate-900/70 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-white/10'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {editMode && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl text-xs font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25">
              <span>Mode édition actif — cliquez sur une carte pour la modifier</span>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="underline font-semibold cursor-pointer"
              >
                Terminer
              </button>
            </div>
          )}
        </div>

        {/* Applications Grid */}
        {loadingOverview && apps.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-32 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/5 animate-pulse"
              />
            ))}
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 p-12 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/10 text-sky-500 flex items-center justify-center mx-auto">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {apps.length === 0 ? 'Aucune application configurée' : 'Aucun résultat pour ce filtre'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {apps.length === 0
                  ? 'Ajoutez votre première application ou lancez la détection automatique des ports actifs.'
                  : 'Essayez un autre mot-clé ou changez de catégorie.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingApp(null);
                  setAppModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-600 text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Ajouter une appli
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscoverModalOpen(true);
                  fetchDiscovery();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Radar className="w-3.5 h-3.5 text-amber-500" />
                Détecter les services
              </button>
            </div>
          </div>
        ) : (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredApps.map((app) => (
              <AppCard
                key={app.id}
                app={app}
                status={health[app.id]}
                tailscaleDns={tailscale?.self?.dnsName || ''}
                tailscaleIp={tailscale?.self?.ipv4 || ''}
                editMode={editMode}
                onEdit={(target) => {
                  setEditingApp(target);
                  setAppModalOpen(true);
                }}
                onDelete={(target) => setDeletingApp(target)}
              />
            ))}
          </section>
        )}
      </main>

      {/* Add / Edit Modal */}
      <AppModal
        isOpen={appModalOpen}
        initialApp={editingApp}
        onClose={() => {
          setAppModalOpen(false);
          setEditingApp(null);
        }}
        onSave={handleSaveApp}
      />

      {/* Discovery Modal */}
      <DiscoverModal
        isOpen={discoverModalOpen}
        discovered={discovered}
        loading={loadingDiscover}
        onRefresh={fetchDiscovery}
        onQuickAdd={handleSaveApp}
        onCustomizeAdd={(prefilled) => {
          setDiscoverModalOpen(false);
          setEditingApp(prefilled);
          setAppModalOpen(true);
        }}
        onToggleIgnore={handleToggleIgnorePort}
        onClose={() => setDiscoverModalOpen(false)}
      />

      {/* Delete Confirmation Modal */}
      {deletingApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
          onClick={() => setDeletingApp(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Supprimer {deletingApp.name} ?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Cette action retire uniquement le raccourci du dashboard (le service continuera de tourner sur le RPi).
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingApp(null)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-500 hover:bg-rose-600 text-white cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
