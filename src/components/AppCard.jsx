import { ExternalLink, Pencil, Trash2, Lock } from 'lucide-react';
import AppIcon from './AppIcon.jsx';
import { resolveAppHref } from '../utils/format.js';

export default function AppCard({
  app,
  status,
  tailscaleDns,
  tailscaleIp,
  editMode,
  onEdit,
  onDelete,
}) {
  const href = resolveAppHref(app, { tailscaleDns, tailscaleIp });
  const isOnline = status?.online;
  const isChecking = status === undefined;

  return (
    <div className="group relative rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 hover:border-sky-500/40 dark:hover:border-sky-400/40 shadow-xs hover:shadow-md transition-all duration-200">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => {
          if (editMode) {
            e.preventDefault();
            onEdit(app);
          }
        }}
        className="flex flex-col justify-between h-full p-4 focus:outline-none focus:ring-2 focus:ring-sky-500/50 rounded-2xl"
      >
        <div className="flex items-start gap-3.5">
          <AppIcon icon={app.icon} name={app.name} size="md" />

          <div className="min-w-0 flex-1 pr-6">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                {app.name}
              </h3>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
              {app.description || app.category || 'Application hébergée'}
            </p>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between gap-2">
          {/* Status indicator */}
          <div className="inline-flex items-center gap-1.5 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                isChecking
                  ? 'bg-slate-400 animate-pulse'
                  : isOnline
                    ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.55)]'
                    : 'bg-rose-500'
              }`}
            />
            <span
              className={`font-medium ${
                isChecking
                  ? 'text-slate-400'
                  : isOnline
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {isChecking ? 'Vérification...' : isOnline ? 'En ligne' : 'Hors ligne'}
            </span>
            {isOnline && status?.latencyMs !== null && status?.latencyMs !== undefined && (
              <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                · {status.latencyMs} ms
              </span>
            )}
          </div>

          {/* Port & Tailscale HTTPS badges */}
          <div className="flex items-center gap-1.5 shrink-0">
            {app.tailscaleHttpsPort && (
              <span
                title={`Accessible en HTTPS Tailscale sur le port ${app.tailscaleHttpsPort}`}
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-mono bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 tabular-nums"
              >
                <Lock className="w-2.5 h-2.5" />
                {app.tailscaleHttpsPort}
              </span>
            )}
            {app.port ? (
              <span className="px-1.5 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10 tabular-nums">
                :{app.port}
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                URL
              </span>
            )}
          </div>
        </div>
      </a>

      {/* Action buttons (visible in editMode or on desktop hover) */}
      <div
        className={`absolute top-3 right-3 flex items-center gap-1 transition-opacity ${
          editMode ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onEdit(app);
          }}
          title="Modifier"
          className="p-1.5 rounded-lg bg-white/95 dark:bg-slate-800/95 hover:bg-sky-50 dark:hover:bg-sky-500/20 text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 border border-slate-200 dark:border-white/10 shadow-xs transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDelete(app);
          }}
          title="Supprimer"
          className="p-1.5 rounded-lg bg-white/95 dark:bg-slate-800/95 hover:bg-rose-50 dark:hover:bg-rose-500/20 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-white/10 shadow-xs transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
