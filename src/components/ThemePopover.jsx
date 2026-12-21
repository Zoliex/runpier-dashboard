import { useState, useRef, useEffect } from 'react';
import { Palette, Sun, Moon, Check, ChevronDown } from 'lucide-react';

export const SEED_THEMES = [
  { id: 'ocean', label: 'Océan', hex: '#38bdf8' },
  { id: 'lavender', label: 'Lavande', hex: '#a78bfa' },
  { id: 'emerald', label: 'Émeraude', hex: '#34d399' },
  { id: 'amber', label: 'Ambre', hex: '#fb923c' },
  { id: 'rose', label: 'Framboise', hex: '#fb7185' },
  { id: 'cyan', label: 'Turquoise', hex: '#2dd4bf' },
];

export default function ThemePopover({ dark, setDark, seedColor, setSeedColor, compact = false }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const current = SEED_THEMES.find((t) => t.hex === seedColor) || SEED_THEMES[0];

  return (
    <div ref={rootRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className="small round border"
        onClick={() => setOpen((v) => !v)}
        title="Apparence et couleur dynamique"
        style={{ margin: 0, height: '2.1rem', padding: compact ? '0 0.65rem' : '0 0.85rem' }}
      >
        <span
          style={{
            width: 12,
            height: 12,
            borderRadius: 99,
            backgroundColor: current.hex,
            display: 'inline-block',
            flexShrink: 0,
          }}
        />
        {!compact && <span style={{ fontSize: '0.8rem' }}>{current.label}</span>}
        {compact ? <Palette size={14} /> : <ChevronDown size={14} />}
      </button>

      {open && (
        <div className="m3-popover-panel">
          <div style={{ fontSize: '0.72rem', fontWeight: 700, opacity: 0.65, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.45rem' }}>
            Apparence
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem', marginBottom: '0.85rem' }}>
            <button
              type="button"
              className={`small round ${!dark ? 'fill' : 'tonal'}`}
              onClick={() => setDark(false)}
              style={{ margin: 0, height: '2rem', fontSize: '0.78rem' }}
            >
              <Sun size={14} />
              <span>Clair</span>
            </button>
            <button
              type="button"
              className={`small round ${dark ? 'fill' : 'tonal'}`}
              onClick={() => setDark(true)}
              style={{ margin: 0, height: '2rem', fontSize: '0.78rem' }}
            >
              <Moon size={14} />
              <span>Sombre</span>
            </button>
          </div>

          <div style={{ fontSize: '0.72rem', fontWeight: 700, opacity: 0.65, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.4rem' }}>
            Couleur BeerCSS
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            {SEED_THEMES.map((item) => {
              const active = item.hex === seedColor;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSeedColor(item.hex);
                    setOpen(false);
                  }}
                  className={`small round ${active ? 'tonal' : 'transparent'}`}
                  style={{
                    margin: 0,
                    width: '100%',
                    boxSizing: 'border-box',
                    justifyContent: 'space-between',
                    padding: '0 0.75rem',
                    height: '2.1rem',
                    fontSize: '0.8rem',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                    <span
                      style={{
                        width: 13,
                        height: 13,
                        borderRadius: 99,
                        backgroundColor: item.hex,
                        display: 'inline-block',
                      }}
                    />
                    <span>{item.label}</span>
                  </span>
                  {active && <Check size={14} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
