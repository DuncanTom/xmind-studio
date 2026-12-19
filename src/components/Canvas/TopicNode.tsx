import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Link2,
  Paperclip,
  StickyNote,
  Volume2,
  Square,
  Calendar,
} from 'lucide-react';
import type { LayoutNode, MapTheme } from '../../types/mindmap';
import { getNodeTokens } from '../../layout/measure';
import { buildShapePath } from '../../layout/geometry';
import { MARKER_MAP, STICKER_MAP } from '../../data/markers';
import { renderLatex } from '../../utils/katexRender';
import { formatShortDate } from '../../utils/dates';

interface TopicNodeProps {
  node: LayoutNode;
  theme: MapTheme;
  selected: boolean;
  editing: boolean;
  dimmed: boolean;
  dropTarget: boolean;
  onSelect: (id: string, e: React.PointerEvent) => void;
  onStartEdit: (id: string) => void;
  onCommitEdit: (id: string, title: string) => void;
  onCancelEdit: () => void;
  onToggleCollapse: (id: string) => void;
  onToggleTaskDone: (id: string, done: boolean) => void;
  onFollowTopicLink: (sheetId: string, topicId: string) => void;
  onShowNotes: (id: string, rect: { x: number; y: number }) => void;
  onPointerDownNode: (id: string, e: React.PointerEvent) => void;
  onContextMenuNode?: (id: string, e: React.MouseEvent) => void;
}

