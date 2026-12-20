import { useState } from 'react';
import { Lock, User, Eye, EyeOff, ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import { apiFetch } from '../utils/api.js';

export function RunpierBrandLogo({ size = 36 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="15" fill="#0F172A" />
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="13"
        stroke="#38BDF8"
        strokeOpacity="0.32"
        strokeWidth="2"
      />
      <rect x="14" y="14" width="15" height="15" rx="3.5" fill="#38BDF8" />
      <rect x="35" y="14" width="15" height="15" rx="3.5" fill="#10B981" />
      <rect x="14" y="35" width="15" height="15" rx="3.5" fill="#818CF8" />
      <circle cx="42.5" cy="42.5" r="7.5" fill="#F43F5E" />
    </svg>
  );
}

export default function LoginScreen({ initialized, onAuthenticated }) {
  const [username, setUsername] = useState(initialized ? '' : 'enzo');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const isSetup = !initialized;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isSetup) {
      if (password.length < 10) {
        setError('Le mot de passe doit comporter au moins 10 caractères.');
        return;
      }
      if (password !== confirmPassword) {
        setError('La confirmation du mot de passe ne correspond pas.');
        return;
      }
    }

    setBusy(true);
    try {
      const endpoint = isSetup ? '/api/auth/setup' : '/api/auth/login';
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: { username: username.trim(), password },
      });
      onAuthenticated(data.username);
    } catch (err) {
      setError(err.message || 'Échec d’authentification.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white/85 dark:bg-slate-900/85 backdrop-blur-2xl border border-slate-200/90 dark:border-white/10 shadow-2xl p-6 sm:p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <RunpierBrandLogo size={48} />
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {isSetup ? 'Initialisation de Runpier' : 'Connexion à Runpier'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isSetup
                ? 'Créez votre compte administrateur chiffré (Scrypt + session HttpOnly).'
                : 'Accès sécurisé à votre portail et à l’administration du Raspberry Pi 4.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl text-xs font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Identifiant
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                autoComplete="username"
                autoFocus
                placeholder="enzo"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Mot de passe {isSetup && '(10 caractères min.)'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Confirmer le mot de passe
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  placeholder="••••••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold btn-accent shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{isSetup ? 'Activer le compte administrateur' : 'Se connecter'}</span>
          </button>
        </form>

        <div className="pt-3 border-t border-slate-200/70 dark:border-white/8 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>Protection Scrypt · Anti-Bruteforce · Cookie HttpOnly Strict</span>
        </div>
      </div>
    </div>
  );
}
