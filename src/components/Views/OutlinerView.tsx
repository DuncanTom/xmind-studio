import React from 'react';
import { Check, ChevronDown, ChevronRight, Locate, Plus, Trash2 } from 'lucide-react';
import type { SelectedEntity, Sheet, Topic } from '../../types/mindmap';
import { renderLatex } from '../../utils/katexRender';

interface OutlinerViewProps {
  sheet: Sheet;
  selected: SelectedEntity;
  onSelect: (id: string) => void;
  onUpdateTopic: (id: string, patch: Partial<Topic>) => void;
  onToggleTaskDone: (id: string, done: boolean) => void;
  onToggleCollapse: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onAddSibling: (topicId: string) => void;
  onIndent: (topicId: string) => void;
  onOutdent: (topicId: string) => void;
  onDelete: (topicId: string) => void;
  onFocusInMap: (topicId: string) => void;
  onExpandAll: (collapsed: boolean) => void;
}

export const OutlinerView: React.FC<OutlinerViewProps> = (props) => {
  const { sheet, selected } = props;

  const renderNode = (topic: Topic, depth: number): React.ReactNode => {
    const isSel = selected?.kind === 'topic' && selected.id === topic.id;
    const hasKids = topic.children.length > 0;

    return (
      <div key={topic.id}>
        <div
          className={`outliner-row ${isSel ? 'selected' : ''}`}
          style={{ paddingLeft: depth * 24 + 8 }}
          onClick={() => props.onSelect(topic.id)}
        >
          <button
            className="sheet-action"
            style={{ marginTop: depth === 0 ? 8 : 3, visibility: hasKids ? 'visible' : 'hidden' }}
            onClick={(e) => {
              e.stopPropagation();
              props.onToggleCollapse(topic.id);
            }}
          >
            {topic.collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          </button>

          {topic.task?.enabled && (
            <button
              className={`topic-task-btn ${topic.task.done ? 'done' : ''}`}
              style={{ marginTop: 4 }}
              onClick={(e) => {
                e.stopPropagation();
                props.onToggleTaskDone(topic.id, !topic.task?.done);
              }}
            >
              {topic.task.done && <Check size={10} strokeWidth={3} />}
            </button>
          )}

          <div style={{ flex: 1, minWidth: 0 }}>
            <input
              className={`outliner-input depth-${Math.min(2, depth)} ${topic.task?.enabled && topic.task.done ? 'done' : ''}`}
              value={topic.title}
              onChange={(e) => props.onUpdateTopic(topic.id, { title: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (depth === 0) props.onAddChild(topic.id);
                  else props.onAddSibling(topic.id);
                } else if (e.key === 'Tab') {
                  e.preventDefault();
                  if (e.shiftKey) props.onOutdent(topic.id);
                  else props.onIndent(topic.id);
                }
              }}
            />
            {topic.equation && (
              <div
                style={{ fontSize: 12, marginTop: 3, opacity: 0.88 }}
                dangerouslySetInnerHTML={{ __html: renderLatex(topic.equation) }}
              />
            )}
            {topic.labels.length > 0 && (
              <div style={{ display: 'flex', gap: 4, marginTop: 3, flexWrap: 'wrap' }}>
                {topic.labels.map((l) => (
                  <span key={l} className="topic-label-pill">{l}</span>
                ))}
              </div>
            )}
            {topic.notes && (
              <div style={{ fontSize: 12, color: 'var(--chrome-muted)', marginTop: 3, lineHeight: 1.45 }}>
                {topic.notes}
              </div>
            )}
          </div>

          <div className="outliner-actions">
            <button className="sheet-action" title="Add subtopic" onClick={(e) => { e.stopPropagation(); props.onAddChild(topic.id); }}>
              <Plus size={13} />
            </button>
            <button className="sheet-action" title="Focus in Mind Map" onClick={(e) => { e.stopPropagation(); props.onFocusInMap(topic.id); }}>
              <Locate size={13} />
            </button>
            {depth > 0 && (
              <button className="sheet-action" title="Delete topic" onClick={(e) => { e.stopPropagation(); props.onDelete(topic.id); }}>
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>
        {!topic.collapsed && topic.children.map((c) => renderNode(c, depth + 1))}
      </div>
    );
  };

  return (
    <div className="outliner-view">
      <div className="outliner-doc">
        <div className="outliner-header">
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--chrome-muted)' }}>
              Outliner · Live Synced with Mind Map
            </div>
            <div style={{ fontSize: 12, color: 'var(--chrome-subtle)', marginTop: 2 }}>
              Press Enter for sibling · Tab to indent · Shift+Tab to outdent
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn" style={{ height: 28, fontSize: 11.5 }} onClick={() => props.onExpandAll(false)}>
              Expand All
            </button>
            <button className="btn" style={{ height: 28, fontSize: 11.5 }} onClick={() => props.onExpandAll(true)}>
              Collapse All
            </button>
          </div>
        </div>
        {renderNode(sheet.rootTopic, 0)}
      </div>
    </div>
  );
};
