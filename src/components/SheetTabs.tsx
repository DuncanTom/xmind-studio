import React, { useState } from 'react';
import { AlertTriangle, CheckSquare, Cloud, CloudOff, Compass, Copy, Loader2, Plus, X } from 'lucide-react';
import type { Sheet, StructureType } from '../types/mindmap';
import type { SyncStatus } from '../api/cloudClient';

const STRUCTURE_LABELS: Record<StructureType, string> = {
  mindmap: 'Mind Map',
  'logic-right': 'Logic →',
  'logic-left': '← Logic',
  'org-down': 'Org Chart',
  'tree-right': 'Tree',
  timeline: 'Timeline',
  fishbone: 'Fishbone',
  matrix: 'Matrix',
};

const SYNC_LABELS: Record<SyncStatus, string> = {
  local: 'Local',
  syncing: 'Syncing…',
  saved: 'Cloud · Saved',
  conflict: 'Conflict',
  error: 'Sync Error',
  offline: 'Offline',
};

interface SheetTabsProps {
  sheets: Sheet[];
  activeSheetId: string;
  activeStructure: StructureType;
  topicCount: number;
  taskDoneCount: number;
  taskTotalCount: number;
  guideDone: number;
  guideTotal: number;
  guideDismissed: boolean;
  syncStatus: SyncStatus;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, title: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleGuide: () => void;
  onOpenCloud: () => void;
}

export const SheetTabs: React.FC<SheetTabsProps> = ({
  sheets,
  activeSheetId,
  activeStructure,
  topicCount,
  taskDoneCount,
  taskTotalCount,
  guideDone,
  guideTotal,
  guideDismissed,
  syncStatus,
  onSelect,
  onAdd,
  onRename,
  onDuplicate,
  onDelete,
  onToggleGuide,
  onOpenCloud,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const commit = () => {
    if (editingId && draft.trim()) onRename(editingId, draft.trim());
    setEditingId(null);
  };

  const renderSyncIcon = () => {
    if (syncStatus === 'syncing') return <Loader2 size={11} className="spin-icon" />;
    if (syncStatus === 'conflict' || syncStatus === 'error') return <AlertTriangle size={11} />;
    if (syncStatus === 'offline') return <CloudOff size={11} />;
    return <Cloud size={11} />;
  };

  return (
    <footer className="sheet-bar" aria-label="Sheets and workspace status">
      <div className="sheet-tabs-scroll">
        {sheets.map((s) => {
          const active = s.id === activeSheetId;
          return (
            <div
              key={s.id}
              className={`sheet-tab ${active ? 'active' : ''}`}
              onClick={() => onSelect(s.id)}
              onDoubleClick={() => {
                setEditingId(s.id);
                setDraft(s.title);
              }}
            >
              {editingId === s.id ? (
                <input
                  className="sheet-tab-input"
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={commit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commit();
                    if (e.key === 'Escape') setEditingId(null);
                  }}
                />
              ) : (
                <span>{s.title}</span>
              )}
              {active && (
                <>
                  <button
                    className="sheet-action"
                    title="Duplicate sheet"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicate(s.id);
                    }}
                  >
                    <Copy size={11} />
                  </button>
                  {sheets.length > 1 && (
                    <button
                      className="sheet-action"
                      title="Delete sheet"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(s.id);
                      }}
                    >
                      <X size={12} />
                    </button>
                  )}
                </>
              )}
            </div>
          );
        })}
        <button className="tb-btn icon-only" title="Add new sheet" onClick={onAdd}>
          <Plus size={14} />
        </button>
      </div>

      <div className="sheet-status">
        <span className="status-chip">{STRUCTURE_LABELS[activeStructure] ?? activeStructure}</span>
        <span className="status-chip">{topicCount} topics</span>
        {taskTotalCount > 0 && (
          <span className="status-chip" title="Completed / total tasks in active sheet">
            <CheckSquare size={11} /> {taskDoneCount}/{taskTotalCount}
          </span>
        )}
        <button
          id="btn-cloud-status"
          className={`cloud-status-pill ${syncStatus}`}
          onClick={onOpenCloud}
          title={
            syncStatus === 'local'
              ? 'Stored locally — click to sign in & sync with Cloudflare D1'
              : `Cloud sync status: ${SYNC_LABELS[syncStatus]} — click to open Cloud Workbooks`
          }
        >
          {renderSyncIcon()}
          <span>{SYNC_LABELS[syncStatus]}</span>
        </button>
        <button
          id="btn-guide-pill"
          className={`guide-pill ${!guideDismissed && guideDone < guideTotal ? 'highlight' : ''}`}
          onClick={onToggleGuide}
          title="Open Getting Started checklist and guided tour"
        >
          <Compass size={12} />
          <span>Guide {guideDone}/{guideTotal}</span>
        </button>
      </div>
    </footer>
  );
};
