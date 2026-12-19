import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, LocateFixed, Maximize2, Minus, Plus, X } from 'lucide-react';
import type {
  ActiveFilter,
  Callout,
  MapTheme,
  Rect,
  Relationship,
  SelectedEntity,
  Sheet,
  SheetLayout,
  Topic,
} from '../../types/mindmap';
import { computeRelationshipCurve } from '../../layout/geometry';
import { TopicNode } from './TopicNode';
import { exportPngFile, exportSvgFile } from '../../io/exportImages';
import type { ContextMenuState } from './ContextMenu';

interface MindMapCanvasProps {
  sheet: Sheet;
  layout: SheetLayout;
  theme: MapTheme;
  selected: SelectedEntity;
  filter: ActiveFilter;
  zenFocusBranch?: boolean;
  editingTopicId: string | null;
  onSetEditingTopicId: (id: string | null) => void;
  relMode: boolean;
  onExitRelMode: () => void;
  shotMode: boolean;
  onExitShotMode: () => void;
  onSelect: (entity: SelectedEntity) => void;
  onCommitEdit: (id: string, title: string) => void;
  onToggleCollapse: (id: string) => void;
  onToggleTaskDone: (id: string, done: boolean) => void;
  onFollowTopicLink: (sheetId: string, topicId: string) => void;
  onAddFloatingAt: (x: number, y: number) => void;
  onReparent: (topicId: string, newParentId: string) => void;
  onCheckpoint: () => void;
  onMoveFreeOffset: (topicId: string, offset: { x: number; y: number }, transient?: boolean) => void;
  onAddRelationship: (sourceId: string, targetId: string) => void;
  onUpdateRelationship: (relId: string, patch: Partial<Relationship>, transient?: boolean) => void;
  onUpdateCallout: (topicId: string, callout: Callout) => void;
  onOpenContextMenu: (menu: ContextMenuState) => void;
  onRegisterViewActions?: (actions: { fitToScreen: () => void; centerRoot: () => void }) => void;
  onToast: (msg: string) => void;
}

function matchesFilter(topic: Topic, filter: ActiveFilter): boolean {
  const hasAny =
    filter.markers.length > 0 ||
    filter.labels.length > 0 ||
    filter.assignees.length > 0 ||
    filter.taskStatus !== 'all';
  if (!hasAny) return true;
  if (filter.markers.length > 0 && !filter.markers.some((m) => topic.markers.includes(m))) return false;
  if (filter.labels.length > 0 && !filter.labels.some((l) => topic.labels.includes(l))) return false;
  if (filter.assignees.length > 0 && (!topic.task?.enabled || !filter.assignees.includes(topic.task.assignee ?? ''))) return false;
  if (filter.taskStatus === 'active' && !(topic.task?.enabled && !topic.task.done)) return false;
  if (filter.taskStatus === 'done' && !(topic.task?.enabled && topic.task.done)) return false;
  if (filter.taskStatus === 'unassigned' && topic.task?.enabled && topic.task.assignee) return false;
  return true;
}

