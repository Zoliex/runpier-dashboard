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
  Download,
  FileCode2,
  Plus,
  X,
  Check,
  CheckCircle2,
  ArrowUpCircle,
  Layers,
  GitBranch,
  Lock,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import LogsModal from './LogsModal.jsx';

const COMPOSE_TEMPLATES = [
  {
    id: 'generic',
    label: 'Service Web (Nginx)',
    defaultName: 'mon-site',
    localPort: 8090,
    yaml: `services:
  web:
    image: nginx:alpine
    ports:
      - "127.0.0.1:8090:80"
    restart: unless-stopped
`,
  },
  {
    id: 'uptime-kuma',
    label: 'Uptime Kuma',
    defaultName: 'uptime-kuma',
    localPort: 3001,
    yaml: `services:
  uptime-kuma:
    image: louislam/uptime-kuma:1
    ports:
      - "127.0.0.1:3001:3001"
    volumes:
      - ./data:/app/data
    restart: unless-stopped
`,
  },
  {
    id: 'vaultwarden',
    label: 'Vaultwarden',
    defaultName: 'vaultwarden',
    localPort: 8222,
    yaml: `services:
  vaultwarden:
    image: vaultwarden/server:latest
    environment:
      DOMAIN: "https://rpi4.orthrus-betelgeuse.ts.net"
      SIGNUPS_ALLOWED: "false"
    ports:
      - "127.0.0.1:8222:80"
    volumes:
      - ./vw-data:/data
    restart: unless-stopped
`,
  },
  {
    id: 'stirling-pdf',
    label: 'Stirling-PDF',
    defaultName: 'stirling-pdf',
    localPort: 8085,
    yaml: `services:
  stirling-pdf:
    image: frooodle/s-pdf:latest
    ports:
      - "127.0.0.1:8085:8080"
    volumes:
      - ./configs:/configs
    restart: unless-stopped
`,
  },
];

