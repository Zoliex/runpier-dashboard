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
  Network,
  Laptop,
  Smartphone,
  Server,
  AlertTriangle,
} from 'lucide-react';
import { formatBytes, formatUptime } from '../utils/format.js';

function CopyChip({ label, value }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;

  const handleCopy = async (e) => {
    e.stopPropagation();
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
      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-mono bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
    >
      {label && <span className="text-slate-400 dark:text-slate-500 font-sans">{label}</span>}
      <span className="tabular-nums">{value}</span>
      {copied ? (
        <Check className="w-3 h-3 text-emerald-500" />
      ) : (
        <Copy className="w-3 h-3 text-slate-400 opacity-75" />
      )}
    </button>
  );
}

function MetricBar({ percent, colorClass = 'bg-sky-500' }) {
  const clamped = Math.max(0, Math.min(100, percent || 0));
  return (
    <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden mt-2">
      <div
        className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

function PeerOsIcon({ os }) {
  const lower = String(os || '').toLowerCase();
  if (lower.includes('android') || lower.includes('ios')) {
    return <Smartphone className="w-3.5 h-3.5 text-slate-400" />;
  }
  if (lower.includes('linux')) {
    return <Server className="w-3.5 h-3.5 text-slate-400" />;
  }
  return <Laptop className="w-3.5 h-3.5 text-slate-400" />;
}

export default function SystemPanels({ system, tailscale }) {
  const [showPeers, setShowPeers] = useState(false);

  const cpuPct = system?.cpu?.percent ?? 0;
  const tempC = system?.cpu?.tempC;
  const memPct = system?.memory?.percent ?? 0;
  const diskPct = system?.disk?.percent ?? 0;

  const tempColor =
    tempC === null || tempC === undefined
      ? 'text-slate-400'
      : tempC >= 75
        ? 'text-rose-500'
        : tempC >= 62
          ? 'text-amber-500'
          : 'text-emerald-500';

  const tempBarColor =
    tempC === null || tempC === undefined
      ? 'bg-slate-400'
      : tempC >= 75
        ? 'bg-rose-500'
        : tempC >= 62
          ? 'bg-amber-500'
          : 'bg-emerald-500';

  const lanIp = system?.network?.lanIps?.[0] || null;
  const tsOnline = Boolean(tailscale?.running && tailscale?.self?.online);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Raspberry Pi 4 Telemetry Card */}
      <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
              <Cpu className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {system?.hostname || 'Raspberry Pi 4'}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Actif
                </span>
                {system?.cpu?.throttle && !system.cpu.throttle.healthy && (
                  <span
                    title={`Flag alimentation/thermique : ${system.cpu.throttle.raw}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                  >
                    <AlertTriangle className="w-3 h-3" />
                    Sous-tension
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs sm:max-w-md">
                {system?.model || 'Chargement du matériel...'}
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
          {/* CPU */}
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/45 p-3 border border-slate-200/60 dark:border-white/5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>CPU</span>
              <Cpu className="w-3.5 h-3.5 text-sky-500" />
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
                {cpuPct.toFixed(1)}%
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {system?.cpu?.cores || 4} cœurs
              </span>
            </div>
            <MetricBar
              percent={cpuPct}
              colorClass={cpuPct > 85 ? 'bg-rose-500' : cpuPct > 65 ? 'bg-amber-500' : 'bg-sky-500'}
            />
          </div>

          {/* Température */}
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/45 p-3 border border-slate-200/60 dark:border-white/5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Température</span>
              <Thermometer className={`w-3.5 h-3.5 ${tempColor}`} />
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
                {tempC !== null && tempC !== undefined ? `${tempC.toFixed(1)}°C` : 'N/A'}
              </span>
              <span className="text-[11px] text-slate-400">
                {tempC === null || tempC === undefined
                  ? 'Hôte local'
                  : tempC >= 75
                    ? 'Chaud'
                    : tempC >= 62
                      ? 'Modéré'
                      : 'Optimal'}
              </span>
            </div>
            <MetricBar
              percent={tempC ? Math.min(100, Math.max(5, ((tempC - 25) / 60) * 100)) : 0}
              colorClass={tempBarColor}
            />
          </div>

          {/* RAM */}
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/45 p-3 border border-slate-200/60 dark:border-white/5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>RAM</span>
              <MemoryStick className="w-3.5 h-3.5 text-indigo-500" />
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
                {memPct.toFixed(0)}%
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {formatBytes(system?.memory?.usedBytes)} / {formatBytes(system?.memory?.totalBytes)}
              </span>
            </div>
            <MetricBar
              percent={memPct}
              colorClass={memPct > 88 ? 'bg-rose-500' : memPct > 72 ? 'bg-amber-500' : 'bg-indigo-500'}
            />
          </div>

          {/* Stockage */}
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-800/45 p-3 border border-slate-200/60 dark:border-white/5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Stockage</span>
              <HardDrive className="w-3.5 h-3.5 text-emerald-500" />
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
                {diskPct.toFixed(0)}%
              </span>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {formatBytes(system?.disk?.usedBytes)} / {formatBytes(system?.disk?.totalBytes)}
              </span>
            </div>
            <MetricBar
              percent={diskPct}
              colorClass={diskPct > 90 ? 'bg-rose-500' : diskPct > 78 ? 'bg-amber-500' : 'bg-emerald-500'}
            />
          </div>
        </div>
      </div>

      {/* Tailscale Status Card */}
      <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10 p-4 shadow-xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/5">
            <div className="flex items-center gap-2.5">
              <span
                className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border ${
                  tsOnline
                    ? 'bg-sky-500/10 text-sky-500 border-sky-500/20'
                    : 'bg-slate-500/10 text-slate-400 border-slate-500/20'
                }`}
              >
                {tsOnline ? <ShieldCheck className="w-4 h-4" /> : <ShieldOff className="w-4 h-4" />}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Tailscale
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                      tsOnline
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        tsOnline ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                    />
                    {tsOnline ? 'Connecté' : tailscale?.backendState || 'Hors ligne'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                  {tailscale?.self?.dnsName || tailscale?.tailnetName || 'Réseau Mesh VPN'}
                </p>
              </div>
            </div>

            {tailscale?.self?.ipv4 && <CopyChip label="TS" value={tailscale.self.ipv4} />}
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-4">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Pairs actifs</div>
                <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                  {tailscale?.peersSummary?.online ?? 0}
                  <span className="text-xs font-normal text-slate-400">
                    {' '}
                    / {tailscale?.peersSummary?.total ?? 0} appareils
                  </span>
                </div>
              </div>

              {tailscale?.serve?.length > 0 && (
                <div className="pl-4 border-l border-slate-200 dark:border-white/10">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">HTTPS Serve</div>
                  <div className="text-base font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                    {tailscale.serve.length}{' '}
                    <span className="text-xs font-normal text-slate-400">routes</span>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowPeers((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <Network className="w-3.5 h-3.5 text-sky-500" />
              Détails réseau
              {showPeers ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {showPeers && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/10 space-y-2.5 max-h-52 overflow-y-auto pr-1">
            {tailscale?.serve?.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Proxies HTTPS Tailscale Serve
                </div>
                {tailscale.serve.map((srv) => (
                  <div
                    key={srv.endpoint}
                    className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-sky-500/5 border border-sky-500/15"
                  >
                    <a
                      href={srv.endpoint}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-sky-600 dark:text-sky-400 hover:underline truncate"
                    >
                      {srv.endpoint.replace('https://', '')}
                    </a>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      → {srv.target.replace('http://127.0.0.1', '')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Appareils du Tailnet
              </div>
              {tailscale?.peers?.length ? (
                tailscale.peers.map((peer) => (
                  <div
                    key={peer.id || peer.ip}
                    className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-slate-50 dark:bg-slate-800/50"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          peer.online ? 'bg-emerald-500' : 'bg-slate-400/50'
                        }`}
                      />
                      <PeerOsIcon os={peer.os} />
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {peer.hostName}
                      </span>
                      <span className="text-[11px] text-slate-400 hidden sm:inline">{peer.os}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {peer.ip}
                    </span>
                  </div>
                ))
              ) : (
                <div className="text-xs text-slate-400 py-1">Aucun pair détecté.</div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
