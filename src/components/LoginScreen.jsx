import { useState } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Users,
} from 'lucide-react';
import { apiFetch } from '../utils/api.js';

export function RunpierBrandLogo({ size = 38 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ flexShrink: 0 }}
    >
      <rect width="64" height="64" rx="15" style={{ fill: '#0F172A' }} />
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="13"
        style={{ fill: 'none', stroke: '#38BDF8', strokeOpacity: 0.34, strokeWidth: 2 }}
      />
      <rect x="14" y="14" width="15" height="15" rx="3.5" style={{ fill: '#38BDF8' }} />
      <rect x="35" y="14" width="15" height="15" rx="3.5" style={{ fill: '#10B981' }} />
      <rect x="14" y="35" width="15" height="15" rx="3.5" style={{ fill: '#818CF8' }} />
      <circle cx="42.5" cy="42.5" r="7.5" style={{ fill: '#F43F5E' }} />
    </svg>
  );
}

export default function LoginScreen({
  initialized,
  allowGuestSimple,
  onAuthenticated,
  onEnterAsGuest,
}) {
  const [username, setUsername] = useState(initialized ? '' : 'enzo');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [enableGuest, setEnableGuest] = useState(true);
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
      const payload = isSetup
        ? { username: username.trim(), password, allowGuestSimple: enableGuest }
        : { username: username.trim(), password };
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: payload,
      });
      onAuthenticated({
        userId: data.userId,
        username: data.username,
        role: data.role,
        allowGuestSimple: isSetup ? enableGuest : allowGuestSimple,
      });
    } catch (err) {
      setError(err.message || 'Échec d’authentification.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
    >
      <article
        className="m3-glass-card"
        style={{
          width: '100%',
          maxWidth: 440,
          padding: '2rem 1.85rem !important',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '0.6rem',
            marginBottom: '1.35rem',
          }}
        >
          <RunpierBrandLogo size={48} />
          <div>
            <h5 style={{ margin: 0, fontWeight: 700, fontSize: '1.2rem' }}>
              {isSetup ? 'Initialisation de Runpier' : 'Connexion à Runpier'}
            </h5>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', opacity: 0.74 }}>
              {isSetup
                ? 'Créez le premier compte administrateur chiffré (Scrypt + HttpOnly).'
                : 'Accédez à vos applications et à l’administration du Raspberry Pi 4.'}
            </p>
          </div>
        </div>

        {error && (
          <div
            style={{
              padding: '0.75rem 0.95rem',
              borderRadius: 16,
              marginBottom: '1rem',
              background: 'var(--error-container)',
              color: 'var(--on-error-container)',
              fontSize: '0.81rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', opacity: 0.8, marginBottom: 4 }}>
              Identifiant
            </label>
            <div className="field border round small prefix" style={{ margin: 0 }}>
              <i style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <User size={15} />
              </i>
              <input
                type="text"
                required
                autoComplete="username"
                autoFocus
                placeholder="enzo"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', opacity: 0.8, marginBottom: 4 }}>
              Mot de passe {isSetup && '(10 caractères min.)'}
            </label>
            <div style={{ position: 'relative' }}>
              <div className="field border round small prefix" style={{ margin: 0 }}>
                <i style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Lock size={15} />
                </i>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ paddingRight: '2.6rem' }}
                />
              </div>
              <button
                type="button"
                tabIndex={-1}
                className="circle small transparent"
                onClick={() => setShowPassword((v) => !v)}
                style={{
                  position: 'absolute',
                  right: 6,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  margin: 0,
                  zIndex: 12,
                }}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {isSetup && (
            <>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', opacity: 0.8, marginBottom: 4 }}>
                  Confirmer le mot de passe
                </label>
                <div className="field border round small prefix" style={{ margin: 0 }}>
                  <i style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Lock size={15} />
                  </i>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    placeholder="••••••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  padding: '0.75rem 0.9rem',
                  borderRadius: 16,
                  background: 'var(--surface-container)',
                }}
              >
                <div style={{ fontSize: '0.78rem' }}>
                  <div style={{ fontWeight: 600 }}>Autoriser l’accès Invité</div>
                  <div style={{ fontSize: '0.71rem', opacity: 0.72 }}>
                    Accès en lecture seule au dashboard simple
                  </div>
                </div>
                <label className="m3-switch" style={{ margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={enableGuest}
                    onChange={(e) => setEnableGuest(e.target.checked)}
                  />
                  <span className="m3-switch-track" />
                </label>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={busy}
            className="fill round"
            style={{
              margin: '0.2rem 0 0',
              width: '100%',
              boxSizing: 'border-box',
              height: '2.65rem',
            }}
          >
            {busy && <Loader2 size={16} className="spin" />}
            <span>{isSetup ? 'Activer le compte administrateur' : 'Se connecter'}</span>
          </button>

          {!isSetup && allowGuestSimple && (
            <button
              type="button"
              onClick={onEnterAsGuest}
              className="tonal round"
              style={{
                margin: 0,
                width: '100%',
                boxSizing: 'border-box',
                height: '2.55rem',
              }}
            >
              <Users size={16} />
              <span>Continuer en tant qu’invité (Dashboard simple)</span>
            </button>
          )}
        </form>

        <div
          style={{
            marginTop: '1.25rem',
            paddingTop: '0.9rem',
            borderTop: '1px solid color-mix(in srgb, var(--outline-variant) 42%, transparent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.45rem',
            fontSize: '0.72rem',
            opacity: 0.72,
          }}
        >
          <ShieldCheck size={14} style={{ color: '#22c55e' }} />
          <span>Scrypt N=16384 · Anti-Bruteforce · Session HttpOnly Strict</span>
        </div>
      </article>
    </div>
  );
}
