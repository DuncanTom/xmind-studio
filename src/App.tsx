import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Check, Upload } from 'lucide-react';
import type { EncryptedEnvelope, MapTheme, ViewMode } from './types/mindmap';
import {
  createInitialStudioState,
  sanitizeWorkbook,
  saveWorkbookToStorage,
  studioReducer,
} from './store/workbookStore';
import { loadLocalPreferences, saveLocalPreferences } from './store/preferences';
import { countTopicsInSheet, findTopic } from './store/treeHelpers';
import {
  countCompletedMilestones,
  loadOnboardingState,
  markMilestone,
  saveOnboardingState,
  type OnboardingMilestones,
  type OnboardingState,
} from './store/onboarding';
import {
  cloudClient,
  CloudApiError,
  isStaticOnlyBuild,
  type AuthProviders,
  type AuthUser,
  type CloudWorkbookSummary,
  type SessionResponse,
  type SyncStatus,
} from './api/cloudClient';
import { computeTaskRollups, todayIso, addCalendarDays } from './utils/dates';
import { resolveTheme } from './themes/presets';
import { computeSheetLayout } from './layout/engine';
import { importFile } from './io/importDocuments';
import { importXmindFromBuffer } from './io/xmindFormat';
import { cloneDeep, uid } from './utils/ids';
import { createSheetFromTemplate, createStarterWorkbook } from './data/sampleWorkbook';

import { Toolbar } from './components/Toolbar';
import { SheetTabs } from './components/SheetTabs';
import { MindMapCanvas } from './components/Canvas/MindMapCanvas';
import { ContextMenu, type ContextMenuState } from './components/Canvas/ContextMenu';
import { InspectorPanel, type InspectorTab } from './components/Inspector/InspectorPanel';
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
import { ShortcutsModal } from './components/Modals/ShortcutsModal';
import { AuthModal } from './components/Modals/AuthModal';
import { CloudLibraryModal } from './components/Modals/CloudLibraryModal';

import { WelcomeModal } from './components/Onboarding/WelcomeModal';
import { OnboardingTour } from './components/Onboarding/OnboardingTour';
import { GettingStartedPopover } from './components/Onboarding/GettingStartedPopover';

