import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import type { Workbook } from '../../types/mindmap';
import { collectAllTopics } from '../../store/treeHelpers';

interface FindReplaceBarProps {
  workbook: Workbook;
  onJumpTo: (sheetId: string, topicId: string) => void;
  onReplaceAll: (query: string, replacement: string, caseSensitive: boolean) => void;
  onClose: () => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  workbook,
  onJumpTo,
  onReplaceAll,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matchIdx, setMatchIdx] = useState(0);

  const matches = useMemo(() => {
    if (!query) return [];
    const q = caseSensitive ? query : query.toLowerCase();
    const out: Array<{ sheetId: string; topicId: string; title: string }> = [];
    workbook.sheets.forEach((sh) => {
      collectAllTopics(sh).forEach((it) => {
        const hay = caseSensitive ? `${it.topic.title} ${it.topic.notes ?? ''}` : `${it.topic.title} ${it.topic.notes ?? ''}`.toLowerCase();
        if (hay.includes(q)) {
          out.push({ sheetId: sh.id, topicId: it.topic.id, title: it.topic.title });
        }
      });
    });
    return out;
  }, [workbook, query, caseSensitive]);

  const step = (delta: number) => {
    if (matches.length === 0) return;
    const next = (matchIdx + delta + matches.length) % matches.length;
    setMatchIdx(next);
    onJumpTo(matches[next].sheetId, matches[next].topicId);
  };

  return (
    <div className="find-bar" role="search">
      <div className="find-row">
        <input
          className="insp-input"
          placeholder="Find across all sheets..."
          value={query}
          autoFocus
          onChange={(e) => {
            setQuery(e.target.value);
            setMatchIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') step(e.shiftKey ? -1 : 1);
            if (e.key === 'Escape') onClose();
          }}
        />
        <span style={{ fontSize: 11, color: 'var(--chrome-muted)', whiteSpace: 'nowrap' }}>
          {matches.length > 0 ? `${(matchIdx % matches.length) + 1}/${matches.length}` : '0'}
        </span>
        <button className="sheet-action" title="Previous match" onClick={() => step(-1)}><ChevronUp size={14} /></button>
        <button className="sheet-action" title="Next match" onClick={() => step(1)}><ChevronDown size={14} /></button>
        <button className="sheet-action" title="Close" onClick={onClose}><X size={14} /></button>
      </div>
      <div className="find-row">
        <input
          className="insp-input"
          placeholder="Replace with..."
          value={replacement}
          onChange={(e) => setReplacement(e.target.value)}
        />
        <button
          className="btn"
          style={{ height: 27, padding: '0 8px', fontSize: 11 }}
          disabled={matches.length === 0}
          onClick={() => onReplaceAll(query, replacement, caseSensitive)}
        >
          Replace All
        </button>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--chrome-muted)' }}>
        <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
        Case sensitive
      </label>
    </div>
  );
};
