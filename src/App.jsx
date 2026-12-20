import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ui } from 'beercss';
import {
  Plus,
  Radar,
  RefreshCw,
  Search,
  Sun,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Lock,
  Trash2,
  Network,
  LayoutGrid,
} from 'lucide-react';
import SystemPanels from './components/SystemPanels.jsx';
import AppCard from './components/AppCard.jsx';
import AppModal from './components/AppModal.jsx';
import DiscoverModal from './components/DiscoverModal.jsx';
import ProxyManagerModal from './components/ProxyManagerModal.jsx';
import NetworkMindMap from './components/NetworkMindMap.jsx';
import { resolveAppSecurity } from './utils/format.js';

const M3_SEEDS = [
  { name: 'Océan', hex: '#38bdf8' },
  { name: 'Lavande', hex: '#a78bfa' },
  { name: 'Émeraude', hex: '#34d399' },
  { name: 'Ambre', hex: '#fb923c' },
  { name: 'Framboise', hex: '#fb7185' },
];

function RunpierBrandIcon() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ flexShrink: 0 }}
    >
      <rect width="64" height="64" rx="14" style={{ fill: '#0F172A' }} />
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="12"
        style={{ fill: 'none', stroke: '#38BDF8', strokeOpacity: 0.35, strokeWidth: 2 }}
      />
      <rect x="14" y="14" width="15" height="15" rx="3.5" style={{ fill: '#38BDF8' }} />
      <rect x="35" y="14" width="15" height="15" rx="3.5" style={{ fill: '#10B981' }} />
      <rect x="14" y="35" width="15" height="15" rx="3.5" style={{ fill: '#818CF8' }} />
      <circle cx="42.5" cy="42.5" r="7.5" style={{ fill: '#F43F5E' }} />
    </svg>
  );
}

