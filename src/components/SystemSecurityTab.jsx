import { useState, useEffect, useCallback } from 'react';
import {
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Loader2,
  Laptop,
  LogOut,
  GitBranch,
  ArrowUpCircle,
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';

export default function SystemSecurityTab({ onUpdatesCountChange, onSelfGitChange }) {
  // Runpier Self Git Repo State
  const [selfGit, setSelfGit] = useState(null);
  const [checkingGit, setCheckingGit] = useState(false);
  const [gitError, setGitError] = useState('');

  // APT System Updates
  const [updates, setUpdates] = useState(null);
  const [checkingApt, setCheckingApt] = useState(false);
  const [aptError, setAptError] = useState('');

  const [audit, setAudit] = useState(null);
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [sessions, setSessions] = useState([]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);
  const [credFeedback, setCredFeedback] = useState({ type: '', text: '' });

  const loadSelfGitStatus = useCallback(async () => {
    try {
      const res = await apiFetch('/api/git/self');
      setSelfGit(res);
      if (onSelfGitChange && res.repo) {
        onSelfGitChange(Boolean(res.repo.updateAvailable), res.repo.behind || 0);
      }
    } catch (err) {
      setGitError(err.message);
    }
  }, [onSelfGitChange]);

  const loadUpdatesStatus = useCallback(async () => {
    try {
      const res = await apiFetch('/api/updates/status');
      setUpdates(res);
      if (onUpdatesCountChange && Array.isArray(res.packages)) {
        onUpdatesCountChange(res.packages.length, res.securityCount > 0);
      }
    } catch (err) {
      setAptError(err.message);
    }
  }, [onUpdatesCountChange]);

  const loadAuditAndSessions = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const [auditRes, sessRes] = await Promise.all([
        apiFetch('/api/security/audit'),
        apiFetch('/api/auth/sessions'),
      ]);
      setAudit(auditRes);
      setSessions(Array.isArray(sessRes.sessions) ? sessRes.sessions : []);
    } catch {
      // ignore
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    loadSelfGitStatus();
    loadUpdatesStatus();
    loadAuditAndSessions();
  }, [loadSelfGitStatus, loadUpdatesStatus, loadAuditAndSessions]);

  useEffect(() => {
    if (selfGit?.job?.state !== 'running') return undefined;
    const timer = setInterval(() => {
      loadSelfGitStatus();
    }, 1800);
    return () => clearInterval(timer);
  }, [selfGit?.job?.state, loadSelfGitStatus]);

  useEffect(() => {
    if (updates?.job?.state !== 'running') return undefined;
    const timer = setInterval(() => {
      loadUpdatesStatus();
    }, 2200);
    return () => clearInterval(timer);
  }, [updates?.job?.state, loadUpdatesStatus]);

  const handleCheckSelfGit = async () => {
    setGitError('');
    setCheckingGit(true);
    try {
      const res = await apiFetch('/api/git/self/check', { method: 'POST' });
      setSelfGit(res);
      if (onSelfGitChange && res.repo) {
        onSelfGitChange(Boolean(res.repo.updateAvailable), res.repo.behind || 0);
      }
    } catch (err) {
      setGitError(err.message);
    } finally {
      setCheckingGit(false);
    }
  };

  const handleStartSelfUpdate = async () => {
    setGitError('');
    try {
      const res = await apiFetch('/api/git/self/update', { method: 'POST' });
      setSelfGit((prev) => ({ ...(prev || {}), job: res.job }));
    } catch (err) {
      setGitError(err.message);
    }
  };

  const handleRefreshApt = async () => {
    setAptError('');
    setCheckingApt(true);
    try {
      const res = await apiFetch('/api/updates/check', { method: 'POST' });
      setUpdates(res);
      if (onUpdatesCountChange && Array.isArray(res.packages)) {
        onUpdatesCountChange(res.packages.length, res.securityCount > 0);
      }
      loadAuditAndSessions();
    } catch (err) {
      setAptError(err.message);
    } finally {
      setCheckingApt(false);
    }
  };

  const handleStartUpgrade = async () => {
    setAptError('');
    try {
      const res = await apiFetch('/api/updates/upgrade', { method: 'POST' });
      setUpdates((prev) => ({ ...(prev || {}), job: res.job }));
    } catch (err) {
      setAptError(err.message);
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setCredFeedback({ type: '', text: '' });
    if (newPassword.length < 10) {
      setCredFeedback({
        type: 'error',
        text: 'Le nouveau mot de passe doit contenir au moins 10 caractères.',
      });
      return;
    }
    setSavingCreds(true);
    try {
      await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setCredFeedback({ type: 'ok', text: 'Votre mot de passe a été mis à jour avec Scrypt.' });
    } catch (err) {
      setCredFeedback({ type: 'error', text: err.message });
    } finally {
      setSavingCreds(false);
    }
  };

  const handleRevokeOthers = async () => {
    try {
      const res = await apiFetch('/api/auth/sessions/revoke-others', { method: 'POST' });
      setSessions(Array.isArray(res.sessions) ? res.sessions : []);
    } catch {
      // ignore
    }
  };

  const repo = selfGit?.repo;
  const selfJobRunning = selfGit?.job?.state === 'running';
  const jobRunning = updates?.job?.state === 'running';
  const pkgCount = updates?.packages?.length || 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* 0. Runpier Dashboard Git Repository Version & Self-Update */}
      <article className="m3-glass-card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem',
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
              <GitBranch size={19} />
            </div>
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                <strong style={{ fontSize: '0.96rem' }}>Version de Runpier Dashboard (Dépôt Git)</strong>

                {repo && (
                  <>
                    <span className="chip small round mono" style={{ margin: 0, height: '1.45rem', fontSize: '0.71rem' }}>
                      {repo.branch} · {repo.localCommit}
                    </span>

                    {repo.updateAvailable ? (
                      <span
                        className="chip small round mono"
                        style={{
                          margin: 0,
                          height: '1.45rem',
                          fontSize: '0.71rem',
                          fontWeight: 700,
                          background: '#f59e0b',
                          color: '#111827',
                          border: 'none',
                        }}
                      >
                        <ArrowUpCircle size={12} />
                        <span>
                          Nouvelle version (+{repo.behind} commit{repo.behind > 1 ? 's' : ''} → {repo.remoteCommit})
                        </span>
                      </span>
                    ) : repo.upToDate ? (
                      <span
                        className="chip small round"
                        style={{
                          margin: 0,
                          height: '1.45rem',
                          fontSize: '0.71rem',
                          fontWeight: 600,
                          background: 'color-mix(in srgb, #22c55e 18%, transparent)',
                          color: '#22c55e',
                          border: '1px solid color-mix(in srgb, #22c55e 38%, transparent)',
                        }}
                      >
                        <CheckCircle2 size={12} />
                        <span>À jour avec GitHub</span>
                      </span>
                    ) : null}
                  </>
                )}
              </div>

              <div style={{ fontSize: '0.76rem', opacity: 0.74, marginTop: 2 }}>
                {repo?.updateAvailable && repo.latestRemoteMessage
                  ? `Dernier commit distant : « ${repo.latestRemoteMessage} »`
                  : repo?.remoteUrl
                    ? `Source : ${repo.remoteUrl}`
                    : 'Vérification du dépôt Git de Runpier Dashboard...'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
            <button
              type="button"
              disabled={checkingGit || selfJobRunning}
              className="small tonal round"
              onClick={handleCheckSelfGit}
              style={{ margin: 0 }}
            >
              <RefreshCw size={14} className={checkingGit ? 'spin' : ''} />
              <span>Vérifier GitHub</span>
            </button>

            {repo?.hasUpstream && (
              <button
                type="button"
                disabled={selfJobRunning}
                className={`small round ${repo.updateAvailable ? 'fill' : 'border'}`}
                onClick={handleStartSelfUpdate}
                style={{ margin: 0 }}
              >
                {selfJobRunning ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                <span>
                  {selfJobRunning
                    ? 'Mise à jour...'
                    : repo.updateAvailable
                      ? 'Mettre à jour Runpier'
                      : 'Pull & Recompiler'}
                </span>
              </button>
            )}
          </div>
        </div>

        {gitError && (
          <div
            style={{
              marginTop: '0.85rem',
              padding: '0.7rem 0.9rem',
              borderRadius: 14,
              background: 'var(--error-container)',
              color: 'var(--on-error-container)',
              fontSize: '0.8rem',
            }}
          >
            {gitError}
          </div>
        )}

        {selfGit?.job?.logs?.length > 0 && (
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
            {selfGit.job.logs.join('\n')}
          </pre>
        )}
      </article>

      {/* 1. APT System Updates */}
      <article className="m3-glass-card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem',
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
              <Download size={19} />
            </div>
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
                <strong style={{ fontSize: '0.96rem' }}>Mises à jour du Raspberry Pi (APT)</strong>
                {updates?.supported && (
                  <span
                    className={`chip small round ${pkgCount === 0 ? '' : 'fill'}`}
                    style={{ margin: 0, height: '1.45rem', fontSize: '0.72rem' }}
                  >
                    {pkgCount === 0
                      ? 'À jour'
                      : `${pkgCount} mise${pkgCount > 1 ? 's' : ''} à jour`}
                  </span>
                )}
                {updates?.rebootRequired && (
                  <span
                    className="chip small round"
                    style={{
                      margin: 0,
                      height: '1.45rem',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: '#f59e0b',
                      color: '#111827',
                      border: 'none',
                    }}
                  >
                    Redémarrage requis
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.77rem', opacity: 0.74, marginTop: 2 }}>
                {!updates
                  ? 'Vérification des paquets...'
                  : !updates.supported
                    ? 'Hôte local Windows — les mises à jour APT s’exécutent sur le Raspberry Pi 4.'
                    : updates.securityCount > 0
                      ? `${updates.securityCount} correctif(s) de sécurité en attente d’installation.`
                      : 'Vérifiez les dépôts Debian/RPi et lancez la mise à jour système en 1 clic.'}
              </div>
            </div>
          </div>

          {updates?.supported && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <button
                type="button"
                disabled={checkingApt || jobRunning}
                className="small tonal round"
                onClick={handleRefreshApt}
                style={{ margin: 0 }}
              >
                <RefreshCw size={14} className={checkingApt ? 'spin' : ''} />
                <span>Vérifier APT</span>
              </button>

              {pkgCount > 0 && (
                <button
                  type="button"
                  disabled={jobRunning}
                  className="small fill round"
                  onClick={handleStartUpgrade}
                  style={{ margin: 0 }}
                >
                  {jobRunning ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
                  <span>{jobRunning ? 'Mise à jour...' : 'Mettre à jour le RPi'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {aptError && (
          <div
            style={{
              marginTop: '0.85rem',
              padding: '0.7rem 0.9rem',
              borderRadius: 14,
              background: 'var(--error-container)',
              color: 'var(--on-error-container)',
              fontSize: '0.8rem',
            }}
          >
            {aptError}
          </div>
        )}

        {updates?.job?.logs?.length > 0 && (
          <pre
            className="mono"
            style={{
              marginTop: '0.9rem',
              marginBottom: 0,
              padding: '0.9rem',
              borderRadius: 16,
              background: '#090d16',
              color: '#e2e8f0',
              fontSize: '0.74rem',
              maxHeight: 220,
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
            }}
          >
            {updates.job.logs.join('\n')}
          </pre>
        )}

        {pkgCount > 0 && (
          <div style={{ marginTop: '0.95rem', maxHeight: 240, overflowY: 'auto' }}>
            <table className="stripes" style={{ fontSize: '0.78rem' }}>
              <thead>
                <tr>
                  <th>Paquet</th>
                  <th>Actuelle</th>
                  <th>Nouvelle</th>
                  <th>Canal</th>
                </tr>
              </thead>
              <tbody>
                {updates.packages.map((pkg) => (
                  <tr key={pkg.name}>
                    <td className="mono" style={{ fontWeight: 600 }}>{pkg.name}</td>
                    <td className="mono" style={{ opacity: 0.72 }}>{pkg.currentVersion}</td>
                    <td className="mono" style={{ color: '#22c55e' }}>{pkg.newVersion}</td>
                    <td>
                      {pkg.isSecurity ? (
                        <span
                          className="chip small round"
                          style={{
                            margin: 0,
                            height: '1.4rem',
                            background: 'var(--error-container)',
                            color: 'var(--on-error-container)',
                            border: 'none',
                          }}
                        >
                          Sécurité
                        </span>
                      ) : (
                        <span style={{ opacity: 0.7 }}>{pkg.suite}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>

      {/* 2. Live Security Audit */}
      <article className="m3-glass-card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            marginBottom: '0.95rem',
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
                background: 'color-mix(in srgb, #22c55e 20%, transparent)',
                color: '#22c55e',
              }}
            >
              <ShieldCheck size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <strong style={{ fontSize: '0.96rem' }}>Audit de Sécurité en Direct</strong>
                {audit && (
                  <span className="chip small round fill tabular-nums" style={{ margin: 0, height: '1.45rem' }}>
                    Score : {audit.score}/100
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.76rem', opacity: 0.72 }}>
                Contrôle TLS Tailscale, SSH, pare-feu nftables, permissions et en-têtes CSP/CSRF
              </div>
            </div>
          </div>

          <button
            type="button"
            className="small tonal round"
            onClick={loadAuditAndSessions}
            disabled={loadingAudit}
            style={{ margin: 0 }}
          >
            <RefreshCw size={14} className={loadingAudit ? 'spin' : ''} />
            <span>Réauditer</span>
          </button>
        </div>

        {audit?.checks && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
              gap: '0.7rem',
            }}
          >
            {audit.checks.map((chk) => (
              <div
                key={chk.id}
                style={{
                  padding: '0.85rem 0.95rem',
                  borderRadius: 18,
                  background: 'color-mix(in srgb, var(--surface-container-high) 70%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--outline-variant) 38%, transparent)',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.65rem',
                }}
              >
                {chk.status === 'pass' ? (
                  <CheckCircle2 size={17} style={{ color: '#22c55e', flexShrink: 0, marginTop: 2 }} />
                ) : chk.status === 'warn' ? (
                  <AlertTriangle size={17} style={{ color: '#f59e0b', flexShrink: 0, marginTop: 2 }} />
                ) : (
                  <ShieldAlert size={17} style={{ color: 'var(--error)', flexShrink: 0, marginTop: 2 }} />
                )}
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{chk.title}</div>
                  <div style={{ fontSize: '0.74rem', opacity: 0.75, marginTop: 3, lineHeight: 1.4 }}>
                    {chk.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </article>

      {/* 3. Own Password & Active Sessions */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '1.05rem',
        }}
      >
        <article className="m3-glass-card">
          <form onSubmit={handleUpdatePassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <KeyRound size={17} style={{ color: 'var(--primary)' }} />
              <strong style={{ fontSize: '0.92rem' }}>Changer mon mot de passe</strong>
            </div>

            {credFeedback.text && (
              <div
                style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: 14,
                  fontSize: '0.78rem',
                  background:
                    credFeedback.type === 'ok'
                      ? 'color-mix(in srgb, #22c55e 16%, var(--surface-container))'
                      : 'var(--error-container)',
                  color: credFeedback.type === 'ok' ? 'var(--on-surface)' : 'var(--on-error-container)',
                }}
              >
                {credFeedback.text}
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', opacity: 0.75, marginBottom: 4 }}>
                Mot de passe actuel
              </label>
              <div className="field border round small" style={{ margin: 0 }}>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', opacity: 0.75, marginBottom: 4 }}>
                Nouveau mot de passe (10 caractères min.)
              </label>
              <div className="field border round small" style={{ margin: 0 }}>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
            </div>

            <div>
              <button type="submit" disabled={savingCreds} className="small fill round" style={{ margin: 0 }}>
                {savingCreds && <Loader2 size={14} className="spin" />}
                <span>Mettre à jour</span>
              </button>
            </div>
          </form>
        </article>

        <article className="m3-glass-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Laptop size={17} style={{ color: 'var(--primary)' }} />
              <strong style={{ fontSize: '0.92rem' }}>Sessions actives ({sessions.length})</strong>
            </div>

            {sessions.length > 1 && (
              <button
                type="button"
                className="small border round"
                onClick={handleRevokeOthers}
                style={{ margin: 0, color: 'var(--error)' }}
              >
                <LogOut size={13} />
                <span>Révoquer les autres</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: 220, overflowY: 'auto' }}>
            {sessions.map((s) => (
              <div
                key={s.id}
                style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: 14,
                  background: 'color-mix(in srgb, var(--surface-container-high) 70%, transparent)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <strong style={{ fontSize: '0.8rem' }}>{s.username}</strong>
                  <span className="mono" style={{ fontSize: '0.75rem', opacity: 0.75 }}>
                    ({s.ip})
                  </span>
                  {s.current && (
                    <span className="chip small round fill" style={{ margin: 0, height: '1.35rem', fontSize: '0.68rem' }}>
                      Actuelle
                    </span>
                  )}
                </div>
                <div
                  style={{
                    fontSize: '0.71rem',
                    opacity: 0.68,
                    marginTop: 2,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {s.userAgent || 'Navigateur web'}
                </div>
              </div>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}
