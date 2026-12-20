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
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';

export default function SystemSecurityTab({ currentUsername, onUsernameChanged, onUpdatesCountChange }) {
  // APT Updates State
  const [updates, setUpdates] = useState(null);
  const [checkingApt, setCheckingApt] = useState(false);
  const [aptError, setAptError] = useState('');

  // Security Audit State
  const [audit, setAudit] = useState(null);
  const [loadingAudit, setLoadingAudit] = useState(true);

  // Active Sessions & Password Form
  const [sessions, setSessions] = useState([]);
  const [newUsername, setNewUsername] = useState(currentUsername || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);
  const [credFeedback, setCredFeedback] = useState({ type: '', text: '' });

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
    loadUpdatesStatus();
    loadAuditAndSessions();
  }, [loadUpdatesStatus, loadAuditAndSessions]);

  // Poll live APT upgrade progress while job is running
  useEffect(() => {
    if (updates?.job?.state !== 'running') return undefined;
    const timer = setInterval(() => {
      loadUpdatesStatus();
    }, 2200);
    return () => clearInterval(timer);
  }, [updates?.job?.state, loadUpdatesStatus]);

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

  const handleUpdateCredentials = async (e) => {
    e.preventDefault();
    setCredFeedback({ type: '', text: '' });
    if (newPassword.length < 10) {
      setCredFeedback({ type: 'error', text: 'Le nouveau mot de passe doit contenir au moins 10 caractères.' });
      return;
    }
    setSavingCreds(true);
    try {
      const res = await apiFetch('/api/auth/password', {
        method: 'PUT',
        body: { currentPassword, newUsername, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      if (onUsernameChanged) onUsernameChanged(res.username);
      setCredFeedback({ type: 'ok', text: 'Identifiants mis à jour et re-chiffrés avec Scrypt.' });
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

  const jobRunning = updates?.job?.state === 'running';
  const pkgCount = updates?.packages?.length || 0;

  return (
    <div className="space-y-5">
      {/* =========================================================
          1. RASPBERRY PI APT SYSTEM UPDATES
          ========================================================= */}
      <section className="p-5 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl badge-accent border flex items-center justify-center">
              <Download className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Mises à jour du Raspberry Pi (APT)
                </h3>
                {updates?.supported && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      pkgCount === 0
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                        : updates.securityCount > 0
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                    }`}
                  >
                    {pkgCount === 0
                      ? 'Système à jour'
                      : `${pkgCount} mise${pkgCount > 1 ? 's' : ''} à jour disponible${pkgCount > 1 ? 's' : ''}`}
                  </span>
                )}
                {updates?.rebootRequired && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    Redémarrage requis
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {!updates
                  ? 'Vérification de l’état des paquets...'
                  : !updates.supported
                    ? 'Exécution locale (Windows) — les mises à jour APT sont actives sur le Raspberry Pi 4.'
                    : updates.securityCount > 0
                      ? `${updates.securityCount} correctif(s) de sécurité Debian / Raspberry Pi OS en attente.`
                      : 'Vérifiez les dépôts Debian/RPi et installez les mises à jour en un clic.'}
              </p>
            </div>
          </div>

          {updates?.supported && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={checkingApt || jobRunning}
                onClick={handleRefreshApt}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingApt ? 'animate-spin' : ''}`} />
                <span>Vérifier APT</span>
              </button>

              {pkgCount > 0 && (
                <button
                  type="button"
                  disabled={jobRunning}
                  onClick={handleStartUpgrade}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold btn-accent shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {jobRunning ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{jobRunning ? 'Mise à jour en cours...' : 'Mettre à jour le RPi'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {aptError && (
          <div className="p-3 rounded-xl text-xs bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            {aptError}
          </div>
        )}

        {/* Live Upgrade Job Console */}
        {updates?.job?.logs?.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
              <span>
                Journal APT ({updates.job.state === 'running' ? 'en cours' : updates.job.state})
              </span>
              {updates.job.exitCode !== null && <span>Code retour : {updates.job.exitCode}</span>}
            </div>
            <pre className="p-3.5 rounded-xl bg-slate-950 text-slate-200 font-mono text-[11px] max-h-56 overflow-y-auto whitespace-pre-wrap leading-relaxed">
              {updates.job.logs.join('\n')}
            </pre>
          </div>
        )}

        {/* Upgradable Packages Table */}
        {pkgCount > 0 && (
          <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200/80 dark:border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-[11px] uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 px-3">Paquet</th>
                  <th className="py-2 px-3">Version actuelle</th>
                  <th className="py-2 px-3">Nouvelle version</th>
                  <th className="py-2 px-3">Canal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/5 bg-white/50 dark:bg-slate-900/40">
                {updates.packages.map((pkg) => (
                  <tr key={pkg.name}>
                    <td className="py-2 px-3 font-mono font-semibold text-slate-900 dark:text-white">
                      {pkg.name}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-500 dark:text-slate-400">
                      {pkg.currentVersion}
                    </td>
                    <td className="py-2 px-3 font-mono text-emerald-600 dark:text-emerald-400">
                      {pkg.newVersion}
                    </td>
                    <td className="py-2 px-3">
                      {pkg.isSecurity ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25">
                          Sécurité
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">{pkg.suite}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* =========================================================
          2. LIVE SECURITY AUDIT
          ========================================================= */}
      <section className="p-5 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Audit de Sécurité en Direct
                </h3>
                {audit && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums border ${
                      audit.score >= 85
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
                    }`}
                  >
                    Score : {audit.score}/100
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Vérification continue du chiffrement TLS, de l’isolation réseau, de SSH, du pare-feu et des sessions
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadAuditAndSessions}
            disabled={loadingAudit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
            <span>Réauditer</span>
          </button>
        </div>

        {audit?.checks && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {audit.checks.map((chk) => (
              <div
                key={chk.id}
                className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-slate-950/50 border border-slate-200/70 dark:border-white/8 flex items-start gap-3"
              >
                {chk.status === 'pass' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : chk.status === 'warn' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {chk.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {chk.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* =========================================================
          3. CREDENTIALS & ACTIVE SESSIONS
          ========================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Update Password Form */}
        <form
          onSubmit={handleUpdateCredentials}
          className="lg:col-span-6 p-5 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 space-y-3.5"
        >
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Modifier les identifiants administrateur
            </h3>
          </div>

          {credFeedback.text && (
            <div
              className={`p-2.5 rounded-xl text-xs font-medium border ${
                credFeedback.type === 'ok'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
              }`}
            >
              {credFeedback.text}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Identifiant
            </label>
            <input
              type="text"
              required
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Mot de passe actuel
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Nouveau mot de passe (10 caractères min.)
            </label>
            <input
              type="password"
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={savingCreds}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold btn-accent shadow-xs cursor-pointer disabled:opacity-50"
          >
            {savingCreds && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Mettre à jour le mot de passe</span>
          </button>
        </form>

        {/* Active Sessions */}
        <div className="lg:col-span-6 p-5 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Laptop className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Sessions actives ({sessions.length})
              </h3>
            </div>

            {sessions.length > 1 && (
              <button
                type="button"
                onClick={handleRevokeOthers}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Révoquer les autres</span>
              </button>
            )}
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/50 border border-slate-200/70 dark:border-white/8 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white font-mono">
                      {s.ip}
                    </span>
                    {s.current && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        Session actuelle
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {s.userAgent || 'Navigateur web'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
