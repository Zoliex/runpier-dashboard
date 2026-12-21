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
  FileCode2,
  Save,
  GitPullRequest,
  Plus,
  Trash2,
  X,
  Check,
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import { formatBytes, formatUptime } from '../utils/format.js';
import LogsModal from './LogsModal.jsx';

export default function Pm2Tab({ onCountChange }) {
  const [data, setData] = useState({ available: true, processes: [], job: null, error: '' });
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [actionError, setActionError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [logModal, setLogModal] = useState({
    open: false,
    pmId: null,
    name: '',
    logs: '',
    loading: false,
  });

  // PM2 Config & Env Editor Modal
  const [cfgModal, setCfgModal] = useState({
    open: false,
    proc: null,
    files: ['.env'],
    activeFile: '.env',
    content: '',
    envList: [], // [{ key, value }]
    loading: false,
    saving: false,
    error: '',
  });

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

  // Poll live PM2 git pull + build job
  useEffect(() => {
    if (data.job?.state !== 'running') return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch('/api/pm2/job');
        setData((prev) => ({ ...prev, job: res.job }));
        if (res.job?.state !== 'running') {
          loadProcesses();
        }
      } catch {
        // ignore
      }
    }, 1800);
    return () => clearInterval(timer);
  }, [data.job?.state, loadProcesses]);

  const handleAction = async (proc, action) => {
    setActionError('');
    setSuccessMsg('');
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

  const handleSavePm2Dump = async () => {
    setActionError('');
    setSuccessMsg('');
    setBusyKey('pm2:save');
    try {
      await apiFetch('/api/pm2/save', { method: 'POST' });
      setSuccessMsg('Configuration PM2 sauvegardée pour le redémarrage système (pm2 save).');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyKey('');
    }
  };

  const handleGitUpdate = async (proc) => {
    setActionError('');
    setSuccessMsg('');
    try {
      const res = await apiFetch(`/api/pm2/processes/${proc.pmId}/update`, {
        method: 'POST',
      });
      setData((prev) => ({ ...prev, job: res.job }));
    } catch (err) {
      setActionError(err.message);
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

  const loadPm2Config = async (proc, fileName) => {
    setCfgModal((prev) => ({ ...prev, activeFile: fileName, loading: true, error: '' }));
    try {
      const res = await apiFetch(
        `/api/pm2/processes/${proc.pmId}/config?file=${encodeURIComponent(fileName)}`
      );
      const envEntries = Object.entries(res.customEnv || {}).map(([key, value]) => ({
        key,
        value: String(value),
      }));
      setCfgModal((prev) => ({
        ...prev,
        activeFile: res.fileName,
        content: res.content || '',
        envList: envEntries,
        loading: false,
      }));
    } catch (err) {
      setCfgModal((prev) => ({
        ...prev,
        content: '',
        loading: false,
        error: err.message,
      }));
    }
  };

  const openPm2Config = (proc) => {
    const files = proc.configFiles?.length ? proc.configFiles : ['.env'];
    setCfgModal({
      open: true,
      proc,
      files,
      activeFile: files[0],
      content: '',
      envList: [],
      loading: true,
      saving: false,
      error: '',
    });
    loadPm2Config(proc, files[0]);
  };

  const handleSavePm2Config = async (restart = true) => {
    if (!cfgModal.proc) return;
    setCfgModal((prev) => ({ ...prev, saving: true, error: '' }));
    try {
      const envOverrides = {};
      for (const row of cfgModal.envList) {
        if (row.key.trim()) {
          envOverrides[row.key.trim()] = row.value;
        }
      }

      const res = await apiFetch(`/api/pm2/processes/${cfgModal.proc.pmId}/config`, {
        method: 'PUT',
        body: {
          fileName: cfgModal.activeFile,
          content: cfgModal.content,
          envOverrides,
          restart,
        },
      });
      setData(res);
      setCfgModal((prev) => ({ ...prev, saving: false, open: false }));
      setSuccessMsg(
        restart
          ? `Configuration de ${cfgModal.proc.name} enregistrée et processus redémarré (--update-env).`
          : `Fichier ${cfgModal.activeFile} sauvegardé.`
      );
    } catch (err) {
      setCfgModal((prev) => ({ ...prev, saving: false, error: err.message }));
    }
  };

  const onlineCount = data.processes.filter((p) => p.status === 'online').length;
  const jobRunning = data.job?.state === 'running';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
      <article className="m3-glass-card">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 14,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--primary-container)',
                color: 'var(--on-primary-container)',
              }}
            >
              <Cpu size={19} />
            </div>
            <div>
              <strong style={{ fontSize: '0.96rem' }}>
                Gestionnaire PM2 ({onlineCount}/{data.processes.length} en ligne)
              </strong>
              <div style={{ fontSize: '0.77rem', opacity: 0.72 }}>
                Actions en direct, édition des fichiers .env / variables d’environnement et mise à jour Git
              </div>
            </div>
          </div>

          {data.available && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <button
                type="button"
                className="small tonal round"
                disabled={busyKey === 'pm2:save'}
                onClick={handleSavePm2Dump}
                style={{ margin: 0 }}
              >
                {busyKey === 'pm2:save' ? <Loader2 size={14} className="spin" /> : <Save size={14} />}
                <span>pm2 save</span>
              </button>

              <button
                type="button"
                className="small border round"
                onClick={loadProcesses}
                disabled={loading}
                style={{ margin: 0 }}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} />
                <span>Actualiser</span>
              </button>
            </div>
          )}
        </div>

        {/* Live PM2 Git Update Console */}
        {data.job?.logs?.length > 0 && (
          <pre
            className="mono"
            style={{
              marginTop: '0.9rem',
              marginBottom: 0,
              padding: '0.85rem 1rem',
              borderRadius: 16,
              background: '#090d16',
              color: '#e2e8f0',
              fontSize: '0.74rem',
              maxHeight: 200,
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
            }}
          >
            {data.job.logs.join('\n')}
          </pre>
        )}
      </article>

      {actionError && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: 16,
            background: 'var(--error-container)',
            color: 'var(--on-error-container)',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertCircle size={16} />
          <span>{actionError}</span>
        </div>
      )}

      {successMsg && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: 16,
            background: 'color-mix(in srgb, #22c55e 16%, var(--surface-container))',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Check size={16} style={{ color: '#22c55e' }} />
          <span>{successMsg}</span>
        </div>
      )}

      {!data.available ? (
        <article className="m3-glass-card" style={{ textAlign: 'center', padding: '2.5rem 1rem !important' }}>
          <Cpu size={28} style={{ opacity: 0.5, marginBottom: 8 }} />
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>PM2 non détecté sur cet hôte</div>
          <div style={{ fontSize: '0.78rem', opacity: 0.7, marginTop: 4 }}>
            {data.error || 'Aucun démon PM2 actif.'}
          </div>
        </article>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {data.processes.map((proc) => {
            const isOnline = proc.status === 'online';
            const uptimeSec =
              isOnline && proc.uptimeSince
                ? Math.max(0, Math.floor((Date.now() - proc.uptimeSince) / 1000))
                : 0;

            return (
              <article key={proc.pmId} className="m3-glass-card">
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 99,
                          background: isOnline ? '#22c55e' : '#ef4444',
                        }}
                      />
                      <strong style={{ fontSize: '0.95rem' }}>{proc.name}</strong>
                      <span className="chip small round mono" style={{ margin: 0, height: '1.45rem' }}>
                        #{proc.pmId}
                      </span>
                      {proc.version && proc.version !== 'N/A' && (
                        <span className="chip small round fill mono" style={{ margin: 0, height: '1.45rem' }}>
                          v{proc.version}
                        </span>
                      )}
                    </div>

                    <div
                      className="tabular-nums"
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.85rem',
                        fontSize: '0.78rem',
                        opacity: 0.82,
                        marginTop: 6,
                      }}
                    >
                      <span>
                        Statut : <strong>{proc.status}</strong>
                      </span>
                      <span>CPU : {proc.cpu.toFixed(1)}%</span>
                      <span>RAM : {formatBytes(proc.memoryBytes)}</span>
                      {isOnline && <span>Uptime : {formatUptime(uptimeSec)}</span>}
                      <span>Redémarrages : {proc.restarts}</span>
                    </div>

                    {proc.projectDir && (
                      <div className="mono" style={{ fontSize: '0.72rem', opacity: 0.6, marginTop: 4 }}>
                        {proc.projectDir}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                    {proc.projectDir && (
                      <button
                        type="button"
                        className="small tonal round"
                        onClick={() => openPm2Config(proc)}
                        style={{ margin: 0 }}
                      >
                        <FileCode2 size={14} />
                        <span>Config & .env</span>
                      </button>
                    )}

                    {proc.hasGit && (
                      <button
                        type="button"
                        disabled={jobRunning}
                        className="small border round"
                        onClick={() => handleGitUpdate(proc)}
                        title="Exécuter git pull, compiler si nécessaire et redémarrer dans PM2"
                        style={{ margin: 0 }}
                      >
                        <GitPullRequest size={14} />
                        <span>Git Pull</span>
                      </button>
                    )}

                    {!isOnline ? (
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        className="small fill round"
                        onClick={() => handleAction(proc, 'start')}
                        style={{ margin: 0 }}
                      >
                        {busyKey === `${proc.pmId}:start` ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                        <span>Démarrer</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          className="small tonal round"
                          onClick={() => handleAction(proc, 'restart')}
                          style={{ margin: 0 }}
                        >
                          {busyKey === `${proc.pmId}:restart` ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <RotateCw size={14} />
                          )}
                          <span>Redémarrer</span>
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          className="small border round"
                          onClick={() => handleAction(proc, 'stop')}
                          style={{ margin: 0, color: 'var(--error)' }}
                        >
                          {busyKey === `${proc.pmId}:stop` ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <Square size={14} />
                          )}
                          <span>Arrêter</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      className="small border round"
                      onClick={() => openLogs(proc)}
                      style={{ margin: 0 }}
                    >
                      <FileText size={14} />
                      <span>Logs</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* PM2 Config & Environment Editor Modal */}
      {cfgModal.open && cfgModal.proc && (
        <div
          className="m3-modal-backdrop"
          onClick={() => !cfgModal.saving && setCfgModal((p) => ({ ...p, open: false }))}
        >
          <div
            className="m3-dialog-box"
            style={{ maxWidth: 740 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
              <div>
                <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.08rem' }}>
                  Configuration PM2 — {cfgModal.proc.name}
                </h5>
                <div className="mono" style={{ fontSize: '0.73rem', opacity: 0.7 }}>
                  {cfgModal.proc.projectDir}
                </div>
              </div>
              <button
                type="button"
                className="circle small transparent"
                onClick={() => setCfgModal((p) => ({ ...p, open: false }))}
                style={{ margin: 0 }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.75rem' }}>
              {cfgModal.files.map((fname) => (
                <button
                  key={fname}
                  type="button"
                  className={`chip small round mono ${cfgModal.activeFile === fname ? 'fill' : ''}`}
                  onClick={() => loadPm2Config(cfgModal.proc, fname)}
                  style={{ margin: 0 }}
                >
                  {fname}
                </button>
              ))}
            </div>

            {cfgModal.error && (
              <div
                style={{
                  padding: '0.7rem 0.9rem',
                  borderRadius: 14,
                  marginBottom: '0.8rem',
                  background: 'var(--error-container)',
                  color: 'var(--on-error-container)',
                  fontSize: '0.79rem',
                }}
              >
                {cfgModal.error}
              </div>
            )}

            <textarea
              value={cfgModal.loading ? 'Chargement...' : cfgModal.content}
              disabled={cfgModal.loading || cfgModal.saving}
              onChange={(e) => setCfgModal((p) => ({ ...p, content: e.target.value }))}
              placeholder="# Variables ou configuration du service..."
              spellCheck={false}
              className="mono"
              style={{
                width: '100%',
                minHeight: 210,
                boxSizing: 'border-box',
                padding: '0.85rem 1rem',
                borderRadius: 16,
                background: '#090d16',
                color: '#e2e8f0',
                border: '1px solid color-mix(in srgb, var(--outline-variant) 55%, transparent)',
                fontSize: '0.78rem',
                lineHeight: 1.5,
              }}
            />

            {/* Runtime PM2 Environment Variables */}
            <div style={{ marginTop: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <strong style={{ fontSize: '0.82rem' }}>
                  Variables d’environnement PM2 (--update-env)
                </strong>
                <button
                  type="button"
                  className="small tonal round"
                  onClick={() =>
                    setCfgModal((p) => ({
                      ...p,
                      envList: [...p.envList, { key: '', value: '' }],
                    }))
                  }
                  style={{ margin: 0, height: '1.85rem', padding: '0 0.65rem', fontSize: '0.73rem' }}
                >
                  <Plus size={13} />
                  <span>Ajouter variable</span>
                </button>
              </div>

              {cfgModal.envList.length === 0 ? (
                <div style={{ fontSize: '0.75rem', opacity: 0.68 }}>
                  Aucune variable personnalisée en mémoire PM2.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: 160, overflowY: 'auto' }}>
                  {cfgModal.envList.map((row, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '5fr 7fr auto', gap: '0.45rem', alignItems: 'center' }}>
                      <div className="field border round small" style={{ margin: 0 }}>
                        <input
                          type="text"
                          placeholder="PORT"
                          value={row.key}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCfgModal((p) => ({
                              ...p,
                              envList: p.envList.map((r, i) => (i === idx ? { ...r, key: val } : r)),
                            }));
                          }}
                          className="mono"
                        />
                      </div>
                      <div className="field border round small" style={{ margin: 0 }}>
                        <input
                          type="text"
                          placeholder="Valeur"
                          value={row.value}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCfgModal((p) => ({
                              ...p,
                              envList: p.envList.map((r, i) => (i === idx ? { ...r, value: val } : r)),
                            }));
                          }}
                          className="mono"
                        />
                      </div>
                      <button
                        type="button"
                        className="circle small transparent"
                        onClick={() =>
                          setCfgModal((p) => ({
                            ...p,
                            envList: p.envList.filter((_, i) => i !== idx),
                          }))
                        }
                        style={{ margin: 0, color: 'var(--error)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
              <button
                type="button"
                className="transparent round"
                onClick={() => setCfgModal((p) => ({ ...p, open: false }))}
                style={{ margin: 0 }}
              >
                Fermer
              </button>
              <button
                type="button"
                disabled={cfgModal.loading || cfgModal.saving}
                className="tonal round"
                onClick={() => handleSavePm2Config(false)}
                style={{ margin: 0 }}
              >
                <span>Enregistrer seul</span>
              </button>
              <button
                type="button"
                disabled={cfgModal.loading || cfgModal.saving}
                className="fill round"
                onClick={() => handleSavePm2Config(true)}
                style={{ margin: 0 }}
              >
                {cfgModal.saving && <Loader2 size={15} className="spin" />}
                <span>Enregistrer & Redémarrer PM2</span>
              </button>
            </div>
          </div>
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
