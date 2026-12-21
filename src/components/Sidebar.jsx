import {
  LayoutGrid,
  Network,
  Container,
  Cpu,
  Lock,
  Users,
  ShieldCheck,
  Sparkles,
  LogOut,
  X,
} from 'lucide-react';
import { RunpierBrandLogo } from './LoginScreen.jsx';

export const COMPLEX_TABS = [
  {
    id: 'apps',
    label: 'Applications',
    subtitle: 'Portail HTTPS & télémétrie en direct',
    icon: LayoutGrid,
  },
  {
    id: 'network',
    label: 'Carte Réseau',
    subtitle: 'Topologie interactive Tailscale, LAN & Proxies TLS',
    icon: Network,
  },
  {
    id: 'docker',
    label: 'Docker',
    subtitle: 'Digests distants, déploiement Docker Compose, édition .env & logs',
    icon: Container,
  },
  {
    id: 'pm2',
    label: 'PM2',
    subtitle: 'Suivi Git, ajout d’applications Node/SPA/Python & variables .env',
    icon: Cpu,
  },
  {
    id: 'proxies',
    label: 'Proxies HTTPS',
    subtitle: 'Routes chiffrées Tailscale Serve et certificats TLS',
    icon: Lock,
  },
  {
    id: 'users',
    label: 'Utilisateurs & Invités',
    subtitle: 'Comptes administrateurs, membres et accès invité au dashboard simple',
    icon: Users,
  },
  {
    id: 'system',
    label: 'Système & Sécurité',
    subtitle: 'Version Git Runpier, mises à jour APT du RPi 4 et audit de sécurité',
    icon: ShieldCheck,
  },
];

export default function Sidebar({
  activeTab,
  setActiveTab,
  mobileOpen,
  setMobileOpen,
  hostname,
  username,
  badges = {},
  alerts = {},
  onSwitchSimple,
  onLogout,
}) {
  const navContent = (
    <div className="m3-sidebar-panel">
      <div>
        {/* Brand */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.2rem 0.45rem 1.05rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
            <RunpierBrandLogo size={36} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: '1rem', lineHeight: 1.15 }}>Runpier</div>
              <div
                className="mono"
                style={{
                  fontSize: '0.7rem',
                  opacity: 0.68,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: 155,
                }}
              >
                {hostname || 'rpi4'}
              </div>
            </div>
          </div>

          {mobileOpen && (
            <button
              type="button"
              className="circle small transparent m3-mobile-only"
              onClick={() => setMobileOpen(false)}
              style={{ margin: 0 }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          {COMPLEX_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const badgeVal = badges[tab.id];
            const alertCount = alerts[tab.id] || 0;

            return (
              <button
                key={tab.id}
                type="button"
                className={`m3-nav-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => {
                  setActiveTab(tab.id);
                  setMobileOpen(false);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                  <Icon size={17} />
                  <span
                    style={{
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {tab.label}
                  </span>
                </span>

                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
                  {alertCount > 0 && (
                    <span
                      className="mono tabular-nums"
                      title={`${alertCount} mise(s) à jour disponible(s)`}
                      style={{
                        padding: '0.1rem 0.42rem',
                        borderRadius: 99,
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        background: '#f59e0b',
                        color: '#111827',
                      }}
                    >
                      ↑{alertCount}
                    </span>
                  )}

                  {badgeVal !== undefined && badgeVal !== null && badgeVal !== 0 && (
                    <span
                      className="mono tabular-nums"
                      style={{
                        padding: '0.1rem 0.45rem',
                        borderRadius: 99,
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        background: 'color-mix(in srgb, var(--on-surface) 12%, transparent)',
                        color: 'inherit',
                      }}
                    >
                      {badgeVal}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer: Simple Mode + User Session */}
      <div
        style={{
          paddingTop: '0.85rem',
          borderTop: '1px solid color-mix(in srgb, var(--outline-variant) 42%, transparent)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem',
        }}
      >
        <button
          type="button"
          className="small round tonal"
          onClick={onSwitchSimple}
          style={{
            margin: 0,
            width: '100%',
            boxSizing: 'border-box',
            height: '2.25rem',
          }}
        >
          <Sparkles size={14} />
          <span>Vue simple</span>
        </button>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.45rem 0.7rem',
            borderRadius: 16,
            background: 'var(--surface-container-high)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: '0.82rem',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {username || 'Admin'}
            </div>
            <div style={{ fontSize: '0.68rem', color: '#22c55e', fontWeight: 600 }}>
              Administrateur
            </div>
          </div>

          <button
            type="button"
            className="circle small transparent"
            title="Se déconnecter"
            onClick={onLogout}
            style={{ margin: 0, color: 'var(--error)' }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="m3-sidebar-desktop">{navContent}</aside>

      {mobileOpen && (
        <div
          className="m3-modal-backdrop m3-mobile-only"
          style={{ justifyContent: 'flex-start', padding: '0.75rem' }}
          onClick={() => setMobileOpen(false)}
        >
          <div
            style={{ width: 266, maxWidth: '84vw', height: 'calc(100vh - 1.5rem)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
