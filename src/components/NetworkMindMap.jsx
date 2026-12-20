import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Cpu,
  ShieldCheck,
  Lock,
  Network,
  Server,
  Smartphone,
  Laptop,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ExternalLink,
  Plus,
  Copy,
  Check,
  Eye,
  EyeOff,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import AppIcon from './AppIcon.jsx';
import { resolveAppSecurity } from '../utils/format.js';

function PeerDeviceIcon({ os }) {
  const lower = String(os || '').toLowerCase();
  if (lower.includes('android') || lower.includes('ios')) return <Smartphone className="w-4 h-4 text-slate-400" />;
  if (lower.includes('linux')) return <Server className="w-4 h-4 text-slate-400" />;
  return <Laptop className="w-4 h-4 text-slate-400" />;
}

function buildBezierPath(x1, y1, x2, y2) {
  const dx = Math.abs(x2 - x1) * 0.52;
  const cx1 = x2 >= x1 ? x1 + dx : x1 - dx;
  const cx2 = x2 >= x1 ? x2 - dx : x2 + dx;
  return `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`;
}

export default function NetworkMindMap({
  system,
  tailscale,
  apps,
  health,
  discovered,
  onOpenProxiesTab,
  onQuickAddDiscovered,
  onEditApp,
}) {
  const containerRef = useRef(null);
  const [showOfflinePeers, setShowOfflinePeers] = useState(true);
  const [showInternalServices, setShowInternalServices] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [copiedText, setCopiedText] = useState('');

  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.88 });
  const dragRef = useRef({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  const graph = useMemo(() => {
    const nodes = [];
    const edges = [];

    const peersAll = Array.isArray(tailscale?.peers) ? tailscale.peers : [];
    const peers = showOfflinePeers ? peersAll : peersAll.filter((p) => p.online);
    const serveList = Array.isArray(tailscale?.serve) ? tailscale.serve : [];
    const lanIp = system?.network?.lanIps?.[0] || 'Non détectée';
    const tsIp = tailscale?.self?.ipv4 || system?.network?.tailscaleIps?.[0] || '—';
    const dnsName = tailscale?.self?.dnsName || 'Tailnet';

    const httpsApps = [];
    const disabledHttpApps = [];
    const coveredProxyPorts = new Set([443]);

    for (const app of apps) {
      const sec = resolveAppSecurity(app, tailscale);
      if (sec.httpsReady) {
        if (sec.httpsPort) coveredProxyPorts.add(Number(sec.httpsPort));
        httpsApps.push({ app, sec, status: health?.[app.id] });
      } else {
        disabledHttpApps.push({ app, sec, status: health?.[app.id] });
      }
    }

    const standaloneProxies = serveList.filter((s) => !coveredProxyPorts.has(Number(s.httpsPort)));
    const proxiedTargetPorts = new Set(serveList.map((s) => Number(s.targetPort)).filter(Boolean));
    const internalDiscovered = showInternalServices
      ? (discovered || []).filter((d) => !d.ignored && !proxiedTargetPorts.has(Number(d.port)))
      : [];

    const peerStep = 74;
    const leftBlockHeight = Math.max(1, peers.length) * peerStep + 110;

    const httpsLeafItems = [
      {
        kind: 'dashboard-https',
        id: 'leaf-dashboard-443',
        title: 'Runpier Dashboard',
        subtitle: ':443 → 127.0.0.1:3080',
        href: dnsName !== 'Tailnet' ? `https://${dnsName}` : null,
        online: true,
        latencyMs: 1,
        icon: '/favicon.svg',
      },
      ...httpsApps.map(({ app, sec, status }) => ({
        kind: 'app-https',
        id: `leaf-app-${app.id}`,
        title: app.name,
        subtitle: sec.httpsPort && app.port ? `:${sec.httpsPort} → :${app.port}` : sec.badge,
        href: sec.href,
        online: Boolean(status?.online),
        latencyMs: status?.latencyMs,
        icon: app.icon,
        rawApp: app,
      })),
      ...standaloneProxies.map((sp) => ({
        kind: 'proxy-only',
        id: `leaf-proxy-${sp.httpsPort}`,
        title: `Proxy :${sp.httpsPort}`,
        subtitle: `:${sp.httpsPort} → 127.0.0.1:${sp.targetPort}`,
        href: sp.endpoint,
        online: true,
        icon: '',
        rawProxy: sp,
      })),
    ];

    const localLeafItems = [
      ...disabledHttpApps.map(({ app, status }) => ({
        kind: 'app-disabled',
        id: `leaf-disabled-${app.id}`,
        title: app.name,
        subtitle: `Port :${app.port || '?'} · Sans HTTPS`,
        online: Boolean(status?.online),
        icon: app.icon,
        rawApp: app,
      })),
      ...internalDiscovered.map((disc) => ({
        kind: 'service-unregistered',
        id: `leaf-disc-${disc.port}`,
        title: disc.name,
        subtitle: `:${disc.port} · ${disc.source}${disc.localOnly ? ' (127.0.0.1)' : ''}`,
        online: true,
        icon: disc.suggestedIcon || '',
        rawDiscovered: disc,
      })),
    ];

    const rightStep = 76;
    const httpsBlockHeight = httpsLeafItems.length * rightStep;
    const localBlockHeight = localLeafItems.length > 0 ? localLeafItems.length * 72 + 44 : 0;
    const rightTotalHeight = httpsBlockHeight + localBlockHeight;

    const stageWidth = 1440;
    const stageHeight = Math.max(660, Math.max(leftBlockHeight, rightTotalHeight) + 150);
    const centerX = 700;
    const centerY = Math.round(stageHeight / 2);

    const rootNode = {
      id: 'rpi-core',
      kind: 'root',
      x: centerX,
      y: centerY,
      w: 256,
      h: 116,
      title: system?.hostname || 'rpi4',
      subtitle: system?.model || 'Raspberry Pi 4',
      cpuPct: system?.cpu?.percent ?? 0,
      tempC: system?.cpu?.tempC,
      memPct: system?.memory?.percent ?? 0,
      lanIp,
      tsIp,
    };
    nodes.push(rootNode);

    const peersTotalSpan = Math.max(0, (peers.length - 1) * peerStep);
    const peersCenterY = peers.length > 0 ? Math.round(centerY - 45) : Math.round(centerY - 50);
    const peersStartY = peersCenterY - Math.round(peersTotalSpan / 2);

    const tailnetHub = {
      id: 'hub-tailnet',
      kind: 'hub',
      x: 410,
      y: peersCenterY,
      w: 218,
      h: 72,
      title: 'Tailscale Mesh',
      subtitle: `${tailscale?.peersSummary?.online ?? 0}/${tailscale?.peersSummary?.total ?? 0} appareils actifs`,
      meta: dnsName,
      online: Boolean(tailscale?.running),
    };
    nodes.push(tailnetHub);

    edges.push({
      id: 'edge-root-tailnet',
      from: 'rpi-core',
      to: 'hub-tailnet',
      x1: rootNode.x - rootNode.w / 2,
      y1: rootNode.y - 14,
      x2: tailnetHub.x + tailnetHub.w / 2,
      y2: tailnetHub.y,
      active: Boolean(tailscale?.running),
      tone: 'accent',
    });

    peers.forEach((peer, idx) => {
      const py = peersStartY + idx * peerStep;
      const nodeId = `peer-${peer.id || peer.ip || idx}`;
      const pNode = {
        id: nodeId,
        kind: 'peer',
        x: 125,
        y: py,
        w: 222,
        h: 60,
        title: peer.hostName || 'Appareil',
        subtitle: peer.ip || peer.os,
        os: peer.os,
        online: peer.online,
        direct: peer.direct,
        rawPeer: peer,
      };
      nodes.push(pNode);

      edges.push({
        id: `edge-tailnet-${nodeId}`,
        from: 'hub-tailnet',
        to: nodeId,
        x1: tailnetHub.x - tailnetHub.w / 2,
        y1: tailnetHub.y,
        x2: pNode.x + pNode.w / 2,
        y2: pNode.y,
        active: peer.online,
        tone: peer.online ? 'accent' : 'muted',
      });
    });

    const lanY = Math.min(
      stageHeight - 65,
      Math.max(centerY + 125, peersStartY + peersTotalSpan + 78)
    );
    const lanHub = {
      id: 'hub-lan',
      kind: 'hub-secondary',
      x: 410,
      y: lanY,
      w: 226,
      h: 64,
      title: 'Réseau Local LAN',
      subtitle: `${lanIp} · HTTP isolé`,
      online: Boolean(system?.network?.lanIps?.length),
    };
    nodes.push(lanHub);

    edges.push({
      id: 'edge-root-lan',
      from: 'rpi-core',
      to: 'hub-lan',
      x1: rootNode.x - rootNode.w / 2,
      y1: rootNode.y + 22,
      x2: lanHub.x + lanHub.w / 2,
      y2: lanHub.y,
      active: false,
      dashed: true,
      tone: 'muted',
    });

    const rightTopStart = Math.round(centerY - rightTotalHeight / 2 + rightStep / 2);
    const httpsSpan = Math.max(0, (httpsLeafItems.length - 1) * rightStep);
    const httpsHubY = Math.round(rightTopStart + httpsSpan / 2);

    const httpsHub = {
      id: 'hub-https',
      kind: 'hub',
      x: 990,
      y: httpsHubY,
      w: 224,
      h: 72,
      title: 'Passerelle TLS HTTPS',
      subtitle: `${serveList.length} routes Tailscale Serve`,
      meta: dnsName,
      online: serveList.length > 0,
    };
    nodes.push(httpsHub);

    edges.push({
      id: 'edge-root-https',
      from: 'rpi-core',
      to: 'hub-https',
      x1: rootNode.x + rootNode.w / 2,
      y1: localLeafItems.length > 0 ? rootNode.y - 16 : rootNode.y,
      x2: httpsHub.x - httpsHub.w / 2,
      y2: httpsHub.y,
      active: serveList.length > 0,
      tone: 'emerald',
    });

    httpsLeafItems.forEach((item, idx) => {
      const ay = rightTopStart + idx * rightStep;
      const aNode = {
        ...item,
        x: 1290,
        y: ay,
        w: 250,
        h: 64,
      };
      nodes.push(aNode);

      edges.push({
        id: `edge-https-${item.id}`,
        from: 'hub-https',
        to: item.id,
        x1: httpsHub.x + httpsHub.w / 2,
        y1: httpsHub.y,
        x2: aNode.x - aNode.w / 2,
        y2: aNode.y,
        active: item.online,
        tone: item.online ? 'emerald' : 'error',
      });
    });

    if (localLeafItems.length > 0) {
      const localStartY = rightTopStart + httpsSpan + 96;
      const localSpan = Math.max(0, (localLeafItems.length - 1) * 70);
      const localHubY = Math.round(localStartY + localSpan / 2);

      const localHub = {
        id: 'hub-local',
        kind: 'hub-secondary',
        x: 990,
        y: localHubY,
        w: 228,
        h: 66,
        title: 'Ports Locaux',
        subtitle: `${localLeafItems.length} port${localLeafItems.length > 1 ? 's' : ''} sans HTTPS`,
        online: true,
      };
      nodes.push(localHub);

      edges.push({
        id: 'edge-root-local',
        from: 'rpi-core',
        to: 'hub-local',
        x1: rootNode.x + rootNode.w / 2,
        y1: rootNode.y + 20,
        x2: localHub.x - localHub.w / 2,
        y2: localHub.y,
        active: false,
        dashed: true,
        tone: 'amber',
      });

      localLeafItems.forEach((item, idx) => {
        const ly = localStartY + idx * 70;
        const lNode = {
          ...item,
          x: 1290,
          y: ly,
          w: 250,
          h: 58,
        };
        nodes.push(lNode);

        edges.push({
          id: `edge-local-${item.id}`,
          from: 'hub-local',
          to: item.id,
          x1: localHub.x + localHub.w / 2,
          y1: localHub.y,
          x2: lNode.x - lNode.w / 2,
          y2: lNode.y,
          active: false,
          dashed: true,
          tone: 'amber',
        });
      });
    }

    return { nodes, edges, stageWidth, stageHeight };
  }, [system, tailscale, apps, health, discovered, showOfflinePeers, showInternalServices]);

  const fitToView = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const padX = 56;
    const topToolbarH = 68;
    const bottomPad = 56;
    const usableH = Math.max(240, rect.height - topToolbarH - bottomPad);
    const scaleX = (rect.width - padX) / graph.stageWidth;
    const scaleY = usableH / graph.stageHeight;
    const scale = Math.max(0.42, Math.min(1.05, Math.min(scaleX, scaleY)));

    const x = Math.round((rect.width - graph.stageWidth * scale) / 2);
    const y = Math.round(topToolbarH + (usableH - graph.stageHeight * scale) / 2);
    setTransform({ x, y, scale });
  }, [graph.stageWidth, graph.stageHeight]);

  useEffect(() => {
    fitToView();
    window.addEventListener('resize', fitToView);
    return () => window.removeEventListener('resize', fitToView);
  }, [fitToView]);

  const highlightedIds = useMemo(() => {
    if (!selectedId) return null;
    const set = new Set([selectedId]);
    let added = true;
    while (added) {
      added = false;
      for (const e of graph.edges) {
        if (set.has(e.to) && !set.has(e.from)) {
          if (e.from === 'rpi-core' || e.from.startsWith('hub-')) {
            if (selectedId !== 'rpi-core') {
              set.add(e.from);
              added = true;
            }
          }
        }
      }
    }
    for (const e of graph.edges) {
      if (e.from === selectedId) set.add(e.to);
    }
    return set;
  }, [selectedId, graph.edges]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedId) || null,
    [graph.nodes, selectedId]
  );

  const handlePointerDown = (e) => {
    if (e.target.closest('button') || e.target.closest('a') || e.target.closest('.mm-inspector')) {
      return;
    }
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: transform.x,
      origY: transform.y,
      moved: false,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true;
    setTransform((prev) => ({
      ...prev,
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    }));
  };

  const handlePointerUp = (e) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.dragging = false;
    if (
      !wasMoved &&
      !e.target.closest('.mm-card') &&
      !e.target.closest('.mm-inspector') &&
      !e.target.closest('.mm-toolbar')
    ) {
      setSelectedId(null);
    }
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;

    setTransform((prev) => {
      const nextScale = Math.max(0.38, Math.min(1.65, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cursorX - (cursorX - prev.x) * ratio,
        y: cursorY - (cursorY - prev.y) * ratio,
      };
    });
  };

  const handleCopy = async (val) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedText(val);
      setTimeout(() => setCopiedText(''), 1500);
    } catch {
      // ignore
    }
  };

  const edgeColor = (tone) => {
    if (tone === 'emerald') return '#10b981';
    if (tone === 'amber') return '#f59e0b';
    if (tone === 'error') return '#ef4444';
    if (tone === 'accent') return 'var(--accent)';
    return 'rgba(148, 163, 184, 0.32)';
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        dragRef.current.dragging = false;
      }}
      onWheel={handleWheel}
      className="relative w-full h-[calc(100vh-132px)] min-h-[560px] rounded-2xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 overflow-hidden select-none cursor-grab active:cursor-grabbing shadow-xs"
    >
      {/* Subtle Dot Grid */}
      <div
        className="absolute inset-0 pointer-events-none opacity-25 dark:opacity-20"
        style={{
          backgroundImage: 'radial-gradient(rgba(148,163,184,0.55) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Top Toolbar */}
      <div className="mm-toolbar absolute top-3.5 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-sm">
          <Network className="w-4 h-4 mr-1" style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-semibold text-slate-900 dark:text-white mr-1.5">
            Topologie Réseau
          </span>

          <button
            type="button"
            onClick={() => setShowOfflinePeers((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
              showOfflinePeers
                ? 'badge-accent border'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-transparent'
            }`}
          >
            {showOfflinePeers ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>Pairs hors ligne</span>
          </button>

          <button
            type="button"
            onClick={() => setShowInternalServices((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
              showInternalServices
                ? 'badge-accent border'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-transparent'
            }`}
          >
            {showInternalServices ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>Ports internes</span>
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-sm">
          <button
            type="button"
            onClick={() => setTransform((p) => ({ ...p, scale: Math.max(0.4, p.scale * 0.88) }))}
            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 min-w-10 text-center">
            {Math.round(transform.scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setTransform((p) => ({ ...p, scale: Math.min(1.6, p.scale * 1.12) }))}
            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={fitToView}
            className="inline-flex items-center gap-1 ml-1 px-2.5 py-1 rounded-lg text-xs font-medium badge-accent border cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Centrer</span>
          </button>
        </div>
      </div>

      {/* Pan & Zoom Stage */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: graph.stageWidth,
          height: graph.stageHeight,
          transformOrigin: '0 0',
          transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
        }}
      >
        <svg
          width={graph.stageWidth}
          height={graph.stageHeight}
          className="absolute inset-0 pointer-events-none overflow-visible"
        >
          {graph.edges.map((edge) => {
            const d = buildBezierPath(edge.x1, edge.y1, edge.x2, edge.y2);
            const isHighlighted =
              !highlightedIds || (highlightedIds.has(edge.from) && highlightedIds.has(edge.to));
            const stroke = edgeColor(edge.tone);

            return (
              <g
                key={edge.id}
                style={{ opacity: isHighlighted ? 1 : 0.16, transition: 'opacity 0.2s ease' }}
              >
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isHighlighted && highlightedIds ? 2.8 : 1.9}
                  strokeDasharray={edge.dashed ? '6 6' : undefined}
                  strokeOpacity={edge.active ? 0.55 : 0.45}
                />
                {edge.active && (
                  <path d={d} fill="none" stroke={stroke} strokeWidth={2.2} className="mm-edge-flow" />
                )}
              </g>
            );
          })}
        </svg>

        {graph.nodes.map((node) => {
          const isSelected = selectedId === node.id;
          const isDimmed = highlightedIds && !highlightedIds.has(node.id);

          return (
            <div
              key={node.id}
              style={{
                position: 'absolute',
                left: node.x - node.w / 2,
                top: node.y - node.h / 2,
                width: node.w,
                height: node.h,
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (!dragRef.current.moved) {
                  setSelectedId((prev) => (prev === node.id ? null : node.id));
                }
              }}
            >
              {node.kind === 'root' ? (
                <div
                  className={`mm-card w-full h-full rounded-2xl p-3.5 flex flex-col justify-between bg-white dark:bg-slate-900 border-2 shadow-lg transition-all cursor-pointer ${
                    isDimmed ? 'opacity-30' : ''
                  }`}
                  style={{ borderColor: 'var(--accent)' }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl btn-accent flex items-center justify-center shrink-0">
                      <Cpu className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                        {node.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {node.subtitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                    <span>CPU {node.cpuPct.toFixed(0)}%</span>
                    <span>
                      {node.tempC !== null && node.tempC !== undefined
                        ? `${node.tempC.toFixed(1)}°C`
                        : 'Local'}
                    </span>
                    <span>RAM {node.memPct.toFixed(0)}%</span>
                  </div>
                </div>
              ) : node.kind === 'hub' || node.kind === 'hub-secondary' ? (
                <div
                  className={`mm-card w-full h-full rounded-xl px-3 py-2.5 flex items-center gap-2.5 bg-white/95 dark:bg-slate-900/95 border shadow-sm transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent-border)]'
                      : 'border-slate-200 dark:border-white/12'
                  } ${isDimmed ? 'opacity-30' : ''}`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      node.id === 'hub-https'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'badge-accent border'
                    }`}
                  >
                    {node.id === 'hub-https' ? (
                      <Lock className="w-4 h-4" />
                    ) : node.id === 'hub-tailnet' ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <Network className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {node.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {node.subtitle}
                    </div>
                  </div>
                </div>
              ) : node.kind === 'peer' ? (
                <div
                  className={`mm-card w-full h-full rounded-xl px-3 py-2 flex items-center gap-2.5 bg-white/95 dark:bg-slate-900/95 border shadow-xs transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent-border)]'
                      : 'border-slate-200 dark:border-white/10'
                  } ${isDimmed ? 'opacity-30' : !node.online ? 'opacity-65' : ''}`}
                >
                  <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    <PeerDeviceIcon os={node.os} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {node.title}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          node.online ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
                      {node.subtitle}
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className={`mm-card w-full h-full rounded-xl px-3 py-2 flex items-center gap-2.5 bg-white/95 dark:bg-slate-900/95 border shadow-xs transition-all cursor-pointer ${
                    node.kind === 'app-disabled' || node.kind === 'service-unregistered'
                      ? 'border-dashed border-amber-500/40'
                      : isSelected
                        ? 'border-[var(--accent)] ring-2 ring-[var(--accent-border)]'
                        : 'border-slate-200 dark:border-white/10'
                  } ${isDimmed ? 'opacity-30' : ''}`}
                >
                  <AppIcon icon={node.icon} name={node.title} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {node.title}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          node.kind === 'app-disabled' || node.kind === 'service-unregistered'
                            ? 'bg-amber-500'
                            : node.online
                              ? 'bg-emerald-500'
                              : 'bg-rose-500'
                        }`}
                      />
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
                      {node.subtitle}
                      {node.latencyMs ? ` · ${node.latencyMs}ms` : ''}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Legend */}
      {!selectedNode && (
        <div className="absolute bottom-3.5 left-3.5 z-10 flex flex-wrap items-center gap-4 px-3.5 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-300 pointer-events-none">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Tunnel HTTPS Tailscale
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
            Pair Tailnet actif
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Port interne / sans HTTPS
          </span>
        </div>
      )}

      {/* Selected Node Floating Inspector */}
      {selectedNode && (
        <div className="mm-inspector absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 w-[min(560px,calc(100%-1.75rem))] p-3.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-white/15 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <strong className="text-sm text-slate-900 dark:text-white truncate">
                {selectedNode.title}
              </strong>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {selectedNode.subtitle}
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {selectedNode.kind === 'root' &&
                `LAN : ${selectedNode.lanIp} · Tailscale : ${selectedNode.tsIp}`}
              {selectedNode.kind === 'peer' &&
                `OS : ${selectedNode.os || 'Inconnu'} · ${
                  selectedNode.online
                    ? selectedNode.direct
                      ? 'Connexion P2P directe'
                      : 'Connecté via relais'
                    : 'Hors ligne'
                }`}
              {(selectedNode.kind === 'app-https' ||
                selectedNode.kind === 'dashboard-https' ||
                selectedNode.kind === 'proxy-only') &&
                (selectedNode.href || 'Route chiffrée TLS Tailscale Serve')}
              {selectedNode.kind === 'app-disabled' &&
                'Application verrouillée : aucun proxy HTTPS associé.'}
              {selectedNode.kind === 'service-unregistered' &&
                'Service actif détecté mais non enregistré sur le dashboard.'}
              {(selectedNode.kind === 'hub' || selectedNode.kind === 'hub-secondary') &&
                (selectedNode.meta || 'Nœud de routage réseau')}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {selectedNode.href && (
              <a
                href={selectedNode.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold btn-accent"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Ouvrir</span>
              </a>
            )}

            {selectedNode.kind === 'peer' && selectedNode.rawPeer?.ip && (
              <button
                type="button"
                onClick={() => handleCopy(selectedNode.rawPeer.ip)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {copiedText === selectedNode.rawPeer.ip ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>Copier IP</span>
              </button>
            )}

            {selectedNode.kind === 'app-https' && selectedNode.rawApp && onEditApp && (
              <button
                type="button"
                onClick={() => onEditApp(selectedNode.rawApp)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Modifier</span>
              </button>
            )}

            {(selectedNode.kind === 'app-disabled' || selectedNode.id === 'hub-https') &&
              onOpenProxiesTab && (
                <button
                  type="button"
                  onClick={onOpenProxiesTab}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold btn-accent cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Proxies HTTPS</span>
                </button>
              )}

            {selectedNode.kind === 'service-unregistered' &&
              selectedNode.rawDiscovered &&
              onQuickAddDiscovered && (
                <button
                  type="button"
                  onClick={() => onQuickAddDiscovered(selectedNode.rawDiscovered)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold btn-accent cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter + HTTPS</span>
                </button>
              )}

            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
