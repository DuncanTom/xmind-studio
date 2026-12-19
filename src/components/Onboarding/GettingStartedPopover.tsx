import React from 'react';
import { Check, Compass, Keyboard, X } from 'lucide-react';
import type { OnboardingMilestones } from '../../store/onboarding';

interface GettingStartedPopoverProps {
  milestones: OnboardingMilestones;
  onReplayTour: () => void;
  onOpenShortcuts: () => void;
  onDismissChecklist: () => void;
  onClose: () => void;
}

const ITEMS: Array<{ key: keyof OnboardingMilestones; label: string; hint: string }> = [
  { key: 'editedTopic', label: 'Edit a topic title', hint: 'Double-click or press F2' },
  { key: 'addedSubtopic', label: 'Add a subtopic', hint: 'Select a topic & press Tab' },
  { key: 'triedStructure', label: 'Switch map structure', hint: 'Right Inspector → Map tab' },
  { key: 'triedView', label: 'Explore another view', hint: 'Outliner, Gantt, Pitch, or ZEN' },
  { key: 'openedExport', label: 'Open Export Hub', hint: 'Click Export (top right)' },
];

export const GettingStartedPopover: React.FC<GettingStartedPopoverProps> = ({
  milestones,
  onReplayTour,
  onOpenShortcuts,
  onDismissChecklist,
  onClose,
}) => {
  const doneCount = ITEMS.filter((it) => milestones[it.key]).length;
  const pct = Math.round((doneCount / ITEMS.length) * 100);

  return (
    <div className="guide-popover" role="dialog" aria-label="Getting Started checklist">
      <div className="guide-head">
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>Getting Started</div>
          <div style={{ fontSize: 11.5, color: 'var(--chrome-muted)' }}>
            {doneCount === ITEMS.length ? 'All milestones completed!' : `${doneCount} of ${ITEMS.length} completed`}
          </div>
        </div>
        <button className="sheet-action" onClick={onClose} aria-label="Close guide">
          <X size={15} />
        </button>
      </div>

      <div className="guide-progress-track">
        <div className="guide-progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="guide-list">
        {ITEMS.map((it) => {
          const done = milestones[it.key];
          return (
            <div key={it.key} className={`guide-item ${done ? 'done' : ''}`}>
              <span className={`guide-check ${done ? 'done' : ''}`}>
                {done && <Check size={10} strokeWidth={3} />}
              </span>
              <div>
                <div className="guide-item-label">{it.label}</div>
                <div className="guide-item-hint">{it.hint}</div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="guide-actions">
        <button className="btn primary" style={{ flex: 1, height: 30, fontSize: 12 }} onClick={() => { onClose(); onReplayTour(); }}>
          <Compass size={13} /> Replay Tour
        </button>
        <button className="btn" style={{ height: 30, fontSize: 12 }} onClick={() => { onClose(); onOpenShortcuts(); }}>
          <Keyboard size={13} /> Keys
        </button>
      </div>

      <button className="guide-dismiss-link" onClick={() => { onDismissChecklist(); onClose(); }}>
        Hide checklist badge
      </button>
    </div>
  );
};
