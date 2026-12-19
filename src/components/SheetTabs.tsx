import React, { useState } from 'react';
import { Copy, Plus, X } from 'lucide-react';
import type { Sheet } from '../types/mindmap';

interface SheetTabsProps {
  sheets: Sheet[];
  activeSheetId: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, title: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

export const SheetTabs: React.FC<SheetTabsProps> = ({
  sheets,
  activeSheetId,
  onSelect,
  onAdd,
  onRename,
  onDuplicate,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const commit = () => {
    if (editingId && draft.trim()) onRename(editingId, draft.trim());
    setEditingId(null);
  };

  return (
    <footer className="sheet-bar" aria-label="Sheets">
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
    </footer>
  );
};
