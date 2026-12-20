import { useState, useEffect } from 'react';

export default function AppIcon({ icon, name = '', size = 'md' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [icon]);

  const sizeClass = size === 'lg' ? 'sz-lg' : size === 'sm' ? 'sz-sm' : 'sz-md';

  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return (
    <div className={`m3-app-icon ${sizeClass}`}>
      {!icon || failed ? (
        <span style={{ fontWeight: 700, fontSize: size === 'lg' ? '1.05rem' : '0.85rem' }}>
          {initials || '?'}
        </span>
      ) : (
        <img src={icon} alt={name} loading="lazy" onError={() => setFailed(true)} />
      )}
    </div>
  );
}
