import { useState, useEffect } from 'react';

const PALETTES = [
  'from-sky-500/20 to-blue-600/20 text-sky-600 dark:text-sky-300 border-sky-500/25',
  'from-emerald-500/20 to-teal-600/20 text-emerald-600 dark:text-emerald-300 border-emerald-500/25',
  'from-amber-500/20 to-orange-600/20 text-amber-600 dark:text-amber-300 border-amber-500/25',
  'from-indigo-500/20 to-violet-600/20 text-indigo-600 dark:text-indigo-300 border-indigo-500/25',
  'from-rose-500/20 to-pink-600/20 text-rose-600 dark:text-rose-300 border-rose-500/25',
];

function hashIndex(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h % PALETTES.length;
}

export default function AppIcon({ icon, name = '', size = 'md' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [icon]);

  const boxClass =
    size === 'lg'
      ? 'w-14 h-14 rounded-2xl p-2.5'
      : size === 'sm'
        ? 'w-10 h-10 rounded-xl p-2'
        : 'w-12 h-12 rounded-2xl p-2.5';

  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  if (!icon || failed) {
    const palette = PALETTES[hashIndex(name || 'app')];
    return (
      <div
        className={`${boxClass} shrink-0 bg-gradient-to-br border flex items-center justify-center font-semibold tracking-tight select-none ${palette}`}
      >
        <span className={size === 'sm' ? 'text-xs' : 'text-sm'}>{initials || '?'}</span>
      </div>
    );
  }

  return (
    <div
      className={`${boxClass} shrink-0 bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 flex items-center justify-center overflow-hidden`}
    >
      <img
        src={icon}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain"
      />
    </div>
  );
}
