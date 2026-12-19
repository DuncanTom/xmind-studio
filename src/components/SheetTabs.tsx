import React, { useState } from 'react';
import { CheckSquare, Compass, Copy, Plus, X } from 'lucide-react';
import type { Sheet, StructureType } from '../types/mindmap';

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
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, title: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onToggleGuide: () => void;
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
  onSelect,
  onAdd,
  onRename,
  onDuplicate,
  onDelete,
  onToggleGuide,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const commit = () => {
    if (editingId && draft.trim()) onRename(editingId, draft.trim());
    setEditingId(null);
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
