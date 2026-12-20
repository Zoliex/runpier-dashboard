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
      onClick={handleCopy}
      title={`Copier ${value}`}
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs font-mono bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
    >
      {label && <span className="font-sans text-[11px] text-slate-400">{label}</span>}
      <span className="tabular-nums">{value}</span>
      {copied ? (
        <Check className="w-3 h-3 text-emerald-500" />
      ) : (
        <Copy className="w-3 h-3 text-slate-400" />
      )}
    </button>
  );
}

function MetricBar({ percent }) {
  const clamped = Math.max(0, Math.min(100, percent || 0));
  return (
    <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden mt-2">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${clamped}%`, backgroundColor: 'var(--accent)' }}
      />
    </div>
  );
}

function PeerIcon({ os }) {
  const lower = String(os || '').toLowerCase();
  if (lower.includes('android') || lower.includes('ios')) return <Smartphone className="w-3.5 h-3.5 text-slate-400" />;
  if (lower.includes('linux')) return <Server className="w-3.5 h-3.5 text-slate-400" />;
  return <Laptop className="w-3.5 h-3.5 text-slate-400" />;
}

export default function SystemPanels({ system, tailscale, onOpenProxiesTab }) {
  const [showPeers, setShowPeers] = useState(false);

  const cpuPct = system?.cpu?.percent ?? 0;
  const tempC = system?.cpu?.tempC;
  const memPct = system?.memory?.percent ?? 0;
  const diskPct = system?.disk?.percent ?? 0;
  const lanIp = system?.network?.lanIps?.[0] || null;
  const tsOnline = Boolean(tailscale?.running && tailscale?.self?.online);
  const serveCount = tailscale?.serve?.length || 0;

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Raspberry Pi 4 Telemetry */}
      <article className="xl:col-span-7 p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/6">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl badge-accent border flex items-center justify-center">
              <Cpu className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {system?.hostname || 'Raspberry Pi 4'}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Actif
                </span>
                {system?.cpu?.throttle && !system.cpu.throttle.healthy && (
                  <span
                    title={`Alimentation : ${system.cpu.throttle.raw}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                  >
                    <AlertTriangle className="w-3 h-3" />
                    Sous-tension
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs sm:max-w-md">
                {system?.model || 'Chargement matériel...'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lanIp && <CopyChip label="LAN" value={lanIp} />}
            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {formatUptime(system?.uptimeSeconds)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/50 border border-slate-200/60 dark:border-white/5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>CPU</span>
              <Cpu className="w-3.5 h-3.5" />
            </div>
            <div className="mt-1">
              <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                {cpuPct.toFixed(1)}%
              </div>
              <div className="text-[11px] text-slate-400">{system?.cpu?.cores || 4} cœurs</div>
            </div>
            <MetricBar percent={cpuPct} />
          </div>

          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/50 border border-slate-200/60 dark:border-white/5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Température</span>
              <Thermometer className="w-3.5 h-3.5" />
            </div>
            <div className="mt-1">
              <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                {tempC !== null && tempC !== undefined ? `${tempC.toFixed(1)}°C` : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-400">
                {tempC === null || tempC === undefined ? 'Hôte local' : tempC >= 72 ? 'Chaud' : 'Optimal'}
              </div>
            </div>
            <MetricBar percent={tempC ? Math.min(100, Math.max(8, ((tempC - 25) / 60) * 100)) : 0} />
          </div>

          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/50 border border-slate-200/60 dark:border-white/5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>RAM</span>
              <MemoryStick className="w-3.5 h-3.5" />
            </div>
            <div className="mt-1">
              <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                {memPct.toFixed(0)}%
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {formatBytes(system?.memory?.usedBytes)} / {formatBytes(system?.memory?.totalBytes)}
              </div>
            </div>
            <MetricBar percent={memPct} />
          </div>

          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/50 border border-slate-200/60 dark:border-white/5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Stockage</span>
              <HardDrive className="w-3.5 h-3.5" />
            </div>
            <div className="mt-1">
              <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                {diskPct.toFixed(0)}%
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {formatBytes(system?.disk?.usedBytes)} / {formatBytes(system?.disk?.totalBytes)}
              </div>
            </div>
            <MetricBar percent={diskPct} />
          </div>
        </div>
      </article>

      {/* Tailscale Status */}
      <article className="xl:col-span-5 p-4 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 shadow-2xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/6">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl badge-accent border flex items-center justify-center shrink-0">
                {tsOnline ? <ShieldCheck className="w-4 h-4" /> : <ShieldOff className="w-4 h-4" />}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Tailscale</h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                      tsOnline
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                    }`}
                  >
                    {tsOnline ? 'Connecté' : 'Hors ligne'}
                  </span>
                </div>
                <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                  {tailscale?.self?.dnsName || 'Tailnet Mesh'}
                </p>
              </div>
            </div>

            {tailscale?.self?.ipv4 && <CopyChip label="TS" value={tailscale.self.ipv4} />}
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-5">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Proxies HTTPS</div>
                <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                  {serveCount} <span className="text-xs font-normal text-slate-400">routes</span>
                </div>
              </div>

              <div className="pl-4 border-l border-slate-200 dark:border-white/10">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Pairs actifs</div>
                <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                  {tailscale?.peersSummary?.online ?? 0}
                  <span className="text-xs font-normal text-slate-400">
                    /{tailscale?.peersSummary?.total ?? 0}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenProxiesTab}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium badge-accent border transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Gérer proxies</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPeers((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                <span>Appareils</span>
                {showPeers ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {showPeers && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/8 space-y-1 max-h-40 overflow-y-auto">
            {tailscale?.peers?.map((peer) => (
              <div
                key={peer.id || peer.ip}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50/90 dark:bg-slate-950/50 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      peer.online ? 'bg-emerald-500' : 'bg-slate-400/50'
                    }`}
                  />
                  <PeerIcon os={peer.os} />
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {peer.hostName}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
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
