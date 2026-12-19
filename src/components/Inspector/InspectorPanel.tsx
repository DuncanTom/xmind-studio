import React, { useMemo, useState } from 'react';
import {
  Palette,
  LayoutGrid,
  CheckSquare,
  Paperclip,
  Filter,
  Plus,
  Trash2,
  RotateCcw,
  Mic,
  Sigma,
  Volume2,
  Download,
  X,
} from 'lucide-react';
import type {
  ActiveFilter,
  Boundary,
  LineStyle,
  MapTheme,
  NodeShape,
  NumberingStyle,
  PitchLayout,
  Relationship,
  SelectedEntity,
  Sheet,
  StructureType,
  Summary,
  Topic,
  TopicStyleOverride,
  TopicTask,
  Workbook,
} from '../../types/mindmap';
import { PRESET_THEMES } from '../../themes/presets';
import { MARKERS, MARKER_MAP, STICKERS } from '../../data/markers';
import { collectAllTopics, collectSheetFacets, findTopic } from '../../store/treeHelpers';
import { computeTaskRollups } from '../../utils/dates';
import { EMPTY_FILTER } from '../../store/workbookStore';

export type InspectorTab = 'style' | 'map' | 'task' | 'notes' | 'filter';

interface InspectorPanelProps {
  workbook: Workbook;
  sheet: Sheet;
  theme: MapTheme;
  selected: SelectedEntity;
  filter: ActiveFilter;
  activeTab?: InspectorTab;
  onTabChange?: (tab: InspectorTab) => void;
  onSetFilter: (f: ActiveFilter) => void;
  onUpdateSheet: (patch: Partial<Sheet>) => void;
  onUpdateTopic: (id: string, patch: Partial<Topic>) => void;
  onUpdateTopicStyle: (id: string, patch: Partial<TopicStyleOverride>, reset?: boolean) => void;
  onUpdateTask: (id: string, patch: Partial<TopicTask>, enable?: boolean) => void;
  onToggleMarker: (id: string, markerId: string) => void;
  onAddLabel: (id: string, label: string) => void;
  onRemoveLabel: (id: string, label: string) => void;
  onRemoveAttachment: (topicId: string, attId: string) => void;
  onRemoveAudio: (topicId: string, audioId: string) => void;
  onSetImage: (topicId: string, image: Topic['image']) => void;
  onSetLink: (topicId: string, href?: string, topicLinkId?: Topic['topicLinkId']) => void;
  onUpdateRelationship: (relId: string, patch: Partial<Relationship>) => void;
  onDeleteRelationship: (relId: string) => void;
  onUpdateBoundary: (ownerId: string, boundaryId: string, patch: Partial<Boundary>) => void;
  onDeleteBoundary: (ownerId: string, boundaryId: string) => void;
  onUpdateSummary: (ownerId: string, summaryId: string, patch: Partial<Summary>) => void;
  onDeleteSummary: (ownerId: string, summaryId: string) => void;
  onOpenThemeEditor: (baseTheme?: MapTheme) => void;
  onOpenEquationModal: () => void;
  onOpenAudioModal: () => void;
  onTriggerAttachment: () => void;
  onTriggerImage: () => void;
}

const STRUCTURES: Array<{ id: StructureType; label: string }> = [
  { id: 'mindmap', label: 'Mind Map' },
  { id: 'logic-right', label: 'Logic →' },
  { id: 'logic-left', label: '← Logic' },
  { id: 'org-down', label: 'Org Chart' },
  { id: 'tree-right', label: 'Tree' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'fishbone', label: 'Fishbone' },
  { id: 'matrix', label: 'Matrix' },
];

const SHAPES: NodeShape[] = ['rounded', 'pill', 'rect', 'underline', 'diamond', 'parallelogram', 'ellipse', 'hexagon'];
const LINES: LineStyle[] = ['tapered', 'curved', 'elbow', 'straight', 'handdrawn'];
const COLOR_SWATCHES = ['#FFFFFF', '#F8FAFC', '#181C24', '#E84335', '#2F6FED', '#139A72', '#E58E26', '#D63F7A', '#0E7490', '#FEF3C7', '#DBEAFE', '#DCFCE7'];

