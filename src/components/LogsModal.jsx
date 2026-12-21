import { useEffect, useState } from 'react';
import { X, RefreshCw, Copy, Check, Terminal } from 'lucide-react';

export default function LogsModal({ isOpen, title, subtitle, logs, loading, onRefresh, onClose }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(logs || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="m3-modal-backdrop" onClick={onClose}>
      <div
        className="m3-dialog-box"
        style={{ maxWidth: 780, display: 'flex', flexDirection: 'column', gap: '0.9rem' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--primary-container)',
                color: 'var(--on-primary-container)',
                flexShrink: 0,
              }}
            >
              <Terminal size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h6 style={{ margin: 0, fontWeight: 700, fontSize: '0.98rem' }}>{title}</h6>
              {subtitle && (
                <div className="mono" style={{ fontSize: '0.72rem', opacity: 0.7 }}>
                  {subtitle}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <button
              type="button"
              className="small tonal round"
              onClick={handleCopy}
              style={{ margin: 0 }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>Copier</span>
            </button>
            {onRefresh && (
              <button
                type="button"
                className="small tonal round"
                onClick={onRefresh}
                disabled={loading}
                style={{ margin: 0 }}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} />
                <span>Actualiser</span>
              </button>
            )}
            <button
              type="button"
              className="circle small transparent"
              onClick={onClose}
              style={{ margin: 0 }}
            >
              <X size={17} />
            </button>
          </div>
        </div>

        <pre
          className="mono"
          style={{
            margin: 0,
            padding: '1rem',
            borderRadius: 18,
            background: '#090d16',
            color: '#e2e8f0',
            fontSize: '0.76rem',
            lineHeight: 1.55,
            maxHeight: '62vh',
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
          }}
        >
          {loading && !logs ? 'Chargement des journaux...' : logs || '(Aucune sortie)'}
        </pre>
      </div>
    </div>
  );
}
