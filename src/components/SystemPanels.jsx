import { useState } from 'react';
import {
  Cpu,
  Thermometer,
  HardDrive,
  MemoryStick,
  ShieldCheck,
  ShieldOff,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Clock,
  SlidersHorizontal,
  Laptop,
  Smartphone,
  Server,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { formatBytes, formatUptime } from '../utils/format.js';

function CopyChip({ label, value }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <button
      type="button"
      className="chip small round"
      onClick={handleCopy}
      title={`Copier ${value}`}
      style={{ margin: 0 }}
    >
      {label && <span style={{ opacity: 0.6 }}>{label}</span>}
      <span className="mono tabular-nums">{value}</span>
      {copied ? <Check size={12} /> : <Copy size={12} style={{ opacity: 0.65 }} />}
    </button>
  );
}

function PeerIcon({ os }) {
  const lower = String(os || '').toLowerCase();
  if (lower.includes('android') || lower.includes('ios')) return <Smartphone size={14} />;
  if (lower.includes('linux')) return <Server size={14} />;
  return <Laptop size={14} />;
}

export default function SystemPanels({ system, tailscale, onOpenProxyManager }) {
  const [showPeers, setShowPeers] = useState(false);

  const cpuPct = system?.cpu?.percent ?? 0;
  const tempC = system?.cpu?.tempC;
  const memPct = system?.memory?.percent ?? 0;
  const diskPct = system?.disk?.percent ?? 0;
  const lanIp = system?.network?.lanIps?.[0] || null;
  const tsOnline = Boolean(tailscale?.running && tailscale?.self?.online);
  const serveCount = tailscale?.serve?.length || 0;

  return (
    <section className="m3-telemetry-grid">
      {/* Raspberry Pi 4 Telemetry */}
      <article className="m3-glass-card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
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
              <Cpu size={19} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>
                  {system?.hostname || 'Raspberry Pi 4'}
                </span>
                <span
                  className="chip small round"
                  style={{
                    margin: 0,
                    height: '1.45rem',
                    fontSize: '0.72rem',
                    background: 'color-mix(in srgb, #22c55e 18%, transparent)',
                    color: '#22c55e',
                    border: 'none',
                  }}
                >
                  Actif
                </span>
                {system?.cpu?.throttle && !system.cpu.throttle.healthy && (
                  <span
                    className="chip small round"
                    title={`Alimentation : ${system.cpu.throttle.raw}`}
                    style={{ margin: 0, height: '1.45rem', color: 'var(--error)' }}
                  >
                    <AlertTriangle size={12} />
                    <span>Sous-tension</span>
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.77rem', opacity: 0.72 }}>
                {system?.model || 'Chargement matériel...'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
            {lanIp && <CopyChip label="LAN" value={lanIp} />}
            <span
              className="tabular-nums"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: '0.78rem',
                opacity: 0.75,
              }}
            >
              <Clock size={14} />
              {formatUptime(system?.uptimeSeconds)}
            </span>
          </div>
        </div>

        <div className="m3-metrics-row">
          <div className="m3-metric-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', opacity: 0.75 }}>
              <span>CPU</span>
              <Cpu size={14} />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 }}>
              <strong className="tabular-nums" style={{ fontSize: '1.15rem' }}>
                {cpuPct.toFixed(1)}%
              </strong>
              <span style={{ fontSize: '0.7rem', opacity: 0.65 }}>{system?.cpu?.cores || 4} cœurs</span>
            </div>
            <progress value={cpuPct} max="100" style={{ marginTop: 8 }} />
          </div>

          <div className="m3-metric-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', opacity: 0.75 }}>
              <span>Température</span>
              <Thermometer size={14} />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 }}>
              <strong className="tabular-nums" style={{ fontSize: '1.15rem' }}>
                {tempC !== null && tempC !== undefined ? `${tempC.toFixed(1)}°C` : 'N/A'}
              </strong>
              <span style={{ fontSize: '0.7rem', opacity: 0.65 }}>
                {tempC === null || tempC === undefined ? 'Hôte' : tempC >= 72 ? 'Chaud' : 'Optimal'}
              </span>
            </div>
            <progress
              value={tempC ? Math.min(100, Math.max(8, ((tempC - 25) / 60) * 100)) : 0}
              max="100"
              style={{ marginTop: 8 }}
            />
          </div>

          <div className="m3-metric-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', opacity: 0.75 }}>
              <span>RAM</span>
              <MemoryStick size={14} />
            </div>
            <div style={{ marginTop: 4 }}>
              <strong className="tabular-nums" style={{ fontSize: '1.15rem', display: 'block', lineHeight: 1.2 }}>
                {memPct.toFixed(0)}%
              </strong>
              <span className="tabular-nums" style={{ fontSize: '0.7rem', opacity: 0.65 }}>
                {formatBytes(system?.memory?.usedBytes)} / {formatBytes(system?.memory?.totalBytes)}
              </span>
            </div>
            <progress value={memPct} max="100" style={{ marginTop: 6 }} />
          </div>

          <div className="m3-metric-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', opacity: 0.75 }}>
              <span>Stockage</span>
              <HardDrive size={14} />
            </div>
            <div style={{ marginTop: 4 }}>
              <strong className="tabular-nums" style={{ fontSize: '1.15rem', display: 'block', lineHeight: 1.2 }}>
                {diskPct.toFixed(0)}%
              </strong>
              <span className="tabular-nums" style={{ fontSize: '0.7rem', opacity: 0.65 }}>
                {formatBytes(system?.disk?.usedBytes)} / {formatBytes(system?.disk?.totalBytes)}
              </span>
            </div>
            <progress value={diskPct} max="100" style={{ marginTop: 6 }} />
          </div>
        </div>
      </article>

      {/* Tailscale & HTTPS Proxies Card */}
      <article
        className="m3-glass-card"
        style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.65rem',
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
                  background: 'var(--secondary-container)',
                  color: 'var(--on-secondary-container)',
                }}
              >
                {tsOnline ? <ShieldCheck size={19} /> : <ShieldOff size={19} />}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>Tailscale HTTPS</span>
                  <span
                    className="chip small round"
                    style={{
                      margin: 0,
                      height: '1.45rem',
                      fontSize: '0.72rem',
                      background: tsOnline
                        ? 'color-mix(in srgb, #22c55e 18%, transparent)'
                        : 'var(--error-container)',
                      color: tsOnline ? '#22c55e' : 'var(--on-error-container)',
                      border: 'none',
                    }}
                  >
                    {tsOnline ? 'Connecté' : 'Hors ligne'}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: '0.75rem', opacity: 0.72 }}>
                  {tailscale?.self?.dnsName || 'Tailnet Mesh'}
                </div>
              </div>
            </div>

            {tailscale?.self?.ipv4 && <CopyChip label="TS" value={tailscale.self.ipv4} />}
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              marginTop: '1.05rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
              <div>
                <div style={{ fontSize: '0.72rem', opacity: 0.68 }}>Proxies HTTPS</div>
                <div className="tabular-nums" style={{ fontWeight: 700, fontSize: '1.08rem' }}>
                  {serveCount}{' '}
                  <span style={{ fontWeight: 400, fontSize: '0.76rem', opacity: 0.7 }}>actifs</span>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', opacity: 0.68 }}>Appareils</div>
                <div className="tabular-nums" style={{ fontWeight: 700, fontSize: '1.08rem' }}>
                  {tailscale?.peersSummary?.online ?? 0}
                  <span style={{ fontWeight: 400, fontSize: '0.76rem', opacity: 0.7 }}>
                    /{tailscale?.peersSummary?.total ?? 0}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <button
                type="button"
                className="small round tonal"
                onClick={onOpenProxyManager}
                style={{ margin: 0 }}
              >
                <Lock size={14} />
                <span>Proxies</span>
              </button>

              <button
                type="button"
                className="small round border"
                onClick={() => setShowPeers((v) => !v)}
                style={{ margin: 0 }}
                title="Voir les appareils Tailscale"
              >
                <SlidersHorizontal size={14} />
                {showPeers ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>
        </div>

        {showPeers && (
          <div
            style={{
              marginTop: '0.9rem',
              paddingTop: '0.75rem',
              borderTop: '1px solid color-mix(in srgb, var(--outline-variant) 40%, transparent)',
              maxHeight: 165,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.35rem',
            }}
          >
            {tailscale?.peers?.map((peer) => (
              <div
                key={peer.id || peer.ip}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.38rem 0.6rem',
                  borderRadius: 12,
                  background: 'color-mix(in srgb, var(--surface-container-high) 65%, transparent)',
                  fontSize: '0.78rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 99,
                      background: peer.online ? '#22c55e' : '#64748b',
                    }}
                  />
                  <PeerIcon os={peer.os} />
                  <span style={{ fontWeight: 600 }}>{peer.hostName}</span>
                  <span style={{ opacity: 0.55, fontSize: '0.72rem' }}>{peer.os}</span>
                </div>
                <span className="mono tabular-nums" style={{ opacity: 0.75, fontSize: '0.74rem' }}>
                  {peer.ip}
                </span>
              </div>
            ))}
          </div>
        )}
      </article>
    </section>
  );
}
