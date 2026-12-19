import React, { useState } from 'react';
import { Palette, X } from 'lucide-react';
import type { LineStyle, MapTheme, NodeShape } from '../../types/mindmap';
import { cloneDeep, uid } from '../../utils/ids';

interface ThemeEditorModalProps {
  baseTheme: MapTheme;
  onSave: (theme: MapTheme) => void;
  onClose: () => void;
}

export const ThemeEditorModal: React.FC<ThemeEditorModalProps> = ({ baseTheme, onSave, onClose }) => {
  const [draft, setDraft] = useState<MapTheme>(() => ({
    ...cloneDeep(baseTheme),
    id: baseTheme.isCustom ? baseTheme.id : uid('theme'),
    name: baseTheme.isCustom ? baseTheme.name : `${baseTheme.name} Custom`,
    isCustom: true,
  }));

  const updateTier = (tier: 'central' | 'main' | 'sub', patch: Partial<MapTheme['central']>) => {
    setDraft((prev) => ({ ...prev, [tier]: { ...prev[tier], ...patch } }));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2><Palette size={17} /> Custom Theme Builder</h2>
          <button className="tb-btn icon-only" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div className="insp-grid-2">
            <div>
              <div className="insp-title" style={{ marginBottom: 4 }}>Theme Name</div>
              <input
                className="insp-input"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>
            <div>
              <div className="insp-title" style={{ marginBottom: 4 }}>Canvas Background</div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="color"
                  value={draft.canvasBg}
                  onChange={(e) => setDraft({ ...draft, canvasBg: e.target.value })}
                />
                <select
                  className="insp-select"
                  value={draft.lineStyle}
                  onChange={(e) => setDraft({ ...draft, lineStyle: e.target.value as LineStyle })}
                >
                  <option value="tapered">Tapered Lines</option>
                  <option value="curved">Curved Lines</option>
                  <option value="elbow">Elbow Lines</option>
                  <option value="straight">Straight Lines</option>
                  <option value="handdrawn">Hand-Drawn</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <div className="insp-title" style={{ marginBottom: 6 }}>Rainbow Branch Palette (6 Colors)</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {draft.branchColors.slice(0, 6).map((c, idx) => (
                <input
                  key={idx}
                  type="color"
                  value={c}
                  onChange={(e) => {
                    const next = [...draft.branchColors];
                    next[idx] = e.target.value;
                    setDraft({ ...draft, branchColors: next });
                  }}
                  style={{ width: 42, height: 32, border: 'none', background: 'none', padding: 0 }}
                />
              ))}
            </div>
          </div>

          {/* Live mini preview */}
          <div
            style={{
              background: draft.canvasBg,
              border: '1px solid var(--chrome-border)',
              borderRadius: 12,
              padding: 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 24,
            }}
          >
            <div
              style={{
                background: draft.central.fill,
                color: draft.central.textColor,
                border: `${draft.central.borderWidth}px solid ${draft.central.borderColor}`,
                borderRadius: draft.central.shape === 'pill' ? 99 : 10,
                padding: '10px 20px',
                fontWeight: 700,
                fontSize: 15,
              }}
            >
              Central Topic
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {draft.branchColors.slice(0, 3).map((bc, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 28, height: 3, background: bc, borderRadius: 2 }} />
                  <div
                    style={{
                      background: draft.main.fill === 'transparent' ? 'transparent' : draft.main.fill,
                      color: draft.main.textColor,
                      border: `${draft.main.borderWidth}px solid ${draft.main.borderColor}`,
                      borderRadius: draft.main.shape === 'pill' ? 99 : 8,
                      padding: '5px 12px',
                      fontSize: 12.5,
                      fontWeight: 600,
                    }}
                  >
                    Branch {i + 1}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="insp-grid-2">
            {(['central', 'main'] as const).map((tier) => (
              <div key={tier} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--chrome-border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="insp-title">{tier === 'central' ? 'Central Topic' : 'Main Branches'}</div>
                <div className="insp-row">
                  <span className="insp-label">Shape</span>
                  <select
                    className="insp-select"
                    value={draft[tier].shape}
                    onChange={(e) => updateTier(tier, { shape: e.target.value as NodeShape })}
                  >
                    <option value="pill">Pill</option>
                    <option value="rounded">Rounded</option>
                    <option value="rect">Rectangle</option>
                    <option value="hexagon">Hexagon</option>
                    <option value="ellipse">Ellipse</option>
                  </select>
                </div>
                <div className="insp-row">
                  <span className="insp-label">Fill / Text</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input type="color" value={draft[tier].fill.startsWith('#') ? draft[tier].fill : '#ffffff'} onChange={(e) => updateTier(tier, { fill: e.target.value })} />
                    <input type="color" value={draft[tier].textColor} onChange={(e) => updateTier(tier, { textColor: e.target.value })} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={() => { onSave(draft); onClose(); }}>
            Save & Apply Theme
          </button>
        </div>
      </div>
    </div>
  );
};