export const TopicNode: React.FC<TopicNodeProps> = React.memo(({
  node,
  theme,
  selected,
  editing,
  dimmed,
  dropTarget,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onToggleCollapse,
  onToggleTaskDone,
  onFollowTopicLink,
  onShowNotes,
  onPointerDownNode,
  onContextMenuNode,
}) => {
  const { topic } = node;
  const tokens = getNodeTokens(topic, node.depth, theme, node.isFloating);
  const shape = topic.style?.shape ?? tokens.shape;
  const fill = topic.style?.fill ?? tokens.fill;
  const stroke = topic.style?.borderColor ?? (shape === 'underline' ? node.branchColor : tokens.borderColor);
  const strokeW = topic.style?.borderWidth ?? (shape === 'underline' ? 2 : tokens.borderWidth);
  const textColor = topic.style?.textColor ?? tokens.textColor;
  const fontSize = topic.style?.fontSize ?? tokens.fontSize;
  const fontWeight = topic.style?.fontWeight ?? tokens.fontWeight;

  const [draft, setDraft] = useState(topic.title);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    if (editing) {
      cancelledRef.current = false;
      setDraft(topic.title);
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [editing, topic.title]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const shapePath = buildShapePath(shape, 0, 0, node.width, node.height, tokens.radius);
  const sticker = topic.sticker ? STICKER_MAP.get(topic.sticker) : undefined;

  const toggleAudio = (e: React.MouseEvent) => {
    e.stopPropagation();
    const first = topic.audioNotes[0];
    if (!first) return;
    if (playingAudioId === first.id && audioRef.current) {
      audioRef.current.pause();
      setPlayingAudioId(null);
      return;
    }
    try {
      if (audioRef.current) audioRef.current.pause();
      const el = new Audio(first.dataUrl);
      audioRef.current = el;
      el.onended = () => setPlayingAudioId(null);
      el.play().catch(() => setPlayingAudioId(null));
      setPlayingAudioId(first.id);
    } catch {
      setPlayingAudioId(null);
    }
  };

  return (
    <div
      data-topic-id={node.id}
      className={`topic-node ${selected ? 'selected' : ''} ${dimmed ? 'dimmed' : ''} ${dropTarget ? 'drop-target' : ''}`}
      style={{
        left: node.x,
        top: node.y,
        width: node.width,
        height: node.height,
        color: textColor,
        fontSize,
        fontWeight,
        fontStyle: topic.style?.italic ? 'italic' : 'normal',
        padding: `${tokens.paddingY}px ${tokens.paddingX}px`,
      }}
      onPointerDown={(e) => onPointerDownNode(node.id, e)}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onStartEdit(node.id);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenuNode?.(node.id, e);
      }}
    >
      {/* Shape vector background */}
      <svg className="topic-shape-bg" width={node.width} height={node.height} viewBox={`0 0 ${node.width} ${node.height}`}>
        {shape === 'underline' ? (
          <path d={shapePath} fill="none" stroke={stroke} strokeWidth={strokeW} strokeLinecap="round" />
        ) : (
          <path
            d={shapePath}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeW}
            style={{
              filter: node.depth === 0 ? 'drop-shadow(0 6px 14px rgba(15, 23, 42, 0.16))' : node.depth === 1 ? 'drop-shadow(0 2px 6px rgba(15, 23, 42, 0.06))' : undefined,
            }}
          />
        )}
      </svg>

      <div className="topic-selection-ring" style={{ borderRadius: shape === 'pill' ? 99 : tokens.radius + 3 }} />

      <div className="topic-content">
        {topic.image?.dataUrl && (
          <img
            src={topic.image.dataUrl}
            alt={topic.image.alt ?? topic.title}
            className="topic-image"
            style={{ width: Math.min(200, topic.image.width || 140), maxHeight: 130 }}
          />
        )}

        <div className="topic-row">
          {topic.task?.enabled && (
            <button
              className={`topic-task-btn ${topic.task.done ? 'done' : ''}`}
              title={topic.task.done ? 'Mark incomplete' : 'Mark complete'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleTaskDone(node.id, !topic.task?.done);
              }}
            >
              {topic.task.done && <Check size={11} strokeWidth={3} />}
            </button>
          )}

          {sticker && (
            <span className="topic-sticker" title={sticker.label}>
              <svg width="24" height="24" viewBox="0 0 32 32" dangerouslySetInnerHTML={{ __html: sticker.svgInner }} />
            </span>
          )}

          {topic.markers.map((mid) => {
            const def = MARKER_MAP.get(mid);
            if (!def) return null;
            if (def.progress !== undefined) {
              const r = 6.5;
              const circ = 2 * Math.PI * r;
              const off = circ * (1 - def.progress / 100);
              return (
                <span key={mid} className="topic-marker" title={def.label}>
                  <svg width="16" height="16" viewBox="0 0 18 18">
                    <circle cx="9" cy="9" r={r} fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="3" />
                    <circle
                      cx="9" cy="9" r={r} fill="none" stroke={def.color} strokeWidth="3"
                      strokeDasharray={circ} strokeDashoffset={off}
                      transform="rotate(-90 9 9)"
                    />
                  </svg>
                </span>
              );
            }
            return (
              <span
                key={mid}
                className="topic-marker"
                title={def.label}
                style={{
                  background: def.bg ?? 'rgba(148,163,184,0.16)',
                  color: def.bg ? def.color : def.color,
                }}
              >
                {def.text}
              </span>
            );
          })}

          {editing ? (
            <input
              ref={inputRef}
              className="topic-inline-input"
              value={draft}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => {
                if (!cancelledRef.current) onCommitEdit(node.id, draft);
                cancelledRef.current = false;
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  cancelledRef.current = true;
                  onCommitEdit(node.id, draft);
                }
                if (e.key === 'Escape') {
                  cancelledRef.current = true;
                  onCancelEdit();
                }
              }}
            />
          ) : (
            <span
              className="topic-title"
              style={{ textDecoration: topic.task?.enabled && topic.task.done ? 'line-through' : undefined, opacity: topic.task?.enabled && topic.task.done ? 0.65 : 1 }}
            >
              {node.numberingLabel && <span className="topic-number">{node.numberingLabel}</span>}
              {topic.title || 'Untitled'}
            </span>
          )}

          {/* Inline rich badges */}
          {topic.notes && (
            <button
              className="topic-icon-btn"
              title="View note"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onShowNotes(node.id, { x: node.x + node.width + 8, y: node.y });
              }}
            >
              <StickyNote size={11} />
            </button>
          )}
          {topic.href && (
            <a
              className="topic-icon-btn"
              href={topic.href}
              target="_blank"
              rel="noreferrer"
              title={`Open link: ${topic.href}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink size={11} />
            </a>
          )}
          {topic.topicLinkId && (
            <button
              className="topic-icon-btn"
              title="Jump to linked topic"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onFollowTopicLink(topic.topicLinkId!.sheetId, topic.topicLinkId!.topicId);
              }}
            >
              <Link2 size={11} />
            </button>
          )}
          {topic.attachments.length > 0 && (
            <span className="topic-icon-btn" title={`${topic.attachments.length} attachment(s)`}>
              <Paperclip size={11} />
            </span>
          )}
          {topic.audioNotes.length > 0 && (
            <button
              className="topic-icon-btn"
              title={playingAudioId ? 'Stop audio note' : 'Play audio note'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={toggleAudio}
            >
              {playingAudioId ? <Square size={10} /> : <Volume2 size={11} />}
            </button>
          )}
        </div>

        {topic.equation?.trim() && (
          <div
            className="topic-equation"
            dangerouslySetInnerHTML={{ __html: renderLatex(topic.equation) }}
          />
        )}

        {topic.labels.length > 0 && (
          <div className="topic-labels">
            {topic.labels.map((lbl) => (
              <span key={lbl} className="topic-label-pill">
                {lbl}
              </span>
            ))}
          </div>
        )}

        {topic.task?.enabled && (topic.task.startDate || topic.task.assignee) && (
          <div className="topic-meta-bar">
            {topic.task.startDate && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <Calendar size={10} />
                {formatShortDate(topic.task.startDate)}
                {topic.task.endDate && topic.task.endDate !== topic.task.startDate
                  ? `–${formatShortDate(topic.task.endDate)}`
                  : ''}
              </span>
            )}
            {topic.task.assignee && <span>@{topic.task.assignee}</span>}
          </div>
        )}
      </div>

      {/* Collapse / Expand toggle */}
      {!node.isSummaryTopic && topic.children.length > 0 && (
        <button
          className={`topic-collapse-btn ${
            node.structure === 'org-down' || node.side === 'bottom'
              ? 'bottom'
              : node.side === 'left'
              ? 'left'
              : 'right'
          }`}
          title={topic.collapsed ? 'Expand branch' : 'Collapse branch'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse(node.id);
          }}
        >
          {topic.collapsed ? topic.children.length : '−'}
        </button>
      )}
    </div>
  );
});
