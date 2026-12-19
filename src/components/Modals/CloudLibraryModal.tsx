import React from 'react';
import {
  AlertTriangle,
  Cloud,
  CopyPlus,
  FilePlus2,
  FolderOpen,
  LogOut,
  RefreshCw,
  Rocket,
  Trash2,
  X,
} from 'lucide-react';
import type { AuthUser, CloudWorkbookSummary, SyncStatus } from '../../api/cloudClient';

interface CloudLibraryModalProps {
  user: AuthUser;
  workbooks: CloudWorkbookSummary[];
  activeWorkbookId: string;
  syncStatus: SyncStatus;
  loading: boolean;
  onRefresh: () => void;
  onOpenWorkbook: (id: string) => void;
  onDeleteWorkbook: (id: string) => void;
  onCreateBlank: () => void;
  onCreateStarter: () => void;
  onSaveCopy: () => void;
  onResolveConflictUseCloud: () => void;
  onResolveConflictKeepLocal: () => void;
  onLogout: () => void;
  onClose: () => void;
}

function getInitials(name: string, email: string): string {
  const src = (name || email || 'U').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export const CloudLibraryModal: React.FC<CloudLibraryModalProps> = ({
  user,
  workbooks,
  activeWorkbookId,
  syncStatus,
  loading,
  onRefresh,
  onOpenWorkbook,
  onDeleteWorkbook,
  onCreateBlank,
  onCreateStarter,
  onSaveCopy,
  onResolveConflictUseCloud,
  onResolveConflictKeepLocal,
  onLogout,
  onClose,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card cloud-lib-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2><Cloud size={17} color="#E84335" /> Cloud Workbooks (Cloudflare D1)</h2>
          <button className="tb-btn icon-only" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ gap: 14 }}>
          {/* Signed-in user banner */}
          <div className="cloud-user-banner">
            <div className="cloud-user-meta">
              <div className="cloud-avatar">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt={user.name} />
                ) : (
                  getInitials(user.name, user.email)
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.name}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--chrome-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.email}
                </div>
              </div>
            </div>
            <button id="btn-cloud-logout" className="btn" onClick={onLogout} style={{ height: 30, fontSize: 12 }}>
              <LogOut size={13} /> Sign Out
            </button>
          </div>

          {/* Conflict banner */}
          {syncStatus === 'conflict' && (
            <div className="auth-alert warning" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                <AlertTriangle size={14} /> Sync conflict detected
              </div>
              <div>
                This workbook was modified elsewhere (another tab or device). Choose which version
                to keep:
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn" onClick={onResolveConflictUseCloud} style={{ height: 30, fontSize: 12 }}>
                  Use Cloud Version
                </button>
                <button className="btn primary" onClick={onResolveConflictKeepLocal} style={{ height: 30, fontSize: 12 }}>
                  Overwrite Cloud with Local
                </button>
              </div>
            </div>
          )}

          {/* Create / duplicate actions */}
          <div className="cloud-actions-row">
            <button id="btn-cloud-new-blank" className="btn primary" onClick={onCreateBlank} style={{ height: 32, fontSize: 12 }}>
              <FilePlus2 size={14} /> New Blank Workbook
            </button>
            <button id="btn-cloud-new-starter" className="btn" onClick={onCreateStarter} style={{ height: 32, fontSize: 12 }}>
              <Rocket size={14} /> New Starter Roadmap
            </button>
            <button id="btn-cloud-save-copy" className="btn" onClick={onSaveCopy} style={{ height: 32, fontSize: 12 }}>
              <CopyPlus size={14} /> Save Current Copy
            </button>
            <button
              className="btn"
              onClick={onRefresh}
              disabled={loading}
              style={{ height: 32, fontSize: 12, marginLeft: 'auto' }}
              title="Refresh workbook list from Cloudflare D1"
            >
              <RefreshCw size={13} className={loading ? 'spin-icon' : ''} /> Refresh
            </button>
          </div>

          {/* Workbook list */}
          <div className="cloud-wb-list">
            {workbooks.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--chrome-muted)', padding: '14px 4px', textAlign: 'center' }}>
                {loading ? 'Loading cloud workbooks…' : 'No cloud workbooks yet. Create one above to get started.'}
              </div>
            ) : (
              workbooks.map((wb) => {
                const isActive = wb.id === activeWorkbookId;
                return (
                  <div key={wb.id} className={`cloud-wb-item ${isActive ? 'active' : ''}`}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="cloud-wb-title">
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {wb.title}
                        </span>
                        {isActive && <span className="cloud-wb-badge">Active</span>}
                      </div>
                      <div className="cloud-wb-meta">
                        {wb.sheetCount} {wb.sheetCount === 1 ? 'sheet' : 'sheets'} · {wb.topicCount} topics · rev {wb.revision} ·{' '}
                        {new Date(wb.updatedAt).toLocaleString()}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      {!isActive && (
                        <button
                          className="btn"
                          style={{ height: 28, fontSize: 11.5 }}
                          onClick={() => onOpenWorkbook(wb.id)}
                        >
                          <FolderOpen size={12} /> Open
                        </button>
                      )}
                      <button
                        className="sheet-action"
                        title="Delete cloud workbook"
                        onClick={() => onDeleteWorkbook(wb.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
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