export const InspectorPanel: React.FC<InspectorPanelProps> = (props) => {
  const { sheet, selected, theme, workbook, filter } = props;
  const [internalTab, setInternalTab] = useState<InspectorTab>('map');
  const tab = props.activeTab ?? internalTab;
  const setTab = (next: InspectorTab) => {
    setInternalTab(next);
    props.onTabChange?.(next);
  };
  const [labelDraft, setLabelDraft] = useState('');

  const selectedTopic = useMemo(() => {
    if (selected?.kind !== 'topic') return null;
    return findTopic(sheet, selected.id)?.topic ?? null;
  }, [sheet, selected]);

  const selectedRel = useMemo(() => {
    if (selected?.kind !== 'relationship') return null;
    return sheet.relationships.find((r) => r.id === selected.id) ?? null;
  }, [sheet, selected]);

  const selectedBoundary = useMemo(() => {
    if (selected?.kind !== 'boundary') return null;
    const owner = findTopic(sheet, selected.ownerId)?.topic;
    const b = owner?.boundaries?.find((x) => x.id === selected.id);
    return b && owner ? { owner, boundary: b } : null;
  }, [sheet, selected]);

  const selectedSummary = useMemo(() => {
    if (selected?.kind !== 'summary') return null;
    const owner = findTopic(sheet, selected.ownerId)?.topic;
    const s = owner?.summaries?.find((x) => x.id === selected.id);
    return s && owner ? { owner, summary: s } : null;
  }, [sheet, selected]);

  const rollups = useMemo(() => computeTaskRollups(sheet.rootTopic), [sheet.rootTopic]);
  const allTopics = useMemo(() => collectAllTopics(sheet), [sheet]);
  const facets = useMemo(() => collectSheetFacets(sheet), [sheet]);
  const allThemes = useMemo(() => [...PRESET_THEMES, ...workbook.customThemes], [workbook.customThemes]);

  const activeFilterCount =
    filter.markers.length + filter.labels.length + filter.assignees.length + (filter.taskStatus !== 'all' ? 1 : 0);

  // Contextual editors for Relationship / Boundary / Summary
  if (selectedRel) {
    return (
      <aside className="inspector-panel">
        <div className="inspector-tabs">
          <div className="inspector-tab active">Relationship</div>
        </div>
        <div className="inspector-scroll">
          <div className="insp-section">
            <div className="insp-title">Label</div>
            <input
              className="insp-input"
              value={selectedRel.label ?? ''}
              onChange={(e) => props.onUpdateRelationship(selectedRel.id, { label: e.target.value })}
              placeholder="e.g. depends on..."
            />
          </div>
          <div className="insp-section">
            <div className="insp-title">Color</div>
            <div className="swatch-row">
              {COLOR_SWATCHES.slice(2, 9).map((c) => (
                <button
                  key={c}
                  className={`swatch ${selectedRel.color === c ? 'active' : ''}`}
                  style={{ background: c }}
                  onClick={() => props.onUpdateRelationship(selectedRel.id, { color: c })}
                />
              ))}
              <input
                type="color"
                value={selectedRel.color}
                onChange={(e) => props.onUpdateRelationship(selectedRel.id, { color: e.target.value })}
                style={{ width: 24, height: 24, padding: 0, border: 'none', background: 'none' }}
              />
            </div>
          </div>
          <div className="insp-section">
            <div className="insp-title">Line Style</div>
            <select
              className="insp-select"
              value={selectedRel.lineStyle}
              onChange={(e) => props.onUpdateRelationship(selectedRel.id, { lineStyle: e.target.value as Relationship['lineStyle'] })}
            >
              <option value="solid">Solid</option>
              <option value="dashed">Dashed</option>
              <option value="dotted">Dotted</option>
            </select>
            <div className="insp-grid-2">
              <div>
                <div className="insp-label">Start Arrow</div>
                <select
                  className="insp-select"
                  value={selectedRel.startArrow}
                  onChange={(e) => props.onUpdateRelationship(selectedRel.id, { startArrow: e.target.value as Relationship['startArrow'] })}
                >
                  <option value="none">None</option>
                  <option value="dot">Dot</option>
                  <option value="arrow">Arrow</option>
                </select>
              </div>
              <div>
                <div className="insp-label">End Arrow</div>
                <select
                  className="insp-select"
                  value={selectedRel.endArrow}
                  onChange={(e) => props.onUpdateRelationship(selectedRel.id, { endArrow: e.target.value as Relationship['endArrow'] })}
                >
                  <option value="arrow">Arrow</option>
                  <option value="dot">Dot</option>
                  <option value="none">None</option>
                </select>
              </div>
            </div>
          </div>
          <button className="btn danger" onClick={() => props.onDeleteRelationship(selectedRel.id)}>
            <Trash2 size={14} /> Delete Relationship
          </button>
        </div>
      </aside>
    );
  }

  if (selectedBoundary) {
    const { owner, boundary } = selectedBoundary;
    return (
      <aside className="inspector-panel">
        <div className="inspector-tabs">
          <div className="inspector-tab active">Boundary</div>
        </div>
        <div className="inspector-scroll">
          <div className="insp-section">
            <div className="insp-title">Title</div>
            <input
              className="insp-input"
              value={boundary.title ?? ''}
              onChange={(e) => props.onUpdateBoundary(owner.id, boundary.id, { title: e.target.value })}
            />
          </div>
          <div className="insp-section">
            <div className="insp-title">Shape</div>
            <div className="insp-grid-2">
              {(['rounded', 'cloud', 'jagged', 'tension'] as const).map((sh) => (
                <button
                  key={sh}
                  className={`struct-card ${boundary.shape === sh ? 'active' : ''}`}
                  onClick={() => props.onUpdateBoundary(owner.id, boundary.id, { shape: sh })}
                >
                  {sh}
                </button>
              ))}
            </div>
          </div>
          <div className="insp-section">
            <div className="insp-title">Stroke Style</div>
            <select
              className="insp-select"
              value={boundary.strokeStyle}
              onChange={(e) => props.onUpdateBoundary(owner.id, boundary.id, { strokeStyle: e.target.value as 'solid' | 'dashed' })}
            >
              <option value="dashed">Dashed</option>
              <option value="solid">Solid</option>
            </select>
          </div>
          <button className="btn danger" onClick={() => props.onDeleteBoundary(owner.id, boundary.id)}>
            <Trash2 size={14} /> Delete Boundary
          </button>
        </div>
      </aside>
    );
  }

  if (selectedSummary) {
    const { owner, summary } = selectedSummary;
    return (
      <aside className="inspector-panel">
        <div className="inspector-tabs">
          <div className="inspector-tab active">Summary Brace</div>
        </div>
        <div className="inspector-scroll">
          <div className="insp-section">
            <div className="insp-title">Brace Style</div>
            <select
              className="insp-select"
              value={summary.braceStyle}
              onChange={(e) => props.onUpdateSummary(owner.id, summary.id, { braceStyle: e.target.value as Summary['braceStyle'] })}
            >
              <option value="curly">Curly Brace</option>
              <option value="bracket">Square Bracket</option>
              <option value="elbow">Elbow Angle</option>
            </select>
          </div>
          <button className="btn danger" onClick={() => props.onDeleteSummary(owner.id, summary.id)}>
            <Trash2 size={14} /> Delete Summary
          </button>
        </div>
      </aside>
    );
  }

  const tabs: Array<{ id: InspectorTab; label: string; icon: React.ReactNode }> = [
    { id: 'style', label: 'Style', icon: <Palette size={13} /> },
    { id: 'map', label: 'Map', icon: <LayoutGrid size={13} /> },
    { id: 'task', label: 'Task', icon: <CheckSquare size={13} /> },
    { id: 'notes', label: 'Inserts', icon: <Paperclip size={13} /> },
    { id: 'filter', label: activeFilterCount > 0 ? `(${activeFilterCount})` : 'Filter', icon: <Filter size={13} /> },
  ];

  const rollup = selectedTopic ? rollups.get(selectedTopic.id) : undefined;

  return (
    <aside className="inspector-panel" aria-label="Format Inspector">
      <div className="inspector-tabs">
        {tabs.map((t) => (
          <button key={t.id} className={`inspector-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      <div className="inspector-scroll">
        {/* === STYLE TAB === */}
        {tab === 'style' && (
          selectedTopic ? (
            <>
              <div className="insp-section">
                <div className="insp-title">
                  <span>Topic Shape</span>
                  <button
                    className="sheet-action"
                    title="Reset topic style"
                    onClick={() => props.onUpdateTopicStyle(selectedTopic.id, {}, true)}
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
                <div className="insp-grid-4">
                  {SHAPES.map((sh) => (
                    <button
                      key={sh}
                      className={`struct-card ${selectedTopic.style?.shape === sh ? 'active' : ''}`}
                      style={{ fontSize: 9.5, padding: '6px 2px' }}
                      onClick={() => props.onUpdateTopicStyle(selectedTopic.id, { shape: sh })}
                    >
                      {sh}
                    </button>
                  ))}
                </div>
              </div>

              <div className="insp-section">
                <div className="insp-title">Fill Color</div>
                <div className="swatch-row">
                  {COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      className={`swatch ${selectedTopic.style?.fill === c ? 'active' : ''}`}
                      style={{ background: c }}
                      onClick={() => props.onUpdateTopicStyle(selectedTopic.id, { fill: c })}
                    />
                  ))}
                  <input
                    type="color"
                    value={selectedTopic.style?.fill ?? '#ffffff'}
                    onChange={(e) => props.onUpdateTopicStyle(selectedTopic.id, { fill: e.target.value })}
                    style={{ width: 22, height: 22, padding: 0, border: 'none' }}
                  />
                </div>
              </div>

              <div className="insp-section">
                <div className="insp-title">Text & Border</div>
                <div className="insp-row">
                  <span className="insp-label">Text Color</span>
                  <input
                    type="color"
                    value={selectedTopic.style?.textColor ?? '#181C24'}
                    onChange={(e) => props.onUpdateTopicStyle(selectedTopic.id, { textColor: e.target.value })}
                  />
                </div>
                <div className="insp-row">
                  <span className="insp-label">Branch Color</span>
                  <input
                    type="color"
                    value={selectedTopic.style?.branchColor ?? theme.branchColors[0]}
                    onChange={(e) => props.onUpdateTopicStyle(selectedTopic.id, { branchColor: e.target.value })}
                  />
                </div>
                <div className="insp-row">
                  <span className="insp-label">Font Size</span>
                  <input
                    type="number"
                    min={10}
                    max={32}
                    className="insp-input"
                    style={{ width: 72 }}
                    value={selectedTopic.style?.fontSize ?? 13}
                    onChange={(e) => props.onUpdateTopicStyle(selectedTopic.id, { fontSize: Number(e.target.value) })}
                  />
                </div>
                <div className="insp-grid-2">
                  <button
                    className={`btn ${selectedTopic.style?.fontWeight === 700 ? 'primary' : ''}`}
                    onClick={() =>
                      props.onUpdateTopicStyle(selectedTopic.id, {
                        fontWeight: selectedTopic.style?.fontWeight === 700 ? 500 : 700,
                      })
                    }
                  >
                    <strong>Bold</strong>
                  </button>
                  <button
                    className={`btn ${selectedTopic.style?.italic ? 'primary' : ''}`}
                    onClick={() =>
                      props.onUpdateTopicStyle(selectedTopic.id, { italic: !selectedTopic.style?.italic })
                    }
                  >
                    <em>Italic</em>
                  </button>
                </div>
              </div>

              <div className="insp-section">
                <div className="insp-title">Per-Branch Structure</div>
                <select
                  className="insp-select"
                  value={selectedTopic.structureOverride ?? ''}
                  onChange={(e) =>
                    props.onUpdateTopic(selectedTopic.id, {
                      structureOverride: (e.target.value || undefined) as StructureType | undefined,
                    })
                  }
                >
                  <option value="">Inherit Sheet Structure</option>
                  <option value="mindmap">Balanced Mind Map</option>
                  <option value="logic-right">Logic Right</option>
                  <option value="org-down">Org Chart (Down)</option>
                  <option value="tree-right">Tree List</option>
                </select>
                <div className="insp-row" style={{ marginTop: 4 }}>
                  <span className="insp-label">Pitch Layout</span>
                  <select
                    className="insp-select"
                    value={selectedTopic.pitchLayout ?? 'auto'}
                    onChange={(e) =>
                      props.onUpdateTopic(selectedTopic.id, { pitchLayout: e.target.value as PitchLayout })
                    }
                  >
                    <option value="auto">Auto</option>
                    <option value="hero">Hero Title</option>
                    <option value="bullets">Bullets</option>
                    <option value="cards">Grid Cards</option>
                    <option value="map">Mini Map</option>
                  </select>
                </div>
              </div>
            </>
          ) : (
            <div style={{ color: 'var(--chrome-muted)', fontSize: 12 }}>Select a topic to customize its style.</div>
          )
        )}

        {/* === MAP TAB === */}
        {tab === 'map' && (
          <>
            <div className="insp-section">
              <div className="insp-title">Structure</div>
              <div className="insp-grid-2">
                {STRUCTURES.map((st) => (
                  <button
                    key={st.id}
                    className={`struct-card ${sheet.structure === st.id ? 'active' : ''}`}
                    onClick={() => props.onUpdateSheet({ structure: st.id })}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="insp-section">
              <div className="insp-title">
                <span>Theme Gallery</span>
                <button className="pill-btn" onClick={() => props.onOpenThemeEditor(theme)}>
                  + Custom
                </button>
              </div>
              <div className="insp-grid-2">
                {allThemes.map((th) => (
                  <button
                    key={th.id}
                    className={`theme-card ${sheet.themeId === th.id ? 'active' : ''}`}
                    onClick={() => props.onUpdateSheet({ themeId: th.id, customTheme: undefined, lineStyle: th.lineStyle })}
                  >
                    <div className="theme-preview" style={{ background: th.canvasBg }}>
                      {th.branchColors.slice(0, 4).map((bc, idx) => (
                        <span key={idx} className="theme-dot" style={{ background: bc }} />
                      ))}
                    </div>
                    <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {th.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="insp-section">
              <div className="insp-title">Branch Options</div>
              <div className="insp-row">
                <span className="insp-label">Line Style</span>
                <select
                  className="insp-select"
                  value={sheet.lineStyle}
                  onChange={(e) => props.onUpdateSheet({ lineStyle: e.target.value as LineStyle })}
                >
                  {LINES.map((ln) => (
                    <option key={ln} value={ln}>
                      {ln[0].toUpperCase() + ln.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="insp-row">
                <span className="insp-label">Numbering</span>
                <select
                  className="insp-select"
                  value={sheet.numbering}
                  onChange={(e) => props.onUpdateSheet({ numbering: e.target.value as NumberingStyle })}
                >
                  <option value="none">None</option>
                  <option value="decimal">1.1, 1.2...</option>
                  <option value="roman">I, II, III...</option>
                  <option value="alpha-upper">A, B, C...</option>
                  <option value="alpha-lower">a, b, c...</option>
                </select>
              </div>
              <div className="toggle-row">
                <span>Rainbow Branch Colors</span>
                <button
                  className={`switch ${sheet.multiBranchColors ? 'on' : ''}`}
                  onClick={() => props.onUpdateSheet({ multiBranchColors: !sheet.multiBranchColors })}
                />
              </div>
              <div className="toggle-row">
                <span>Free Branch Positioning</span>
                <button
                  className={`switch ${sheet.freePositioning ? 'on' : ''}`}
                  onClick={() => props.onUpdateSheet({ freePositioning: !sheet.freePositioning })}
                />
              </div>
              <div className="toggle-row">
                <span>Skip Non-Working Days</span>
                <button
                  className={`switch ${sheet.skipNonWorkingDays ? 'on' : ''}`}
                  onClick={() => props.onUpdateSheet({ skipNonWorkingDays: !sheet.skipNonWorkingDays })}
                />
              </div>
            </div>
          </>
        )}

        {/* === TASK TAB === */}
        {tab === 'task' && (
          selectedTopic ? (
            <>
              <div className="insp-section">
                <div className="toggle-row">
                  <strong style={{ fontSize: 12.5 }}>Enable Task Tracking</strong>
                  <button
                    className={`switch ${selectedTopic.task?.enabled ? 'on' : ''}`}
                    onClick={() =>
                      props.onUpdateTask(selectedTopic.id, {}, !selectedTopic.task?.enabled)
                    }
                  />
                </div>
                {rollup?.isRollup && (
                  <div style={{ fontSize: 11.5, padding: 8, borderRadius: 8, background: 'var(--chrome-surface)', border: '1px solid var(--chrome-border)' }}>
                    <strong>Parent Rollup:</strong> {rollup.doneCount}/{rollup.taskCount} done · {rollup.progress}%
                    {rollup.startDate && <div>{rollup.startDate} → {rollup.endDate}</div>}
                  </div>
                )}
              </div>

              {selectedTopic.task?.enabled && (
                <div className="insp-section">
                  <div className="toggle-row">
                    <span>Completed</span>
                    <input
                      type="checkbox"
                      checked={selectedTopic.task.done}
                      onChange={(e) => props.onUpdateTask(selectedTopic.id, { done: e.target.checked })}
                    />
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">Start</span>
                    <input
                      type="date"
                      className="insp-input"
                      value={selectedTopic.task.startDate ?? ''}
                      onChange={(e) => props.onUpdateTask(selectedTopic.id, { startDate: e.target.value || undefined })}
                    />
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">End</span>
                    <input
                      type="date"
                      className="insp-input"
                      value={selectedTopic.task.endDate ?? ''}
                      onChange={(e) => props.onUpdateTask(selectedTopic.id, { endDate: e.target.value || undefined })}
                    />
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">Progress ({selectedTopic.task.progress}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={selectedTopic.task.progress}
                      onChange={(e) => props.onUpdateTask(selectedTopic.id, { progress: Number(e.target.value) })}
                    />
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">Priority</span>
                    <select
                      className="insp-select"
                      value={selectedTopic.task.priority ?? 'medium'}
                      onChange={(e) => props.onUpdateTask(selectedTopic.id, { priority: e.target.value as TopicTask['priority'] })}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                  <div className="insp-row">
                    <span className="insp-label">Assignee</span>
                    <input
                      className="insp-input"
                      placeholder="Name..."
                      value={selectedTopic.task.assignee ?? ''}
                      onChange={(e) => props.onUpdateTask(selectedTopic.id, { assignee: e.target.value || undefined })}
                    />
                  </div>
                  <div className="toggle-row">
                    <span>Milestone Diamond</span>
                    <button
                      className={`switch ${selectedTopic.task.milestone ? 'on' : ''}`}
                      onClick={() => props.onUpdateTask(selectedTopic.id, { milestone: !selectedTopic.task?.milestone })}
                    />
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <div className="insp-title" style={{ marginBottom: 6 }}>Dependencies</div>
                    <select
                      className="insp-select"
                      value=""
                      onChange={(e) => {
                        const depId = e.target.value;
                        if (!depId) return;
                        const cur = selectedTopic.task?.dependencies ?? [];
                        if (!cur.includes(depId)) {
                          props.onUpdateTask(selectedTopic.id, { dependencies: [...cur, depId] });
                        }
                      }}
                    >
                      <option value="">+ Add dependency...</option>
                      {allTopics
                        .filter((it) => it.topic.id !== selectedTopic.id && it.topic.task?.enabled)
                        .map((it) => (
                          <option key={it.topic.id} value={it.topic.id}>
                            {it.topic.title}
                          </option>
                        ))}
                    </select>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                      {(selectedTopic.task.dependencies ?? []).map((depId) => {
                        const dep = findTopic(sheet, depId)?.topic;
                        return (
                          <span key={depId} className="pill-btn">
                            {dep?.title ?? depId}
                            <button
                              className="sheet-action"
                              onClick={() =>
                                props.onUpdateTask(selectedTopic.id, {
                                  dependencies: (selectedTopic.task?.dependencies ?? []).filter((d) => d !== depId),
                                })
                              }
                            >
                              <X size={10} />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div style={{ color: 'var(--chrome-muted)' }}>Select a topic to manage tasks.</div>
          )
        )}

        {/* === NOTES & INSERTS TAB === */}
        {tab === 'notes' && (
          selectedTopic ? (
            <>
              <div className="insp-section">
                <div className="insp-title">Markers</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {MARKERS.map((m) => {
                    const active = selectedTopic.markers.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        className={`pill-btn ${active ? 'active' : ''}`}
                        style={{ padding: '2px 6px', fontSize: 10.5 }}
                        title={m.label}
                        onClick={() => props.onToggleMarker(selectedTopic.id, m.id)}
                      >
                        <span style={{ color: active ? '#fff' : (m.bg ?? m.color), fontWeight: 700 }}>{m.text ?? `${m.progress}%`}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="insp-section">
                <div className="insp-title">
                  <span>Sticker</span>
                  {selectedTopic.sticker && (
                    <button className="sheet-action" onClick={() => props.onUpdateTopic(selectedTopic.id, { sticker: undefined })}>
                      <X size={12} />
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4 }}>
                  {STICKERS.map((st) => (
                    <button
                      key={st.id}
                      className={`struct-card ${selectedTopic.sticker === st.id ? 'active' : ''}`}
                      style={{ padding: 4 }}
                      title={st.label}
                      onClick={() =>
                        props.onUpdateTopic(selectedTopic.id, {
                          sticker: selectedTopic.sticker === st.id ? undefined : st.id,
                        })
                      }
                    >
                      <svg width="22" height="22" viewBox="0 0 32 32" dangerouslySetInnerHTML={{ __html: st.svgInner }} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="insp-section">
                <div className="insp-title">Labels</div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input
                    className="insp-input"
                    placeholder="Add tag..."
                    value={labelDraft}
                    onChange={(e) => setLabelDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && labelDraft.trim()) {
                        props.onAddLabel(selectedTopic.id, labelDraft);
                        setLabelDraft('');
                      }
                    }}
                  />
                  <button
                    className="btn"
                    style={{ height: 29, padding: '0 8px' }}
                    onClick={() => {
                      if (labelDraft.trim()) {
                        props.onAddLabel(selectedTopic.id, labelDraft);
                        setLabelDraft('');
                      }
                    }}
                  >
                    <Plus size={13} />
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {selectedTopic.labels.map((lbl) => (
                    <span key={lbl} className="pill-btn">
                      {lbl}
                      <button className="sheet-action" onClick={() => props.onRemoveLabel(selectedTopic.id, lbl)}>
                        <X size={10} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="insp-section">
                <div className="insp-title">Notes</div>
                <textarea
                  className="insp-textarea"
                  placeholder="Write detailed speaker or topic notes..."
                  value={selectedTopic.notes ?? ''}
                  onChange={(e) => props.onUpdateTopic(selectedTopic.id, { notes: e.target.value || undefined })}
                />
              </div>

              <div className="insp-section">
                <div className="insp-title">Links & Equation</div>
                <input
                  className="insp-input"
                  placeholder="External URL (https://...)"
                  value={selectedTopic.href ?? ''}
                  onChange={(e) => props.onSetLink(selectedTopic.id, e.target.value)}
                />
                <select
                  className="insp-select"
                  value={selectedTopic.topicLinkId ? `${selectedTopic.topicLinkId.sheetId}::${selectedTopic.topicLinkId.topicId}` : ''}
                  onChange={(e) => {
                    if (!e.target.value) {
                      props.onSetLink(selectedTopic.id, undefined, undefined);
                      return;
                    }
                    const [sheetId, topicId] = e.target.value.split('::');
                    props.onSetLink(selectedTopic.id, selectedTopic.href, { sheetId, topicId });
                  }}
                >
                  <option value="">Link to internal topic...</option>
                  {workbook.sheets.map((sh) => (
                    <optgroup key={sh.id} label={sh.title}>
                      {collectAllTopics(sh).map((it) => (
                        <option key={`${sh.id}::${it.topic.id}`} value={`${sh.id}::${it.topic.id}`}>
                          {it.topic.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <div className="insp-grid-2">
                  <button className="btn" onClick={props.onOpenEquationModal}>
                    <Sigma size={13} /> Equation
                  </button>
                  <button className="btn" onClick={props.onOpenAudioModal}>
                    <Mic size={13} /> Audio ({selectedTopic.audioNotes.length})
                  </button>
                </div>
                <div className="insp-grid-2">
                  <button className="btn" onClick={props.onTriggerAttachment}>
                    <Paperclip size={13} /> Attach
                  </button>
                  <button className="btn" onClick={props.onTriggerImage}>
                    + Image
                  </button>
                </div>
              </div>

              {selectedTopic.callout && (
                <div className="insp-section">
                  <div className="insp-title">
                    <span>Callout Bubble</span>
                    <button
                      className="sheet-action"
                      title="Remove callout"
                      onClick={() => props.onUpdateTopic(selectedTopic.id, { callout: undefined })}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <input
                    className="insp-input"
                    value={selectedTopic.callout.text}
                    onChange={(e) =>
                      props.onUpdateTopic(selectedTopic.id, {
                        callout: { ...selectedTopic.callout!, text: e.target.value },
                      })
                    }
                    placeholder="Callout text..."
                  />
                  <div className="swatch-row">
                    {[
                      { bg: '#FFF7E8', fg: '#78350F' },
                      { bg: '#DBEAFE', fg: '#1E3A8A' },
                      { bg: '#DCFCE7', fg: '#14532D' },
                      { bg: '#FEE2E2', fg: '#7F1D1D' },
                      { bg: '#F1F5F9', fg: '#1E293B' },
                    ].map((sw) => (
                      <button
                        key={sw.bg}
                        className={`swatch ${selectedTopic.callout?.fill === sw.bg ? 'active' : ''}`}
                        style={{ background: sw.bg }}
                        onClick={() =>
                          props.onUpdateTopic(selectedTopic.id, {
                            callout: { ...selectedTopic.callout!, fill: sw.bg, textColor: sw.fg },
                          })
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              {selectedTopic.image && (
                <div className="insp-section">
                  <div className="insp-title">
                    <span>Image</span>
                    <button className="sheet-action" onClick={() => props.onSetImage(selectedTopic.id, undefined)}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={220}
                    value={selectedTopic.image.width}
                    onChange={(e) =>
                      props.onSetImage(selectedTopic.id, { ...selectedTopic.image!, width: Number(e.target.value) })
                    }
                  />
                </div>
              )}

              {selectedTopic.audioNotes.length > 0 && (
                <div className="insp-section">
                  <div className="insp-title">Audio Clips</div>
                  {selectedTopic.audioNotes.map((a) => (
                    <div key={a.id} className="insp-row" style={{ fontSize: 11.5 }}>
                      <Volume2 size={12} />
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</span>
                      <button className="sheet-action" onClick={() => props.onRemoveAudio(selectedTopic.id, a.id)}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {selectedTopic.attachments.length > 0 && (
                <div className="insp-section">
                  <div className="insp-title">Attachments</div>
                  {selectedTopic.attachments.map((att) => (
                    <div key={att.id} className="insp-row" style={{ fontSize: 11.5 }}>
                      <a href={att.dataUrl} download={att.name} style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--accent-blue)' }}>
                        <Download size={11} /> {att.name}
                      </a>
                      <button className="sheet-action" onClick={() => props.onRemoveAttachment(selectedTopic.id, att.id)}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div style={{ color: 'var(--chrome-muted)' }}>Select a topic to insert content.</div>
          )
        )}

        {/* === FILTER TAB === */}
        {tab === 'filter' && (
          <>
            <div className="insp-section">
              <div className="insp-title">
                <span>Spotlight Filter</span>
                {activeFilterCount > 0 && (
                  <button className="pill-btn" onClick={() => props.onSetFilter(EMPTY_FILTER)}>
                    Clear
                  </button>
                )}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--chrome-muted)' }}>
                Matching topics stay vivid while others dim gently.
              </div>
            </div>

            <div className="insp-section">
              <div className="insp-title">Task Status</div>
              <div className="insp-grid-2">
                {(['all', 'active', 'done', 'unassigned'] as const).map((st) => (
                  <button
                    key={st}
                    className={`struct-card ${filter.taskStatus === st ? 'active' : ''}`}
                    onClick={() => props.onSetFilter({ ...filter, taskStatus: st })}
                  >
                    {st[0].toUpperCase() + st.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {facets.labels.length > 0 && (
              <div className="insp-section">
                <div className="insp-title">Labels</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {facets.labels.map((lbl) => {
                    const active = filter.labels.includes(lbl);
                    return (
                      <button
                        key={lbl}
                        className={`pill-btn ${active ? 'active' : ''}`}
                        onClick={() =>
                          props.onSetFilter({
                            ...filter,
                            labels: active ? filter.labels.filter((x) => x !== lbl) : [...filter.labels, lbl],
                          })
                        }
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {facets.markers.length > 0 && (
              <div className="insp-section">
                <div className="insp-title">Markers</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {facets.markers.map((mid) => {
                    const def = MARKER_MAP.get(mid);
                    const active = filter.markers.includes(mid);
                    return (
                      <button
                        key={mid}
                        className={`pill-btn ${active ? 'active' : ''}`}
                        onClick={() =>
                          props.onSetFilter({
                            ...filter,
                            markers: active ? filter.markers.filter((x) => x !== mid) : [...filter.markers, mid],
                          })
                        }
                      >
                        {def?.label ?? mid}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {facets.assignees.length > 0 && (
              <div className="insp-section">
                <div className="insp-title">Assignees</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {facets.assignees.map((a) => {
                    const active = filter.assignees.includes(a);
                    return (
                      <button
                        key={a}
                        className={`pill-btn ${active ? 'active' : ''}`}
                        onClick={() =>
                          props.onSetFilter({
                            ...filter,
                            assignees: active ? filter.assignees.filter((x) => x !== a) : [...filter.assignees, a],
                          })
                        }
                      >
                        @{a}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
