import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import type { EncryptedEnvelope, MapTheme, ViewMode } from './types/mindmap';
import {
  createInitialStudioState,
  saveWorkbookToStorage,
  studioReducer,
} from './store/workbookStore';
import { findTopic } from './store/treeHelpers';
import { resolveTheme } from './themes/presets';
import { computeSheetLayout } from './layout/engine';
import { importFile } from './io/importDocuments';
import { importXmindFromBuffer } from './io/xmindFormat';
import { uid } from './utils/ids';
import { todayIso, addCalendarDays } from './utils/dates';

import { Toolbar } from './components/Toolbar';
import { SheetTabs } from './components/SheetTabs';
import { MindMapCanvas } from './components/Canvas/MindMapCanvas';
import { InspectorPanel } from './components/Inspector/InspectorPanel';
import { OutlinerView } from './components/Views/OutlinerView';
import { GanttView } from './components/Views/GanttView';
import { PitchMode } from './components/Views/PitchMode';
import { ZenModeOverlay } from './components/Views/ZenModeOverlay';

import { EquationModal } from './components/Modals/EquationModal';
import { AudioNoteModal } from './components/Modals/AudioNoteModal';
import { ThemeEditorModal } from './components/Modals/ThemeEditorModal';
import { ExportModal } from './components/Modals/ExportModal';
import { VersionHistoryModal } from './components/Modals/VersionHistoryModal';
import { PasswordModal } from './components/Modals/PasswordModal';
import { SmartImportModal } from './components/Modals/SmartImportModal';
import { FindReplaceBar } from './components/Modals/FindReplaceBar';

