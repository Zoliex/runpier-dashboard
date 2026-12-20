import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Plus,
  Radar,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Lock,
  Trash2,
  Network,
  Menu,
  LogOut,
  Cpu,
  Thermometer,
} from 'lucide-react';
import { apiFetch, setUnauthorizedHandler } from './utils/api.js';
import { resolveAppSecurity } from './utils/format.js';
import LoginScreen from './components/LoginScreen.jsx';
import ThemePopover from './components/ThemePopover.jsx';
import Sidebar, { COMPLEX_TABS } from './components/Sidebar.jsx';
import SystemPanels from './components/SystemPanels.jsx';
import AppCard from './components/AppCard.jsx';
import AppModal from './components/AppModal.jsx';
import DiscoverModal from './components/DiscoverModal.jsx';
import NetworkMindMap from './components/NetworkMindMap.jsx';
import DockerTab from './components/DockerTab.jsx';
import Pm2Tab from './components/Pm2Tab.jsx';
import ProxiesTab from './components/ProxiesTab.jsx';
import SystemSecurityTab from './components/SystemSecurityTab.jsx';

export default function App() {
  // Theme & Accent
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('runpier-theme');
    return saved ? saved === 'dark' : true;
  });
  const [accent, setAccent] = useState(() => {
    return localStorage.getItem('runpier-accent') || 'ocean';
  });

  // Auth State
  const [authChecking, setAuthChecking] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState('');

  // Mode & Sidebar Tab State
  const [viewMode, setViewMode] = useState('simple'); // 'simple' | 'complex'
  const [activeTab, setActiveTab] = useState('apps'); // 'apps' | 'network' | 'docker' | 'pm2' | 'proxies' | 'system'
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Core Data State
  const [apps, setApps] = useState([]);
  const [health, setHealth] = useState({});
  const [system, setSystem] = useState(null);
  const [tailscale, setTailscale] = useState(null);
  const [suggestedNextPort, setSuggestedNextPort] = useState(3700);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Tab Badges
  const [dockerRunningCount, setDockerRunningCount] = useState(null);
  const [pm2OnlineCount, setPm2OnlineCount] = useState(null);
  const [pendingUpdatesCount, setPendingUpdatesCount] = useState(0);
  const [hasSecurityUpdates, setHasSecurityUpdates] = useState(false);

  // Modals
  const [discovered, setDiscovered] = useState([]);
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const [discoverModalOpen, setDiscoverModalOpen] = useState(false);
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState(null);
  const [deletingApp, setDeletingApp] = useState(null);

  // Filter & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('Toutes');
  const searchInputRef = useRef(null);

  // Apply Dark Mode & CSS Accent Attribute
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

  useEffect(() => {
    document.documentElement.setAttribute('data-accent', accent);
    localStorage.setItem('runpier-accent', accent);
  }, [accent]);

  // Register global 401 listener
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthenticated(false);
      setUsername('');
    });
  }, []);

  // Check initial authentication session
  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch('/api/auth/status');
        setAuthInitialized(Boolean(res.initialized));
        setAuthenticated(Boolean(res.authenticated));
        setUsername(res.username || '');
      } catch {
        setAuthenticated(false);
      } finally {
        setAuthChecking(false);
      }
    })();
  }, []);

  const fetchOverview = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const data = await apiFetch('/api/overview');
      setApps(Array.isArray(data.apps) ? data.apps : []);
      setHealth(data.health || {});
      setSystem(data.system || null);
      setTailscale(data.tailscale || null);
      if (data.suggestedNextHttpsPort) {
        setSuggestedNextPort(data.suggestedNextHttpsPort);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoadingOverview(false);
      if (isManual) setRefreshing(false);
    }
  }, []);

  const fetchDiscovery = useCallback(async () => {
    setLoadingDiscover(true);
    try {
      const data = await apiFetch('/api/discover');
      setDiscovered(Array.isArray(data.discovered) ? data.discovered : []);
    } catch {
      // ignore
    } finally {
      setLoadingDiscover(false);
    }
  }, []);

  const fetchBackgroundCounts = useCallback(async () => {
    try {
      const [dk, pm, up] = await Promise.all([
        apiFetch('/api/docker/containers').catch(() => null),
        apiFetch('/api/pm2/processes').catch(() => null),
        apiFetch('/api/updates/status').catch(() => null),
      ]);
      if (dk?.available && Array.isArray(dk.containers)) {
        setDockerRunningCount(dk.containers.filter((c) => c.state === 'running').length);
      }
      if (pm?.available && Array.isArray(pm.processes)) {
        setPm2OnlineCount(pm.processes.filter((p) => p.status === 'online').length);
      }
      if (up?.supported && Array.isArray(up.packages)) {
        setPendingUpdatesCount(up.packages.length);
        setHasSecurityUpdates(up.securityCount > 0);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!authenticated) return undefined;
    fetchOverview();
    fetchDiscovery();
    fetchBackgroundCounts();
    const timer = setInterval(() => {
      fetchOverview(false);
    }, 10000);
    return () => clearInterval(timer);
  }, [authenticated, fetchOverview, fetchDiscovery, fetchBackgroundCounts]);

  useEffect(() => {
    const onKey = (e) => {
      if (
        authenticated &&
        viewMode === 'complex' &&
        activeTab === 'apps' &&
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
  }, [authenticated, viewMode, activeTab, appModalOpen, discoverModalOpen]);

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthenticated(false);
    setUsername('');
  };

  const handleSaveApp = async (payload) => {
    const isUpdate = Boolean(payload.id);
    const url = isUpdate ? `/api/apps/${encodeURIComponent(payload.id)}` : '/api/apps';
    const method = isUpdate ? 'PUT' : 'POST';
    await apiFetch(url, { method, body: payload });
    await Promise.all([fetchOverview(), fetchDiscovery()]);
  };

  const handleQuickAddFromMap = async (item) => {
    const existingHttpsPort = item.tailscaleProxy?.httpsPort || null;
    const targetHttpsPort = existingHttpsPort || suggestedNextPort || 3700;
    await handleSaveApp({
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
  };

  const handleConfirmDelete = async () => {
    if (!deletingApp) return;
    try {
      await apiFetch(`/api/apps/${encodeURIComponent(deletingApp.id)}`, { method: 'DELETE' });
      setDeletingApp(null);
      await Promise.all([fetchOverview(), fetchDiscovery()]);
    } catch {
      setDeletingApp(null);
    }
  };

  const handleToggleIgnorePort = async (port, ignored) => {
    try {
      await apiFetch('/api/discover/ignore', {
        method: 'POST',
        body: { port, ignored },
      });
      await fetchDiscovery();
    } catch {
      // ignore
    }
  };

  const handleSaveProxy = async (payload) => {
    await apiFetch('/api/tailscale/proxies', {
      method: 'POST',
      body: payload,
    });
    await Promise.all([fetchOverview(), fetchDiscovery()]);
  };

  const handleDeleteProxy = async (httpsPort) => {
    await apiFetch(`/api/tailscale/proxies/${encodeURIComponent(httpsPort)}`, {
      method: 'DELETE',
    });
    await Promise.all([fetchOverview(), fetchDiscovery()]);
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

  const httpsAppsCount = useMemo(
    () => apps.filter((a) => resolveAppSecurity(a, tailscale).httpsReady).length,
    [apps, tailscale]
  );

  const currentTabMeta =
    COMPLEX_TABS.find((t) => t.id === activeTab) || COMPLEX_TABS[0];

  const sidebarBadges = {
    apps: apps.length || null,
    docker: dockerRunningCount,
    pm2: pm2OnlineCount,
    proxies: tailscale?.serve?.length || null,
    system: pendingUpdatesCount > 0 ? pendingUpdatesCount : null,
    systemAlert: pendingUpdatesCount > 0 || hasSecurityUpdates,
  };

  return (
    <div className="ambient-bg text-slate-900 dark:text-slate-100">
      <div className="noise-overlay" />

      <div className="relative z-10">
        {authChecking ? (
          <div className="min-h-screen flex items-center justify-center text-xs text-slate-500">
            Vérification de la session sécurisée...
          </div>
        ) : !authenticated ? (
          <>
            <div className="fixed top-4 right-4 z-30">
              <ThemePopover
                dark={dark}
                setDark={setDark}
                accent={accent}
                setAccent={setAccent}
                compact
              />
            </div>
            <LoginScreen
              initialized={authInitialized}
              onAuthenticated={(user) => {
                setAuthInitialized(true);
                setUsername(user);
                setAuthenticated(true);
              }}
            />
          </>
        ) : viewMode === 'simple' ? (
          /* =========================================================
             SIMPLE MODE: CENTERED APPS ON NOISY GRADIENT
             ========================================================= */
          <>
            <div className="fixed top-4 right-4 z-30 flex items-center gap-1.5 p-1.5 rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-lg">
              <ThemePopover
                dark={dark}
                setDark={setDark}
                accent={accent}
                setAccent={setAccent}
                compact
              />

              <button
                type="button"
                onClick={() => {
                  setActiveTab('network');
                  setViewMode('complex');
                }}
                title="Carte mentale du réseau"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Network className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span className="hidden sm:inline">Carte</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('complex')}
                title="Ouvrir le mode complet (Sidebar, Docker, PM2, Proxies, Mises à jour)"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold btn-accent shadow-2xs transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Complet</span>
                {(pendingUpdatesCount > 0 || unignoredCount > 0) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                )}
              </button>

              <button
                type="button"
                onClick={handleLogout}
                title="Se déconnecter"
                className="p-1.5 rounded-xl text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>

            <main className="min-h-screen max-w-5xl mx-auto px-5 pt-20 pb-12 flex flex-col items-center justify-center">
              {loadingOverview && apps.length === 0 ? (
                <div className="text-xs text-slate-500">Chargement des applications...</div>
              ) : apps.length === 0 ? (
                <div className="text-center space-y-3">
                  <p className="text-sm text-slate-500">Aucune application enregistrée.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('complex');
                      setActiveTab('apps');
                      setAppModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold btn-accent cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ajouter une application</span>
                  </button>
                </div>
              ) : (
                <section className="w-full grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {apps.map((app) => (
                    <AppCard
                      key={app.id}
                      app={app}
                      status={health[app.id]}
                      tailscale={tailscale}
                      variant="simple"
                      onRequestProxy={() => {
                        setViewMode('complex');
                        setActiveTab('proxies');
                      }}
                    />
                  ))}
                </section>
              )}
            </main>
          </>
        ) : (
          /* =========================================================
             COMPLEX MODE: SIDEBAR + SLEEK TOP BANNER + SEPARATED TABS
             ========================================================= */
          <div className="max-w-[1440px] mx-auto p-3 sm:p-4 flex gap-4 min-h-screen">
            <Sidebar
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              mobileOpen={mobileNavOpen}
              setMobileOpen={setMobileNavOpen}
              hostname={tailscale?.self?.dnsName || system?.hostname || 'rpi4'}
              username={username}
              badges={sidebarBadges}
              onSwitchSimple={() => setViewMode('simple')}
              onLogout={handleLogout}
            />

            <div className="flex-1 min-w-0 flex flex-col gap-4 pb-8">
              {/* Sleek Top Banner (Bandeau épuré) */}
              <header className="relative z-30 px-4 py-3 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(true)}
                    className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <Menu className="w-4 h-4" />
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
                        {currentTabMeta.label}
                      </h1>
                      <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-mono font-semibold badge-accent border tabular-nums">
                        <Lock className="w-3 h-3" />
                        {httpsAppsCount}/{apps.length} HTTPS
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                      {currentTabMeta.subtitle}
                    </p>
                  </div>
                </div>

                {/* Right Banner Controls: Quick System Pill + Contextual Buttons + Theme Popover */}
                <div className="flex items-center flex-wrap gap-2">
                  {system && (
                    <div className="hidden xl:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/8 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Cpu className="w-3.5 h-3.5 text-slate-400" />
                        {(system.cpu?.percent ?? 0).toFixed(0)}%
                      </span>
                      {system.cpu?.tempC !== null && system.cpu?.tempC !== undefined && (
                        <span className="inline-flex items-center gap-1">
                          <Thermometer className="w-3.5 h-3.5 text-slate-400" />
                          {system.cpu.tempC.toFixed(1)}°C
                        </span>
                      )}
                    </div>
                  )}

                  {activeTab === 'apps' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setDiscoverModalOpen(true);
                          fetchDiscovery();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
                      >
                        <Radar className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        <span>Détecter</span>
                        {unignoredCount > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold btn-accent tabular-nums">
                            {unignoredCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingApp(null);
                          setAppModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold btn-accent shadow-2xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Ajouter</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      fetchOverview(true);
                      fetchDiscovery();
                      fetchBackgroundCounts();
                    }}
                    title="Actualiser les données"
                    className="p-1.5 rounded-xl bg-white/80 hover:bg-white dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                  </button>

                  <ThemePopover
                    dark={dark}
                    setDark={setDark}
                    accent={accent}
                    setAccent={setAccent}
                  />
                </div>
              </header>

              {/* Active Tab Content */}
              {activeTab === 'apps' && (
                <div className="space-y-4">
                  <SystemPanels
                    system={system}
                    tailscale={tailscale}
                    onOpenProxiesTab={() => setActiveTab('proxies')}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {categories.map((cat) => {
                        const active = activeCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setActiveCategory(cat)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                              active
                                ? 'btn-accent border-transparent shadow-2xs'
                                : 'bg-white/75 dark:bg-slate-900/75 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10 hover:bg-white dark:hover:bg-slate-800'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        placeholder="Filtrer les applis... (/)"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />
                    </div>
                  </div>

                  <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                    {filteredApps.map((app) => (
                      <AppCard
                        key={app.id}
                        app={app}
                        status={health[app.id]}
                        tailscale={tailscale}
                        variant="full"
                        onEdit={(target) => {
                          setEditingApp(target);
                          setAppModalOpen(true);
                        }}
                        onDelete={(target) => setDeletingApp(target)}
                        onRequestProxy={() => setActiveTab('proxies')}
                      />
                    ))}
                  </section>
                </div>
              )}

              {activeTab === 'network' && (
                <NetworkMindMap
                  system={system}
                  tailscale={tailscale}
                  apps={apps}
                  health={health}
                  discovered={discovered}
                  onOpenProxiesTab={() => setActiveTab('proxies')}
                  onQuickAddDiscovered={handleQuickAddFromMap}
                  onEditApp={(target) => {
                    setEditingApp(target);
                    setAppModalOpen(true);
                  }}
                />
              )}

              {activeTab === 'docker' && (
                <DockerTab onCountChange={(cnt) => setDockerRunningCount(cnt)} />
              )}

              {activeTab === 'pm2' && (
                <Pm2Tab onCountChange={(cnt) => setPm2OnlineCount(cnt)} />
              )}

              {activeTab === 'proxies' && (
                <ProxiesTab
                  tailscale={tailscale}
                  apps={apps}
                  suggestedNextPort={suggestedNextPort}
                  onSaveProxy={handleSaveProxy}
                  onDeleteProxy={handleDeleteProxy}
                />
              )}

              {activeTab === 'system' && (
                <SystemSecurityTab
                  currentUsername={username}
                  onUsernameChanged={(next) => setUsername(next)}
                  onUpdatesCountChange={(cnt, hasSec) => {
                    setPendingUpdatesCount(cnt);
                    setHasSecurityUpdates(hasSec);
                  }}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <AppModal
        isOpen={appModalOpen}
        initialApp={editingApp}
        tailscale={tailscale}
        suggestedNextPort={suggestedNextPort}
        onClose={() => {
          setAppModalOpen(false);
          setEditingApp(null);
        }}
        onSave={handleSaveApp}
      />

      <DiscoverModal
        isOpen={discoverModalOpen}
        discovered={discovered}
        loading={loadingDiscover}
        suggestedNextPort={suggestedNextPort}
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

      {/* Delete Confirmation */}
      {deletingApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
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
                  Le raccourci sera retiré du dashboard sans arrêter le service ni son proxy Tailscale.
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
