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
  if (lower.includes('android') || lower.includes('ios')) return <Smartphone size={16} />;
  if (lower.includes('linux')) return <Server size={16} />;
  return <Laptop size={16} />;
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
  fullScreen = false,
  onOpenProxyManager,
  onQuickAddDiscovered,
  onEditApp,
}) {
  const containerRef = useRef(null);
  const [showOfflinePeers, setShowOfflinePeers] = useState(true);
  const [showInternalServices, setShowInternalServices] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [copiedText, setCopiedText] = useState('');

  // Pan & zoom state
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 0.88 });
  const dragRef = useRef({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });

  // Build deterministic Mind Map graph (nodes + edges)
  const graph = useMemo(() => {
    const nodes = [];
    const edges = [];

    const peersAll = Array.isArray(tailscale?.peers) ? tailscale.peers : [];
    const peers = showOfflinePeers ? peersAll : peersAll.filter((p) => p.online);
    const serveList = Array.isArray(tailscale?.serve) ? tailscale.serve : [];
    const lanIp = system?.network?.lanIps?.[0] || 'Non détectée';
    const tsIp = tailscale?.self?.ipv4 || system?.network?.tailscaleIps?.[0] || '—';
    const dnsName = tailscale?.self?.dnsName || 'Tailnet';

    // Separate HTTPS-ready apps vs non-HTTPS disabled apps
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

    // Standalone Tailscale Serve proxies not linked to a registered app (excluding 443 dashboard)
    const standaloneProxies = serveList.filter(
      (s) => !coveredProxyPorts.has(Number(s.httpsPort))
    );

    // Internal / unregistered discovered services (excluding ports already proxied in serveList)
    const proxiedTargetPorts = new Set(serveList.map((s) => Number(s.targetPort)).filter(Boolean));
    const internalDiscovered = showInternalServices
      ? (discovered || []).filter(
          (d) => !d.ignored && !proxiedTargetPorts.has(Number(d.port))
        )
      : [];

    // Left leaf items (Peers)
    const peerStep = 74;
    const leftBlockHeight = Math.max(1, peers.length) * peerStep + 110;

    // Right top leaf items (Dashboard 443 + HTTPS Apps + Standalone Proxies)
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

    // Right bottom leaf items (Disabled non-HTTPS apps + Unregistered local services)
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

    // 1. CENTER ROOT: Raspberry Pi 4
    const rootNode = {
      id: 'rpi-core',
      kind: 'root',
      x: centerX,
      y: centerY,
      w: 256,
      h: 118,
      title: system?.hostname || 'rpi4',
      subtitle: system?.model || 'Raspberry Pi 4',
      cpuPct: system?.cpu?.percent ?? 0,
      tempC: system?.cpu?.tempC,
      memPct: system?.memory?.percent ?? 0,
      lanIp,
      tsIp,
    };
    nodes.push(rootNode);

    // 2. LEFT HUBS: Tailscale Mesh + LAN
    const peersTotalSpan = Math.max(0, (peers.length - 1) * peerStep);
    const peersCenterY =
      peers.length > 0 ? Math.round(centerY - 45) : Math.round(centerY - 50);
    const peersStartY = peersCenterY - Math.round(peersTotalSpan / 2);

    const tailnetHub = {
      id: 'hub-tailnet',
      kind: 'hub',
      x: 410,
      y: peersCenterY,
      w: 212,
      h: 74,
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
      tone: 'primary',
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
        h: 62,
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
        tone: peer.online ? 'primary' : 'muted',
      });
    });

    const lanY = Math.max(centerY + 125, peersStartY + peersTotalSpan + 78);
    const clampedLanY = Math.min(stageHeight - 65, lanY);
    const lanHub = {
      id: 'hub-lan',
      kind: 'hub-secondary',
      x: 410,
      y: clampedLanY,
      w: 226,
      h: 66,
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

    // 3. RIGHT HUBS: Tailscale Serve HTTPS + Internal Local Ports
    const rightTopStart = Math.round(centerY - rightTotalHeight / 2 + rightStep / 2);
    const httpsSpan = Math.max(0, (httpsLeafItems.length - 1) * rightStep);
    const httpsHubY = Math.round(rightTopStart + httpsSpan / 2);

    const httpsHub = {
      id: 'hub-https',
      kind: 'hub',
      x: 990,
      y: httpsHubY,
      w: 216,
      h: 74,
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
        h: 66,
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
        h: 68,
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
          h: 60,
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

  // Fit entire mind map centered inside container below floating toolbar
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

  // Compute connected neighborhood when a node is selected
  const highlightedIds = useMemo(() => {
    if (!selectedId) return null;
    const set = new Set([selectedId]);
    // Walk upstream and downstream so full path through hubs to RPi root illuminates
    let added = true;
    while (added) {
      added = false;
      for (const e of graph.edges) {
        if (set.has(e.to) && !set.has(e.from)) {
          // Only walk upstream toward rpi-core
          if (e.from === 'rpi-core' || e.from.startsWith('hub-')) {
            if (selectedId !== 'rpi-core') {
              set.add(e.from);
              added = true;
            }
          }
        }
      }
    }
    // Also include direct children of selected hub/root
    for (const e of graph.edges) {
      if (e.from === selectedId) set.add(e.to);
    }
    return set;
  }, [selectedId, graph.edges]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedId) || null,
    [graph.nodes, selectedId]
  );

  // Pointer drag & wheel zoom handlers
  const handlePointerDown = (e) => {
    if (e.target.closest('button') || e.target.closest('a') || e.target.closest('.mindmap-inspector')) {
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
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setTransform((prev) => ({
      ...prev,
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    }));
  };

  const handlePointerUp = (e) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.dragging = false;
    if (!wasMoved && !e.target.closest('.mm-node-card') && !e.target.closest('.mindmap-inspector') && !e.target.closest('.mindmap-toolbar-group')) {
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
    if (tone === 'emerald') return '#22c55e';
    if (tone === 'amber') return '#f59e0b';
    if (tone === 'error') return '#ef4444';
    if (tone === 'primary') return 'var(--primary)';
    return 'color-mix(in srgb, var(--on-surface) 28%, transparent)';
  };

  return (
    <div
      ref={containerRef}
      className={`mindmap-wrapper ${fullScreen ? 'is-Fullscreen' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        dragRef.current.dragging = false;
      }}
      onWheel={handleWheel}
    >
      <div className="mindmap-dot-backdrop" />

      {/* Top Floating Map Controls */}
      <div className="mindmap-toolbar">
        <div className="mindmap-toolbar-group">
          <Network size={15} style={{ color: 'var(--primary)', marginLeft: 6 }} />
          <strong style={{ fontSize: '0.82rem', paddingRight: 4 }}>Carte mentale du réseau</strong>

          <button
            type="button"
            className={`chip small round ${showOfflinePeers ? 'fill' : ''}`}
            style={{ margin: 0 }}
            onClick={() => setShowOfflinePeers((v) => !v)}
          >
            {showOfflinePeers ? <Eye size={12} /> : <EyeOff size={12} />}
            <span>Pairs hors ligne</span>
          </button>

          <button
            type="button"
            className={`chip small round ${showInternalServices ? 'fill' : ''}`}
            style={{ margin: 0 }}
            onClick={() => setShowInternalServices((v) => !v)}
          >
            {showInternalServices ? <Eye size={12} /> : <EyeOff size={12} />}
            <span>Services internes</span>
          </button>
        </div>

        <div className="mindmap-toolbar-group">
          <button
            type="button"
            className="circle small transparent"
            title="Zoom -"
            style={{ margin: 0 }}
            onClick={() =>
              setTransform((p) => ({ ...p, scale: Math.max(0.4, p.scale * 0.88) }))
            }
          >
            <ZoomOut size={15} />
          </button>
          <span className="mono tabular-nums" style={{ fontSize: '0.75rem', minWidth: 42, textAlign: 'center' }}>
            {Math.round(transform.scale * 100)}%
          </span>
          <button
            type="button"
            className="circle small transparent"
            title="Zoom +"
            style={{ margin: 0 }}
            onClick={() =>
              setTransform((p) => ({ ...p, scale: Math.min(1.6, p.scale * 1.12) }))
            }
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            className="small round tonal"
            title="Ajuster à l’écran"
            style={{ margin: 0, height: '1.9rem', padding: '0 0.7rem' }}
            onClick={fitToView}
          >
            <Maximize2 size={13} />
            <span>Centrer</span>
          </button>
        </div>
      </div>

      {/* Transformed Canvas Stage (SVG Curved Branches + HTML Material You Nodes) */}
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
        {/* SVG Edges Layer */}
        <svg
          width={graph.stageWidth}
          height={graph.stageHeight}
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}
        >
          {graph.edges.map((edge) => {
            const d = buildBezierPath(edge.x1, edge.y1, edge.x2, edge.y2);
            const isHighlighted =
              !highlightedIds || (highlightedIds.has(edge.from) && highlightedIds.has(edge.to));
            const stroke = edgeColor(edge.tone);

            return (
              <g key={edge.id} style={{ opacity: isHighlighted ? 1 : 0.16, transition: 'opacity 0.2s ease' }}>
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isHighlighted && highlightedIds ? 3 : 2}
                  strokeDasharray={edge.dashed ? '6 6' : undefined}
                  strokeOpacity={edge.active ? 0.55 : 0.45}
                />
                {edge.active && (
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={2.4}
                    className="mm-edge-flow"
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Nodes Layer */}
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
                /* CENTER RPI 4 ROOT NODE */
                <div
                  className={`mm-node-card is-root ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                  style={{ flexDirection: 'column', alignItems: 'stretch', justifyContent: 'space-between' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 14,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'var(--primary)',
                        color: 'var(--on-primary)',
                        flexShrink: 0,
                      }}
                    >
                      <Cpu size={20} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: '1rem', lineHeight: 1.15 }}>
                        {node.title}
                      </div>
                      <div
                        style={{
                          fontSize: '0.7rem',
                          opacity: 0.78,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {node.subtitle}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 600 }}>
                    <span className="tabular-nums">CPU {node.cpuPct.toFixed(0)}%</span>
                    <span className="tabular-nums">
                      {node.tempC !== null && node.tempC !== undefined ? `${node.tempC.toFixed(1)}°C` : 'Local'}
                    </span>
                    <span className="tabular-nums">RAM {node.memPct.toFixed(0)}%</span>
                  </div>
                </div>
              ) : node.kind === 'hub' || node.kind === 'hub-secondary' ? (
                /* INTERMEDIATE HUB NODES */
                <div
                  className={`mm-node-card ${node.kind === 'hub' ? 'is-hub' : ''} ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background:
                        node.id === 'hub-https'
                          ? 'color-mix(in srgb, #22c55e 22%, transparent)'
                          : 'color-mix(in srgb, var(--primary) 20%, transparent)',
                      color: node.id === 'hub-https' ? '#22c55e' : 'var(--primary)',
                      flexShrink: 0,
                    }}
                  >
                    {node.id === 'hub-https' ? (
                      <Lock size={17} />
                    ) : node.id === 'hub-tailnet' ? (
                      <ShieldCheck size={18} />
                    ) : (
                      <Network size={17} />
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{node.title}</div>
                    <div
                      style={{
                        fontSize: '0.71rem',
                        opacity: 0.78,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {node.subtitle}
                    </div>
                  </div>
                </div>
              ) : node.kind === 'peer' ? (
                /* TAILSCALE PEER DEVICE NODE */
                <div
                  className={`mm-node-card ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                  style={{ opacity: !isDimmed && !node.online ? 0.65 : undefined }}
                >
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 11,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: 'var(--surface-container-highest)',
                      flexShrink: 0,
                    }}
                  >
                    <PeerDeviceIcon os={node.os} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                      <strong
                        style={{
                          fontSize: '0.82rem',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {node.title}
                      </strong>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          background: node.online ? '#22c55e' : '#64748b',
                          flexShrink: 0,
                        }}
                      />
                    </div>
                    <div className="mono tabular-nums" style={{ fontSize: '0.7rem', opacity: 0.72 }}>
                      {node.subtitle}
                    </div>
                  </div>
                </div>
              ) : (
                /* APP / PROXY / INTERNAL SERVICE NODE */
                <div
                  className={`mm-node-card ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                  style={{
                    borderStyle:
                      node.kind === 'app-disabled' || node.kind === 'service-unregistered'
                        ? 'dashed'
                        : 'solid',
                  }}
                >
                  <AppIcon icon={node.icon} name={node.title} size="sm" />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <strong
                        style={{
                          fontSize: '0.84rem',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {node.title}
                      </strong>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          background:
                            node.kind === 'app-disabled' || node.kind === 'service-unregistered'
                              ? '#f59e0b'
                              : node.online
                                ? '#22c55e'
                                : '#ef4444',
                          flexShrink: 0,
                        }}
                      />
                    </div>
                    <div
                      className="mono tabular-nums"
                      style={{
                        fontSize: '0.7rem',
                        opacity: 0.76,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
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

      {/* Bottom Legend (hidden when inspector is open on small screens) */}
      {!selectedNode && (
        <div className="mindmap-legend">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: '#22c55e' }} />
            Flux HTTPS Tailscale actif
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--primary)' }} />
            Appareil Tailnet connecté
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: '#f59e0b' }} />
            Port interne / sans HTTPS
          </span>
        </div>
      )}

      {/* Selected Node Floating Inspector */}
      {selectedNode && (
        <div className="mindmap-inspector">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <strong style={{ fontSize: '0.95rem' }}>{selectedNode.title}</strong>
              <span className="chip small round mono" style={{ margin: 0, height: '1.45rem' }}>
                {selectedNode.subtitle}
              </span>
            </div>
            <div style={{ fontSize: '0.76rem', opacity: 0.76, marginTop: 3 }}>
              {selectedNode.kind === 'root' &&
                `LAN : ${selectedNode.lanIp} · Tailscale : ${selectedNode.tsIp}`}
              {selectedNode.kind === 'peer' &&
                `Système : ${selectedNode.os || 'Inconnu'} · ${
                  selectedNode.online
                    ? selectedNode.direct
                      ? 'Connexion P2P directe'
                      : 'Connecté via relais Tailscale'
                    : 'Hors ligne'
                }`}
              {(selectedNode.kind === 'app-https' || selectedNode.kind === 'dashboard-https' || selectedNode.kind === 'proxy-only') &&
                (selectedNode.href || 'Route chiffrée TLS Tailscale Serve')}
              {selectedNode.kind === 'app-disabled' &&
                'Application verrouillée : aucun proxy HTTPS actif associé à ce port.'}
              {selectedNode.kind === 'service-unregistered' &&
                'Service détecté en cours d’exécution mais non enregistré sur le dashboard.'}
              {(selectedNode.kind === 'hub' || selectedNode.kind === 'hub-secondary') &&
                (selectedNode.meta || 'Nœud de routage réseau')}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {selectedNode.href && (
              <a
                href={selectedNode.href}
                target="_blank"
                rel="noreferrer"
                className="button small round fill"
                style={{ margin: 0, textDecoration: 'none' }}
              >
                <ExternalLink size={14} />
                <span>Ouvrir</span>
              </a>
            )}

            {selectedNode.kind === 'peer' && selectedNode.rawPeer?.ip && (
              <button
                type="button"
                className="small round tonal"
                style={{ margin: 0 }}
                onClick={() => handleCopy(selectedNode.rawPeer.ip)}
              >
                {copiedText === selectedNode.rawPeer.ip ? <Check size={14} /> : <Copy size={14} />}
                <span>Copier IP</span>
              </button>
            )}

            {selectedNode.kind === 'app-https' && selectedNode.rawApp && onEditApp && (
              <button
                type="button"
                className="small round tonal"
                style={{ margin: 0 }}
                onClick={() => onEditApp(selectedNode.rawApp)}
              >
                <SlidersHorizontal size={14} />
                <span>Modifier</span>
              </button>
            )}

            {(selectedNode.kind === 'app-disabled' || selectedNode.id === 'hub-https') && onOpenProxyManager && (
              <button
                type="button"
                className="small round fill"
                style={{ margin: 0 }}
                onClick={onOpenProxyManager}
              >
                <Lock size={14} />
                <span>Gérer proxies HTTPS</span>
              </button>
            )}

            {selectedNode.kind === 'service-unregistered' &&
              selectedNode.rawDiscovered &&
              onQuickAddDiscovered && (
                <button
                  type="button"
                  className="small round fill"
                  style={{ margin: 0 }}
                  onClick={() => onQuickAddDiscovered(selectedNode.rawDiscovered)}
                >
                  <Plus size={14} />
                  <span>Ajouter + HTTPS</span>
                </button>
              )}

            <button
              type="button"
              className="circle small transparent"
              style={{ margin: 0 }}
              onClick={() => setSelectedId(null)}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
