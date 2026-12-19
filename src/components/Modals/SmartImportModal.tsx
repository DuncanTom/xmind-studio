import React, { useState } from 'react';
import { FilePlus2, Sparkles, X } from 'lucide-react';
import type { Sheet } from '../../types/mindmap';
import { TEMPLATES, createSheetFromTemplate } from '../../data/sampleWorkbook';
import { convertActionItemsToTasks, parseTextToTopicTree } from '../../utils/textToMap';
import { DEFAULT_RAINBOW_PALETTE } from '../../data/markers';
import { uid } from '../../utils/ids';

interface SmartImportModalProps {
  initialTab: 'templates' | 'text';
  onAddSheet: (sheet: Sheet) => void;
  onClose: () => void;
}

const SAMPLE_MD = `# Q3 Growth Strategy
## Acquisition
- Launch comparison landing pages
- [ ] Run creator referral pilot
- Publish SEO benchmark study
## Activation
- [x] Streamline onboarding checklist
- Build interactive templates gallery
- Ship 1-click Gantt planner
## Retention
- Weekly digest summary emails
- Team sharing & export packs`;

export const SmartImportModal: React.FC<SmartImportModalProps> = ({ initialTab, onAddSheet, onClose }) => {
  const [tab, setTab] = useState<'templates' | 'text'>(initialTab);
  const [text, setText] = useState(SAMPLE_MD);
  const [autoTasks, setAutoTasks] = useState(true);

  const handleGenerate = () => {
    let root = parseTextToTopicTree(text, 'Generated Mind Map');
    if (autoTasks) root = convertActionItemsToTasks(root);
    const sheet: Sheet = {
      id: uid('sheet'),
      title: root.title || 'Generated Map',
      structure: 'mindmap',
      themeId: 'default-crisp',
      rootTopic: root,
      floatingTopics: [],
      relationships: [],
      freePositioning: false,
      multiBranchColors: true,
      rainbowPalette: [...DEFAULT_RAINBOW_PALETTE],
      lineStyle: 'tapered',
      numbering: 'none',
      skipNonWorkingDays: true,
    };
    onAddSheet(sheet);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>
            {tab === 'templates' ? <FilePlus2 size={17} /> : <Sparkles size={17} />}
            {tab === 'templates' ? 'Templates Gallery' : 'Smart Text / Markdown to Mind Map'}
          </h2>
          <button className="tb-btn icon-only" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div className="view-switcher" style={{ alignSelf: 'flex-start' }}>
            <button className={`view-tab ${tab === 'templates' ? 'active' : ''}`} onClick={() => setTab('templates')}>
              Templates
            </button>
            <button className={`view-tab ${tab === 'text' ? 'active' : ''}`} onClick={() => setTab('text')}>
              Text → Mind Map
            </button>
          </div>

          {tab === 'templates' ? (
            <div className="export-grid">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  className="export-tile"
                  onClick={() => {
                    onAddSheet(createSheetFromTemplate(tpl.id));
                    onClose();
                  }}
                >
                  <div className="export-tile-title">{tpl.name}</div>
                  <div className="export-tile-desc">{tpl.description}</div>
                </button>
              ))}
            </div>
          ) : (
            <>
              <textarea
                className="insp-textarea"
                style={{ minHeight: 210, fontFamily: 'var(--font-mono)', fontSize: 12 }}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste Markdown headings, bullets, checklists, or indented notes..."
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                <input type="checkbox" checked={autoTasks} onChange={(e) => setAutoTasks(e.target.checked)} />
                Auto-schedule action items as dated Gantt tasks
              </label>
            </>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn" onClick={onClose}>Cancel</button>
          {tab === 'text' && (
            <button className="btn primary" onClick={handleGenerate}>
              <Sparkles size={14} /> Generate Mind Map
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