export default function DockerTab({
  suggestedNextPort = 3700,
  onCountChange,
  onUpdatesChange,
  onAppRegistered,
}) {
  const [data, setData] = useState({
    available: true,
    containers: [],
    stacks: [],
    updatesCount: 0,
    checkingUpdates: false,
    job: null,
    error: '',
  });
  const [loading, setLoading] = useState(true);
  const [checkingVersions, setCheckingVersions] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [actionError, setActionError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Logs modal
  const [logModal, setLogModal] = useState({
    open: false,
    id: '',
    name: '',
    logs: '',
    loading: false,
  });

  // Stack Config Editor modal
  const [cfgModal, setCfgModal] = useState({
    open: false,
    stack: null,
    activeFile: '',
    files: [],
    content: '',
    loading: false,
    saving: false,
    error: '',
  });

  // Create New Stack modal
  const [newStackOpen, setNewStackOpen] = useState(false);
  const [newStackSource, setNewStackSource] = useState('compose'); // 'compose' | 'git'
  const [newStackName, setNewStackName] = useState('');
  const [newStackGitUrl, setNewStackGitUrl] = useState('');
  const [newStackCompose, setNewStackCompose] = useState(COMPOSE_TEMPLATES[0].yaml);
  const [newStackEnv, setNewStackEnv] = useState('');
  const [regEnabled, setRegEnabled] = useState(true);
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regLocalPort, setRegLocalPort] = useState('8090');
  const [regHttpsPort, setRegHttpsPort] = useState(String(suggestedNextPort || 3700));
  const [regCategory, setRegCategory] = useState('Conteneurs');
  const [creatingStack, setCreatingStack] = useState(false);

  // Delete Stack / Container Modal
  const [deleteModal, setDeleteModal] = useState({
    open: false,
    kind: 'stack', // 'stack' | 'container'
    target: null,
    deleteFiles: false,
    deleting: false,
  });

  const handleConfirmDelete = async () => {
    if (!deleteModal.target) return;
    setActionError('');
    setSuccessMsg('');
    setDeleteModal((p) => ({ ...p, deleting: true }));
    try {
      let res;
      if (deleteModal.kind === 'stack') {
        res = await apiFetch(
          `/api/docker/stacks/${encodeURIComponent(deleteModal.target.project)}`,
          {
            method: 'DELETE',
            body: { deleteFiles: deleteModal.deleteFiles },
          }
        );
        setSuccessMsg(
          deleteModal.deleteFiles
            ? `Stack "${deleteModal.target.project}" arrêtée et dossier supprimé du disque.`
            : `Stack "${deleteModal.target.project}" arrêtée et démontée (docker compose down).`
        );
      } else {
        res = await apiFetch(
          `/api/docker/containers/${encodeURIComponent(deleteModal.target.id)}`,
          { method: 'DELETE' }
        );
        setSuccessMsg(`Conteneur "${deleteModal.target.name}" supprimé.`);
      }
      setData(res);
      syncParentCounts(res);
      setDeleteModal({ open: false, kind: 'stack', target: null, deleteFiles: false, deleting: false });
    } catch (err) {
      setActionError(err.message || 'Échec de la suppression Docker.');
      setDeleteModal((p) => ({ ...p, deleting: false }));
    }
  };

  const syncParentCounts = useCallback(
    (res) => {
      if (!res) return;
      if (onCountChange && Array.isArray(res.containers)) {
        onCountChange(res.containers.filter((c) => c.state === 'running').length);
      }
      if (onUpdatesChange && typeof res.updatesCount === 'number') {
        onUpdatesChange(res.updatesCount);
      }
    },
    [onCountChange, onUpdatesChange]
  );

  const loadContainers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/docker/containers');
      setData(res);
      syncParentCounts(res);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  }, [syncParentCounts]);

  useEffect(() => {
    loadContainers();
  }, [loadContainers]);

  // Auto-refresh once when background registry digest check completes
  useEffect(() => {
    if (!data.checkingUpdates) return undefined;
    const timer = setTimeout(() => {
      loadContainers();
    }, 3600);
    return () => clearTimeout(timer);
  }, [data.checkingUpdates, loadContainers]);

  // Poll live Docker pull/redeploy job while running
  useEffect(() => {
    if (data.job?.state !== 'running') return undefined;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch('/api/docker/job');
        setData((prev) => ({ ...prev, job: res.job }));
        if (res.job?.state !== 'running') {
          loadContainers();
        }
      } catch {
        // ignore
      }
    }, 1800);
    return () => clearInterval(timer);
  }, [data.job?.state, loadContainers]);

  const handleCheckRemoteVersions = async () => {
    setActionError('');
    setSuccessMsg('');
    setCheckingVersions(true);
    try {
      const res = await apiFetch('/api/docker/check-updates', { method: 'POST' });
      setData(res);
      syncParentCounts(res);
      const count = res.updatesCount || 0;
      setSuccessMsg(
        count > 0
          ? `Vérification terminée : ${count} conteneur(s) disposent d’une image plus récente sur le registre distant.`
          : 'Toutes vos images Docker locales correspondent aux derniers digests distants.'
      );
    } catch (err) {
      setActionError(err.message || 'Impossible de vérifier les registres Docker.');
    } finally {
      setCheckingVersions(false);
    }
  };

  const handleAction = async (container, action) => {
    setActionError('');
    setSuccessMsg('');
    const key = `${container.id}:${action}`;
    setBusyKey(key);
    try {
      const res = await apiFetch(
        `/api/docker/containers/${encodeURIComponent(container.id)}/${action}`,
        { method: 'POST' }
      );
      setData(res);
      syncParentCounts(res);
    } catch (err) {
      setActionError(err.message || 'Échec de l’action Docker.');
    } finally {
      setBusyKey('');
    }
  };

  const handleUpdateStack = async (projectName = null) => {
    setActionError('');
    setSuccessMsg('');
    try {
      const res = await apiFetch('/api/docker/update', {
        method: 'POST',
        body: { projectName },
      });
      setData((prev) => ({ ...prev, job: res.job }));
    } catch (err) {
      setActionError(err.message);
    }
  };

  const openLogs = async (container) => {
    setLogModal({ open: true, id: container.id, name: container.name, logs: '', loading: true });
    try {
      const res = await apiFetch(
        `/api/docker/containers/${encodeURIComponent(container.id)}/logs?lines=100`
      );
      setLogModal((prev) => ({ ...prev, logs: res.logs, loading: false }));
    } catch (err) {
      setLogModal((prev) => ({ ...prev, logs: `Erreur : ${err.message}`, loading: false }));
    }
  };

  const loadStackFile = async (stack, fileName) => {
    setCfgModal((prev) => ({ ...prev, activeFile: fileName, loading: true, error: '' }));
    try {
      const res = await apiFetch(
        `/api/docker/stacks/${encodeURIComponent(stack.project)}/file?name=${encodeURIComponent(fileName)}`
      );
      setCfgModal((prev) => ({
        ...prev,
        activeFile: res.fileName,
        content: res.content || '',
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

  const openStackConfig = (stack) => {
    const fileTabs = Array.from(
      new Set([stack.composeFileName, ...stack.availableFiles, '.env'])
    );
    const initialFile = stack.composeFileName || fileTabs[0];
    setCfgModal({
      open: true,
      stack,
      activeFile: initialFile,
      files: fileTabs,
      content: '',
      loading: true,
      saving: false,
      error: '',
    });
    loadStackFile(stack, initialFile);
  };

  const handleSaveStackConfig = async (redeploy = false) => {
    if (!cfgModal.stack) return;
    setCfgModal((prev) => ({ ...prev, saving: true, error: '' }));
    try {
      const res = await apiFetch(
        `/api/docker/stacks/${encodeURIComponent(cfgModal.stack.project)}/file`,
        {
          method: 'PUT',
          body: {
            fileName: cfgModal.activeFile,
            content: cfgModal.content,
            redeploy,
          },
        }
      );
      setCfgModal((prev) => ({ ...prev, saving: false, open: !redeploy }));
      if (res.job) {
        setData((prev) => ({ ...prev, job: res.job }));
      }
      setSuccessMsg(
        redeploy
          ? `Fichier ${cfgModal.activeFile} validé et redéploiement lancé.`
          : `Fichier ${cfgModal.activeFile} sauvegardé avec succès.`
      );
      loadContainers();
    } catch (err) {
      setCfgModal((prev) => ({ ...prev, saving: false, error: err.message }));
    }
  };

  const openNewStackModal = () => {
    setActionError('');
    setRegHttpsPort(String(suggestedNextPort || 3700));
    setNewStackOpen(true);
  };

  const applyTemplate = (tpl) => {
    setNewStackCompose(tpl.yaml);
    if (!newStackName) {
      setNewStackName(tpl.defaultName);
    }
    if (!regDisplayName) {
      setRegDisplayName(tpl.label);
    }
    setRegLocalPort(String(tpl.localPort));
  };

  const handleCreateNewStack = async (e) => {
    e.preventDefault();
    setActionError('');
    setCreatingStack(true);
    try {
      const res = await apiFetch('/api/docker/stacks', {
        method: 'POST',
        body: {
          projectName: newStackName,
          sourceType: newStackSource,
          gitUrl: newStackSource === 'git' ? newStackGitUrl.trim() : undefined,
          composeContent: newStackSource === 'compose' ? newStackCompose : undefined,
          envContent: newStackEnv,
          registerDashboard: regEnabled
            ? {
                enabled: true,
                name: regDisplayName.trim() || newStackName.trim(),
                localPort: Number(regLocalPort),
                httpsPort: Number(regHttpsPort),
                category: regCategory,
              }
            : { enabled: false },
        },
      });
      setData(res);
      syncParentCounts(res);
      setNewStackOpen(false);
      setNewStackName('');
      setNewStackGitUrl('');
      setNewStackEnv('');
      setRegDisplayName('');
      setSuccessMsg(
        regEnabled
          ? 'Stack Docker Compose déployée et raccourci HTTPS ajouté au dashboard !'
          : 'Nouvelle stack Docker Compose créée et déploiement démarré.'
      );
      if (regEnabled && onAppRegistered) {
        onAppRegistered();
      }
    } catch (err) {
      setActionError(err.message);
    } finally {
      setCreatingStack(false);
    }
  };

  const runningCount = data.containers.filter((c) => c.state === 'running').length;
  const updatesCount = data.updatesCount || 0;
  const isCheckingAny = checkingVersions || data.checkingUpdates;
  const jobRunning = data.job?.state === 'running';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
      {/* Top Docker Summary & Global Actions */}
      <article className="m3-glass-card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.8rem',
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
              <Container size={19} />
            </div>
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                <strong style={{ fontSize: '0.96rem' }}>
                  Docker & Compose ({runningCount}/{data.containers.length} actifs)
                </strong>

                {data.available && data.containers.length > 0 && (
                  isCheckingAny ? (
                    <span className="chip small round" style={{ margin: 0, height: '1.5rem', fontSize: '0.72rem' }}>
                      <Loader2 size={12} className="spin" />
                      <span>Vérification des registres...</span>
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
                        {updatesCount} nouvelle{updatesCount > 1 ? 's' : ''} image{updatesCount > 1 ? 's' : ''} dispo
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
                      <span>Images à jour</span>
                    </span>
                  )
                )}
              </div>

              <div style={{ fontSize: '0.77rem', opacity: 0.72, marginTop: 2 }}>
                Comparaison des digests distants (Docker Hub / GHCR), déploiement Compose et édition .env
              </div>
            </div>
          </div>

          {data.available && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
              <button
                type="button"
                className="small fill round"
                onClick={openNewStackModal}
                style={{ margin: 0 }}
              >
                <Plus size={14} />
                <span>Ajouter Docker Compose</span>
              </button>

              <button
                type="button"
                disabled={isCheckingAny || jobRunning}
                className="small tonal round"
                onClick={handleCheckRemoteVersions}
                title="Comparer les digests SHA-256 locaux avec Docker Hub / GHCR sans télécharger les images"
                style={{ margin: 0 }}
              >
                <RefreshCw size={14} className={isCheckingAny ? 'spin' : ''} />
                <span>Vérifier versions</span>
              </button>

              {data.stacks?.length > 0 && (
                <button
                  type="button"
                  disabled={jobRunning}
                  className={`small round ${updatesCount > 0 ? 'fill' : 'tonal'}`}
                  onClick={() => handleUpdateStack(null)}
                  style={{ margin: 0 }}
                >
                  {jobRunning ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                  <span>
                    {jobRunning
                      ? 'Mise à jour...'
                      : updatesCount > 0
                        ? `Tout mettre à jour (${updatesCount})`
                        : 'Tout mettre à jour'}
                  </span>
                </button>
              )}

              <button
                type="button"
                className="small border round"
                onClick={loadContainers}
                disabled={loading}
                style={{ margin: 0 }}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} />
                <span>Actualiser</span>
              </button>
            </div>
          )}
        </div>

        {/* Live Docker Update / Redeploy Console */}
        {data.job?.logs?.length > 0 && (
          <div style={{ marginTop: '0.95rem' }}>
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
                Console Docker Compose ({data.job.state === 'running' ? 'en cours...' : data.job.state})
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
                maxHeight: 210,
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
          <Container size={28} style={{ opacity: 0.5, marginBottom: 8 }} />
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>Docker non détecté sur cet hôte</div>
          <div style={{ fontSize: '0.78rem', opacity: 0.7, marginTop: 4 }}>
            {data.error || 'Le démon Docker est inaccessible.'}
          </div>
        </article>
      ) : (
        <>
          {/* Stacks Docker Compose (Config Editor & Pull/Update per Stack) */}
          {data.stacks?.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  opacity: 0.7,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  paddingLeft: 4,
                }}
              >
                Stacks Docker Compose ({data.stacks.length})
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
                  gap: '0.85rem',
                }}
              >
                {data.stacks.map((st) => {
                  const hasUpdate = (st.updatesCount || 0) > 0;
                  return (
                    <article key={st.project} className="m3-glass-card">
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
                            <Layers size={16} style={{ color: 'var(--primary)' }} />
                            <strong style={{ fontSize: '0.95rem' }}>{st.project}</strong>
                            <span className="chip small round tabular-nums" style={{ margin: 0, height: '1.4rem', fontSize: '0.7rem' }}>
                              {st.runningCount}/{st.containerCount} actifs
                            </span>

                            {hasUpdate ? (
                              <span
                                className="chip small round"
                                style={{
                                  margin: 0,
                                  height: '1.4rem',
                                  fontSize: '0.69rem',
                                  fontWeight: 700,
                                  background: '#f59e0b',
                                  color: '#111827',
                                  border: 'none',
                                }}
                              >
                                <ArrowUpCircle size={12} />
                                <span>{st.updatesCount} màj dispo</span>
                              </span>
                            ) : st.containerCount > 0 && !isCheckingAny ? (
                              <span
                                className="chip small round"
                                style={{
                                  margin: 0,
                                  height: '1.4rem',
                                  fontSize: '0.69rem',
                                  color: '#22c55e',
                                  background: 'color-mix(in srgb, #22c55e 14%, transparent)',
                                  border: 'none',
                                }}
                              >
                                <Check size={12} />
                                <span>À jour</span>
                              </span>
                            ) : null}
                          </div>
                          <div
                            className="mono"
                            style={{
                              fontSize: '0.72rem',
                              opacity: 0.68,
                              marginTop: 4,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {st.workingDir}
                          </div>
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                          marginTop: '0.9rem',
                          paddingTop: '0.7rem',
                          borderTop: '1px solid color-mix(in srgb, var(--outline-variant) 38%, transparent)',
                        }}
                      >
                        <button
                          type="button"
                          className="small tonal round"
                          onClick={() => openStackConfig(st)}
                          style={{ margin: 0 }}
                        >
                          <FileCode2 size={14} />
                          <span>Config & .env</span>
                        </button>

                        <button
                          type="button"
                          disabled={jobRunning}
                          className={`small round ${hasUpdate ? 'fill' : 'border'}`}
                          onClick={() => handleUpdateStack(st.project)}
                          style={{ margin: 0 }}
                        >
                          <Download size={14} />
                          <span>{hasUpdate ? 'Mettre à jour la stack' : 'Pull & Redéployer'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={jobRunning}
                          className="small border round"
                          title="Supprimer cette stack (et optionnellement ses fichiers)"
                          onClick={() =>
                            setDeleteModal({
                              open: true,
                              kind: 'stack',
                              target: st,
                              deleteFiles: false,
                              deleting: false,
                            })
                          }
                          style={{ margin: 0, color: 'var(--error)' }}
                        >
                          <Trash2 size={14} />
                          <span>Supprimer</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* Individual Containers */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                opacity: 0.7,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                paddingLeft: 4,
              }}
            >
              Conteneurs ({data.containers.length})
            </div>

            {data.containers.map((c) => {
              const isRunning = c.state === 'running';
              const upd = c.updateInfo;
              return (
                <article key={c.fullId || c.id} className="m3-glass-card">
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
                            background: isRunning ? '#22c55e' : '#94a3b8',
                          }}
                        />
                        <strong style={{ fontSize: '0.95rem' }}>{c.name}</strong>
                        <span className="chip small round mono" style={{ margin: 0, height: '1.45rem' }}>
                          {c.id}
                        </span>
                        {c.composeProject && (
                          <span className="chip small round tonal" style={{ margin: 0, height: '1.45rem' }}>
                            {c.composeProject}
                          </span>
                        )}

                        {/* At-a-glance Registry Digest Version Badge */}
                        {upd?.updateAvailable ? (
                          <span
                            className="chip small round mono"
                            title={`Digest local : ${upd.localDigest}\nDigest distant : ${upd.remoteDigest}`}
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
                              Nouvelle image ({upd.localShort} → {upd.remoteShort})
                            </span>
                          </span>
                        ) : upd?.upToDate ? (
                          <span
                            className="chip small round mono"
                            title={`Image à jour (${upd.localDigest})`}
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
                            <span>À jour ({upd.localShort})</span>
                          </span>
                        ) : isCheckingAny ? (
                          <span className="chip small round" style={{ margin: 0, height: '1.45rem', fontSize: '0.68rem', opacity: 0.75 }}>
                            <Loader2 size={11} className="spin" />
                            <span>Vérif...</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="mono" style={{ fontSize: '0.76rem', opacity: 0.72, marginTop: 4 }}>
                        {c.image}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', fontSize: '0.75rem', opacity: 0.75, marginTop: 4 }}>
                        <span>État : {c.status}</span>
                        {c.ports && <span className="mono">Ports : {c.ports}</span>}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                      {upd?.updateAvailable && c.composeProject && (
                        <button
                          type="button"
                          disabled={jobRunning}
                          className="small fill round"
                          onClick={() => handleUpdateStack(c.composeProject)}
                          style={{ margin: 0 }}
                        >
                          <Download size={14} />
                          <span>Mettre à jour</span>
                        </button>
                      )}

                      {!isRunning ? (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          className="small fill round"
                          onClick={() => handleAction(c, 'start')}
                          style={{ margin: 0 }}
                        >
                          {busyKey === `${c.id}:start` ? <Loader2 size={14} className="spin" /> : <Play size={14} />}
                          <span>Démarrer</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            className="small tonal round"
                            onClick={() => handleAction(c, 'restart')}
                            style={{ margin: 0 }}
                          >
                            {busyKey === `${c.id}:restart` ? (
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
                            onClick={() => handleAction(c, 'stop')}
                            style={{ margin: 0, color: 'var(--error)' }}
                          >
                            {busyKey === `${c.id}:stop` ? (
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
                        onClick={() => openLogs(c)}
                        style={{ margin: 0 }}
                      >
                        <FileText size={14} />
                        <span>Logs</span>
                      </button>

                      <button
                        type="button"
                        className="circle small transparent"
                        title="Supprimer ce conteneur (docker rm -f)"
                        onClick={() =>
                          setDeleteModal({
                            open: true,
                            kind: 'container',
                            target: c,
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
        </>
      )}

      {/* Stack Config Editor Modal */}
      {cfgModal.open && cfgModal.stack && (
        <div
          className="m3-modal-backdrop"
          onClick={() => !cfgModal.saving && setCfgModal((p) => ({ ...p, open: false }))}
        >
          <div
            className="m3-dialog-box"
            style={{ maxWidth: 760 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
              <div>
                <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.08rem' }}>
                  Configuration Docker — {cfgModal.stack.project}
                </h5>
                <div className="mono" style={{ fontSize: '0.73rem', opacity: 0.7 }}>
                  {cfgModal.stack.workingDir} (validation YAML automatique + sauvegarde .bak)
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

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.8rem' }}>
              {cfgModal.files.map((fname) => (
                <button
                  key={fname}
                  type="button"
                  className={`chip small round mono ${cfgModal.activeFile === fname ? 'fill' : ''}`}
                  onClick={() => loadStackFile(cfgModal.stack, fname)}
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
                  whiteSpace: 'pre-wrap',
                }}
              >
                {cfgModal.error}
              </div>
            )}

            <textarea
              value={cfgModal.loading ? 'Chargement du fichier...' : cfgModal.content}
              disabled={cfgModal.loading || cfgModal.saving}
              onChange={(e) => setCfgModal((p) => ({ ...p, content: e.target.value }))}
              spellCheck={false}
              className="mono"
              style={{
                width: '100%',
                minHeight: 340,
                boxSizing: 'border-box',
                padding: '0.9rem 1rem',
                borderRadius: 16,
                background: '#090d16',
                color: '#e2e8f0',
                border: '1px solid color-mix(in srgb, var(--outline-variant) 55%, transparent)',
                fontSize: '0.79rem',
                lineHeight: 1.5,
                resize: 'vertical',
              }}
            />

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.95rem' }}>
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
                onClick={() => handleSaveStackConfig(false)}
                style={{ margin: 0 }}
              >
                <span>Enregistrer</span>
              </button>
              <button
                type="button"
                disabled={cfgModal.loading || cfgModal.saving}
                className="fill round"
                onClick={() => handleSaveStackConfig(true)}
                style={{ margin: 0 }}
              >
                {cfgModal.saving && <Loader2 size={15} className="spin" />}
                <span>Enregistrer & Redéployer (up -d)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enhanced New Docker Compose Stack Modal (YAML Templates or Git Repo + Auto HTTPS Proxy) */}
      {newStackOpen && (
        <div className="m3-modal-backdrop" onClick={() => !creatingStack && setNewStackOpen(false)}>
          <div
            className="m3-dialog-box"
            style={{ maxWidth: 720, maxHeight: '90vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
              <div>
                <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.08rem' }}>
                  Ajouter une application Docker Compose
                </h5>
                <div style={{ fontSize: '0.75rem', opacity: 0.72, marginTop: 2 }}>
                  Déploiement isolé dans ~/docker-stacks/&lt;nom&gt; avec validation YAML et proxy HTTPS optionnel
                </div>
              </div>
              <button
                type="button"
                className="circle small transparent"
                onClick={() => setNewStackOpen(false)}
                style={{ margin: 0 }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateNewStack} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {/* Source Mode Toggle */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                <button
                  type="button"
                  className={`chip round ${newStackSource === 'compose' ? 'fill' : ''}`}
                  onClick={() => setNewStackSource('compose')}
                  style={{ margin: 0 }}
                >
                  <FileCode2 size={14} />
                  <span>Éditeur / Modèle YAML</span>
                </button>
                <button
                  type="button"
                  className={`chip round ${newStackSource === 'git' ? 'fill' : ''}`}
                  onClick={() => setNewStackSource('git')}
                  style={{ margin: 0 }}
                >
                  <GitBranch size={14} />
                  <span>Cloner un dépôt Git HTTPS</span>
                </button>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                  Identifiant de la stack (minuscules, chiffres et tirets — créé dans ~/docker-stacks/&lt;nom&gt;)
                </label>
                <div className="field border round small" style={{ margin: 0 }}>
                  <input
                    type="text"
                    required
                    placeholder="ex: uptime-kuma"
                    value={newStackName}
                    onChange={(e) => setNewStackName(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '-'))}
                    className="mono"
                  />
                </div>
              </div>

              {newStackSource === 'git' ? (
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                    URL HTTPS du dépôt Git contenant un docker-compose.yml / compose.yaml
                  </label>
                  <div className="field border round small" style={{ margin: 0 }}>
                    <input
                      type="url"
                      required
                      placeholder="https://github.com/utilisateur/mon-service-docker.git"
                      value={newStackGitUrl}
                      onChange={(e) => setNewStackGitUrl(e.target.value)}
                      className="mono"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', marginBottom: 6 }}>
                    <label style={{ fontSize: '0.75rem', opacity: 0.78 }}>
                      Contenu docker-compose.yml (préférer 127.0.0.1:PORT:PORT)
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                      {COMPOSE_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          className="chip small round"
                          onClick={() => applyTemplate(tpl)}
                          style={{ margin: 0, height: '1.45rem', fontSize: '0.7rem' }}
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    value={newStackCompose}
                    onChange={(e) => setNewStackCompose(e.target.value)}
                    spellCheck={false}
                    className="mono"
                    style={{
                      width: '100%',
                      minHeight: 185,
                      boxSizing: 'border-box',
                      padding: '0.85rem',
                      borderRadius: 16,
                      background: '#090d16',
                      color: '#e2e8f0',
                      border: '1px solid color-mix(in srgb, var(--outline-variant) 55%, transparent)',
                      fontSize: '0.78rem',
                      lineHeight: 1.45,
                    }}
                  />
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                  Variables d’environnement .env (optionnel — permissions 0600)
                </label>
                <textarea
                  value={newStackEnv}
                  onChange={(e) => setNewStackEnv(e.target.value)}
                  placeholder="TZ=Europe/Paris&#10;SECRET_KEY=..."
                  spellCheck={false}
                  className="mono"
                  style={{
                    width: '100%',
                    minHeight: 68,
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
                      gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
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
                          placeholder={newStackName || 'Mon Service'}
                          value={regDisplayName}
                          onChange={(e) => setRegDisplayName(e.target.value)}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.71rem', opacity: 0.75, marginBottom: 3 }}>
                        Port local (127.0.0.1)
                      </label>
                      <div className="field border round small" style={{ margin: 0 }}>
                        <input
                          type="number"
                          min="1"
                          max="65535"
                          required={regEnabled}
                          value={regLocalPort}
                          onChange={(e) => setRegLocalPort(e.target.value)}
                          className="mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.71rem', opacity: 0.75, marginBottom: 3 }}>
                        Port HTTPS Tailscale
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

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="transparent round"
                  onClick={() => setNewStackOpen(false)}
                  style={{ margin: 0 }}
                >
                  Annuler
                </button>
                <button type="submit" disabled={creatingStack} className="fill round" style={{ margin: 0 }}>
                  {creatingStack && <Loader2 size={15} className="spin" />}
                  <span>Valider & Déployer (up -d)</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Docker Stack / Container Modal */}
      {deleteModal.open && deleteModal.target && (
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
                {deleteModal.kind === 'stack'
                  ? `Supprimer la stack "${deleteModal.target.project}" ?`
                  : `Supprimer le conteneur "${deleteModal.target.name}" ?`}
              </h6>
            </div>

            <p style={{ fontSize: '0.83rem', opacity: 0.8, margin: '0 0 0.9rem', lineHeight: 1.45 }}>
              {deleteModal.kind === 'stack'
                ? 'Les conteneurs et réseaux de cette stack seront arrêtés et supprimés (docker compose down).'
                : 'Le conteneur sera arrêté de force et supprimé (docker rm -f).'}
            </p>

            {deleteModal.kind === 'stack' && deleteModal.target.workingDir && (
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
                    Supprimer aussi les fichiers sur le disque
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
                    {deleteModal.target.workingDir}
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
                  {deleteModal.deleteFiles ? 'Supprimer stack + fichiers' : 'Supprimer'}
                </span>
              </button>
            </div>
          </div>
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