export const MindMapCanvas: React.FC<MindMapCanvasProps> = (props) => {
  const { sheet, layout, theme, selected, filter } = props;
  const viewportRef = useRef<HTMLDivElement>(null);
  const miniMapRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [vpSize, setVpSize] = useState({ w: 960, h: 640 });
  const [panning, setPanning] = useState(false);
  const [relSourceId, setRelSourceId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [notePopover, setNotePopover] = useState<{ id: string; text: string; x: number; y: number } | null>(null);
  const [marquee, setMarquee] = useState<{ startX: number; startY: number; curX: number; curY: number } | null>(null);
  const [capturedRect, setCapturedRect] = useState<Rect | null>(null);
  const [editingCalloutId, setEditingCalloutId] = useState<string | null>(null);
  const [calloutDraft, setCalloutDraft] = useState('');
  const calloutCancelRef = useRef(false);

  const dragRef = useRef<{
    mode: 'pan' | 'node' | 'cp1' | 'cp2' | 'marquee' | 'minimap';
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    targetId?: string;
    moved?: boolean;
    checkpointed?: boolean;
  } | null>(null);

  const fitToScreen = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    const { x, y, width, height } = layout.bounds;
    if (width <= 0 || height <= 0) return;
    const zoom = Math.max(0.22, Math.min(1.15, Math.min((vw - 64) / width, (vh - 64) / height)));
    const cx = x + width / 2;
    const cy = y + height / 2;
    setView({
      x: vw / 2 - cx * zoom,
      y: vh / 2 - cy * zoom,
      zoom,
    });
  }, [layout.bounds]);

  const centerRoot = useCallback(() => {
    const vp = viewportRef.current;
    const rootNode = layout.nodes.get(sheet.rootTopic.id);
    if (!vp || !rootNode) return;
    setView((v) => ({
      ...v,
      x: vp.clientWidth / 2 - rootNode.cx * v.zoom,
      y: vp.clientHeight / 2 - rootNode.cy * v.zoom,
    }));
  }, [layout.nodes, sheet.rootTopic.id]);

  // Expose camera actions to App (for Canvas Context Menu)
  useEffect(() => {
    props.onRegisterViewActions?.({ fitToScreen, centerRoot });
  }, [props.onRegisterViewActions, fitToScreen, centerRoot]);

  // Track viewport size for accurate MiniMap viewport indicator
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const update = () => setVpSize({ w: vp.clientWidth || 960, h: vp.clientHeight || 640 });
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(vp);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Auto-fit on initial mount, sheet switch, AND structure change
  const lastFitKeyRef = useRef<string>('');
  useEffect(() => {
    const key = `${sheet.id}::${sheet.structure}`;
    if (lastFitKeyRef.current !== key) {
      lastFitKeyRef.current = key;
      requestAnimationFrame(() => fitToScreen());
    }
  }, [sheet.id, sheet.structure, fitToScreen]);

  // Non-passive wheel zoom listener so preventDefault works cleanly
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = vp.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setView((prev) => {
        const nextZoom = Math.max(0.18, Math.min(3.2, prev.zoom * factor));
        const wx = (mx - prev.x) / prev.zoom;
        const wy = (my - prev.y) / prev.zoom;
        return {
          zoom: nextZoom,
          x: mx - wx * nextZoom,
          y: my - wy * nextZoom,
        };
      });
    };
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, []);

  // Keyboard zoom shortcuts (Ctrl/Cmd + 0, +, -, =)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === '0') {
        e.preventDefault();
        fitToScreen();
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        setView((v) => {
          const nz = Math.min(3.2, v.zoom * 1.15);
          const cx = vpSize.w / 2;
          const cy = vpSize.h / 2;
          const wx = (cx - v.x) / v.zoom;
          const wy = (cy - v.y) / v.zoom;
          return { zoom: nz, x: cx - wx * nz, y: cy - wy * nz };
        });
      } else if (e.key === '-') {
        e.preventDefault();
        setView((v) => {
          const nz = Math.max(0.18, v.zoom * 0.85);
          const cx = vpSize.w / 2;
          const cy = vpSize.h / 2;
          const wx = (cx - v.x) / v.zoom;
          const wy = (cy - v.y) / v.zoom;
          return { zoom: nz, x: cx - wx * nz, y: cy - wy * nz };
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fitToScreen, vpSize]);

  // Compute branch focus dimming set for ZEN mode
  const focusedSet = useMemo(() => {
    if (!props.zenFocusBranch || !selected || selected.kind !== 'topic') return null;
    const set = new Set<string>();
    const addDown = (id: string) => {
      const n = layout.nodes.get(id);
      if (!n) return;
      set.add(id);
      n.topic.children.forEach((c) => addDown(c.id));
    };
    addDown(selected.id);
    let cur = layout.nodes.get(selected.id)?.parentId ?? null;
    while (cur) {
      set.add(cur);
      cur = layout.nodes.get(cur)?.parentId ?? null;
    }
    return set;
  }, [props.zenFocusBranch, selected, layout.nodes]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - view.x) / view.zoom,
        y: (clientY - rect.top - view.y) / view.zoom,
      };
    },
    [view],
  );

  // Minimap metrics
  const mmW = 160;
  const mmH = 98;
  const mmScale = Math.min(mmW / Math.max(1, layout.bounds.width), mmH / Math.max(1, layout.bounds.height));

  const panToMiniMapPoint = useCallback(
    (clientX: number, clientY: number) => {
      const el = miniMapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      const wx = layout.bounds.x + mx / mmScale;
      const wy = layout.bounds.y + my / mmScale;
      setView((v) => ({
        ...v,
        x: vpSize.w / 2 - wx * v.zoom,
        y: vpSize.h / 2 - wy * v.zoom,
      }));
    },
    [layout.bounds, mmScale, vpSize],
  );

  const handleBackgroundPointerDown = (e: React.PointerEvent) => {
    setNotePopover(null);
    if (props.shotMode) {
      const w = screenToWorld(e.clientX, e.clientY);
      dragRef.current = { mode: 'marquee', startClientX: e.clientX, startClientY: e.clientY, origX: w.x, origY: w.y };
      setMarquee({ startX: w.x, startY: w.y, curX: w.x, curY: w.y });
      return;
    }
    if (e.button === 0 || e.button === 1) {
      dragRef.current = { mode: 'pan', startClientX: e.clientX, startClientY: e.clientY, origX: view.x, origY: view.y };
      setPanning(true);
    }
  };

  const handleNodePointerDown = useCallback(
    (id: string, e: React.PointerEvent) => {
      e.stopPropagation();
      setNotePopover(null);

      if (props.relMode) {
        if (!relSourceId) {
          setRelSourceId(id);
          props.onSelect({ kind: 'topic', id });
          props.onToast('Now click the target topic to connect.');
        } else if (relSourceId !== id) {
          props.onAddRelationship(relSourceId, id);
          setRelSourceId(null);
          props.onExitRelMode();
        }
        return;
      }

      props.onSelect({ kind: 'topic', id });
      const node = layout.nodes.get(id);
      if (!node || id === sheet.rootTopic.id || node.isSummaryTopic) return;
      if (e.button !== 0) return;

      dragRef.current = {
        mode: 'node',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: node.topic.freeOffset?.x ?? (node.isFloating ? node.x : 0),
        origY: node.topic.freeOffset?.y ?? (node.isFloating ? node.y : 0),
        targetId: id,
        moved: false,
        checkpointed: false,
      };
    },
    [props, relSourceId, layout.nodes, sheet.rootTopic.id],
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startClientX;
      const dy = e.clientY - d.startClientY;

      if (d.mode === 'pan') {
        setView((v) => ({ ...v, x: d.origX + dx, y: d.origY + dy }));
      } else if (d.mode === 'minimap') {
        panToMiniMapPoint(e.clientX, e.clientY);
      } else if (d.mode === 'marquee') {
        const w = screenToWorld(e.clientX, e.clientY);
        setMarquee((m) => (m ? { ...m, curX: w.x, curY: w.y } : null));
      } else if (d.mode === 'cp1' || d.mode === 'cp2') {
        if (d.targetId) {
          if (!d.checkpointed) {
            props.onCheckpoint();
            d.checkpointed = true;
          }
          const patch =
            d.mode === 'cp1'
              ? { cp1Offset: { x: d.origX + dx / view.zoom, y: d.origY + dy / view.zoom } }
              : { cp2Offset: { x: d.origX + dx / view.zoom, y: d.origY + dy / view.zoom } };
          props.onUpdateRelationship(d.targetId, patch, true);
        }
      } else if (d.mode === 'node' && d.targetId) {
        if (Math.hypot(dx, dy) > 6) d.moved = true;
        if (!d.moved) return;
        const n = layout.nodes.get(d.targetId);
        if (sheet.freePositioning || n?.isFloating) {
          if (!d.checkpointed) {
            props.onCheckpoint();
            d.checkpointed = true;
          }
          props.onMoveFreeOffset(
            d.targetId,
            {
              x: Math.round(d.origX + dx / view.zoom),
              y: Math.round(d.origY + dy / view.zoom),
            },
            true,
          );
        } else {
          // Highlight drop target under cursor
          const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-topic-id]') as HTMLElement | null;
          const tid = el?.getAttribute('data-topic-id') ?? null;
          setDropTargetId(tid && tid !== d.targetId ? tid : null);
        }
      }
    };

    const onUp = (e: PointerEvent) => {
      const d = dragRef.current;
      dragRef.current = null;
      setPanning(false);

      if (!d) return;
      if (d.mode === 'marquee' && marquee) {
        const x = Math.min(marquee.startX, marquee.curX);
        const y = Math.min(marquee.startY, marquee.curY);
        const width = Math.abs(marquee.curX - marquee.startX);
        const height = Math.abs(marquee.curY - marquee.startY);
        if (width > 24 && height > 24) {
          setCapturedRect({ x, y, width, height });
        }
        setMarquee(null);
      } else if (d.mode === 'node' && d.moved && d.targetId) {
        const n = layout.nodes.get(d.targetId);
        if (!sheet.freePositioning && !n?.isFloating) {
          const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-topic-id]') as HTMLElement | null;
          const targetId = el?.getAttribute('data-topic-id');
          if (targetId && targetId !== d.targetId) {
            props.onReparent(d.targetId, targetId);
          }
        }
      }
      setDropTargetId(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [layout.nodes, marquee, panToMiniMapPoint, props, screenToWorld, sheet.freePositioning, view.zoom]);

  const handleBackgroundDoubleClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('[data-topic-id]')) return;
    if ((e.target as HTMLElement).closest('.canvas-callout')) return;
    const w = screenToWorld(e.clientX, e.clientY);
    props.onAddFloatingAt(Math.round(w.x), Math.round(w.y));
  };

  const handleBackgroundContextMenu = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('[data-topic-id]')) return;
    e.preventDefault();
    const w = screenToWorld(e.clientX, e.clientY);
    props.onOpenContextMenu({
      x: e.clientX,
      y: e.clientY,
      kind: 'canvas',
      worldX: Math.round(w.x),
      worldY: Math.round(w.y),
    });
  };

  // Live viewport indicator rectangle inside the MiniMap
  const vpWorldX = -view.x / view.zoom;
  const vpWorldY = -view.y / view.zoom;
  const vpWorldW = vpSize.w / view.zoom;
  const vpWorldH = vpSize.h / view.zoom;
  const mmRectX = Math.max(0, (vpWorldX - layout.bounds.x) * mmScale);
  const mmRectY = Math.max(0, (vpWorldY - layout.bounds.y) * mmScale);
  const mmRectW = Math.min(mmW - mmRectX, Math.max(10, vpWorldW * mmScale));
  const mmRectH = Math.min(mmH - mmRectY, Math.max(8, vpWorldH * mmScale));

  return (
    <div
      ref={viewportRef}
      className={`canvas-viewport ${panning ? 'panning' : ''} ${props.relMode ? 'rel-mode' : ''} ${props.shotMode ? 'shot-mode' : ''}`}
      style={{ background: theme.canvasBg }}
      onPointerDown={handleBackgroundPointerDown}
      onDoubleClick={handleBackgroundDoubleClick}
      onContextMenu={handleBackgroundContextMenu}
    >
      {/* Interactive banners */}
      {props.relMode && (
        <div className="canvas-banner">
          <span>
            {relSourceId ? 'Click the target topic to draw relationship' : 'Click the source topic to start a relationship'}
          </span>
          <button className="tb-btn icon-only" onClick={() => { setRelSourceId(null); props.onExitRelMode(); }}>
            <X size={14} />
          </button>
        </div>
      )}
      {props.shotMode && !capturedRect && (
        <div className="canvas-banner">
          <span>Map Shot: Drag a rectangle to capture any region</span>
          <button className="tb-btn icon-only" onClick={props.onExitShotMode}>
            <X size={14} />
          </button>
        </div>
      )}
      {capturedRect && (
        <div className="canvas-banner" style={{ borderColor: '#139A72' }}>
          <span>Captured {Math.round(capturedRect.width)}×{Math.round(capturedRect.height)}px</span>
          <button
            className="btn primary"
            style={{ height: 26, padding: '0 10px', fontSize: 11.5 }}
            onClick={() => {
              exportPngFile(sheet, layout, theme, { scale: 2, cropRect: capturedRect }).then(() => {
                props.onToast('Map Shot PNG downloaded!');
                setCapturedRect(null);
                props.onExitShotMode();
              });
            }}
          >
            <Download size={12} /> PNG 2x
          </button>
          <button
            className="btn"
            style={{ height: 26, padding: '0 10px', fontSize: 11.5 }}
            onClick={() => {
              exportSvgFile(sheet, layout, theme, capturedRect);
              props.onToast('Map Shot SVG downloaded!');
              setCapturedRect(null);
              props.onExitShotMode();
            }}
          >
            SVG
          </button>
          <button className="tb-btn icon-only" onClick={() => { setCapturedRect(null); props.onExitShotMode(); }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* World Stage */}
      <div
        className="canvas-stage"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
      >
        <svg className="canvas-svg-layer" width="1" height="1">
          <defs>
            {sheet.relationships.map((r) => (
              <marker
                key={`arr_${r.id}`}
                id={`arrow_${r.id}`}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 1 1 L 9 5 L 1 9" fill="none" stroke={r.color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </marker>
            ))}
          </defs>

          {/* Spine Lines (Timeline / Fishbone) */}
          {layout.spineLines.map((sp, i) => (
            <line
              key={i}
              x1={sp.x1}
              y1={sp.y1}
              x2={sp.x2}
              y2={sp.y2}
              stroke={sp.color}
              strokeWidth={sp.width}
              strokeLinecap="round"
            />
          ))}

          {/* Boundaries */}
          {layout.boundaries.map((b) => {
            const isSel = selected?.kind === 'boundary' && selected.id === b.id;
            return (
              <g key={b.id}>
                <path
                  d={b.path}
                  fill={b.boundary.fill}
                  stroke={isSel ? '#2F6FED' : b.boundary.stroke}
                  strokeWidth={isSel ? 2.5 : 1.5}
                  strokeDasharray={b.boundary.strokeStyle === 'dashed' ? '6 4' : undefined}
                  className={b.id.startsWith('matrix_card_') ? undefined : 'interactive-fill'}
                  onPointerDown={(e) => {
                    if (b.id.startsWith('matrix_card_')) return;
                    e.stopPropagation();
                    props.onSelect({ kind: 'boundary', id: b.id, ownerId: b.ownerId });
                  }}
                />
                {b.boundary.title && (
                  <text
                    x={b.rect.x + 12}
                    y={b.rect.y + 15}
                    fontSize="11"
                    fontWeight="600"
                    fill={b.boundary.stroke}
                    style={{ pointerEvents: 'none' }}
                  >
                    {b.boundary.title}
                  </text>
                )}
              </g>
            );
          })}

          {/* Branch Connectors */}
          {layout.edges.map((edge) =>
            edge.isFilled ? (
              <path key={edge.id} d={edge.path} fill={edge.color} opacity="0.92" />
            ) : (
              <path
                key={edge.id}
                d={edge.path}
                fill="none"
                stroke={edge.color}
                strokeWidth={edge.depth === 1 ? 2.6 : 1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ),
          )}

          {/* Summary Braces */}
          {layout.summaries.map((s) => {
            const isSel = selected?.kind === 'summary' && selected.id === s.id;
            return (
              <path
                key={s.id}
                d={s.bracePath}
                fill="none"
                stroke={isSel ? '#2F6FED' : theme.central.fill}
                strokeWidth={isSel ? 3 : 2}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={isSel ? 1 : 0.65}
                className="interactive-overlay"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  props.onSelect({ kind: 'summary', id: s.id, ownerId: s.ownerId });
                }}
              />
            );
          })}

          {/* Callout tails */}
          {layout.callouts.map((co) => (
            <path key={`tail_${co.id}`} d={co.tailPath} fill={co.callout.fill ?? '#FFF7E8'} stroke="#E5A93C" strokeWidth="1" />
          ))}

          {/* Relationships */}
          {sheet.relationships.map((rel) => {
            const src = layout.nodes.get(rel.sourceId);
            const tgt = layout.nodes.get(rel.targetId);
            if (!src || !tgt) return null;
            const curve = computeRelationshipCurve(src, tgt, rel);
            const isSel = selected?.kind === 'relationship' && selected.id === rel.id;
            const dash =
              rel.lineStyle === 'dashed' ? '7 5' : rel.lineStyle === 'dotted' ? '2 4' : undefined;
            return (
              <g key={rel.id}>
                <path
                  d={curve.path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="14"
                  className="interactive-overlay"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    props.onSelect({ kind: 'relationship', id: rel.id });
                  }}
                />
                <path
                  d={curve.path}
                  fill="none"
                  stroke={rel.color}
                  strokeWidth={isSel ? 2.8 : 2}
                  strokeDasharray={dash}
                  markerEnd={rel.endArrow === 'arrow' ? `url(#arrow_${rel.id})` : undefined}
                  markerStart={rel.startArrow === 'arrow' ? `url(#arrow_${rel.id})` : undefined}
                />
                {rel.startArrow === 'dot' && (
                  <circle cx={curve.start.x} cy={curve.start.y} r="4" fill={rel.color} />
                )}
                {rel.endArrow === 'dot' && (
                  <circle cx={curve.end.x} cy={curve.end.y} r="4" fill={rel.color} />
                )}
                {rel.label && (
                  <g
                    className="interactive-fill"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      props.onSelect({ kind: 'relationship', id: rel.id });
                    }}
                  >
                    <rect
                      x={curve.mid.x - (rel.label.length * 3.4 + 10)}
                      y={curve.mid.y - 10}
                      width={rel.label.length * 6.8 + 20}
                      height={20}
                      rx={10}
                      fill={theme.canvasBg}
                      stroke={rel.color}
                      strokeWidth="1.2"
                    />
                    <text
                      x={curve.mid.x}
                      y={curve.mid.y + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="600"
                      fill={rel.color}
                    >
                      {rel.label}
                    </text>
                  </g>
                )}
                {isSel && (
                  <>
                    <line x1={curve.start.x} y1={curve.start.y} x2={curve.cp1.x} y2={curve.cp1.y} stroke={rel.color} strokeWidth="1" opacity="0.4" />
                    <line x1={curve.end.x} y1={curve.end.y} x2={curve.cp2.x} y2={curve.cp2.y} stroke={rel.color} strokeWidth="1" opacity="0.4" />
                    <circle
                      cx={curve.cp1.x} cy={curve.cp1.y} r="6" fill="#FFFFFF" stroke={rel.color} strokeWidth="2" className="cp-handle"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = {
                          mode: 'cp1',
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: rel.cp1Offset?.x ?? 0,
                          origY: rel.cp1Offset?.y ?? 0,
                          targetId: rel.id,
                          checkpointed: false,
                        };
                      }}
                    />
                    <circle
                      cx={curve.cp2.x} cy={curve.cp2.y} r="6" fill="#FFFFFF" stroke={rel.color} strokeWidth="2" className="cp-handle"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        dragRef.current = {
                          mode: 'cp2',
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: rel.cp2Offset?.x ?? 0,
                          origY: rel.cp2Offset?.y ?? 0,
                          targetId: rel.id,
                          checkpointed: false,
                        };
                      }}
                    />
                  </>
                )}
              </g>
            );
          })}

          {marquee && (
            <rect
              x={Math.min(marquee.startX, marquee.curX)}
              y={Math.min(marquee.startY, marquee.curY)}
              width={Math.abs(marquee.curX - marquee.startX)}
              height={Math.abs(marquee.curY - marquee.startY)}
              fill="rgba(232,67,53,0.1)"
              stroke="#E84335"
              strokeWidth={2 / view.zoom}
              strokeDasharray="6 4"
            />
          )}
        </svg>

        {/* HTML Topic Node Layer */}
        <div className="topic-layer">
          {layout.orderedNodes.map((node) => {
            const filterDimmed = !matchesFilter(node.topic, filter);
            const focusDimmed = focusedSet ? !focusedSet.has(node.id) : false;
            return (
              <TopicNode
                key={node.id}
                node={node}
                theme={theme}
                selected={selected?.kind === 'topic' && selected.id === node.id}
                editing={props.editingTopicId === node.id}
                dimmed={filterDimmed || focusDimmed}
                dropTarget={dropTargetId === node.id}
                onSelect={(id, e) => handleNodePointerDown(id, e)}
                onPointerDownNode={handleNodePointerDown}
                onContextMenuNode={(id, e) => {
                  props.onSelect({ kind: 'topic', id });
                  props.onOpenContextMenu({ x: e.clientX, y: e.clientY, kind: 'topic', topicId: id });
                }}
                onStartEdit={(id) => props.onSetEditingTopicId(id)}
                onCommitEdit={props.onCommitEdit}
                onCancelEdit={() => props.onSetEditingTopicId(null)}
                onToggleCollapse={props.onToggleCollapse}
                onToggleTaskDone={props.onToggleTaskDone}
                onFollowTopicLink={props.onFollowTopicLink}
                onShowNotes={(id, pos) => {
                  const n = layout.nodes.get(id);
                  if (n?.topic.notes) {
                    setNotePopover({ id, text: n.topic.notes, x: pos.x, y: pos.y });
                  }
                }}
              />
            );
          })}

          {/* Callouts with inline double-click editing */}
          {layout.callouts.map((co) => {
            const isEditingCo = editingCalloutId === co.id;
            const commitCallout = () => {
              if (!calloutCancelRef.current) {
                props.onUpdateCallout(co.topicId, {
                  ...co.callout,
                  text: calloutDraft.trim() || co.callout.text,
                });
              }
              calloutCancelRef.current = false;
              setEditingCalloutId(null);
            };
            return (
              <div
                key={co.id}
                className="canvas-callout"
                title="Double-click to edit callout"
                style={{
                  left: co.x,
                  top: co.y,
                  width: co.width,
                  height: co.height,
                  background: co.callout.fill ?? '#FFF7E8',
                  color: co.callout.textColor ?? '#78350F',
                  cursor: isEditingCo ? 'text' : 'pointer',
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  props.onSelect({ kind: 'topic', id: co.topicId });
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  calloutCancelRef.current = false;
                  setCalloutDraft(co.callout.text);
                  setEditingCalloutId(co.id);
                }}
              >
                {isEditingCo ? (
                  <input
                    className="topic-inline-input"
                    style={{ fontSize: 11, padding: '1px 4px' }}
                    autoFocus
                    value={calloutDraft}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => setCalloutDraft(e.target.value)}
                    onBlur={commitCallout}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        commitCallout();
                      } else if (e.key === 'Escape') {
                        calloutCancelRef.current = true;
                        setEditingCalloutId(null);
                      }
                    }}
                  />
                ) : (
                  co.callout.text
                )}
              </div>
            );
          })}

          {/* Notes Popover */}
          {notePopover && (
            <div
              className="note-popover"
              style={{ left: notePopover.x, top: notePopover.y }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontWeight: 700, fontSize: 11 }}>
                <span>Topic Note</span>
                <button className="sheet-action" onClick={() => setNotePopover(null)}><X size={12} /></button>
              </div>
              {notePopover.text}
            </div>
          )}
        </div>
      </div>

      {/* Bottom-Right Interactive MiniMap + Zoom Controls */}
      <div className="canvas-hud" onPointerDown={(e) => e.stopPropagation()}>
        <div className="minimap" title="Click or drag to pan">
          <svg
            ref={miniMapRef}
            width={mmW}
            height={mmH}
            viewBox={`0 0 ${mmW} ${mmH}`}
            style={{ cursor: 'pointer', display: 'block' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              dragRef.current = {
                mode: 'minimap',
                startClientX: e.clientX,
                startClientY: e.clientY,
                origX: 0,
                origY: 0,
              };
              panToMiniMapPoint(e.clientX, e.clientY);
            }}
          >
            {layout.edges.map((e) => (
              <line
                key={e.id}
                x1={(e.startX - layout.bounds.x) * mmScale}
                y1={(e.startY - layout.bounds.y) * mmScale}
                x2={(e.endX - layout.bounds.x) * mmScale}
                y2={(e.endY - layout.bounds.y) * mmScale}
                stroke={e.color}
                strokeWidth="1"
                opacity="0.7"
              />
            ))}
            {layout.orderedNodes.map((n) => (
              <rect
                key={n.id}
                x={(n.x - layout.bounds.x) * mmScale}
                y={(n.y - layout.bounds.y) * mmScale}
                width={Math.max(4, n.width * mmScale)}
                height={Math.max(3, n.height * mmScale)}
                rx="1.5"
                fill={n.depth === 0 ? theme.central.fill : n.branchColor}
                opacity={selected?.kind === 'topic' && selected.id === n.id ? 1 : 0.72}
              />
            ))}
            <rect
              x={mmRectX}
              y={mmRectY}
              width={mmRectW}
              height={mmRectH}
              rx="2"
              fill="rgba(47, 111, 237, 0.1)"
              stroke="#2F6FED"
              strokeWidth="1.2"
              style={{ pointerEvents: 'none' }}
            />
          </svg>
        </div>
        <div className="zoom-controls">
          <button className="tb-btn icon-only" style={{ height: 24, width: 24 }} title="Zoom Out (Ctrl+-)" onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.18, v.zoom * 0.85) }))}>
            <Minus size={13} />
          </button>
          <span className="zoom-readout" title="Reset to 100%" onClick={() => setView((v) => ({ ...v, zoom: 1 }))}>
            {Math.round(view.zoom * 100)}%
          </span>
          <button className="tb-btn icon-only" style={{ height: 24, width: 24 }} title="Zoom In (Ctrl++)" onClick={() => setView((v) => ({ ...v, zoom: Math.min(3.2, v.zoom * 1.15) }))}>
            <Plus size={13} />
          </button>
          <div className="tb-divider" style={{ height: 14, margin: '0 2px' }} />
          <button className="tb-btn icon-only" style={{ height: 24, width: 24 }} title="Center Root Topic" onClick={centerRoot}>
            <LocateFixed size={13} />
          </button>
          <button className="tb-btn icon-only" style={{ height: 24, width: 24 }} title="Fit Map to Screen (Ctrl+0)" onClick={fitToScreen}>
            <Maximize2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
