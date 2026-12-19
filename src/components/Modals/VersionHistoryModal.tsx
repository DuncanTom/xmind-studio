import React, { useEffect, useState } from 'react';
import { Cloud, History, Loader2, RotateCcw, Save, Trash2, X } from 'lucide-react';
import type { VersionSnapshot, Workbook } from '../../types/mindmap';
import { deleteSnapshot, loadSnapshots, saveSnapshot } from '../../store/workbookStore';
import { countTopicsInSheet } from '../../store/treeHelpers';
import { cloudClient, type AuthUser } from '../../api/cloudClient';

interface VersionHistoryModalProps {
  workbook: Workbook;
  cloudUser?: AuthUser | null;
  onRestore: (wb: Workbook) => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export const VersionHistoryModal: React.FC<VersionHistoryModalProps> = ({
  workbook,
  cloudUser,
  onRestore,
  onToast,
  onClose,
}) => {
  const [snapshots, setSnapshots] = useState<VersionSnapshot[]>(() =>
    cloudUser ? [] : loadSnapshots(workbook.id),
  );
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(Boolean(cloudUser));
  const [saving, setSaving] = useState(false);

  const currentTopicCount = workbook.sheets.reduce((s, sh) => s + countTopicsInSheet(sh), 0);

  useEffect(() => {
    let cancelled = false;
    if (!cloudUser) {
      setSnapshots(loadSnapshots(workbook.id));
      setLoading(false);
      return;
    }
    setLoading(true);
    cloudClient
      .listSnapshots(workbook.id)
      .then((res) => {
        if (!cancelled) setSnapshots(res.snapshots);
      })
      .catch(() => {
        if (!cancelled) {
          setSnapshots(loadSnapshots(workbook.id));
          onToast('Could not reach cloud snapshots — showing local snapshots.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cloudUser, workbook.id, onToast]);

  const handleSave = async () => {
    const snapLabel = label.trim() || `Checkpoint (${currentTopicCount} topics)`;
    if (cloudUser) {
      setSaving(true);
      try {
        // Ensure workbook exists in D1 before creating a snapshot
        await cloudClient.saveWorkbook(workbook, undefined, true);
        const res = await cloudClient.createSnapshot(workbook.id, snapLabel, workbook);
        setSnapshots((prev) => [res.snapshot, ...prev].slice(0, 30));
        setLabel('');
        onToast('Cloud version snapshot saved!');
      } catch (err) {
        saveSnapshot(workbook, snapLabel);
        setSnapshots(loadSnapshots(workbook.id));
        onToast(`Cloud snapshot failed (${(err as Error).message}) — saved locally.`);
      } finally {
        setSaving(false);
      }
      return;
    }
    saveSnapshot(workbook, snapLabel);
    setLabel('');
    setSnapshots(loadSnapshots(workbook.id));
    onToast('Version snapshot saved!');
  };

  const handleDelete = async (id: string) => {
    if (cloudUser) {
      try {
        await cloudClient.deleteSnapshot(workbook.id, id);
        setSnapshots((prev) => prev.filter((s) => s.id !== id));
      } catch {
        onToast('Failed to delete cloud snapshot.');
      }
      return;
    }
    deleteSnapshot(id);
    setSnapshots(loadSnapshots(workbook.id));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>
            {cloudUser ? <Cloud size={17} color="#E84335" /> : <History size={17} />}
            Version History ({cloudUser ? 'Cloudflare D1 Snapshots' : '30-Day+ Local Snapshots'})
          </h2>
          <button className="tb-btn icon-only" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="snapshot-label-input"
              className="insp-input"
              placeholder="Snapshot label (e.g. Before Q2 restructure)..."
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSave()}
            />
            <button id="btn-save-snapshot" className="btn primary" disabled={saving} onClick={() => void handleSave()}>
              {saving ? <Loader2 size={14} className="spin-icon" /> : <Save size={14} />} Save
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {loading ? (
              <div style={{ fontSize: 12.5, color: 'var(--chrome-muted)', padding: '12px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Loader2 size={14} className="spin-icon" /> Loading snapshots…
              </div>
            ) : snapshots.length === 0 ? (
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
                    <button className="sheet-action" onClick={() => void handleDelete(sn.id)}>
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
