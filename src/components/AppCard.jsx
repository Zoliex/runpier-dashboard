import { Lock, ShieldAlert, Pencil, Trash2, ExternalLink, Plus } from 'lucide-react';
import AppIcon from './AppIcon.jsx';
import { resolveAppSecurity } from '../utils/format.js';

export default function AppCard({
  app,
  status,
  tailscale,
  variant = 'simple',
  onEdit,
  onDelete,
  onRequestProxy,
}) {
  const security = resolveAppSecurity(app, tailscale);
  const isOnline = Boolean(status?.online);
  const isChecking = status === undefined;

  // Minimalist Simple Mode Tile
  if (variant === 'simple') {
    if (!security.httpsReady) {
      return (
        <div
          role="button"
          tabIndex={0}
          onClick={() => onRequestProxy(app)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onRequestProxy(app);
          }}
          title={`${app.name} est désactivée (aucun proxy HTTPS actif). Cliquez pour configurer un proxy HTTPS.`}
          className="relative flex flex-col items-center justify-center gap-3 p-6 rounded-2xl bg-white/55 dark:bg-slate-900/55 backdrop-blur-xl border border-dashed border-slate-300 dark:border-white/12 opacity-60 hover:opacity-90 transition-all cursor-pointer select-none"
        >
          <span className="absolute top-3.5 right-3.5 w-2 h-2 rounded-full bg-amber-500" />
          <AppIcon icon={app.icon} name={app.name} size="lg" />
          <div className="text-center w-full min-w-0">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {app.name}
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
              <ShieldAlert className="w-3 h-3" />
              <span>HTTPS requis</span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <a
        href={security.href}
        target="_blank"
        rel="noreferrer"
        title={`${app.name} (${security.badge})`}
        className="group relative flex flex-col items-center justify-center gap-3.5 p-6 rounded-2xl bg-white/75 hover:bg-white/95 dark:bg-slate-900/70 dark:hover:bg-slate-900/90 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 hover:border-[var(--accent-border)] shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-200"
      >
        <span
          className={`absolute top-3.5 right-3.5 w-2 h-2 rounded-full ${
            isChecking
              ? 'bg-slate-400 animate-pulse'
              : isOnline
                ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]'
                : 'bg-rose-500'
          }`}
        />
        <AppIcon icon={app.icon} name={app.name} size="lg" />
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 text-center truncate w-full">
          {app.name}
        </div>
      </a>
    );
  }

  // Complex Mode Full Card
  return (
    <article
      className={`group flex flex-col justify-between gap-4 p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border transition-all shadow-2xs ${
        security.httpsReady
          ? 'border-slate-200/80 dark:border-white/10 hover:border-[var(--accent-border)]'
          : 'border-dashed border-amber-500/35 dark:border-amber-500/25'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <AppIcon icon={app.icon} name={app.name} size="md" />
          <div className="min-w-0 flex-1">
            {security.httpsReady ? (
              <a
                href={security.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white hover:underline max-w-full"
              >
                <span className="truncate">{app.name}</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
              </a>
            ) : (
              <div className="text-sm font-semibold text-slate-500 dark:text-slate-400 truncate">
                {app.name}
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {app.description || app.category || 'Service hébergé'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onEdit(app)}
            title="Modifier"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(app)}
            title="Supprimer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 dark:border-white/6 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs">
          <span
            className={`w-2 h-2 rounded-full ${
              isChecking ? 'bg-slate-400' : isOnline ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
          />
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {isChecking ? 'Vérification...' : isOnline ? 'En ligne' : 'Hors ligne'}
          </span>
          {isOnline && status?.latencyMs !== null && status?.latencyMs !== undefined && (
            <span className="text-[11px] text-slate-400 tabular-nums">· {status.latencyMs} ms</span>
          )}
        </div>

        {security.httpsReady ? (
          <a
            href={security.href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-mono font-semibold badge-accent border tabular-nums"
          >
            <Lock className="w-3 h-3" />
            <span>{security.badge}</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onRequestProxy(app)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Activer HTTPS</span>
          </button>
        )}
      </div>
    </article>
  );
}
