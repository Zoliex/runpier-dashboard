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
  Layers,
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import LogsModal from './LogsModal.jsx';

const DEFAULT_NEW_COMPOSE = `services:
  app:
    image: nginx:alpine
    ports:
      - "127.0.0.1:8090:80"
    restart: unless-stopped
`;

export default function DockerTab({ onCountChange }) {
  const [data, setData] = useState({
    available: true,
    containers: [],
    stacks: [],
    job: null,
    error: '',
  });
  const [loading, setLoading] = useState(true);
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
  const [newStackName, setNewStackName] = useState('');
  const [newStackCompose, setNewStackCompose] = useState(DEFAULT_NEW_COMPOSE);
  const [newStackEnv, setNewStackEnv] = useState('');
  const [creatingStack, setCreatingStack] = useState(false);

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
      if (onCountChange && Array.isArray(res.containers)) {
        onCountChange(res.containers.filter((c) => c.state === 'running').length);
      }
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

  const handleCreateNewStack = async (e) => {
    e.preventDefault();
    setActionError('');
    setCreatingStack(true);
    try {
      const res = await apiFetch('/api/docker/stacks', {
        method: 'POST',
        body: {
          projectName: newStackName,
          composeContent: newStackCompose,
          envContent: newStackEnv,
        },
      });
      setData(res);
      setNewStackOpen(false);
      setNewStackName('');
      setNewStackEnv('');
      setSuccessMsg('Nouvelle stack Docker Compose créée et déploiement démarré.');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setCreatingStack(false);
    }
  };

  const runningCount = data.containers.filter((c) => c.state === 'running').length;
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
              <strong style={{ fontSize: '0.96rem' }}>
                Docker & Compose ({runningCount}/{data.containers.length} conteneurs actifs)
              </strong>
              <div style={{ fontSize: '0.77rem', opacity: 0.72 }}>
                Mise à jour d’images (Pull & Up), édition des fichiers docker-compose / .env et journaux
              </div>
            </div>
          </div>

          {data.available && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
              <button
                type="button"
                className="small tonal round"
                onClick={() => setNewStackOpen(true)}
                style={{ margin: 0 }}
              >
                <Plus size={14} />
                <span>Nouvelle stack</span>
              </button>

              {data.stacks?.length > 0 && (
                <button
                  type="button"
                  disabled={jobRunning}
                  className="small fill round"
                  onClick={() => handleUpdateStack(null)}
                  style={{ margin: 0 }}
                >
                  {jobRunning ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                  <span>{jobRunning ? 'Mise à jour...' : 'Tout mettre à jour'}</span>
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
              <div style={{ fontSize: '0.78rem', fontWeight: 700, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.04em', paddingLeft: 4 }}>
                Stacks Docker Compose ({data.stacks.length})
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                  gap: '0.85rem',
                }}
              >
                {data.stacks.map((st) => (
                  <article key={st.project} className="m3-glass-card">
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Layers size={16} style={{ color: 'var(--primary)' }} />
                          <strong style={{ fontSize: '0.95rem' }}>{st.project}</strong>
                          <span className="chip small round tabular-nums" style={{ margin: 0, height: '1.4rem', fontSize: '0.7rem' }}>
                            {st.runningCount}/{st.containerCount} actifs
                          </span>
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
                        className="small border round"
                        onClick={() => handleUpdateStack(st.project)}
                        style={{ margin: 0 }}
                      >
                        <Download size={14} />
                        <span>Pull & Mettre à jour</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          {/* Individual Containers */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.04em', paddingLeft: 4 }}>
              Conteneurs ({data.containers.length})
            </div>

            {data.containers.map((c) => {
              const isRunning = c.state === 'running';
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
                          <span className="chip small round fill" style={{ margin: 0, height: '1.45rem' }}>
                            {c.composeProject}
                          </span>
                        )}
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

            {/* File Selector Chips */}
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

      {/* New Docker Compose Stack Modal */}
      {newStackOpen && (
        <div className="m3-modal-backdrop" onClick={() => setNewStackOpen(false)}>
          <div
            className="m3-dialog-box"
            style={{ maxWidth: 700 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
              <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.08rem' }}>
                Déployer une nouvelle stack Docker Compose
              </h5>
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
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                  Nom du projet (créé dans ~/docker-stacks/&lt;nom&gt;)
                </label>
                <div className="field border round small" style={{ margin: 0 }}>
                  <input
                    type="text"
                    required
                    placeholder="ex: uptime-kuma"
                    value={newStackName}
                    onChange={(e) => setNewStackName(e.target.value)}
                    className="mono"
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                  docker-compose.yml
                </label>
                <textarea
                  value={newStackCompose}
                  onChange={(e) => setNewStackCompose(e.target.value)}
                  spellCheck={false}
                  className="mono"
                  style={{
                    width: '100%',
                    minHeight: 200,
                    boxSizing: 'border-box',
                    padding: '0.85rem',
                    borderRadius: 16,
                    background: '#090d16',
                    color: '#e2e8f0',
                    border: '1px solid color-mix(in srgb, var(--outline-variant) 55%, transparent)',
                    fontSize: '0.78rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', opacity: 0.78, marginBottom: 4 }}>
                  Variables .env (optionnel)
                </label>
                <textarea
                  value={newStackEnv}
                  onChange={(e) => setNewStackEnv(e.target.value)}
                  placeholder="KEY=valeur"
                  spellCheck={false}
                  className="mono"
                  style={{
                    width: '100%',
                    minHeight: 80,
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
                  <span>Valider & Déployer</span>
                </button>
              </div>
            </form>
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