export default function App() {
  const [state, dispatch] = useReducer(studioReducer, undefined, () => createInitialStudioState());
  const [viewMode, setViewMode] = useState<ViewMode>('map');
  const [uiTheme, setUiTheme] = useState<'light' | 'dark'>('light');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [relMode, setRelMode] = useState(false);
  const [shotMode, setShotMode] = useState(false);
  const [zenFocusBranch, setZenFocusBranch] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [modal, setModal] = useState<
    | null
    | { kind: 'equation' }
    | { kind: 'audio' }
    | { kind: 'theme'; baseTheme?: MapTheme }
    | { kind: 'export' }
    | { kind: 'history' }
    | { kind: 'password-encrypt' }
    | { kind: 'password-decrypt'; envelope: EncryptedEnvelope }
    | { kind: 'smart'; tab: 'templates' | 'text' }
  >(null);

  const importInputRef = useRef<HTMLInputElement>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist workbook automatically
  useEffect(() => {
    const t = setTimeout(() => saveWorkbookToStorage(state.workbook), 250);
    return () => clearTimeout(t);
  }, [state.workbook]);

  const activeSheet = useMemo(
    () => state.workbook.sheets.find((s) => s.id === state.workbook.activeSheetId) ?? state.workbook.sheets[0],
    [state.workbook],
  );

  const activeTheme = useMemo(
    () => resolveTheme(activeSheet, state.workbook.customThemes),
    [activeSheet, state.workbook.customThemes],
  );

  const layout = useMemo(
    () => computeSheetLayout(activeSheet, activeTheme),
    [activeSheet, activeTheme],
  );

  const selectedTopicId = state.selected?.kind === 'topic' ? state.selected.id : null;
  const selectedTopic = useMemo(
    () => (selectedTopicId ? findTopic(activeSheet, selectedTopicId)?.topic ?? null : null),
    [activeSheet, selectedTopicId],
  );

  // Sync editing newly created topic on canvas
  const prevCreatedRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.lastCreatedTopicId && state.lastCreatedTopicId !== prevCreatedRef.current) {
      prevCreatedRef.current = state.lastCreatedTopicId;
      if (viewMode === 'map' || viewMode === 'zen') {
        setEditingTopicId(state.lastCreatedTopicId);
      }
    }
  }, [state.lastCreatedTopicId, viewMode]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) dispatch({ type: 'REDO' });
        else dispatch({ type: 'UNDO' });
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !inInput) {
        e.preventDefault();
        dispatch({ type: 'REDO' });
        return;
      }
      if (e.key === 'Escape') {
        if (modal) { setModal(null); return; }
        if (findOpen) { setFindOpen(false); return; }
        if (relMode) { setRelMode(false); return; }
        if (shotMode) { setShotMode(false); return; }
        if (viewMode === 'zen') { setViewMode('map'); return; }
      }

      if (inInput || modal || viewMode === 'outliner' || viewMode === 'pitch') return;
      if (!selectedTopicId) return;

      if (e.key === 'Tab') {
        e.preventDefault();
        dispatch({ type: 'ADD_CHILD', parentId: selectedTopicId });
      } else if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        dispatch({ type: 'WRAP_PARENT', topicId: selectedTopicId });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        dispatch({ type: 'ADD_SIBLING', topicId: selectedTopicId });
      } else if (e.key === 'F2') {
        e.preventDefault();
        setEditingTopicId(selectedTopicId);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (state.selected?.kind === 'relationship') {
          dispatch({ type: 'DELETE_RELATIONSHIP', relId: state.selected.id });
        } else if (state.selected?.kind === 'boundary') {
          dispatch({ type: 'DELETE_BOUNDARY', ownerId: state.selected.ownerId, boundaryId: state.selected.id });
        } else if (state.selected?.kind === 'summary') {
          dispatch({ type: 'DELETE_SUMMARY', ownerId: state.selected.ownerId, summaryId: state.selected.id });
        } else {
          dispatch({ type: 'DELETE_TOPIC', topicId: selectedTopicId });
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        dispatch({ type: 'DUPLICATE_TOPIC', topicId: selectedTopicId });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        dispatch({ type: 'COPY_TOPIC', topicId: selectedTopicId });
        showToast('Topic copied');
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v') {
        dispatch({ type: 'PASTE_TOPIC', parentId: selectedTopicId });
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const cur = layout.nodes.get(selectedTopicId);
        if (!cur) return;
        e.preventDefault();
        let bestId: string | null = null;
        let bestScore = Infinity;
        for (const n of layout.orderedNodes) {
          if (n.id === cur.id) continue;
          const dx = n.cx - cur.cx;
          const dy = n.cy - cur.cy;
          if (e.key === 'ArrowRight' && dx <= 16) continue;
          if (e.key === 'ArrowLeft' && dx >= -16) continue;
          if (e.key === 'ArrowDown' && dy <= 12) continue;
          if (e.key === 'ArrowUp' && dy >= -12) continue;
          const score =
            e.key === 'ArrowLeft' || e.key === 'ArrowRight'
              ? Math.abs(dx) + Math.abs(dy) * 2.2
              : Math.abs(dy) + Math.abs(dx) * 2.2;
          if (score < bestScore) {
            bestScore = score;
            bestId = n.id;
          }
        }
        if (bestId) dispatch({ type: 'SELECT', entity: { kind: 'topic', id: bestId } });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, findOpen, relMode, shotMode, viewMode, selectedTopicId, state.selected, layout, showToast]);

  const handleToggleTask = () => {
    if (!selectedTopicId || !selectedTopic) return;
    if (selectedTopic.task?.enabled) {
      dispatch({ type: 'UPDATE_TASK', topicId: selectedTopicId, patch: {}, enable: false });
      showToast('Task removed from topic');
    } else {
      const start = todayIso();
      dispatch({
        type: 'UPDATE_TASK',
        topicId: selectedTopicId,
        enable: true,
        patch: { startDate: start, endDate: addCalendarDays(start, 3), durationDays: 3, progress: 0, priority: 'medium' },
      });
      showToast('Task enabled — visible in Gantt Chart');
    }
  };

  const handleFormatPainter = () => {
    if (!selectedTopicId) return;
    if (state.copiedStyle) {
      dispatch({ type: 'PASTE_STYLE', topicId: selectedTopicId });
      showToast('Style applied!');
    } else {
      dispatch({ type: 'COPY_STYLE', topicId: selectedTopicId });
      showToast('Style copied — select another topic and click Format Painter again');
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await importFile(file);
      if (res.kind === 'encrypted') {
        setModal({ kind: 'password-decrypt', envelope: res.envelope });
      } else if (res.kind === 'workbook') {
        dispatch({ type: 'LOAD_WORKBOOK', workbook: res.workbook });
        showToast(`Loaded workbook "${res.workbook.title}"`);
      } else {
        dispatch({ type: 'MERGE_SHEETS', sheets: res.sheets });
        showToast(`Imported ${res.sheets.length} sheet(s) from ${file.name}`);
      }
    } catch (err) {
      showToast(`Import failed: ${(err as Error).message}`);
    }
  };

  const handleMergeXmindChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const sheets = await importXmindFromBuffer(buf);
      dispatch({ type: 'MERGE_SHEETS', sheets });
      showToast(`Merged ${sheets.length} sheet(s) from ${file.name}`);
    } catch (err) {
      showToast(`Merge failed: ${(err as Error).message}`);
    }
  };

  const handleAttachmentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedTopicId) return;
    const reader = new FileReader();
    reader.onload = () => {
      dispatch({
        type: 'ADD_ATTACHMENT',
        topicId: selectedTopicId,
        attachment: {
          id: uid('att'),
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataUrl: String(reader.result),
        },
      });
      showToast(`Attached ${file.name}`);
    };
    reader.readAsDataURL(file);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedTopicId) return;
    const reader = new FileReader();
    reader.onload = () => {
      dispatch({
        type: 'SET_IMAGE',
        topicId: selectedTopicId,
        image: { dataUrl: String(reader.result), width: 150, alt: file.name },
      });
      showToast('Image inserted');
    };
    reader.readAsDataURL(file);
  };

  const isZen = viewMode === 'zen';

  return (
    <div className="studio-root" data-ui-theme={uiTheme}>
      {/* Hidden File Inputs */}
      <input ref={importInputRef} type="file" accept=".xmind,.md,.txt,.opml,.xml,.json,.xmindlock" hidden onChange={handleImportFileChange} />
      <input ref={mergeInputRef} type="file" accept=".xmind" hidden onChange={handleMergeXmindChange} />
      <input ref={attachInputRef} type="file" hidden onChange={handleAttachmentChange} />
      <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={handleImageChange} />

      {/* Top Studio Toolbar (hidden in ZEN & Pitch) */}
      {!isZen && viewMode !== 'pitch' && (
        <Toolbar
          workbookTitle={state.workbook.title}
          onRenameWorkbook={(title) => dispatch({ type: 'RENAME_WORKBOOK', title })}
          viewMode={viewMode}
          onSetViewMode={(mode) => setViewMode(mode)}
          canUndo={state.past.length > 0}
          canRedo={state.future.length > 0}
          onUndo={() => dispatch({ type: 'UNDO' })}
          onRedo={() => dispatch({ type: 'REDO' })}
          hasSelectedTopic={Boolean(selectedTopicId)}
          uiTheme={uiTheme}
          onToggleUiTheme={() => setUiTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          inspectorOpen={inspectorOpen}
          onToggleInspector={() => setInspectorOpen((v) => !v)}
          relMode={relMode}
          onToggleRelMode={() => { setShotMode(false); setRelMode((v) => !v); }}
          shotMode={shotMode}
          onToggleShotMode={() => { setRelMode(false); setShotMode((v) => !v); }}
          hasCopiedStyle={Boolean(state.copiedStyle)}
          onFormatPainter={handleFormatPainter}
          hasPasswordHint={Boolean(state.workbook.passwordHint)}
          onAddChild={() => selectedTopicId && dispatch({ type: 'ADD_CHILD', parentId: selectedTopicId })}
          onAddSibling={() => selectedTopicId && dispatch({ type: 'ADD_SIBLING', topicId: selectedTopicId })}
          onAddFloating={() => dispatch({ type: 'ADD_FLOATING_TOPIC' })}
          onAddBoundary={() => selectedTopicId && dispatch({ type: 'ADD_BOUNDARY', topicId: selectedTopicId })}
          onAddSummary={() => selectedTopicId && dispatch({ type: 'ADD_SUMMARY', topicId: selectedTopicId })}
          onToggleCallout={() => {
            if (!selectedTopicId || !selectedTopic) return;
            dispatch({
              type: 'SET_CALLOUT',
              topicId: selectedTopicId,
              callout: selectedTopic.callout ? undefined : { id: uid('co'), text: 'Key note', fill: '#FFF7E8', textColor: '#78350F' },
            });
          }}
          onToggleTask={handleToggleTask}
          onOpenEquation={() => selectedTopicId && setModal({ kind: 'equation' })}
          onOpenAudio={() => selectedTopicId && setModal({ kind: 'audio' })}
          onTriggerAttachment={() => attachInputRef.current?.click()}
          onTriggerImage={() => imageInputRef.current?.click()}
          onOpenTemplates={() => setModal({ kind: 'smart', tab: 'templates' })}
          onOpenTextToMap={() => setModal({ kind: 'smart', tab: 'text' })}
          onTriggerImport={() => importInputRef.current?.click()}
          onTriggerMerge={() => mergeInputRef.current?.click()}
          onOpenExport={() => setModal({ kind: 'export' })}
          onOpenHistory={() => setModal({ kind: 'history' })}
          onOpenPassword={() => setModal({ kind: 'password-encrypt' })}
          onOpenFind={() => setFindOpen(true)}
        />
      )}

      {/* Main Workspace */}
      <div className="studio-body">
        <main className="studio-main">
          {findOpen && (
            <FindReplaceBar
              workbook={state.workbook}
              onJumpTo={(sheetId, topicId) => {
                dispatch({ type: 'SET_ACTIVE_SHEET', sheetId, focusTopicId: topicId });
                setViewMode('map');
              }}
              onReplaceAll={(query, replacement, caseSensitive) => {
                dispatch({ type: 'REPLACE_ALL_TEXT', query, replacement, caseSensitive });
                showToast(`Replaced all occurrences of "${query}"`);
              }}
              onClose={() => setFindOpen(false)}
            />
          )}

          {(viewMode === 'map' || viewMode === 'zen') && (
            <MindMapCanvas
              sheet={activeSheet}
              layout={layout}
              theme={activeTheme}
              selected={state.selected}
              filter={state.filter}
              zenFocusBranch={isZen && zenFocusBranch}
              editingTopicId={editingTopicId}
              onSetEditingTopicId={setEditingTopicId}
              relMode={relMode}
              onExitRelMode={() => setRelMode(false)}
              shotMode={shotMode}
              onExitShotMode={() => setShotMode(false)}
              onSelect={(entity) => dispatch({ type: 'SELECT', entity })}
              onCommitEdit={(id, title) => {
                dispatch({ type: 'UPDATE_TOPIC', topicId: id, patch: { title: title.trim() || 'Untitled' } });
                setEditingTopicId(null);
              }}
              onToggleCollapse={(id) => dispatch({ type: 'TOGGLE_COLLAPSE', topicId: id })}
              onToggleTaskDone={(id, done) => dispatch({ type: 'UPDATE_TASK', topicId: id, patch: { done } })}
              onFollowTopicLink={(sheetId, topicId) => {
                dispatch({ type: 'SET_ACTIVE_SHEET', sheetId, focusTopicId: topicId });
                showToast('Jumped to linked topic');
              }}
              onAddFloatingAt={(x, y) => dispatch({ type: 'ADD_FLOATING_TOPIC', x, y })}
              onReparent={(topicId, newParentId) => {
                dispatch({ type: 'REPARENT_TOPIC', topicId, newParentId });
              }}
              onMoveFreeOffset={(topicId, offset) =>
                dispatch({ type: 'UPDATE_TOPIC', topicId, patch: { freeOffset: offset } })
              }
              onAddRelationship={(sourceId, targetId) =>
                dispatch({ type: 'ADD_RELATIONSHIP', sourceId, targetId })
              }
              onUpdateRelationship={(relId, patch) =>
                dispatch({ type: 'UPDATE_RELATIONSHIP', relId, patch })
              }
              onToast={showToast}
            />
          )}

          {viewMode === 'outliner' && (
            <OutlinerView
              sheet={activeSheet}
              selected={state.selected}
              onSelect={(id) => dispatch({ type: 'SELECT', entity: { kind: 'topic', id } })}
              onUpdateTopic={(id, patch) => dispatch({ type: 'UPDATE_TOPIC', topicId: id, patch })}
              onToggleTaskDone={(id, done) => dispatch({ type: 'UPDATE_TASK', topicId: id, patch: { done } })}
              onToggleCollapse={(id) => dispatch({ type: 'TOGGLE_COLLAPSE', topicId: id })}
              onAddChild={(parentId) => dispatch({ type: 'ADD_CHILD', parentId })}
              onAddSibling={(topicId) => dispatch({ type: 'ADD_SIBLING', topicId })}
              onIndent={(topicId) => dispatch({ type: 'INDENT_TOPIC', topicId })}
              onOutdent={(topicId) => dispatch({ type: 'OUTDENT_TOPIC', topicId })}
              onDelete={(topicId) => dispatch({ type: 'DELETE_TOPIC', topicId })}
              onFocusInMap={(topicId) => {
                dispatch({ type: 'SELECT', entity: { kind: 'topic', id: topicId } });
                setViewMode('map');
              }}
              onExpandAll={(collapsed) => dispatch({ type: 'EXPAND_ALL', collapsed })}
            />
          )}

          {viewMode === 'gantt' && (
            <GanttView
              sheet={activeSheet}
              selected={state.selected}
              onSelect={(id) => dispatch({ type: 'SELECT', entity: { kind: 'topic', id } })}
              onUpdateTask={(id, patch, enable) => dispatch({ type: 'UPDATE_TASK', topicId: id, patch, enable })}
              onToast={showToast}
            />
          )}
        </main>

        {!isZen && viewMode !== 'pitch' && inspectorOpen && (
          <InspectorPanel
            workbook={state.workbook}
            sheet={activeSheet}
            theme={activeTheme}
            selected={state.selected}
            filter={state.filter}
            onSetFilter={(filter) => dispatch({ type: 'SET_FILTER', filter })}
            onUpdateSheet={(patch) => dispatch({ type: 'UPDATE_SHEET', patch })}
            onUpdateTopic={(id, patch) => dispatch({ type: 'UPDATE_TOPIC', topicId: id, patch })}
            onUpdateTopicStyle={(id, patch, reset) => dispatch({ type: 'UPDATE_TOPIC_STYLE', topicId: id, patch, reset })}
            onUpdateTask={(id, patch, enable) => dispatch({ type: 'UPDATE_TASK', topicId: id, patch, enable })}
            onToggleMarker={(id, markerId) => dispatch({ type: 'TOGGLE_MARKER', topicId: id, markerId })}
            onAddLabel={(id, label) => dispatch({ type: 'ADD_LABEL', topicId: id, label })}
            onRemoveLabel={(id, label) => dispatch({ type: 'REMOVE_LABEL', topicId: id, label })}
            onRemoveAttachment={(topicId, attId) => dispatch({ type: 'REMOVE_ATTACHMENT', topicId, attachmentId: attId })}
            onRemoveAudio={(topicId, audioId) => dispatch({ type: 'REMOVE_AUDIO_NOTE', topicId, audioId })}
            onSetImage={(topicId, image) => dispatch({ type: 'SET_IMAGE', topicId, image })}
            onSetLink={(topicId, href, topicLinkId) => dispatch({ type: 'SET_LINK', topicId, href, topicLinkId })}
            onUpdateRelationship={(relId, patch) => dispatch({ type: 'UPDATE_RELATIONSHIP', relId, patch })}
            onDeleteRelationship={(relId) => dispatch({ type: 'DELETE_RELATIONSHIP', relId })}
            onUpdateBoundary={(ownerId, boundaryId, patch) => dispatch({ type: 'UPDATE_BOUNDARY', ownerId, boundaryId, patch })}
            onDeleteBoundary={(ownerId, boundaryId) => dispatch({ type: 'DELETE_BOUNDARY', ownerId, boundaryId })}
            onUpdateSummary={(ownerId, summaryId, patch) => dispatch({ type: 'UPDATE_SUMMARY', ownerId, summaryId, patch })}
            onDeleteSummary={(ownerId, summaryId) => dispatch({ type: 'DELETE_SUMMARY', ownerId, summaryId })}
            onOpenThemeEditor={(baseTheme) => setModal({ kind: 'theme', baseTheme })}
            onOpenEquationModal={() => setModal({ kind: 'equation' })}
            onOpenAudioModal={() => setModal({ kind: 'audio' })}
            onTriggerAttachment={() => attachInputRef.current?.click()}
            onTriggerImage={() => imageInputRef.current?.click()}
          />
        )}
      </div>

      {/* Bottom Sheet Tabs (hidden in ZEN & Pitch) */}
      {!isZen && viewMode !== 'pitch' && (
        <SheetTabs
          sheets={state.workbook.sheets}
          activeSheetId={activeSheet.id}
          onSelect={(sheetId) => dispatch({ type: 'SET_ACTIVE_SHEET', sheetId })}
          onAdd={() => setModal({ kind: 'smart', tab: 'templates' })}
          onRename={(sheetId, title) => dispatch({ type: 'RENAME_SHEET', sheetId, title })}
          onDuplicate={(sheetId) => dispatch({ type: 'DUPLICATE_SHEET', sheetId })}
          onDelete={(sheetId) => dispatch({ type: 'DELETE_SHEET', sheetId })}
        />
      )}

      {/* Fullscreen Pitch Mode */}
      {viewMode === 'pitch' && (
        <PitchMode
          sheet={activeSheet}
          sheetLayout={layout}
          theme={activeTheme}
          onExit={() => setViewMode('map')}
        />
      )}

      {/* ZEN Mode Overlay */}
      {isZen && (
        <ZenModeOverlay
          sessionTopicsCreated={state.sessionTopicsCreated}
          focusBranch={zenFocusBranch}
          onToggleFocusBranch={() => setZenFocusBranch((v) => !v)}
          onExit={() => setViewMode('map')}
        />
      )}

      {/* Modals */}
      {modal?.kind === 'equation' && selectedTopicId && (
        <EquationModal
          initialLatex={selectedTopic?.equation ?? ''}
          onSave={(equation) => dispatch({ type: 'UPDATE_TOPIC', topicId: selectedTopicId, patch: { equation } })}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'audio' && selectedTopicId && (
        <AudioNoteModal
          notes={selectedTopic?.audioNotes ?? []}
          onAdd={(audio) => dispatch({ type: 'ADD_AUDIO_NOTE', topicId: selectedTopicId, audio })}
          onRemove={(audioId) => dispatch({ type: 'REMOVE_AUDIO_NOTE', topicId: selectedTopicId, audioId })}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'theme' && (
        <ThemeEditorModal
          baseTheme={modal.baseTheme ?? activeTheme}
          onSave={(theme) => {
            dispatch({ type: 'SAVE_CUSTOM_THEME', theme });
            showToast(`Theme "${theme.name}" saved & applied!`);
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'export' && (
        <ExportModal
          workbook={state.workbook}
          sheet={activeSheet}
          layout={layout}
          theme={activeTheme}
          onOpenPasswordExport={() => setModal({ kind: 'password-encrypt' })}
          onToast={showToast}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'history' && (
        <VersionHistoryModal
          workbook={state.workbook}
          onRestore={(wb) => dispatch({ type: 'LOAD_WORKBOOK', workbook: wb })}
          onToast={showToast}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'password-encrypt' && (
        <PasswordModal
          mode="encrypt"
          workbook={state.workbook}
          onSaveHint={(hint) => dispatch({ type: 'SET_PASSWORD_HINT', hint })}
          onToast={showToast}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'password-decrypt' && (
        <PasswordModal
          mode="decrypt"
          envelope={modal.envelope}
          onDecrypted={(wb) => dispatch({ type: 'LOAD_WORKBOOK', workbook: wb })}
          onToast={showToast}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'smart' && (
        <SmartImportModal
          initialTab={modal.tab}
          onAddSheet={(sheet) => {
            dispatch({ type: 'ADD_SHEET', sheet });
            setViewMode('map');
            showToast(`Created sheet "${sheet.title}"`);
          }}
          onClose={() => setModal(null)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="toast" role="status">
          <Check size={14} color="#34D399" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
