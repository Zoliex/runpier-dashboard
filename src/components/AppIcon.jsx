import { useState, useEffect } from 'react';

export default function AppIcon({ icon, name = '', size = 'md' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [icon]);

  const px = size === 'lg' ? 52 : size === 'sm' ? 34 : 42;

  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  if (!icon || failed) {
    return (
      <div
        className="m3-app-icon-fallback"
        style={{
          width: px,
          height: px,
          borderRadius: size === 'lg' ? 14 : 10,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'color-mix(in srgb, var(--primary-container) 75%, var(--surface-container-high))',
          color: 'var(--on-primary-container)',
          fontWeight: 700,
          fontSize: size === 'lg' ? '1.05rem' : '0.82rem',
          flexShrink: 0,
        }}
      >
        <span>{initials || '?'}</span>
      </div>
    );
  }

  return (
    <div
      style={{
        width: px,
        height: px,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        borderRadius: 0,
      }}
    >
      <img
        src={icon}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          borderRadius: 0,
          filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.18))',
        }}
      />
    </div>
  );
}
