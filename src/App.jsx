import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ui } from 'beercss';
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
  LogIn,
  Cpu,
  Thermometer,
  User,
  CheckCircle2,
  ArrowUpCircle,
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
import UsersTab from './components/UsersTab.jsx';
import SystemSecurityTab from './components/SystemSecurityTab.jsx';

export default function App() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('runpier-theme');
    return saved ? saved === 'dark' : true;
  });
  const [seedColor, setSeedColor] = useState(() => {
    return localStorage.getItem('runpier-m3-seed') || '#38bdf8';
  });

  // Auth & Guest State
  const [authChecking, setAuthChecking] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(true);
  const [allowGuestSimple, setAllowGuestSimple] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [guestSession, setGuestSession] = useState(false);
  const [userId, setUserId] = useState(null);
  const [username, setUsername] = useState('');
  const [userRole, setUserRole] = useState(null); // 'admin' | 'viewer' | null

  // View Mode & Sidebar Tab
  const [viewMode, setViewMode] = useState('simple'); // 'simple' | 'complex'
  const [activeTab, setActiveTab] = useState('apps');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Dashboard Data
  const [apps, setApps] = useState([]);
  const [health, setHealth] = useState({});
  const [system, setSystem] = useState(null);
  const [tailscale, setTailscale] = useState(null);
  const [suggestedNextPort, setSuggestedNextPort] = useState(3700);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Sidebar & At-a-Glance Version Badges
  const [dockerRunningCount, setDockerRunningCount] = useState(null);
  const [dockerUpdatesCount, setDockerUpdatesCount] = useState(0);
  const [pm2OnlineCount, setPm2OnlineCount] = useState(null);
  const [pm2UpdatesCount, setPm2UpdatesCount] = useState(0);
  const [usersCount, setUsersCount] = useState(null);
  const [pendingUpdatesCount, setPendingUpdatesCount] = useState(0);
  const [hasSecurityUpdates, setHasSecurityUpdates] = useState(false);
  const [selfGitUpdateAvailable, setSelfGitUpdateAvailable] = useState(false);
  const [selfGitBehind, setSelfGitBehind] = useState(0);
  const [versionsCheckedOnce, setVersionsCheckedOnce] = useState(false);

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

  const isAdmin = authenticated && userRole === 'admin';

  // Apply BeerCSS Mode & Dynamic Seed Theme
  useEffect(() => {
    const mode = dark ? 'dark' : 'light';
    document.body.classList.remove('dark', 'light');
    document.body.classList.add(mode);
    localStorage.setItem('runpier-theme', mode);
    try {
      ui('mode', mode);
    } catch {
      // ignore
    }
  }, [dark]);

  useEffect(() => {
    localStorage.setItem('runpier-m3-seed', seedColor);
    try {
      ui('theme', seedColor);
    } catch {
      // ignore
    }
  }, [seedColor, dark]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthenticated(false);
      setGuestSession(false);
      setUserId(null);
      setUsername('');
      setUserRole(null);
      setViewMode('simple');
    });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch('/api/auth/status');
        setAuthInitialized(Boolean(res.initialized));
        setAllowGuestSimple(Boolean(res.allowGuestSimple));
        setAuthenticated(Boolean(res.authenticated));
        setUserId(res.userId || null);
        setUsername(res.username || '');
        setUserRole(res.role || null);
      } catch {
        setAuthenticated(false);
      } finally {
        setAuthChecking(false);
      }
    })();
  }, []);

  // Load sanitized Simple View data for Guest / Viewer, or full Overview for Admin
  const fetchDashboardData = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      try {
        if (isAdmin) {
          const data = await apiFetch('/api/overview');
          setApps(Array.isArray(data.apps) ? data.apps : []);
          setHealth(data.health || {});
          setSystem(data.system || null);
          setTailscale(data.tailscale || null);
          if (data.suggestedNextHttpsPort) {
            setSuggestedNextPort(data.suggestedNextHttpsPort);
          }
        } else if (authenticated || guestSession) {
          const data = await apiFetch('/api/public/simple');
          setApps(Array.isArray(data.apps) ? data.apps : []);
          setHealth(data.health || {});
          setTailscale(data.tailscale || null);
          setSystem(null);
        }
      } catch {
        // ignore transient error
      } finally {
        setLoadingOverview(false);
        if (isManual) setRefreshing(false);
      }
    },
    [isAdmin, authenticated, guestSession]
  );

  const fetchDiscovery = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingDiscover(true);
    try {
      const data = await apiFetch('/api/discover');
      setDiscovered(Array.isArray(data.discovered) ? data.discovered : []);
    } catch {
      // ignore
    } finally {
      setLoadingDiscover(false);
    }
  }, [isAdmin]);

  const fetchAdminCounts = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [dk, pm, us, up, sg] = await Promise.all([
        apiFetch('/api/docker/containers').catch(() => null),
        apiFetch('/api/pm2/processes').catch(() => null),
        apiFetch('/api/users').catch(() => null),
        apiFetch('/api/updates/status').catch(() => null),
        apiFetch('/api/git/self').catch(() => null),
      ]);
      if (dk?.available && Array.isArray(dk.containers)) {
        setDockerRunningCount(dk.containers.filter((c) => c.state === 'running').length);
        setDockerUpdatesCount(dk.updatesCount || 0);
        if (dk.checkingUpdates) {
          setTimeout(async () => {
            const dkFollow = await apiFetch('/api/docker/containers').catch(() => null);
            if (dkFollow?.available) {
              setDockerUpdatesCount(dkFollow.updatesCount || 0);
            }
          }, 3800);
        }
      }
      if (pm?.available && Array.isArray(pm.processes)) {
        setPm2OnlineCount(pm.processes.filter((p) => p.status === 'online').length);
        setPm2UpdatesCount(pm.updatesCount || 0);
      }
      if (Array.isArray(us?.users)) {
        setUsersCount(us.users.length);
      }
      if (up?.supported && Array.isArray(up.packages)) {
        setPendingUpdatesCount(up.packages.length);
        setHasSecurityUpdates(up.securityCount > 0);
      }
      if (sg?.repo) {
        setSelfGitUpdateAvailable(Boolean(sg.repo.updateAvailable));
        setSelfGitBehind(sg.repo.behind || 0);
      }
      setVersionsCheckedOnce(true);
    } catch {
      // ignore
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authenticated && !guestSession) return undefined;
    fetchDashboardData();
    if (isAdmin) {
      fetchDiscovery();
      fetchAdminCounts();
    }
    const timer = setInterval(() => {
      fetchDashboardData(false);
    }, 10000);
    return () => clearInterval(timer);
  }, [authenticated, guestSession, isAdmin, fetchDashboardData, fetchDiscovery, fetchAdminCounts]);

  useEffect(() => {
    const onKey = (e) => {
      if (
        isAdmin &&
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
  }, [isAdmin, viewMode, activeTab, appModalOpen, discoverModalOpen]);

  const handleLogout = async () => {
    if (authenticated) {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // ignore
      }
    }
    setAuthenticated(false);
    setGuestSession(false);
    setUserId(null);
    setUsername('');
    setUserRole(null);
    setViewMode('simple');
  };

  const handleSaveApp = async (payload) => {
    const isUpdate = Boolean(payload.id);
    const url = isUpdate ? `/api/apps/${encodeURIComponent(payload.id)}` : '/api/apps';
    const method = isUpdate ? 'PUT' : 'POST';
    await apiFetch(url, { method, body: payload });
    await Promise.all([fetchDashboardData(), fetchDiscovery()]);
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
      await Promise.all([fetchDashboardData(), fetchDiscovery()]);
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
    await Promise.all([fetchDashboardData(), fetchDiscovery()]);
  };

  const handleDeleteProxy = async (httpsPort) => {
    await apiFetch(`/api/tailscale/proxies/${encodeURIComponent(httpsPort)}`, {
      method: 'DELETE',
    });
    await Promise.all([fetchDashboardData(), fetchDiscovery()]);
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

  const systemAlertsTotal = (selfGitUpdateAvailable ? 1 : 0) + (pendingUpdatesCount > 0 ? 1 : 0);
  const totalUpdatesAvailable =
    dockerUpdatesCount + pm2UpdatesCount + (selfGitUpdateAvailable ? 1 : 0) + (pendingUpdatesCount > 0 ? 1 : 0);

  const versionSummaryParts = [];
  if (dockerUpdatesCount > 0) versionSummaryParts.push(`Docker ${dockerUpdatesCount}`);
  if (pm2UpdatesCount > 0) versionSummaryParts.push(`Git PM2 ${pm2UpdatesCount}`);
  if (selfGitUpdateAvailable) versionSummaryParts.push(`Runpier +${selfGitBehind || 1}`);
  if (pendingUpdatesCount > 0) versionSummaryParts.push(`APT ${pendingUpdatesCount}`);

  const jumpToFirstUpdateTab = () => {
    if (dockerUpdatesCount > 0) setActiveTab('docker');
    else if (pm2UpdatesCount > 0) setActiveTab('pm2');
    else setActiveTab('system');
  };

  const sidebarBadges = {
    apps: apps.length || null,
    docker: dockerRunningCount,
    pm2: pm2OnlineCount,
    proxies: tailscale?.serve?.length || null,
    users: usersCount,
    system: null,
  };

  const sidebarAlerts = {
    docker: dockerUpdatesCount,
    pm2: pm2UpdatesCount,
    system: systemAlertsTotal > 0 ? pendingUpdatesCount + (selfGitUpdateAvailable ? 1 : 0) : 0,
  };

  return (
    <div className="m3-ambient-shell">
      <div className="m3-noise-layer" />

      <div className="m3-content-layer">
        {authChecking ? (
          <div
            style={{
              minHeight: '100vh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.88rem',
              opacity: 0.72,
            }}
          >
            Vérification de la session...
          </div>
        ) : !authenticated && !guestSession ? (
          <>
            <div style={{ position: 'fixed', top: '1.1rem', right: '1.25rem', zIndex: 45 }}>
              <ThemePopover
                dark={dark}
                setDark={setDark}
                seedColor={seedColor}
                setSeedColor={setSeedColor}
                compact
              />
            </div>

            <LoginScreen
              initialized={authInitialized}
              allowGuestSimple={allowGuestSimple}
              onAuthenticated={(info) => {
                setAuthInitialized(true);
                if (info.allowGuestSimple !== undefined) {
                  setAllowGuestSimple(Boolean(info.allowGuestSimple));
                }
                setUserId(info.userId || null);
                setUsername(info.username || '');
                setUserRole(info.role || 'viewer');
                setGuestSession(false);
                setAuthenticated(true);
              }}
              onEnterAsGuest={() => {
                setLoadingOverview(true);
                setGuestSession(true);
                setViewMode('simple');
              }}
            />
          </>
        ) : viewMode === 'simple' || !isAdmin ? (
          /* =========================================================
             SIMPLE VIEW (GUESTS, VIEWERS & DEFAULT FOR ADMINS)
             ========================================================= */
          <>
            <div className="simple-floating-controls">
              <ThemePopover
                dark={dark}
                setDark={setDark}
                seedColor={seedColor}
                setSeedColor={setSeedColor}
                compact
              />

              {isAdmin ? (
                <>
                  {versionsCheckedOnce && totalUpdatesAvailable > 0 && (
                    <button
                      type="button"
                      className="small round"
                      onClick={() => {
                        jumpToFirstUpdateTab();
                        setViewMode('complex');
                      }}
                      title={`Mises à jour disponibles : ${versionSummaryParts.join(' · ')}`}
                      style={{
                        margin: 0,
                        height: '2.05rem',
                        padding: '0 0.75rem',
                        background: '#f59e0b',
                        color: '#111827',
                        fontWeight: 700,
                      }}
                    >
                      <ArrowUpCircle size={14} />
                      <span>{versionSummaryParts.join(' · ')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="small round transparent"
                    onClick={() => {
                      setActiveTab('network');
                      setViewMode('complex');
                    }}
                    title="Visualiser la carte mentale du réseau"
                    style={{ margin: 0, height: '2.05rem', padding: '0 0.75rem' }}
                  >
                    <Network size={15} />
                    <span>Carte</span>
                  </button>

                  <button
                    type="button"
                    className="small round tonal"
                    onClick={() => setViewMode('complex')}
                    title="Ouvrir l’interface complète"
                    style={{ margin: 0, height: '2.05rem', padding: '0 0.85rem' }}
                  >
                    <SlidersHorizontal size={14} />
                    <span>Complet</span>
                    {(unignoredCount > 0 || totalUpdatesAvailable > 0 || hasSecurityUpdates) && (
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 99,
                          background: totalUpdatesAvailable > 0 ? '#f59e0b' : 'var(--primary)',
                        }}
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    className="circle small transparent"
                    title="Se déconnecter"
                    onClick={handleLogout}
                    style={{ margin: 0 }}
                  >
                    <LogOut size={15} />
                  </button>
                </>
              ) : authenticated ? (
                /* Logged-in Viewer Role */
                <>
                  <span className="chip small round" style={{ margin: 0, height: '1.9rem' }}>
                    <User size={13} />
                    <span>{username}</span>
                  </span>
                  <button
                    type="button"
                    className="circle small transparent"
                    title="Se déconnecter"
                    onClick={handleLogout}
                    style={{ margin: 0 }}
                  >
                    <LogOut size={15} />
                  </button>
                </>
              ) : (
                /* Unauthenticated Guest Session */
                <>
                  <span className="chip small round" style={{ margin: 0, height: '1.9rem' }}>
                    Invité
                  </span>
                  <button
                    type="button"
                    className="small round tonal"
                    onClick={() => setGuestSession(false)}
                    style={{ margin: 0, height: '2.05rem', padding: '0 0.85rem' }}
                  >
                    <LogIn size={14} />
                    <span>Connexion</span>
                  </button>
                </>
              )}
            </div>

            <div className="simple-launchpad">
              {loadingOverview && apps.length === 0 ? (
                <div style={{ opacity: 0.7, fontSize: '0.9rem' }}>Chargement...</div>
              ) : apps.length === 0 ? (
                <div style={{ textAlign: 'center' }}>
                  <p style={{ opacity: 0.8, marginBottom: '1rem' }}>
                    Aucune application enregistrée.
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      className="fill round"
                      onClick={() => {
                        setViewMode('complex');
                        setActiveTab('apps');
                        setAppModalOpen(true);
                      }}
                    >
                      <Plus size={16} />
                      <span>Ajouter une application</span>
                    </button>
                  )}
                </div>
              ) : (
                <section className="simple-apps-grid">
                  {apps.map((app) => (
                    <AppCard
                      key={app.id}
                      app={app}
                      status={health[app.id]}
                      tailscale={tailscale}
                      variant="simple"
                      canManage={isAdmin}
                      onRequestProxy={() => {
                        if (isAdmin) {
                          setViewMode('complex');
                          setActiveTab('proxies');
                        }
                      }}
                    />
                  ))}
                </section>
              )}
            </div>
          </>
        ) : (
          /* =========================================================
             COMPLEX MODE (ADMIN ONLY): BEERCSS SIDEBAR + TOP BANNER
             ========================================================= */
          <div className="m3-complex-shell">
            <Sidebar
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              mobileOpen={mobileNavOpen}
              setMobileOpen={setMobileNavOpen}
              hostname={tailscale?.self?.dnsName || system?.hostname || 'rpi4'}
              username={username}
              badges={sidebarBadges}
              alerts={sidebarAlerts}
              onSwitchSimple={() => setViewMode('simple')}
              onLogout={handleLogout}
            />

            <div className="m3-main-column">
              {/* Sleek BeerCSS Top Banner */}
              <header className="m3-glass-card m3-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                  <button
                    type="button"
                    className="circle small tonal m3-mobile-only"
                    onClick={() => setMobileNavOpen(true)}
                    style={{ margin: 0 }}
                  >
                    <Menu size={16} />
                  </button>

                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.08rem', letterSpacing: '-0.01em' }}>
                        {currentTabMeta.label}
                      </strong>
                      <span className="chip small round" style={{ margin: 0, height: '1.5rem' }}>
                        <Lock size={12} />
                        <span className="tabular-nums">
                          {httpsAppsCount}/{apps.length} HTTPS
                        </span>
                      </span>
                    </div>
                    <div style={{ fontSize: '0.76rem', opacity: 0.72, marginTop: 1 }}>
                      {currentTabMeta.subtitle}
                    </div>
                  </div>
                </div>

                {/* Right Banner Controls */}
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {/* At-a-Glance Global Git / Docker / APT Version Pill */}
                  {versionsCheckedOnce && (
                    totalUpdatesAvailable > 0 ? (
                      <button
                        type="button"
                        className="chip small round"
                        onClick={jumpToFirstUpdateTab}
                        title="Cliquez pour ouvrir l’onglet ayant une nouvelle version disponible"
                        style={{
                          margin: 0,
                          height: '2.05rem',
                          fontWeight: 700,
                          background: '#f59e0b',
                          color: '#111827',
                          border: 'none',
                        }}
                      >
                        <ArrowUpCircle size={14} />
                        <span>Màj : {versionSummaryParts.join(' · ')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="chip small round"
                        onClick={() => setActiveTab('system')}
                        title="Dépôts Git, images Docker et paquets système vérifiés"
                        style={{
                          margin: 0,
                          height: '2.05rem',
                          fontWeight: 600,
                          background: 'color-mix(in srgb, #22c55e 16%, transparent)',
                          color: '#22c55e',
                          border: '1px solid color-mix(in srgb, #22c55e 36%, transparent)',
                        }}
                      >
                        <CheckCircle2 size={13} />
                        <span>Git & Docker à jour</span>
                      </button>
                    )
                  )}

                  {system && (
                    <span className="chip small round tabular-nums" style={{ margin: 0, height: '2.05rem' }}>
                      <Cpu size={13} />
                      <span>{(system.cpu?.percent ?? 0).toFixed(0)}%</span>
                      {system.cpu?.tempC !== null && system.cpu?.tempC !== undefined && (
                        <>
                          <span style={{ opacity: 0.4 }}>·</span>
                          <Thermometer size={13} />
                          <span>{system.cpu.tempC.toFixed(1)}°C</span>
                        </>
                      )}
                    </span>
                  )}

                  {activeTab === 'apps' && (
                    <>
                      <button
                        type="button"
                        className="small round tonal"
                        onClick={() => {
                          setDiscoverModalOpen(true);
                          fetchDiscovery();
                        }}
                        style={{ margin: 0 }}
                      >
                        <Radar size={14} />
                        <span>Détecter</span>
                        {unignoredCount > 0 && (
                          <span
                            className="tabular-nums"
                            style={{
                              padding: '0 6px',
                              borderRadius: 99,
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              background: 'var(--primary)',
                              color: 'var(--on-primary)',
                            }}
                          >
                            {unignoredCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        className="small round fill"
                        onClick={() => {
                          setEditingApp(null);
                          setAppModalOpen(true);
                        }}
                        style={{ margin: 0 }}
                      >
                        <Plus size={15} />
                        <span>Ajouter</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    className="circle small transparent"
                    onClick={() => {
                      fetchDashboardData(true);
                      fetchDiscovery();
                      fetchAdminCounts();
                    }}
                    title="Rafraîchir"
                    style={{ margin: 0 }}
                  >
                    <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
                  </button>

                  <ThemePopover
                    dark={dark}
                    setDark={setDark}
                    seedColor={seedColor}
                    setSeedColor={setSeedColor}
                  />
                </div>
              </header>

              {/* Active Tab Panel */}
              {activeTab === 'apps' && (
                <>
                  <SystemPanels
                    system={system}
                    tailscale={tailscale}
                    onOpenProxiesTab={() => setActiveTab('proxies')}
                  />

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {categories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setActiveCategory(cat)}
                          className={`chip round ${activeCategory === cat ? 'fill' : ''}`}
                          style={{ margin: 0 }}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>

                    <div className="field round fill small prefix" style={{ margin: 0, minWidth: 230 }}>
                      <i style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Search size={15} />
                      </i>
                      <input
                        ref={searchInputRef}
                        type="text"
                        placeholder="Filtrer les applis... (/)"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </div>
                  </div>

                  <section className="m3-full-apps-grid">
                    {filteredApps.map((app) => (
                      <AppCard
                        key={app.id}
                        app={app}
                        status={health[app.id]}
                        tailscale={tailscale}
                        variant="full"
                        canManage
                        onEdit={(target) => {
                          setEditingApp(target);
                          setAppModalOpen(true);
                        }}
                        onDelete={(target) => setDeletingApp(target)}
                        onRequestProxy={() => setActiveTab('proxies')}
                      />
                    ))}
                  </section>
                </>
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
                <DockerTab
                  suggestedNextPort={suggestedNextPort}
                  onCountChange={(cnt) => setDockerRunningCount(cnt)}
                  onUpdatesChange={(cnt) => setDockerUpdatesCount(cnt)}
                  onAppRegistered={() => {
                    fetchDashboardData();
                    fetchDiscovery();
                  }}
                />
              )}

              {activeTab === 'pm2' && (
                <Pm2Tab
                  suggestedNextPort={suggestedNextPort}
                  onCountChange={(cnt) => setPm2OnlineCount(cnt)}
                  onUpdatesChange={(cnt) => setPm2UpdatesCount(cnt)}
                  onAppRegistered={() => {
                    fetchDashboardData();
                    fetchDiscovery();
                  }}
                />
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

              {activeTab === 'users' && (
                <UsersTab
                  currentUserId={userId}
                  onUsersCountChange={(cnt) => setUsersCount(cnt)}
                  onGuestSettingChanged={(val) => setAllowGuestSimple(val)}
                />
              )}

              {activeTab === 'system' && (
                <SystemSecurityTab
                  onUpdatesCountChange={(cnt, hasSec) => {
                    setPendingUpdatesCount(cnt);
                    setHasSecurityUpdates(hasSec);
                  }}
                  onSelfGitChange={(avail, behind) => {
                    setSelfGitUpdateAvailable(avail);
                    setSelfGitBehind(behind || 0);
                  }}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Admin Modals */}
      {isAdmin && (
        <>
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

          {deletingApp && (
            <div className="m3-modal-backdrop" onClick={() => setDeletingApp(null)}>
              <div
                className="m3-dialog-box"
                style={{ maxWidth: '400px' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'var(--error-container)',
                      color: 'var(--on-error-container)',
                    }}
                  >
                    <Trash2 size={18} />
                  </div>
                  <h6 style={{ margin: 0, fontWeight: 700 }}>Supprimer {deletingApp.name} ?</h6>
                </div>
                <p style={{ fontSize: '0.84rem', opacity: 0.78, margin: '0 0 1.1rem' }}>
                  Le raccourci sera retiré du dashboard (le service et son proxy Tailscale ne seront pas arrêtés).
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="transparent round"
                    onClick={() => setDeletingApp(null)}
                    style={{ margin: 0 }}
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    className="fill round"
                    onClick={handleConfirmDelete}
                    style={{ margin: 0, background: 'var(--error)', color: 'var(--on-error)' }}
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