export default function App() {
  const [state, dispatch] = useReducer(studioReducer, undefined, () => createInitialStudioState());
  const [viewMode, setViewMode] = useState<ViewMode>('map');
  const [uiTheme, setUiTheme] = useState<'light' | 'dark'>(() => loadLocalPreferences().uiTheme);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('map');
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [relMode, setRelMode] = useState(false);
  const [shotMode, setShotMode] = useState(false);
  const [zenFocusBranch, setZenFocusBranch] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Onboarding state
  const [onboarding, setOnboarding] = useState<OnboardingState>(() => loadOnboardingState());
  const [showWelcome, setShowWelcome] = useState<boolean>(() => !loadOnboardingState().welcomeDismissed);
  const [tourActive, setTourActive] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  // Cloud persistence & authentication state
  const staticOnly = useMemo(() => isStaticOnlyBuild(), []);
  const [cloudAvailable, setCloudAvailable] = useState(!staticOnly);
  const [cloudUser, setCloudUser] = useState<AuthUser | null>(null);
  const [authProviders, setAuthProviders] = useState<AuthProviders>({ email: true, github: false, google: false });
  const [cloudWorkbooks, setCloudWorkbooks] = useState<CloudWorkbookSummary[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [authError, setAuthError] = useState<string | null>(null);

  // Modals
  const [modal, setModal] = useState<
    | null
    | { kind: 'equation' }
    | { kind: 'audio' }
    | { kind: 'theme'; baseTheme?: MapTheme }
    | { kind: 'export' }
    | { kind: 'history' }
    | { kind: 'shortcuts' }
    | { kind: 'auth' }
    | { kind: 'cloud-library' }
    | { kind: 'password-encrypt' }
    | { kind: 'password-decrypt'; envelope: EncryptedEnvelope }
    | { kind: 'smart'; tab: 'templates' | 'text' }
  >(null);

  const importInputRef = useRef<HTMLInputElement>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<{ fitToScreen: () => void; centerRoot: () => void } | null>(null);
  const dragCounterRef = useRef(0);
  const quotaWarnedRef = useRef(false);
  const cloudRevisionRef = useRef<number | undefined>(undefined);
  const conflictWorkbookRef = useRef<typeof state.workbook | null>(null);
  const skipNextCloudSaveRef = useRef(false);
  const prefsReadyRef = useRef(false);
  const latestWorkbookRef = useRef(state.workbook);
  latestWorkbookRef.current = state.workbook;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const refreshCloudWorkbooks = useCallback(async () => {
    setCloudLoading(true);
    try {
      const res = await cloudClient.listWorkbooks();
      setCloudWorkbooks(res.workbooks);
      return res.workbooks;
    } catch {
      return [];
    } finally {
      setCloudLoading(false);
    }
  }, []);

  const hydrateCloudSession = useCallback(
    async (session: SessionResponse, isNewUser = false) => {
      if (!session.authenticated || !session.user) {
        setCloudUser(null);
        setSyncStatus('local');
        cloudRevisionRef.current = undefined;
        return;
      }

      setCloudUser(session.user);
      setAuthProviders(session.providers);
      setAuthError(null);
      conflictWorkbookRef.current = null;

      if (session.preferences) {
        const nextTheme = session.preferences.uiTheme === 'dark' ? 'dark' : 'light';
        setUiTheme(nextTheme);
        saveLocalPreferences({ uiTheme: nextTheme });
        if (session.preferences.onboarding) {
          setOnboarding((prev) => {
            const merged: OnboardingState = {
              welcomeDismissed: Boolean(session.preferences?.onboarding?.welcomeDismissed ?? prev.welcomeDismissed),
              tourCompleted: Boolean(session.preferences?.onboarding?.tourCompleted ?? prev.tourCompleted),
              checklistDismissed: Boolean(session.preferences?.onboarding?.checklistDismissed ?? prev.checklistDismissed),
              milestones: {
                ...prev.milestones,
                ...(session.preferences?.onboarding?.milestones ?? {}),
              },
            };
            saveOnboardingState(merged);
            return merged;
          });
          if (session.preferences.onboarding.welcomeDismissed) {
            setShowWelcome(false);
          }
        }
      }

      const list = await refreshCloudWorkbooks();
      if (isNewUser || list.length === 0) {
        setSyncStatus('syncing');
        try {
          const saved = await cloudClient.saveWorkbook(latestWorkbookRef.current, undefined, true);
          cloudRevisionRef.current = saved.revision;
          setCloudWorkbooks([saved]);
          setSyncStatus('saved');
          showToast('Synced your workspace to Cloudflare D1!');
        } catch {
          setSyncStatus('error');
        }
      } else {
        const targetId =
          (session.preferences?.activeWorkbookId &&
            list.some((w) => w.id === session.preferences?.activeWorkbookId)
            ? session.preferences.activeWorkbookId
            : null) ?? list[0].id;
        try {
          const full = await cloudClient.getWorkbook(targetId);
          skipNextCloudSaveRef.current = true;
          cloudRevisionRef.current = full.revision;
          dispatch({ type: 'LOAD_WORKBOOK', workbook: sanitizeWorkbook(full.workbook) });
          setSyncStatus('saved');
        } catch {
          setSyncStatus('error');
        }
      }
      prefsReadyRef.current = true;
    },
    [refreshCloudWorkbooks, showToast],
  );

  // Persist UI theme locally
  useEffect(() => {
    saveLocalPreferences({ uiTheme });
  }, [uiTheme]);

  // Bootstrap cloud session on mount (skipped cleanly on static-only GitHub Pages builds)
  useEffect(() => {
    if (staticOnly) {
      setCloudAvailable(false);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const authParam = params.get('auth');
    const authErrParam = params.get('auth_error');
    if (authParam || authErrParam) {
      params.delete('auth');
      params.delete('auth_error');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }

    if (authErrParam) {
      const messages: Record<string, string> = {
        github_not_configured: 'GitHub OAuth is not configured on this Worker yet.',
        google_not_configured: 'Google OAuth is not configured on this Worker yet.',
        oauth_failed: 'OAuth sign-in failed or expired. Please try again.',
      };
      setAuthError(messages[authErrParam] ?? 'Authentication failed. Please try again.');
      setModal({ kind: 'auth' });
    }

    let cancelled = false;
    cloudClient
      .getSession()
      .then((session) => {
        if (cancelled) return;
        setCloudAvailable(true);
        setAuthProviders(session.providers);
        if (session.authenticated && session.user) {
          void hydrateCloudSession(session, false);
          if (authParam === 'ok') showToast(`Signed in as ${session.user.name}`);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCloudAvailable(false);
          setSyncStatus('local');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [staticOnly, hydrateCloudSession, showToast]);

  const recordMilestone = useCallback((key: keyof OnboardingMilestones) => {
    setOnboarding((prev) => markMilestone(prev, key));
  }, []);

  const dismissWelcome = useCallback(() => {
    setShowWelcome(false);
    setOnboarding((prev) => {
      const next = { ...prev, welcomeDismissed: true };
      saveOnboardingState(next);
      return next;
    });
  }, []);

  const startTour = useCallback(() => {
    dismissWelcome();
    setGuideOpen(false);
    setModal(null);
    setViewMode('map');
    setTourActive(true);
  }, [dismissWelcome]);

  const finishTour = useCallback(() => {
    setTourActive(false);
    setOnboarding((prev) => {
      const next = { ...prev, welcomeDismissed: true, tourCompleted: true };
      saveOnboardingState(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist workbook automatically in localStorage with quota safety warning
  useEffect(() => {
    const t = setTimeout(() => {
      const res = saveWorkbookToStorage(state.workbook);
      if (!res.ok && res.quotaExceeded && !quotaWarnedRef.current) {
        quotaWarnedRef.current = true;
        showToast('Browser storage is full — export .xmind to keep a backup.');
      } else if (res.ok) {
        quotaWarnedRef.current = false;
      }
    }, 280);
    return () => clearTimeout(t);
  }, [state.workbook, showToast]);

  // Debounced cloud auto-save to Cloudflare D1 when signed in
  useEffect(() => {
    if (!cloudUser) return;
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      return;
    }
    if (syncStatus === 'conflict') return;

    const wb = state.workbook;
    const t = setTimeout(async () => {
      setSyncStatus('syncing');
      try {
        const saved = await cloudClient.saveWorkbook(wb, cloudRevisionRef.current);
        cloudRevisionRef.current = saved.revision;
        setSyncStatus('saved');
        setCloudWorkbooks((prev) => {
          const others = prev.filter((item) => item.id !== saved.id);
          return [saved, ...others];
        });
      } catch (err) {
        if (err instanceof CloudApiError && err.status === 409) {
          conflictWorkbookRef.current = sanitizeWorkbook(err.data?.workbook);
          setSyncStatus('conflict');
          showToast('Cloud sync conflict — open Cloud Workbooks to resolve.');
        } else if (err instanceof CloudApiError && err.status === 401) {
          setCloudUser(null);
          setSyncStatus('local');
          showToast('Session expired — please sign in again.');
        } else if (!navigator.onLine) {
          setSyncStatus('offline');
        } else {
          setSyncStatus('error');
        }
      }
    }, 900);
    return () => clearTimeout(t);
  }, [state.workbook, cloudUser, syncStatus, showToast]);

  // Debounced preferences sync to Cloudflare D1 when signed in
  useEffect(() => {
    if (!cloudUser || !prefsReadyRef.current) return;
    const t = setTimeout(() => {
      void cloudClient
        .savePreferences({
          uiTheme,
          activeWorkbookId: state.workbook.id,
          onboarding,
        })
        .catch(() => {
          // Non-fatal preference sync error
        });
    }, 900);
    return () => clearTimeout(t);
  }, [cloudUser, uiTheme, state.workbook.id, onboarding]);

  const handleOpenAccount = useCallback(() => {
    if (cloudUser) {
      void refreshCloudWorkbooks();
      setModal({ kind: 'cloud-library' });
    } else {
      setAuthError(null);
      setModal({ kind: 'auth' });
    }
  }, [cloudUser, refreshCloudWorkbooks]);

  const handleOpenCloudWorkbook = useCallback(
    async (id: string) => {
      try {
        setSyncStatus('syncing');
        const full = await cloudClient.getWorkbook(id);
        skipNextCloudSaveRef.current = true;
        cloudRevisionRef.current = full.revision;
        conflictWorkbookRef.current = null;
        dispatch({ type: 'LOAD_WORKBOOK', workbook: sanitizeWorkbook(full.workbook) });
        setSyncStatus('saved');
        setModal(null);
        showToast(`Opened "${full.title}"`);
      } catch {
        setSyncStatus('error');
        showToast('Failed to load cloud workbook.');
      }
    },
    [showToast],
  );

  const handleCreateCloudWorkbook = useCallback(
    async (kind: 'blank' | 'starter' | 'copy') => {
      if (!cloudUser) return;
      const now = new Date().toISOString();
      const wb =
        kind === 'copy'
          ? { ...cloneDeep(state.workbook), id: uid('wb'), title: `${state.workbook.title} (Copy)`, updatedAt: now }
          : kind === 'starter'
          ? { ...createStarterWorkbook(), id: uid('wb'), title: 'New Launch Roadmap', updatedAt: now }
          : {
              id: uid('wb'),
              title: 'Untitled Mind Map',
              sheets: [createSheetFromTemplate('blank')],
              activeSheetId: '',
              customThemes: [],
              updatedAt: now,
            };
      if (!wb.activeSheetId && wb.sheets[0]) {
        wb.activeSheetId = wb.sheets[0].id;
      }
      try {
        setSyncStatus('syncing');
        const saved = await cloudClient.saveWorkbook(wb, undefined, true);
        skipNextCloudSaveRef.current = true;
        cloudRevisionRef.current = saved.revision;
        conflictWorkbookRef.current = null;
        dispatch({ type: 'LOAD_WORKBOOK', workbook: wb });
        setCloudWorkbooks((prev) => [saved, ...prev.filter((w) => w.id !== saved.id)]);
        setSyncStatus('saved');
        setModal(null);
        showToast(`Created "${wb.title}" in Cloudflare D1`);
      } catch {
        setSyncStatus('error');
        showToast('Failed to create cloud workbook.');
      }
    },
    [cloudUser, state.workbook, showToast],
  );

  const handleDeleteCloudWorkbook = useCallback(
    async (id: string) => {
      try {
        await cloudClient.deleteWorkbook(id);
        const remaining = cloudWorkbooks.filter((w) => w.id !== id);
        setCloudWorkbooks(remaining);
        if (state.workbook.id === id) {
          if (remaining.length > 0) {
            await handleOpenCloudWorkbook(remaining[0].id);
          } else {
            cloudRevisionRef.current = undefined;
            const starter = createStarterWorkbook();
            dispatch({ type: 'LOAD_WORKBOOK', workbook: starter });
          }
        }
        showToast('Deleted cloud workbook.');
      } catch {
        showToast('Failed to delete cloud workbook.');
      }
    },
    [cloudWorkbooks, state.workbook.id, handleOpenCloudWorkbook, showToast],
  );

  const handleResolveConflictUseCloud = useCallback(async () => {
    try {
      const full = conflictWorkbookRef.current
        ? await cloudClient.getWorkbook(state.workbook.id)
        : await cloudClient.getWorkbook(state.workbook.id);
      skipNextCloudSaveRef.current = true;
      cloudRevisionRef.current = full.revision;
      conflictWorkbookRef.current = null;
      dispatch({ type: 'LOAD_WORKBOOK', workbook: sanitizeWorkbook(full.workbook) });
      setSyncStatus('saved');
      showToast('Loaded latest cloud version.');
    } catch {
      showToast('Failed to fetch cloud version.');
    }
  }, [state.workbook.id, showToast]);

  const handleResolveConflictKeepLocal = useCallback(async () => {
    try {
      setSyncStatus('syncing');
      const saved = await cloudClient.saveWorkbook(state.workbook, undefined, true);
      cloudRevisionRef.current = saved.revision;
      conflictWorkbookRef.current = null;
      setSyncStatus('saved');
      setCloudWorkbooks((prev) => [saved, ...prev.filter((w) => w.id !== saved.id)]);
      showToast('Cloud overwritten with your local version.');
    } catch {
      setSyncStatus('error');
      showToast('Failed to overwrite cloud version.');
    }
  }, [state.workbook, showToast]);

  const handleLogout = useCallback(async () => {
    try {
      await cloudClient.logout();
    } catch {
      // Clear local session state even if network fails
    }
    prefsReadyRef.current = false;
    cloudRevisionRef.current = undefined;
    conflictWorkbookRef.current = null;
    setCloudUser(null);
    setCloudWorkbooks([]);
    setSyncStatus('local');
    setModal(null);
    showToast('Signed out — continuing in local mode.');
  }, [showToast]);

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

  const sheetTopicCount = useMemo(() => countTopicsInSheet(activeSheet), [activeSheet]);
  const rootRollup = useMemo(() => computeTaskRollups(activeSheet.rootTopic).get(activeSheet.rootTopic.id), [activeSheet.rootTopic]);
  const guideStats = useMemo(() => countCompletedMilestones(onboarding), [onboarding]);

  const selectedTopicId = state.selected?.kind === 'topic' ? state.selected.id : null;
  const selectedTopic = useMemo(
    () => (selectedTopicId ? findTopic(activeSheet, selectedTopicId)?.topic ?? null : null),
    [activeSheet, selectedTopicId],
  );

  const contextTopicFound = useMemo(
    () => (contextMenu?.kind === 'topic' && contextMenu.topicId ? findTopic(activeSheet, contextMenu.topicId) : null),
    [activeSheet, contextMenu],
  );

  // Track newly created topics -> inline edit on canvas
  const prevCreatedRef = useRef<string | null>(null);
  useEffect(() => {
    if (state.lastCreatedTopicId && state.lastCreatedTopicId !== prevCreatedRef.current) {
      prevCreatedRef.current = state.lastCreatedTopicId;
      recordMilestone('addedSubtopic');
      if (viewMode === 'map' || viewMode === 'zen') {
        setEditingTopicId(state.lastCreatedTopicId);
      }
    }
  }, [state.lastCreatedTopicId, viewMode, recordMilestone]);

  const handleSetViewMode = useCallback(
    (mode: ViewMode) => {
      setViewMode(mode);
      if (mode !== 'map') recordMilestone('triedView');
    },
    [recordMilestone],
  );

  const handleImportFile = useCallback(
    async (file: File) => {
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
    },
    [showToast],
  );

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
        if (tourActive) return; // Handled by OnboardingTour
        if (showWelcome) { dismissWelcome(); return; }
        if (contextMenu) { setContextMenu(null); return; }
        if (guideOpen) { setGuideOpen(false); return; }
        if (modal) { setModal(null); return; }
        if (findOpen) { setFindOpen(false); return; }
        if (relMode) { setRelMode(false); return; }
        if (shotMode) { setShotMode(false); return; }
        if (viewMode === 'zen') { setViewMode('map'); return; }
      }

      if (inInput || modal || tourActive || showWelcome || viewMode === 'outliner' || viewMode === 'pitch') return;

      if (e.key === '?') {
        e.preventDefault();
        setModal({ kind: 'shortcuts' });
        return;
      }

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
  }, [modal, findOpen, relMode, shotMode, viewMode, selectedTopicId, state.selected, layout, showToast, tourActive, showWelcome, dismissWelcome, contextMenu, guideOpen]);

  const handleToggleTask = useCallback((topicId?: string) => {
    const id = topicId ?? selectedTopicId;
    if (!id) return;
    const topic = findTopic(activeSheet, id)?.topic;
    if (!topic) return;
    if (topic.task?.enabled) {
      dispatch({ type: 'UPDATE_TASK', topicId: id, patch: {}, enable: false });
      showToast('Task removed from topic');
    } else {
      const start = todayIso();
      dispatch({
        type: 'UPDATE_TASK',
        topicId: id,
        enable: true,
        patch: { startDate: start, endDate: addCalendarDays(start, 3), durationDays: 3, progress: 0, priority: 'medium' },
      });
      showToast('Task enabled — visible in Gantt Chart');
    }
  }, [activeSheet, selectedTopicId, showToast]);

  const handleFormatPainter = useCallback((topicId?: string) => {
    const id = topicId ?? selectedTopicId;
    if (!id) return;
    if (state.copiedStyle) {
      dispatch({ type: 'PASTE_STYLE', topicId: id });
      showToast('Style applied!');
    } else {
      dispatch({ type: 'COPY_STYLE', topicId: id });
      showToast('Style copied — select another topic and apply Format Painter');
    }
  }, [selectedTopicId, state.copiedStyle, showToast]);

  const handleToggleCallout = useCallback((topicId?: string) => {
    const id = topicId ?? selectedTopicId;
    if (!id) return;
    const topic = findTopic(activeSheet, id)?.topic;
    if (!topic) return;
    dispatch({
      type: 'SET_CALLOUT',
      topicId: id,
      callout: topic.callout ? undefined : { id: uid('co'), text: 'Key note', fill: '#FFF7E8', textColor: '#78350F' },
    });
  }, [activeSheet, selectedTopicId]);

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleImportFile(file);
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

  const handleRegisterViewActions = useCallback((actions: { fitToScreen: () => void; centerRoot: () => void }) => {
    cameraRef.current = actions;
  }, []);

  const handleCheckpoint = useCallback(() => {
    dispatch({ type: 'COMMIT_CHECKPOINT' });
  }, []);

  const handleResetWorkbook = useCallback(() => {
    if (window.confirm('Reset the workspace back to the starter workbook? Export a .xmind backup first if you want to save your edits.')) {
      dispatch({ type: 'RESET_WORKBOOK' });
      setViewMode('map');
      showToast('Reset to starter workbook');
    }
  }, [showToast]);

  // Drag-and-drop file import handlers
  const handleWindowDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setDraggingFile(true);
  };
  const handleWindowDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
  };
  const handleWindowDragLeave = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setDraggingFile(false);
  };
  const handleWindowDrop = async (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current = 0;
    setDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await handleImportFile(file);
  };

  const isZen = viewMode === 'zen';

  return (
    <div
      className="studio-root"
      data-ui-theme={uiTheme}
      onDragEnter={handleWindowDragEnter}
      onDragOver={handleWindowDragOver}
      onDragLeave={handleWindowDragLeave}
      onDrop={handleWindowDrop}
    >
      {/* Hidden File Inputs */}
      <input ref={importInputRef} type="file" accept=".xmind,.md,.txt,.opml,.xml,.json,.xmindlock" hidden onChange={handleImportFileChange} />
      <input ref={mergeInputRef} type="file" accept=".xmind" hidden onChange={handleMergeXmindChange} />
      <input ref={attachInputRef} type="file" hidden onChange={handleAttachmentChange} />
      <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={handleImageChange} />

      {/* Drag-and-drop import overlay */}
      {draggingFile && (
        <div className="dropzone-overlay">
          <div className="dropzone-card">
            <Upload size={28} color="#E84335" style={{ marginBottom: 8 }} />
            <div style={{ fontWeight: 700, fontSize: 16 }}>Drop file to import</div>
            <div style={{ fontSize: 12.5, color: 'var(--chrome-muted)', marginTop: 4 }}>
              Supports .xmind, .md, .opml, .json, and encrypted .xmindlock
            </div>
          </div>
        </div>
      )}

      {/* Top Studio Toolbar */}
      {!isZen && viewMode !== 'pitch' && (
        <Toolbar
          workbookTitle={state.workbook.title}
          onRenameWorkbook={(title) => dispatch({ type: 'RENAME_WORKBOOK', title })}
          viewMode={viewMode}
          onSetViewMode={handleSetViewMode}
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
          onFormatPainter={() => handleFormatPainter()}
          hasPasswordHint={Boolean(state.workbook.passwordHint)}
          cloudUser={cloudUser}
          onOpenAccount={handleOpenAccount}
          onAddChild={() => selectedTopicId && dispatch({ type: 'ADD_CHILD', parentId: selectedTopicId })}
          onAddSibling={() => selectedTopicId && dispatch({ type: 'ADD_SIBLING', topicId: selectedTopicId })}
          onAddFloating={() => dispatch({ type: 'ADD_FLOATING_TOPIC' })}
          onAddBoundary={() => selectedTopicId && dispatch({ type: 'ADD_BOUNDARY', topicId: selectedTopicId })}
          onAddSummary={() => selectedTopicId && dispatch({ type: 'ADD_SUMMARY', topicId: selectedTopicId })}
          onToggleCallout={() => handleToggleCallout()}
          onToggleTask={() => handleToggleTask()}
          onOpenEquation={() => selectedTopicId && setModal({ kind: 'equation' })}
          onOpenAudio={() => selectedTopicId && setModal({ kind: 'audio' })}
          onTriggerAttachment={() => attachInputRef.current?.click()}
          onTriggerImage={() => imageInputRef.current?.click()}
          onOpenTemplates={() => setModal({ kind: 'smart', tab: 'templates' })}
          onOpenTextToMap={() => setModal({ kind: 'smart', tab: 'text' })}
          onTriggerImport={() => importInputRef.current?.click()}
          onTriggerMerge={() => mergeInputRef.current?.click()}
          onOpenExport={() => {
            recordMilestone('openedExport');
            setModal({ kind: 'export' });
          }}
          onOpenHistory={() => setModal({ kind: 'history' })}
          onOpenPassword={() => setModal({ kind: 'password-encrypt' })}
          onOpenFind={() => setFindOpen(true)}
          onOpenShortcuts={() => setModal({ kind: 'shortcuts' })}
          onStartTour={startTour}
          onResetWorkbook={handleResetWorkbook}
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
                recordMilestone('editedTopic');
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
              onCheckpoint={handleCheckpoint}
              onMoveFreeOffset={(topicId, offset, transient) =>
                dispatch({ type: 'UPDATE_TOPIC', topicId, patch: { freeOffset: offset }, transient })
              }
              onAddRelationship={(sourceId, targetId) =>
                dispatch({ type: 'ADD_RELATIONSHIP', sourceId, targetId })
              }
              onUpdateRelationship={(relId, patch, transient) =>
                dispatch({ type: 'UPDATE_RELATIONSHIP', relId, patch, transient })
              }
              onUpdateCallout={(topicId, callout) =>
                dispatch({ type: 'SET_CALLOUT', topicId, callout })
              }
              onOpenContextMenu={(menu) => setContextMenu(menu)}
              onRegisterViewActions={handleRegisterViewActions}
              onToast={showToast}
            />
          )}

          {viewMode === 'outliner' && (
            <OutlinerView
              sheet={activeSheet}
              selected={state.selected}
              onSelect={(id) => dispatch({ type: 'SELECT', entity: { kind: 'topic', id } })}
              onUpdateTopic={(id, patch) => {
                dispatch({ type: 'UPDATE_TOPIC', topicId: id, patch });
                if (patch.title !== undefined) recordMilestone('editedTopic');
              }}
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
              onCheckpoint={handleCheckpoint}
              onUpdateTask={(id, patch, enable, transient) =>
                dispatch({ type: 'UPDATE_TASK', topicId: id, patch, enable, transient })
              }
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
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            onSetFilter={(filter) => dispatch({ type: 'SET_FILTER', filter })}
            onUpdateSheet={(patch) => {
              dispatch({ type: 'UPDATE_SHEET', patch });
              if (patch.structure) recordMilestone('triedStructure');
            }}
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

      {/* Bottom Sheet Tabs & Status Bar */}
      {!isZen && viewMode !== 'pitch' && (
        <SheetTabs
          sheets={state.workbook.sheets}
          activeSheetId={activeSheet.id}
          activeStructure={activeSheet.structure}
          topicCount={sheetTopicCount}
          taskDoneCount={rootRollup?.doneCount ?? 0}
          taskTotalCount={rootRollup?.taskCount ?? 0}
          guideDone={guideStats.done}
          guideTotal={guideStats.total}
          guideDismissed={onboarding.checklistDismissed}
          syncStatus={syncStatus}
          onSelect={(sheetId) => dispatch({ type: 'SET_ACTIVE_SHEET', sheetId })}
          onAdd={() => setModal({ kind: 'smart', tab: 'templates' })}
          onRename={(sheetId, title) => dispatch({ type: 'RENAME_SHEET', sheetId, title })}
          onDuplicate={(sheetId) => dispatch({ type: 'DUPLICATE_SHEET', sheetId })}
          onDelete={(sheetId) => dispatch({ type: 'DELETE_SHEET', sheetId })}
          onToggleGuide={() => setGuideOpen((v) => !v)}
          onOpenCloud={handleOpenAccount}
        />
      )}

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <ContextMenu
          menu={contextMenu}
          isRoot={contextMenu.topicId === activeSheet.rootTopic.id}
          hasChildren={(contextTopicFound?.topic.children.length ?? 0) > 0}
          collapsed={Boolean(contextTopicFound?.topic.collapsed)}
          hasCopiedTopic={Boolean(state.clipboardTopic)}
          hasCopiedStyle={Boolean(state.copiedStyle)}
          hasTask={Boolean(contextTopicFound?.topic.task?.enabled)}
          hasCallout={Boolean(contextTopicFound?.topic.callout)}
          onClose={() => setContextMenu(null)}
          onEdit={(id) => setEditingTopicId(id)}
          onAddChild={(id) => dispatch({ type: 'ADD_CHILD', parentId: id })}
          onAddSibling={(id) => dispatch({ type: 'ADD_SIBLING', topicId: id })}
          onWrapParent={(id) => dispatch({ type: 'WRAP_PARENT', topicId: id })}
          onDuplicate={(id) => dispatch({ type: 'DUPLICATE_TOPIC', topicId: id })}
          onCopy={(id) => {
            dispatch({ type: 'COPY_TOPIC', topicId: id });
            showToast('Topic copied');
          }}
          onPaste={(id) => dispatch({ type: 'PASTE_TOPIC', parentId: id })}
          onAddBoundary={(id) => dispatch({ type: 'ADD_BOUNDARY', topicId: id })}
          onAddSummary={(id) => dispatch({ type: 'ADD_SUMMARY', topicId: id })}
          onToggleCallout={(id) => handleToggleCallout(id)}
          onToggleTask={(id) => handleToggleTask(id)}
          onOpenEquation={() => setModal({ kind: 'equation' })}
          onOpenAudio={() => setModal({ kind: 'audio' })}
          onFormatPainter={(id) => handleFormatPainter(id)}
          onToggleCollapse={(id) => dispatch({ type: 'TOGGLE_COLLAPSE', topicId: id })}
          onDelete={(id) => dispatch({ type: 'DELETE_TOPIC', topicId: id })}
          onAddFloating={(x, y) => dispatch({ type: 'ADD_FLOATING_TOPIC', x, y })}
          onFitToScreen={() => cameraRef.current?.fitToScreen()}
          onCenterRoot={() => cameraRef.current?.centerRoot()}
          onExpandAll={(collapsed) => dispatch({ type: 'EXPAND_ALL', collapsed })}
          onEnterZen={() => handleSetViewMode('zen')}
        />
      )}

      {/* Getting Started Checklist Popover */}
      {guideOpen && !isZen && viewMode !== 'pitch' && (
        <GettingStartedPopover
          milestones={onboarding.milestones}
          onReplayTour={startTour}
          onOpenShortcuts={() => setModal({ kind: 'shortcuts' })}
          onDismissChecklist={() => {
            setOnboarding((prev) => {
              const next = { ...prev, checklistDismissed: true };
              saveOnboardingState(next);
              return next;
            });
          }}
          onClose={() => setGuideOpen(false)}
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

      {/* First-Use Welcome Modal */}
      {showWelcome && !tourActive && (
        <WelcomeModal
          onStartTour={startTour}
          onExplore={dismissWelcome}
          onChooseTemplate={(templateId) => {
            if (templateId !== 'starter') {
              dispatch({ type: 'ADD_SHEET', sheet: createSheetFromTemplate(templateId) });
            }
            dismissWelcome();
            setViewMode('map');
          }}
        />
      )}

      {/* 7-Step Interactive Tour */}
      {tourActive && (
        <OnboardingTour
          onComplete={finishTour}
          onSkip={finishTour}
          onEnsureMapView={() => setViewMode('map')}
          onOpenInspectorMap={() => {
            setInspectorOpen(true);
            setInspectorTab('map');
          }}
          onTryGantt={() => handleSetViewMode('gantt')}
        />
      )}

      {/* Feature Modals */}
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
          cloudUser={cloudUser}
          onRestore={(wb) => dispatch({ type: 'LOAD_WORKBOOK', workbook: wb })}
          onToast={showToast}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'auth' && (
        <AuthModal
          cloudAvailable={cloudAvailable}
          providers={authProviders}
          initialError={authError}
          onAuthenticated={(session, isNewUser) => {
            void hydrateCloudSession(session, isNewUser);
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'cloud-library' && cloudUser && (
        <CloudLibraryModal
          user={cloudUser}
          workbooks={cloudWorkbooks}
          activeWorkbookId={state.workbook.id}
          syncStatus={syncStatus}
          loading={cloudLoading}
          onRefresh={() => void refreshCloudWorkbooks()}
          onOpenWorkbook={(id) => void handleOpenCloudWorkbook(id)}
          onDeleteWorkbook={(id) => void handleDeleteCloudWorkbook(id)}
          onCreateBlank={() => void handleCreateCloudWorkbook('blank')}
          onCreateStarter={() => void handleCreateCloudWorkbook('starter')}
          onSaveCopy={() => void handleCreateCloudWorkbook('copy')}
          onResolveConflictUseCloud={() => void handleResolveConflictUseCloud()}
          onResolveConflictKeepLocal={() => void handleResolveConflictKeepLocal()}
          onLogout={() => void handleLogout()}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.kind === 'shortcuts' && (
        <ShortcutsModal onClose={() => setModal(null)} />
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
