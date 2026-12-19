import React, { useState } from 'react';
import { History, RotateCcw, Save, Trash2, X } from 'lucide-react';
import type { VersionSnapshot, Workbook } from '../../types/mindmap';
import { deleteSnapshot, loadSnapshots, saveSnapshot } from '../../store/workbookStore';
import { countTopicsInSheet } from '../../store/treeHelpers';

interface VersionHistoryModalProps {
  workbook: Workbook;
  onRestore: (wb: Workbook) => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export const VersionHistoryModal: React.FC<VersionHistoryModalProps> = ({
  workbook,
  onRestore,
  onToast,
  onClose,
}) => {
  const [snapshots, setSnapshots] = useState<VersionSnapshot[]>(() => loadSnapshots(workbook.id));
  const [label, setLabel] = useState('');

  const currentTopicCount = workbook.sheets.reduce((s, sh) => s + countTopicsInSheet(sh), 0);

  const handleSave = () => {
    saveSnapshot(workbook, label || `Checkpoint (${currentTopicCount} topics)`);
    setLabel('');
    setSnapshots(loadSnapshots(workbook.id));
    onToast('Version snapshot saved!');
  };

  const handleDelete = (id: string) => {
    deleteSnapshot(id);
    setSnapshots(loadSnapshots(workbook.id));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2><History size={17} /> Version History (30-Day+ Local Snapshots)</h2>
          <button className="tb-btn icon-only" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="insp-input"
              placeholder="Snapshot label (e.g. Before Q2 restructure)..."
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            />
            <button className="btn primary" onClick={handleSave}>
              <Save size={14} /> Save
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {snapshots.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--chrome-muted)', padding: '12px 0' }}>
                No snapshots yet. Save a named checkpoint above anytime.
              </div>
            ) : (
              snapshots.map((sn) => {
                const diff = sn.topicCount - currentTopicCount;
                return (
                  <div
                    key={sn.id}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: '1px solid var(--chrome-border)',
                      background: 'var(--chrome-surface)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{sn.label}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--chrome-muted)', marginTop: 2 }}>
                        {new Date(sn.timestamp).toLocaleString()} · {sn.sheetCount} sheets · {sn.topicCount} topics
                        {diff !== 0 && ` (${diff > 0 ? `+${diff}` : diff} vs current)`}
                      </div>
                    </div>
                    <button
                      className="btn"
                      style={{ height: 28, fontSize: 11.5 }}
                      onClick={() => {
                        onRestore(sn.data);
                        onToast(`Restored "${sn.label}"`);
                        onClose();
                      }}
                    >
                      <RotateCcw size={12} /> Restore
                    </button>
                    <button className="sheet-action" onClick={() => handleDelete(sn.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};
