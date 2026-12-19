import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  onClose: () => void;
}

const GROUPS: Array<{ title: string; items: Array<{ keys: string[]; label: string }> }> = [
  {
    title: 'Editing & Structure',
    items: [
      { keys: ['Tab'], label: 'Add Subtopic (Child)' },
      { keys: ['Enter'], label: 'Add Sibling Topic' },
      { keys: ['Shift', 'Enter'], label: 'Wrap with Parent Topic' },
      { keys: ['F2'], label: 'Edit Selected Topic Title' },
      { keys: ['Double-Click'], label: 'Edit Topic / Callout (or add Floating Topic on canvas)' },
      { keys: ['Delete'], label: 'Delete Selected Topic / Overlay' },
      { keys: ['Right-Click'], label: 'Open Topic or Canvas Context Menu' },
    ],
  },
  {
    title: 'Navigation & View',
    items: [
      { keys: ['↑ ↓ ← →'], label: 'Navigate Between Topics' },
      { keys: ['Ctrl / ⌘', '0'], label: 'Fit Map to Screen' },
      { keys: ['Ctrl / ⌘', '+ / −'], label: 'Zoom In / Zoom Out' },
      { keys: ['Ctrl / ⌘', 'F'], label: 'Cross-Sheet Find & Replace' },
      { keys: ['Esc'], label: 'Exit Modal / Pitch / ZEN / Active Tool' },
      { keys: ['?'], label: 'Open Keyboard Shortcuts' },
    ],
  },
  {
    title: 'Clipboard & History',
    items: [
      { keys: ['Ctrl / ⌘', 'Z'], label: 'Undo' },
      { keys: ['Ctrl / ⌘', 'Shift', 'Z'], label: 'Redo' },
      { keys: ['Ctrl / ⌘', 'C'], label: 'Copy Topic' },
      { keys: ['Ctrl / ⌘', 'V'], label: 'Paste Topic as Subtopic' },
      { keys: ['Ctrl / ⌘', 'D'], label: 'Duplicate Topic' },
    ],
  },
  {
    title: 'Outliner & Pitch Mode',
    items: [
      { keys: ['Tab / Shift+Tab'], label: 'Indent / Outdent in Outliner' },
      { keys: ['← / → / Space'], label: 'Previous / Next Slide in Pitch Mode' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2><Keyboard size={17} /> Keyboard Shortcuts</h2>
          <button className="tb-btn icon-only" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div className="shortcuts-grid">
            {GROUPS.map((group) => (
              <div key={group.title} className="shortcuts-group">
                <div className="insp-title" style={{ marginBottom: 8 }}>{group.title}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {group.items.map((item) => (
                    <div key={item.label} className="shortcut-row">
                      <span>{item.label}</span>
                      <span className="shortcut-keys">
                        {item.keys.map((k) => (
                          <kbd key={k}>{k}</kbd>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn primary" onClick={onClose}>Got it</button>
        </div>
      </div>
    </div>
  );
};