export default function App() {
  // viewMode: 'simple' | 'map' | 'full'
  const [viewMode, setViewMode] = useState('simple');
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('runpier-theme');
    return saved ? saved === 'dark' : true;
  });
  const [seedColor, setSeedColor] = useState(() => {
    return localStorage.getItem('runpier-m3-seed') || '#38bdf8';
  });

  const [apps, setApps] = useState([]);
  const [health, setHealth] = useState({});
  const [system, setSystem] = useState(null);
  const [tailscale, setTailscale] = useState(null);
  const [suggestedNextPort, setSuggestedNextPort] = useState(3700);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals
  const [discovered, setDiscovered] = useState([]);
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const [discoverModalOpen, setDiscoverModalOpen] = useState(false);
  const [proxyModalOpen, setProxyModalOpen] = useState(false);
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState(null);
  const [deletingApp, setDeletingApp] = useState(null);

  // Filter & Search (Full mode)
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('Toutes');
  const searchInputRef = useRef(null);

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
    const onKey = (e) => {
      if (
        viewMode === 'full' &&
        e.key === '/' &&
        !appModalOpen &&
        !discoverModalOpen &&
        !proxyModalOpen &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, appModalOpen, discoverModalOpen, proxyModalOpen]);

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
      if (data.suggestedNextHttpsPort) {
        setSuggestedNextPort(data.suggestedNextHttpsPort);
      }
    } catch {
      // keep previous state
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

  const handleSaveProxy = async (payload) => {
    const res = await fetch('/api/tailscale/proxies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Échec de configuration du proxy HTTPS');
    }
    await Promise.all([fetchOverview(), fetchDiscovery()]);
  };

  const handleDeleteProxy = async (httpsPort) => {
    const res = await fetch(`/api/tailscale/proxies/${encodeURIComponent(httpsPort)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Échec de suppression du proxy HTTPS');
    }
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

  return (
    <div className="m3-ambient-shell">
      <div className="m3-noise-layer" />

      <div className="m3-content-layer">
        {viewMode === 'simple' ? (
          /* =========================================================
             SIMPLE VIEW (DEFAULT): ONLY APPS ON NOISY MATERIAL GRADIENT
             ========================================================= */
          <>
            <div className="simple-floating-controls">
              <button
                type="button"
                className="circle small transparent"
                onClick={() => setDark((d) => !d)}
                title={dark ? 'Mode clair' : 'Mode sombre'}
                style={{ margin: 0 }}
              >
                {dark ? <Sun size={16} /> : <Moon size={16} />}
              </button>

              <button
                type="button"
                className="small round transparent"
                onClick={() => setViewMode('map')}
                title="Visualiser la carte mentale du réseau"
                style={{ margin: 0, height: '2.05rem', padding: '0 0.75rem' }}
              >
                <Network size={15} />
                <span>Carte</span>
              </button>

              <button
                type="button"
                className="small round tonal"
                onClick={() => setViewMode('full')}
                title="Ouvrir l’interface complète (système, Tailscale, proxies HTTPS, ajout d’applis)"
                style={{ margin: 0, height: '2.05rem', padding: '0 0.85rem' }}
              >
                <SlidersHorizontal size={14} />
                <span>Complet</span>
                {unignoredCount > 0 && (
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 99,
                      background: 'var(--primary)',
                    }}
                  />
                )}
              </button>
            </div>

            <div className="simple-launchpad">
              {loadingOverview && apps.length === 0 ? (
                <div style={{ opacity: 0.7, fontSize: '0.9rem' }}>Chargement...</div>
              ) : apps.length === 0 ? (
                <div style={{ textAlign: 'center' }}>
                  <p style={{ opacity: 0.8, marginBottom: '1rem' }}>
                    Aucune application enregistrée.
                  </p>
                  <button
                    type="button"
                    className="fill round"
                    onClick={() => {
                      setViewMode('full');
                      setAppModalOpen(true);
                    }}
                  >
                    <Plus size={16} />
                    <span>Ajouter une application</span>
                  </button>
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
                      onRequestProxy={() => {
                        setViewMode('full');
                        setProxyModalOpen(true);
                      }}
                    />
                  ))}
                </section>
              )}
            </div>
          </>
        ) : (
          /* =========================================================
             COMPLETE VIEW & NETWORK MIND MAP VIEW
             ========================================================= */
          <div className="full-container">
            {/* Material You Top Navigation Card */}
            <header className="m3-glass-card">
              <div className="m3-topbar">
                {/* Brand & Theme Palette */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
                  <RunpierBrandIcon />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <strong style={{ fontSize: '1.08rem', letterSpacing: '-0.01em' }}>
                        Runpier
                      </strong>
                      <span className="chip small round" style={{ margin: 0, height: '1.5rem' }}>
                        <Lock size={12} />
                        <span className="tabular-nums">
                          {httpsAppsCount}/{apps.length} HTTPS
                        </span>
                      </span>
                    </div>
                    <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                      Material You · {tailscale?.self?.dnsName || system?.hostname || 'rpi4'}
                    </div>
                  </div>

                  {/* Material You Dynamic Color Seeds */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      paddingLeft: '0.4rem',
                    }}
                    title="Couleur dynamique Material You"
                  >
                    {M3_SEEDS.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        aria-label={s.name}
                        title={`Palette ${s.name}`}
                        onClick={() => setSeedColor(s.hex)}
                        className={`m3-seed-dot ${seedColor === s.hex ? 'active' : ''}`}
                        style={{ backgroundColor: s.hex, margin: 0 }}
                      />
                    ))}
                  </div>
                </div>

                {/* Actions & View Switcher */}
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.45rem' }}>
                  <button
                    type="button"
                    className={`small round ${viewMode === 'map' ? 'fill' : 'tonal'}`}
                    onClick={() => setViewMode(viewMode === 'map' ? 'full' : 'map')}
                    style={{ margin: 0 }}
                  >
                    {viewMode === 'map' ? <LayoutGrid size={14} /> : <Network size={14} />}
                    <span>{viewMode === 'map' ? 'Grille complète' : 'Carte réseau'}</span>
                  </button>

                  <button
                    type="button"
                    className="small round tonal"
                    onClick={() => setProxyModalOpen(true)}
                    style={{ margin: 0 }}
                  >
                    <Lock size={14} />
                    <span>Proxies HTTPS ({tailscale?.serve?.length || 0})</span>
                  </button>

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

                  <button
                    type="button"
                    className="circle small transparent"
                    onClick={() => {
                      fetchOverview(true);
                      fetchDiscovery();
                    }}
                    title="Rafraîchir"
                    style={{ margin: 0 }}
                  >
                    <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
                  </button>

                  <button
                    type="button"
                    className="circle small transparent"
                    onClick={() => setDark((d) => !d)}
                    title={dark ? 'Thème clair' : 'Thème sombre'}
                    style={{ margin: 0 }}
                  >
                    {dark ? <Sun size={15} /> : <Moon size={15} />}
                  </button>

                  <button
                    type="button"
                    className="small round border"
                    onClick={() => setViewMode('simple')}
                    title="Revenir au dashboard minimaliste"
                    style={{ margin: 0 }}
                  >
                    <Sparkles size={14} />
                    <span>Vue simple</span>
                  </button>
                </div>
              </div>
            </header>

            {viewMode === 'map' ? (
              <NetworkMindMap
                system={system}
                tailscale={tailscale}
                apps={apps}
                health={health}
                discovered={discovered}
                onOpenProxyManager={() => setProxyModalOpen(true)}
                onQuickAddDiscovered={handleQuickAddFromMap}
                onEditApp={(target) => {
                  setEditingApp(target);
                  setAppModalOpen(true);
                }}
              />
            ) : (
              <>
                {/* RPi 4 & Tailscale Status Panels */}
                <SystemPanels
                  system={system}
                  tailscale={tailscale}
                  onOpenProxyManager={() => setProxyModalOpen(true)}
                />

                {/* Search & Categories */}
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

                {/* Complete App Cards Grid */}
                <section className="m3-full-apps-grid">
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
                      onRequestProxy={() => setProxyModalOpen(true)}
                    />
                  ))}
                </section>
              </>
            )}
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

      <ProxyManagerModal
        isOpen={proxyModalOpen}
        tailscale={tailscale}
        apps={apps}
        suggestedNextPort={suggestedNextPort}
        onSaveProxy={handleSaveProxy}
        onDeleteProxy={handleDeleteProxy}
        onClose={() => setProxyModalOpen(false)}
      />

      {/* Delete App Confirmation */}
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
    </div>
  );
}
