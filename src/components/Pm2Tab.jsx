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
  GitBranch,
  FolderOpen,
  Plus,
  Trash2,
  X,
  Check,
  CheckCircle2,
  ArrowUpCircle,
  Lock,
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import { formatBytes, formatUptime } from '../utils/format.js';
import LogsModal from './LogsModal.jsx';

export default function Pm2Tab({
  suggestedNextPort = 3700,
  onCountChange,
  onUpdatesChange,
  onAppRegistered,
}) {
  const [data, setData] = useState({
    available: true,
    processes: [],
    updatesCount: 0,
    job: null,
    error: '',
  });
  const [loading, setLoading] = useState(true);
  const [checkingGit, setCheckingGit] = useState(false);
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
    envList: [],
    loading: false,
    saving: false,
    error: '',
  });

  // Create New PM2 App Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [appName, setAppName] = useState('');
  const [sourceType, setSourceType] = useState('git'); // 'git' | 'local'
  const [gitUrl, setGitUrl] = useState('');
  const [localDir, setLocalDir] = useState('');
  const [launchMode, setLaunchMode] = useState('npm-start'); // 'npm-start' | 'static-serve' | 'script'
  const [serveFolder, setServeFolder] = useState('dist');
  const [scriptPath, setScriptPath] = useState('index.js');
  const [appPort, setAppPort] = useState('3050');
  const [envContent, setEnvContent] = useState('');
  const [regEnabled, setRegEnabled] = useState(true);
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regHttpsPort, setRegHttpsPort] = useState(String(suggestedNextPort || 3700));
  const [regCategory, setRegCategory] = useState('Projets');
  const [creatingApp, setCreatingApp] = useState(false);

  // Delete PM2 Process Modal
  const [deleteModal, setDeleteModal] = useState({
    open: false,
    proc: null,
    deleteFiles: false,
    deleting: false,
  });

  const handleConfirmDelete = async () => {
    if (!deleteModal.proc) return;
    setActionError('');
    setSuccessMsg('');
    setDeleteModal((p) => ({ ...p, deleting: true }));
    try {
      const res = await apiFetch(`/api/pm2/processes/${deleteModal.proc.pmId}`, {
        method: 'DELETE',
        body: { deleteFiles: deleteModal.deleteFiles },
      });
      setData(res);
      syncParentCounts(res);
      setSuccessMsg(
        deleteModal.deleteFiles
          ? `Processus PM2 "${deleteModal.proc.name}" et son dossier supprimés.`
          : `Processus PM2 "${deleteModal.proc.name}" supprimé de PM2.`
      );
      setDeleteModal({ open: false, proc: null, deleteFiles: false, deleting: false });
    } catch (err) {
      setActionError(err.message || 'Échec de la suppression PM2.');
      setDeleteModal((p) => ({ ...p, deleting: false }));
    }
  };

  const syncParentCounts = useCallback(
    (res) => {
      if (!res) return;
      if (onCountChange && Array.isArray(res.processes)) {
        onCountChange(res.processes.filter((p) => p.status === 'online').length);
      }
      if (onUpdatesChange && typeof res.updatesCount === 'number') {
        onUpdatesChange(res.updatesCount);
      }
    },
    [onCountChange, onUpdatesChange]
  );

  const loadProcesses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/pm2/processes');
      setData(res);
      syncParentCounts(res);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  }, [syncParentCounts]);

  useEffect(() => {
    loadProcesses();
  }, [loadProcesses]);

  // Poll live PM2 git pull / build / create job
  useEffect(() => {
    if (data.job?.state !== 'running') return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch('/api/pm2/job');
        setData((prev) => ({ ...prev, job: res.job }));
        if (res.job?.state !== 'running') {
          loadProcesses();
          if (res.job?.state === 'succeeded' && onAppRegistered) {
            onAppRegistered();
          }
        }
      } catch {
        // ignore
      }
    }, 1800);
    return () => clearInterval(timer);
  }, [data.job?.state, loadProcesses, onAppRegistered]);

  const handleCheckGitUpdates = async () => {
    setActionError('');
    setSuccessMsg('');
    setCheckingGit(true);
    try {
      const res = await apiFetch('/api/pm2/check-updates', { method: 'POST' });
      setData(res);
      syncParentCounts(res);
      const count = res.updatesCount || 0;
      setSuccessMsg(
        count > 0
          ? `${count} dépôt(s) Git PM2 disposent de nouveaux commits distants.`
          : 'Tous les dépôts Git de vos applications PM2 sont à jour.'
      );
    } catch (err) {
      setActionError(err.message || 'Impossible de vérifier les dépôts Git.');
    } finally {
      setCheckingGit(false);
    }
  };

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
      syncParentCounts(res);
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

  const openCreateModal = () => {
    setActionError('');
    setRegHttpsPort(String(suggestedNextPort || 3700));
    setCreateOpen(true);
  };

  const handleCreatePm2App = async (e) => {
    e.preventDefault();
    setActionError('');
    setCreatingApp(true);
    try {
      const res = await apiFetch('/api/pm2/create', {
        method: 'POST',
        body: {
          name: appName.trim(),
          sourceType,
          gitUrl: sourceType === 'git' ? gitUrl.trim() : undefined,
          localDir: sourceType === 'local' ? localDir.trim() : undefined,
          launchMode,
          serveFolder: launchMode === 'static-serve' ? serveFolder.trim() : undefined,
          scriptPath: launchMode === 'script' ? scriptPath.trim() : undefined,
          port: appPort ? Number(appPort) : undefined,
          envContent,
          registerDashboard:
            regEnabled && appPort
              ? {
                  enabled: true,
                  displayName: regDisplayName.trim() || appName.trim(),
                  httpsPort: Number(regHttpsPort),
                  category: regCategory,
                }
              : { enabled: false },
        },
      });
      setData((prev) => ({ ...prev, job: res.job }));
      setCreateOpen(false);
      setAppName('');
      setGitUrl('');
      setLocalDir('');
      setEnvContent('');
      setRegDisplayName('');
      setSuccessMsg('Déploiement PM2 démarré ! Suivez l’avancement dans la console ci-dessus.');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setCreatingApp(false);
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
      syncParentCounts(res);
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
  const gitAppsCount = data.processes.filter((p) => p.hasGit).length;
  const updatesCount = data.updatesCount || 0;
  const jobRunning = data.job?.state === 'running';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
      <article className="m3-glass-card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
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
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                <strong style={{ fontSize: '0.96rem' }}>
                  Gestionnaire PM2 ({onlineCount}/{data.processes.length} en ligne)
                </strong>

                {data.available && gitAppsCount > 0 && (
                  checkingGit ? (
                    <span className="chip small round" style={{ margin: 0, height: '1.5rem', fontSize: '0.72rem' }}>
                      <Loader2 size={12} className="spin" />
                      <span>Vérification Git...</span>
                    </span>
                  ) : updatesCount > 0 ? (
                    <span
                      className="chip small round"
                      style={{
                        margin: 0,
                        height: '1.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        background: '#f59e0b',
                        color: '#111827',
                        border: 'none',
                      }}
                    >
                      <ArrowUpCircle size={13} />
                      <span>
                        {updatesCount} mise{updatesCount > 1 ? 's' : ''} à jour Git
                      </span>
                    </span>
                  ) : (
                    <span
                      className="chip small round"
                      style={{
                        margin: 0,
                        height: '1.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        background: 'color-mix(in srgb, #22c55e 18%, transparent)',
                        color: '#22c55e',
                        border: '1px solid color-mix(in srgb, #22c55e 38%, transparent)',
                      }}
                    >
                      <CheckCircle2 size={13} />
                      <span>Dépôts Git à jour</span>
                    </span>
                  )
                )}
              </div>

              <div style={{ fontSize: '0.77rem', opacity: 0.72, marginTop: 2 }}>
                Suivi des versions Git en direct, déploiement de nouvelles apps Node/SPA/Python et édition .env
              </div>
            </div>
          </div>

          {data.available && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
              <button
                type="button"
                disabled={jobRunning}
                className="small fill round"
                onClick={openCreateModal}
                style={{ margin: 0 }}
              >
                <Plus size={14} />
                <span>Ajouter une app PM2</span>
              </button>

              {gitAppsCount > 0 && (
                <button
                  type="button"
                  disabled={checkingGit || jobRunning}
                  className="small tonal round"
                  onClick={handleCheckGitUpdates}
                  title="Interroger les dépôts Git distants (git fetch) pour détecter les nouveaux commits"
                  style={{ margin: 0 }}
                >
                  <GitBranch size={14} className={checkingGit ? 'spin' : ''} />
                  <span>Vérifier Git</span>
                </button>
              )}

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

        {/* Live PM2 Git Update / App Creation Console */}
        {data.job?.logs?.length > 0 && (
          <div style={{ marginTop: '0.9rem' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.73rem',
                opacity: 0.75,
                marginBottom: 4,
              }}
            >
              <span className="mono">
                Console PM2 ({data.job.state === 'running' ? 'en cours...' : data.job.state})
              </span>
              {data.job.exitCode !== null && (
                <span className="mono">Code : {data.job.exitCode}</span>
              )}
            </div>
            <pre
              className="mono"
              style={{
                margin: 0,
                padding: '0.85rem 1rem',
                borderRadius: 16,
                background: '#090d16',
                color: '#e2e8f0',
                fontSize: '0.74rem',
                maxHeight: 205,
                overflowY: 'auto',
                whiteSpace: 'pre-wrap',
              }}
            >
              {data.job.logs.join('\n')}
            </pre>
          </div>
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
            const git = proc.gitStatus;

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
                        <span className="chip small round tonal mono" style={{ margin: 0, height: '1.45rem' }}>
                          v{proc.version}
                        </span>
                      )}

                      {/* At-a-glance Git Version Badge */}
                      {git?.updateAvailable ? (
                        <span
                          className="chip small round mono"
                          title={
                            git.latestRemoteMessage
                              ? `Dernier commit distant : ${git.latestRemoteMessage}`
                              : undefined
                          }
                          style={{
                            margin: 0,
                            height: '1.45rem',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            background: '#f59e0b',
                            color: '#111827',
                            border: 'none',
                          }}
                        >
                          <ArrowUpCircle size={12} />
                          <span>
                            Nouvelle version (+{git.behind} commit{git.behind > 1 ? 's' : ''} · {git.localCommit} → {git.remoteCommit})
                          </span>
                        </span>
                      ) : git?.upToDate ? (
                        <span
                          className="chip small round mono"
                          style={{
                            margin: 0,
                            height: '1.45rem',
                            fontSize: '0.7rem',
                            color: '#22c55e',
                            background: 'color-mix(in srgb, #22c55e 14%, transparent)',
                            border: 'none',
                          }}
                        >
                          <Check size={12} />
                          <span>
                            Git à jour ({git.branch} · {git.localCommit})
                          </span>
                        </span>
                      ) : git?.isGit ? (
                        <span className="chip small round mono" style={{ margin: 0, height: '1.45rem', fontSize: '0.7rem' }}>
                          <GitBranch size={12} />
                          <span>{git.branch} · {git.localCommit}</span>
                        </span>
                      ) : null}
                    </div>

                    {git?.updateAvailable && git.latestRemoteMessage && (
                      <div style={{ fontSize: '0.75rem', color: '#fbbf24', marginTop: 4, fontWeight: 600 }}>
                        Dernier commit disponible : « {git.latestRemoteMessage} »
                      </div>
                    )}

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
                        className={`small round ${git?.updateAvailable ? 'fill' : 'border'}`}
                        onClick={() => handleGitUpdate(proc)}
                        title="Exécuter git pull, compiler si nécessaire et redémarrer dans PM2"
                        style={{ margin: 0 }}
                      >
                        <GitPullRequest size={14} />
                        <span>{git?.updateAvailable ? 'Mettre à jour' : 'Git Pull'}</span>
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

                    <button
                      type="button"
                      className="circle small transparent"
                      title="Supprimer de PM2 (et optionnellement ses fichiers)"
                      onClick={() =>
                        setDeleteModal({
                          open: true,
                          proc,
                          deleteFiles: false,
                          deleting: false,
                        })
                      }
                      style={{ margin: 0, color: 'var(--error)' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create New PM2 Application Modal */}
      {createOpen && (
        <div className="m3-modal-backdrop" onClick={() => !creatingApp && setCreateOpen(false)}>
          <div
            className="m3-dialog-box"
            style={{ maxWidth: 700, maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
              <div>
                <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.08rem' }}>
                  Ajouter une nouvelle application PM2
                </h5>
                <div style={{ fontSize: '0.75rem', opacity: 0.72, marginTop: 2 }}>
                  Clone Git ou dossier local, installation & compilation automatique, sauvegarde PM2 et proxy HTTPS
                </div>
              </div>
              <button
                type="button"
                className="circle small transparent"
                onClick={() => setCreateOpen(false)}
                style={{ margin: 0 }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreatePm2App} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {/* Source Type */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                <button
                  type="button"
                  className={`chip round ${sourceType === 'git' ? 'fill' : ''}`}
                  onClick={() => setSourceType('git')}
                  style={{ margin: 0 }}
                >
                  <GitBranch size={14} />
                  <span>Cloner un dépôt Git HTTPS</span>
                </button>
                <button
                  type="button"
                  className={`chip round ${sourceType === 'local' ? 'fill' : ''}`}
                  onClick={() => setSourceType('local')}
                  style={{ margin: 0 }}
                >
                  <FolderOpen size={14} />
                  <span>Dossier local existant sur le RPi</span>
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                    Nom du processus PM2
                  </label>
                  <div className="field border round small" style={{ margin: 0 }}>
                    <input
                      type="text"
                      required
                      placeholder="ex: mon-app-web"
                      value={appName}
                      onChange={(e) => setAppName(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '-'))}
                      className="mono"
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                    Port local de l’application (PORT)
                  </label>
                  <div className="field border round small" style={{ margin: 0 }}>
                    <input
                      type="number"
                      min="1"
                      max="65535"
                      placeholder="ex: 3050"
                      value={appPort}
                      onChange={(e) => setAppPort(e.target.value)}
                      className="mono"
                    />
                  </div>
                </div>
              </div>

              {sourceType === 'git' ? (
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                    URL HTTPS du dépôt Git (cloné dans ~/pm2-apps/&lt;nom&gt;)
                  </label>
                  <div className="field border round small" style={{ margin: 0 }}>
                    <input
                      type="url"
                      required
                      placeholder="https://github.com/utilisateur/mon-projet.git"
                      value={gitUrl}
                      onChange={(e) => setGitUrl(e.target.value)}
                      className="mono"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                    Chemin du dossier sur le RPi (dans votre répertoire personnel ~)
                  </label>
                  <div className="field border round small" style={{ margin: 0 }}>
                    <input
                      type="text"
                      required
                      placeholder="ex: ~/MonProjet ou /home/enzo/MonProjet"
                      value={localDir}
                      onChange={(e) => setLocalDir(e.target.value)}
                      className="mono"
                    />
                  </div>
                </div>
              )}

              {/* Launch Mode */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 5 }}>
                  Mode de démarrage PM2
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <button
                    type="button"
                    className={`chip small round ${launchMode === 'npm-start' ? 'fill' : ''}`}
                    onClick={() => setLaunchMode('npm-start')}
                    style={{ margin: 0 }}
                  >
                    App Node (pnpm start)
                  </button>
                  <button
                    type="button"
                    className={`chip small round ${launchMode === 'static-serve' ? 'fill' : ''}`}
                    onClick={() => setLaunchMode('static-serve')}
                    style={{ margin: 0 }}
                  >
                    Site statique / SPA (pm2 serve)
                  </button>
                  <button
                    type="button"
                    className={`chip small round ${launchMode === 'script' ? 'fill' : ''}`}
                    onClick={() => setLaunchMode('script')}
                    style={{ margin: 0 }}
                  >
                    Script personnalisé (.js / .py)
                  </button>
                </div>
              </div>

              {launchMode === 'static-serve' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                    Sous-dossier statique à servir (compilé via pnpm run build)
                  </label>
                  <div className="field border round small" style={{ margin: 0 }}>
                    <input
                      type="text"
                      required
                      placeholder="dist"
                      value={serveFolder}
                      onChange={(e) => setServeFolder(e.target.value)}
                      className="mono"
                    />
                  </div>
                </div>
              )}

              {launchMode === 'script' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                    Fichier script à exécuter (.js avec Node ou .py avec Python 3)
                  </label>
                  <div className="field border round small" style={{ margin: 0 }}>
                    <input
                      type="text"
                      required
                      placeholder="server.js ou main.py"
                      value={scriptPath}
                      onChange={(e) => setScriptPath(e.target.value)}
                      className="mono"
                    />
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                  Fichier .env (optionnel — permissions 0600)
                </label>
                <textarea
                  value={envContent}
                  onChange={(e) => setEnvContent(e.target.value)}
                  placeholder="NODE_ENV=production&#10;API_URL=..."
                  spellCheck={false}
                  className="mono"
                  style={{
                    width: '100%',
                    minHeight: 72,
                    boxSizing: 'border-box',
                    padding: '0.75rem',
                    borderRadius: 16,
                    background: '#090d16',
                    color: '#e2e8f0',
                    border: '1px solid color-mix(in srgb, var(--outline-variant) 55%, transparent)',
                    fontSize: '0.78rem',
                  }}
                />
              </div>

              {/* Optional Auto-Register on Dashboard + Tailscale HTTPS Serve */}
              {appPort && (
                <div
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: 18,
                    background: 'color-mix(in srgb, var(--surface-container-high) 72%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--outline-variant) 42%, transparent)',
                  }}
                >
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.83rem', fontWeight: 700 }}>
                      <Lock size={15} style={{ color: 'var(--primary)' }} />
                      <span>Publier sur le dashboard avec un proxy HTTPS Tailscale</span>
                    </span>
                    <span className="m3-switch">
                      <input
                        type="checkbox"
                        checked={regEnabled}
                        onChange={(e) => setRegEnabled(e.target.checked)}
                      />
                      <span className="m3-switch-track" />
                    </span>
                  </label>

                  {regEnabled && (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                        gap: '0.65rem',
                        marginTop: '0.8rem',
                      }}
                    >
                      <div>
                        <label style={{ display: 'block', fontSize: '0.71rem', opacity: 0.75, marginBottom: 3 }}>
                          Nom affiché
                        </label>
                        <div className="field border round small" style={{ margin: 0 }}>
                          <input
                            type="text"
                            placeholder={appName || 'Mon App'}
                            value={regDisplayName}
                            onChange={(e) => setRegDisplayName(e.target.value)}
                          />
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.71rem', opacity: 0.75, marginBottom: 3 }}>
                          Port HTTPS Tailscale (vers :{appPort})
                        </label>
                        <div className="field border round small" style={{ margin: 0 }}>
                          <input
                            type="number"
                            min="81"
                            max="65535"
                            required={regEnabled}
                            value={regHttpsPort}
                            onChange={(e) => setRegHttpsPort(e.target.value)}
                            className="mono"
                          />
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.71rem', opacity: 0.75, marginBottom: 3 }}>
                          Catégorie
                        </label>
                        <div className="field border round small" style={{ margin: 0 }}>
                          <input
                            type="text"
                            value={regCategory}
                            onChange={(e) => setRegCategory(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="transparent round"
                  onClick={() => setCreateOpen(false)}
                  style={{ margin: 0 }}
                >
                  Annuler
                </button>
                <button type="submit" disabled={creatingApp} className="fill round" style={{ margin: 0 }}>
                  {creatingApp && <Loader2 size={15} className="spin" />}
                  <span>Installer & Démarrer dans PM2</span>
                </button>
              </div>
            </form>
          </div>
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

      {/* Delete PM2 Process Confirmation Modal */}
      {deleteModal.open && deleteModal.proc && (
        <div
          className="m3-modal-backdrop"
          onClick={() => !deleteModal.deleting && setDeleteModal((p) => ({ ...p, open: false }))}
        >
          <div
            className="m3-dialog-box"
            style={{ maxWidth: 460 }}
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
              <h6 style={{ margin: 0, fontWeight: 700 }}>
                Supprimer "{deleteModal.proc.name}" de PM2 ?
              </h6>
            </div>

            <p style={{ fontSize: '0.83rem', opacity: 0.8, margin: '0 0 0.9rem', lineHeight: 1.45 }}>
              Le processus #{deleteModal.proc.pmId} sera arrêté et retiré de PM2 (avec `pm2 save`).
            </p>

            {deleteModal.proc.projectDir && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  padding: '0.75rem 0.9rem',
                  borderRadius: 14,
                  marginBottom: '1rem',
                  cursor: 'pointer',
                  background: deleteModal.deleteFiles
                    ? 'var(--error-container)'
                    : 'color-mix(in srgb, var(--surface-container-high) 70%, transparent)',
                  color: deleteModal.deleteFiles ? 'var(--on-error-container)' : 'inherit',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                    Supprimer aussi le dossier du projet
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: '0.7rem',
                      opacity: 0.8,
                      marginTop: 2,
                      wordBreak: 'break-all',
                    }}
                  >
                    {deleteModal.proc.projectDir}
                  </div>
                </div>
                <span className="m3-switch" style={{ flexShrink: 0 }}>
                  <input
                    type="checkbox"
                    checked={deleteModal.deleteFiles}
                    onChange={(e) =>
                      setDeleteModal((p) => ({ ...p, deleteFiles: e.target.checked }))
                    }
                  />
                  <span className="m3-switch-track" />
                </span>
              </label>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                disabled={deleteModal.deleting}
                className="transparent round"
                onClick={() => setDeleteModal((p) => ({ ...p, open: false }))}
                style={{ margin: 0 }}
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={deleteModal.deleting}
                className="fill round"
                onClick={handleConfirmDelete}
                style={{ margin: 0, background: 'var(--error)', color: 'var(--on-error)' }}
              >
                {deleteModal.deleting && <Loader2 size={14} className="spin" />}
                <span>
                  {deleteModal.deleteFiles ? 'Supprimer PM2 + fichiers' : 'Supprimer'}
                </span>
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
