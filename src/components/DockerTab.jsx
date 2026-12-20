import { useState, useEffect, useCallback } from 'react';
import {
  Container,
  Play,
  RotateCw,
  Square,
  FileText,
  RefreshCw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import LogsModal from './LogsModal.jsx';

export default function DockerTab({ onCountChange }) {
  const [data, setData] = useState({ available: true, containers: [], error: '' });
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [actionError, setActionError] = useState('');

  const [logModal, setLogModal] = useState({ open: false, id: '', name: '', logs: '', loading: false });

  const loadContainers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/docker/containers');
      setData(res);
      if (onCountChange && Array.isArray(res.containers)) {
        onCountChange(res.containers.filter((c) => c.state === 'running').length);
      }
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    loadContainers();
  }, [loadContainers]);

  const handleAction = async (container, action) => {
    setActionError('');
    const key = `${container.id}:${action}`;
    setBusyKey(key);
    try {
      const res = await apiFetch(`/api/docker/containers/${encodeURIComponent(container.id)}/${action}`, {
        method: 'POST',
      });
      setData(res);
      if (onCountChange && Array.isArray(res.containers)) {
        onCountChange(res.containers.filter((c) => c.state === 'running').length);
      }
    } catch (err) {
      setActionError(err.message || 'Échec de l’action Docker.');
    } finally {
      setBusyKey('');
    }
  };

  const openLogs = async (container) => {
    setLogModal({ open: true, id: container.id, name: container.name, logs: '', loading: true });
    try {
      const res = await apiFetch(`/api/docker/containers/${encodeURIComponent(container.id)}/logs?lines=100`);
      setLogModal((prev) => ({ ...prev, logs: res.logs, loading: false }));
    } catch (err) {
      setLogModal((prev) => ({ ...prev, logs: `Erreur : ${err.message}`, loading: false }));
    }
  };

  const runningCount = data.containers.filter((c) => c.state === 'running').length;

  return (
    <div className="space-y-4">
      {/* Top summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-xl badge-accent border flex items-center justify-center">
            <Container className="w-4 h-4" />
          </span>
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Moteur Docker ({runningCount}/{data.containers.length} actifs)
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Démarrage, redémarrage, arrêt et inspection des journaux de chaque conteneur
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={loadContainers}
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
          <Container className="w-7 h-7 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            Docker non détecté sur cet hôte
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {data.error || 'Le démon Docker est inaccessible.'}
          </div>
        </div>
      ) : loading && data.containers.length === 0 ? (
        <div className="p-12 text-center text-xs text-slate-500">Chargement des conteneurs...</div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {data.containers.map((c) => {
            const isRunning = c.state === 'running';
            return (
              <div
                key={c.fullId || c.id}
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        isRunning
                          ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.55)]'
                          : 'bg-slate-400'
                      }`}
                    />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {c.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-white/10">
                      {c.id}
                    </span>
                    {c.composeProject && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium badge-accent border">
                        compose: {c.composeProject}
                      </span>
                    )}
                  </div>

                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                    {c.image}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                    <span>État : {c.status}</span>
                    {c.ports && <span className="font-mono">Ports : {c.ports}</span>}
                    {c.networks && <span>Réseau : {c.networks}</span>}
                  </div>
                </div>

                {/* Container Actions */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {!isRunning ? (
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleAction(c, 'start')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {busyKey === `${c.id}:start` ? (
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
                        onClick={() => handleAction(c, 'restart')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {busyKey === `${c.id}:restart` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCw className="w-3.5 h-3.5" />
                        )}
                        <span>Redémarrer</span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleAction(c, 'stop')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {busyKey === `${c.id}:stop` ? (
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
                    onClick={() => openLogs(c)}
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
        title={`Logs Docker — ${logModal.name}`}
        subtitle={`Conteneur ${logModal.id}`}
        logs={logModal.logs}
        loading={logModal.loading}
        onRefresh={() => openLogs({ id: logModal.id, name: logModal.name })}
        onClose={() => setLogModal((p) => ({ ...p, open: false }))}
      />
    </div>
  );
}
