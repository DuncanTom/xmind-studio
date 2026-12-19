import React, { useEffect, useRef } from 'react';
import {
  Braces,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  Edit3,
  Focus,
  GitBranch,
  Maximize2,
  LocateFixed,
  MessageSquarePlus,
  Mic,
  Paintbrush,
  ClipboardPaste,
  Plus,
  Sigma,
  SquareDashed,
  Trash2,
  WrapText,
} from 'lucide-react';

export interface ContextMenuState {
  x: number;
  y: number;
  kind: 'topic' | 'canvas';
  topicId?: string;
  worldX?: number;
  worldY?: number;
}

interface ContextMenuProps {
  menu: ContextMenuState;
  isRoot?: boolean;
  hasChildren?: boolean;
  collapsed?: boolean;
  hasCopiedTopic: boolean;
  hasCopiedStyle: boolean;
  hasTask: boolean;
  hasCallout: boolean;
  onClose: () => void;
  // Topic actions
  onEdit?: (topicId: string) => void;
  onAddChild?: (topicId: string) => void;
  onAddSibling?: (topicId: string) => void;
  onWrapParent?: (topicId: string) => void;
  onDuplicate?: (topicId: string) => void;
  onCopy?: (topicId: string) => void;
  onPaste?: (parentId: string) => void;
  onAddBoundary?: (topicId: string) => void;
  onAddSummary?: (topicId: string) => void;
  onToggleCallout?: (topicId: string) => void;
  onToggleTask?: (topicId: string) => void;
  onOpenEquation?: (topicId: string) => void;
  onOpenAudio?: (topicId: string) => void;
  onFormatPainter?: (topicId: string) => void;
  onToggleCollapse?: (topicId: string) => void;
  onDelete?: (topicId: string) => void;
  // Canvas actions
  onAddFloating?: (x: number, y: number) => void;
  onFitToScreen?: () => void;
  onCenterRoot?: () => void;
  onExpandAll?: (collapsed: boolean) => void;
  onEnterZen?: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = (props) => {
  const { menu, onClose } = props;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const left = Math.min(menu.x, window.innerWidth - 238);
  const top = Math.min(menu.y, window.innerHeight - (menu.kind === 'topic' ? 420 : 230));

  const run = (fn?: () => void) => {
    fn?.();
    onClose();
  };

  return (
    <div
      ref={ref}
      className="context-menu"
      style={{ left: Math.max(8, left), top: Math.max(8, top) }}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
    >
      {menu.kind === 'topic' && menu.topicId ? (
        <>
          <button className="menu-item" onClick={() => run(() => props.onEdit?.(menu.topicId!))}>
            <Edit3 size={14} /> Edit Title <span className="menu-hint">F2</span>
          </button>
          <button className="menu-item" onClick={() => run(() => props.onAddChild?.(menu.topicId!))}>
            <CornerDownRight size={14} /> Add Subtopic <span className="menu-hint">Tab</span>
          </button>
          {!props.isRoot && (
            <>
              <button className="menu-item" onClick={() => run(() => props.onAddSibling?.(menu.topicId!))}>
                <Plus size={14} /> Add Sibling <span className="menu-hint">Enter</span>
              </button>
              <button className="menu-item" onClick={() => run(() => props.onWrapParent?.(menu.topicId!))}>
                <WrapText size={14} /> Wrap Parent <span className="menu-hint">⇧Enter</span>
              </button>
            </>
          )}
          <div className="menu-sep" />
          <button className="menu-item" onClick={() => run(() => props.onCopy?.(menu.topicId!))}>
            <Copy size={14} /> Copy <span className="menu-hint">⌘C</span>
          </button>
          {props.hasCopiedTopic && (
            <button className="menu-item" onClick={() => run(() => props.onPaste?.(menu.topicId!))}>
              <ClipboardPaste size={14} /> Paste Subtopic <span className="menu-hint">⌘V</span>
            </button>
          )}
          {!props.isRoot && (
            <button className="menu-item" onClick={() => run(() => props.onDuplicate?.(menu.topicId!))}>
              <Copy size={14} /> Duplicate <span className="menu-hint">⌘D</span>
            </button>
          )}
          <button className="menu-item" onClick={() => run(() => props.onFormatPainter?.(menu.topicId!))}>
            <Paintbrush size={14} /> {props.hasCopiedStyle ? 'Paste Style' : 'Copy Style'}
          </button>
          <div className="menu-sep" />
          <button className="menu-item" onClick={() => run(() => props.onAddBoundary?.(menu.topicId!))}>
            <SquareDashed size={14} /> Add Boundary
          </button>
          <button className="menu-item" onClick={() => run(() => props.onAddSummary?.(menu.topicId!))}>
            <Braces size={14} /> Add Summary
          </button>
          <button className="menu-item" onClick={() => run(() => props.onToggleCallout?.(menu.topicId!))}>
            <MessageSquarePlus size={14} /> {props.hasCallout ? 'Remove Callout' : 'Add Callout'}
          </button>
          <button className="menu-item" onClick={() => run(() => props.onToggleTask?.(menu.topicId!))}>
            <CheckSquare size={14} /> {props.hasTask ? 'Remove Task' : 'Enable Task'}
          </button>
          <button className="menu-item" onClick={() => run(() => props.onOpenEquation?.(menu.topicId!))}>
            <Sigma size={14} /> LaTeX Equation...
          </button>
          <button className="menu-item" onClick={() => run(() => props.onOpenAudio?.(menu.topicId!))}>
            <Mic size={14} /> Audio Note...
          </button>
          {props.hasChildren && (
            <>
              <div className="menu-sep" />
              <button className="menu-item" onClick={() => run(() => props.onToggleCollapse?.(menu.topicId!))}>
                {props.collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                {props.collapsed ? 'Expand Branch' : 'Collapse Branch'}
              </button>
            </>
          )}
          {!props.isRoot && (
            <>
              <div className="menu-sep" />
              <button
                className="menu-item"
                style={{ color: '#DC2626' }}
                onClick={() => run(() => props.onDelete?.(menu.topicId!))}
              >
                <Trash2 size={14} /> Delete Topic <span className="menu-hint">Del</span>
              </button>
            </>
          )}
        </>
      ) : (
        <>
          <button
            className="menu-item"
            onClick={() => run(() => props.onAddFloating?.(menu.worldX ?? 0, menu.worldY ?? 0))}
          >
            <GitBranch size={14} /> Add Floating Topic Here
          </button>
          <div className="menu-sep" />
          <button className="menu-item" onClick={() => run(props.onFitToScreen)}>
            <Maximize2 size={14} /> Fit Map to Screen <span className="menu-hint">⌘0</span>
          </button>
          <button className="menu-item" onClick={() => run(props.onCenterRoot)}>
            <LocateFixed size={14} /> Center Root Topic
          </button>
          <button className="menu-item" onClick={() => run(() => props.onExpandAll?.(false))}>
            <ChevronDown size={14} /> Expand All Branches
          </button>
          <button className="menu-item" onClick={() => run(() => props.onExpandAll?.(true))}>
            <ChevronRight size={14} /> Collapse All Branches
          </button>
          <div className="menu-sep" />
          <button className="menu-item" onClick={() => run(props.onEnterZen)}>
            <Focus size={14} /> Enter ZEN Mode
          </button>
        </>
      )}
    </div>
  );
};
