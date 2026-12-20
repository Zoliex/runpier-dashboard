import { useState, useEffect, useCallback } from 'react';
import {
  Cpu,
  Play,
  RotateCw,
  Square,
  FileText,
  RefreshCw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import { formatBytes, formatUptime } from '../utils/format.js';
import LogsModal from './LogsModal.jsx';

export default function Pm2Tab({ onCountChange }) {
  const [data, setData] = useState({ available: true, processes: [], error: '' });
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [actionError, setActionError] = useState('');
  const [logModal, setLogModal] = useState({ open: false, pmId: null, name: '', logs: '', loading: false });

  const loadProcesses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/pm2/processes');
      setData(res);
      if (onCountChange && Array.isArray(res.processes)) {
        onCountChange(res.processes.filter((p) => p.status === 'online').length);
      }
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    loadProcesses();
  }, [loadProcesses]);

  const handleAction = async (proc, action) => {
    setActionError('');
    const key = `${proc.pmId}:${action}`;
    setBusyKey(key);
    try {
      const res = await apiFetch(`/api/pm2/processes/${proc.pmId}/${action}`, {
        method: 'POST',
      });
      setData(res);
      if (onCountChange && Array.isArray(res.processes)) {
        onCountChange(res.processes.filter((p) => p.status === 'online').length);
      }
    } catch (err) {
      setActionError(err.message || 'Échec de l’action PM2.');
    } finally {
      setBusyKey('');
    }
  };

  const openLogs = async (proc) => {
    setLogModal({ open: true, pmId: proc.pmId, name: proc.name, logs: '', loading: true });
    try {
      const res = await apiFetch(`/api/pm2/processes/${proc.pmId}/logs?lines=80`);
      setLogModal((prev) => ({ ...prev, logs: res.logs, loading: false }));
    } catch (err) {
      setLogModal((prev) => ({ ...prev, logs: `Erreur : ${err.message}`, loading: false }));
    }
  };

  const onlineCount = data.processes.filter((p) => p.status === 'online').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl badge-accent border flex items-center justify-center">
            <Cpu className="w-4 h-4" />
          </span>
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Gestionnaire PM2 ({onlineCount}/{data.processes.length} en ligne)
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Supervision CPU/RAM et contrôle des applications Node.js gérées par PM2
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={loadProcesses}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {actionError && (
        <div className="flex items-center gap-2 p-3 rounded-xl text-xs font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {!data.available ? (
        <div className="p-10 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 text-center space-y-2">
          <Cpu className="w-7 h-7 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            PM2 non détecté sur cet hôte
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {data.error || 'Aucun démon PM2 actif.'}
          </div>
        </div>
      ) : loading && data.processes.length === 0 ? (
        <div className="p-12 text-center text-xs text-slate-500">Chargement des processus PM2...</div>
      ) : data.processes.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-500">
          Aucun processus enregistré dans PM2.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {data.processes.map((proc) => {
            const isOnline = proc.status === 'online';
            const uptimeSec =
              isOnline && proc.uptimeSince
                ? Math.max(0, Math.floor((Date.now() - proc.uptimeSince) / 1000))
                : 0;

            return (
              <div
                key={proc.pmId}
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        isOnline
                          ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.55)]'
                          : 'bg-rose-500'
                      }`}
                    />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {proc.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-white/10 tabular-nums">
                      id #{proc.pmId}
                    </span>
                    {proc.version && proc.version !== 'N/A' && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-mono badge-accent border">
                        v{proc.version}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      Statut :{' '}
                      <strong className={isOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                        {proc.status}
                      </strong>
                    </span>
                    <span>CPU : {proc.cpu.toFixed(1)}%</span>
                    <span>RAM : {formatBytes(proc.memoryBytes)}</span>
                    {isOnline && <span>Uptime : {formatUptime(uptimeSec)}</span>}
                    <span>Redémarrages : {proc.restarts}</span>
                    {proc.pid ? <span className="font-mono">PID {proc.pid}</span> : null}
                  </div>

                  {proc.cwd && (
                    <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                      {proc.cwd}
                    </div>
                  )}
                </div>

                {/* PM2 Actions */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {!isOnline ? (
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleAction(proc, 'start')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {busyKey === `${proc.pmId}:start` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>Démarrer</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleAction(proc, 'restart')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {busyKey === `${proc.pmId}:restart` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCw className="w-3.5 h-3.5" />
                        )}
                        <span>Redémarrer</span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleAction(proc, 'stop')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {busyKey === `${proc.pmId}:stop` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Square className="w-3.5 h-3.5" />
                        )}
                        <span>Arrêter</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => openLogs(proc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Logs</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <LogsModal
        isOpen={logModal.open}
        title={`Logs PM2 — ${logModal.name}`}
        subtitle={`Processus PM2 #${logModal.pmId}`}
        logs={logModal.logs}
        loading={logModal.loading}
        onRefresh={() => openLogs({ pmId: logModal.pmId, name: logModal.name })}
        onClose={() => setLogModal((p) => ({ ...p, open: false }))}
      />
    </div>
  );
}
