import {
  LayoutGrid,
  Network,
  Container,
  Cpu,
  Lock,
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
    label: 'Conteneurs Docker',
    subtitle: 'État, redémarrage, arrêt et journaux des conteneurs',
    icon: Container,
  },
  {
    id: 'pm2',
    label: 'Processus PM2',
    subtitle: 'Supervision et actions sur les services Node.js',
    icon: Cpu,
  },
  {
    id: 'proxies',
    label: 'Proxies HTTPS',
    subtitle: 'Routes chiffrées Tailscale Serve et certificats TLS',
    icon: Lock,
  },
  {
    id: 'system',
    label: 'Système & Sécurité',
    subtitle: 'Mises à jour APT du RPi 4, audit de sécurité et accès',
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
  onSwitchSimple,
  onLogout,
}) {
  const navContent = (
    <div className="flex flex-col h-full justify-between p-3.5">
      {/* Top Brand + Nav Tabs */}
      <div className="space-y-5">
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <RunpierBrandLogo size={34} />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Runpier
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {hostname || 'rpi4'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="space-y-1">
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Navigation
          </div>
          {COMPLEX_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const badgeVal = badges[tab.id];

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                  isActive
                    ? 'nav-item-active font-semibold shadow-2xs'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/50 dark:hover:bg-white/5'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </span>

                {badgeVal !== undefined && badgeVal !== null && badgeVal !== 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold tabular-nums ${
                      tab.id === 'system' && badges.systemAlert
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {badgeVal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Simple Mode Switch + User Session */}
      <div className="space-y-2 pt-4 border-t border-slate-200/70 dark:border-white/8">
        <button
          type="button"
          onClick={onSwitchSimple}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span>Revenir à la vue simple</span>
        </button>

        <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-slate-100/70 dark:bg-slate-950/50 border border-slate-200/60 dark:border-white/5">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
              {username || 'Admin'}
            </div>
            <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
              Session chiffrée
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Se déconnecter"
            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0">
        <div className="sticky top-4 h-[calc(100vh-2rem)] rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-xs">
          {navContent}
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/60 backdrop-blur-xs flex"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-64 max-w-[82vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-white/10 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
