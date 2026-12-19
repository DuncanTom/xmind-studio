import type {
  ActiveFilter,
  Boundary,
  Callout,
  LineStyle,
  MapTheme,
  NumberingStyle,
  Relationship,
  SelectedEntity,
  Sheet,
  StructureType,
  Summary,
  Topic,
  TopicAttachment,
  TopicAudioNote,
  TopicImage,
  TopicLinkRef,
  TopicStyleOverride,
  TopicTask,
  VersionSnapshot,
  Workbook,
} from '../types/mindmap';
import { cloneDeep, uid } from '../utils/ids';
import { makeTopic } from '../utils/textToMap';
import { containsTopicId, countTopicsInSheet, findTopic } from './treeHelpers';
import { createStarterWorkbook, createSheetFromTemplate } from '../data/sampleWorkbook';

const STORAGE_KEY = 'xmind-studio-workbook-v1';
const SNAPSHOT_KEY = 'xmind-studio-snapshots-v1';
const MAX_HISTORY = 100;
const MAX_SNAPSHOTS = 30;

import { DEFAULT_RAINBOW_PALETTE } from '../data/markers';

export function sanitizeTopic(raw: unknown, fallbackIdPrefix = 't'): Topic {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<Topic>;
  const children = Array.isArray(obj.children) ? obj.children.map((c) => sanitizeTopic(c, 't')) : [];
  const summaries = Array.isArray(obj.summaries)
    ? obj.summaries
        .filter((s) => s && typeof s === 'object' && s.summaryTopic)
        .map((s) => ({
          id: typeof s.id === 'string' && s.id ? s.id : uid('sum'),
          rangeTopicIds: Array.isArray(s.rangeTopicIds) ? s.rangeTopicIds : [],
          braceStyle: (s.braceStyle === 'bracket' || s.braceStyle === 'elbow' ? s.braceStyle : 'curly') as Summary['braceStyle'],
          summaryTopic: sanitizeTopic(s.summaryTopic, 'sumt'),
        }))
    : undefined;
  const boundaries = Array.isArray(obj.boundaries)
    ? obj.boundaries
        .filter((b) => b && typeof b === 'object')
        .map((b) => ({
          id: typeof b.id === 'string' && b.id ? b.id : uid('bnd'),
          rangeTopicIds: Array.isArray(b.rangeTopicIds) ? b.rangeTopicIds : [],
          title: typeof b.title === 'string' ? b.title : undefined,
          shape: (b.shape === 'cloud' || b.shape === 'jagged' || b.shape === 'tension' ? b.shape : 'rounded') as Boundary['shape'],
          fill: typeof b.fill === 'string' ? b.fill : 'rgba(47, 111, 237, 0.08)',
          stroke: typeof b.stroke === 'string' ? b.stroke : '#2F6FED',
          strokeStyle: (b.strokeStyle === 'solid' ? 'solid' : 'dashed') as Boundary['strokeStyle'],
        }))
    : undefined;

  return {
    ...obj,
    id: typeof obj.id === 'string' && obj.id ? obj.id : uid(fallbackIdPrefix),
    title: typeof obj.title === 'string' ? obj.title : 'Untitled',
    markers: Array.isArray(obj.markers) ? obj.markers.filter((m): m is string => typeof m === 'string') : [],
    labels: Array.isArray(obj.labels) ? obj.labels.filter((l): l is string => typeof l === 'string') : [],
    attachments: Array.isArray(obj.attachments) ? obj.attachments : [],
    audioNotes: Array.isArray(obj.audioNotes) ? obj.audioNotes : [],
    children,
    boundaries: boundaries && boundaries.length > 0 ? boundaries : undefined,
    summaries: summaries && summaries.length > 0 ? summaries : undefined,
  };
}

export function sanitizeWorkbook(raw: unknown): Workbook {
  if (!raw || typeof raw !== 'object') return createStarterWorkbook();
  const obj = raw as Partial<Workbook>;
  if (!Array.isArray(obj.sheets) || obj.sheets.length === 0) {
    return createStarterWorkbook();
  }
  const sheets: Sheet[] = obj.sheets
    .filter((s) => s && typeof s === 'object')
    .map((s, i) => ({
      ...s,
      id: typeof s.id === 'string' && s.id ? s.id : uid('sheet'),
      title: typeof s.title === 'string' && s.title ? s.title : `Sheet ${i + 1}`,
      structure: s.structure ?? 'mindmap',
      themeId: typeof s.themeId === 'string' && s.themeId ? s.themeId : 'default-crisp',
      rootTopic: sanitizeTopic(s.rootTopic, 'root'),
      floatingTopics: Array.isArray(s.floatingTopics) ? s.floatingTopics.map((f) => sanitizeTopic(f, 'flt')) : [],
      relationships: Array.isArray(s.relationships) ? s.relationships.filter((r) => r && r.id && r.sourceId && r.targetId) : [],
      freePositioning: Boolean(s.freePositioning),
      multiBranchColors: s.multiBranchColors !== false,
      rainbowPalette: Array.isArray(s.rainbowPalette) && s.rainbowPalette.length > 0 ? s.rainbowPalette : [...DEFAULT_RAINBOW_PALETTE],
      lineStyle: s.lineStyle ?? 'tapered',
      numbering: s.numbering ?? 'none',
      skipNonWorkingDays: s.skipNonWorkingDays !== false,
    }));
  if (sheets.length === 0) return createStarterWorkbook();
  const activeSheetId = sheets.some((s) => s.id === obj.activeSheetId) ? (obj.activeSheetId as string) : sheets[0].id;
  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : uid('wb'),
    title: typeof obj.title === 'string' && obj.title ? obj.title : 'Xmind Studio Workspace',
    sheets,
    activeSheetId,
    customThemes: Array.isArray(obj.customThemes) ? obj.customThemes.filter((t) => t && t.id && t.name) : [],
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    passwordHint: typeof obj.passwordHint === 'string' ? obj.passwordHint : undefined,
  };
}

export function loadWorkbookFromStorage(): Workbook {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createStarterWorkbook();
    return sanitizeWorkbook(JSON.parse(raw));
  } catch {
    return createStarterWorkbook();
  }
}

export function saveWorkbookToStorage(workbook: Workbook): { ok: boolean; quotaExceeded?: boolean } {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(workbook));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22);
    return { ok: false, quotaExceeded: isQuota };
  }
}

export function loadSnapshots(workbookId?: string): VersionSnapshot[] {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as VersionSnapshot[];
    if (!Array.isArray(list)) return [];
    return workbookId ? list.filter((s) => s.workbookId === workbookId) : list;
  } catch {
    return [];
  }
}

export function saveSnapshot(workbook: Workbook, label: string): VersionSnapshot {
  const existing = loadSnapshots();
  const totalTopics = workbook.sheets.reduce((sum, s) => sum + countTopicsInSheet(s), 0);
  const snap: VersionSnapshot = {
    id: uid('snap'),
    workbookId: workbook.id,
    label: label.trim() || `Snapshot ${new Date().toLocaleTimeString()}`,
    timestamp: new Date().toISOString(),
    sheetCount: workbook.sheets.length,
    topicCount: totalTopics,
    data: cloneDeep(workbook),
  };
  const next = [snap, ...existing].slice(0, MAX_SNAPSHOTS);
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return snap;
}

export function deleteSnapshot(snapshotId: string): VersionSnapshot[] {
  const next = loadSnapshots().filter((s) => s.id !== snapshotId);
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export interface StudioState {
  workbook: Workbook;
  past: Workbook[];
  future: Workbook[];
  selected: SelectedEntity;
  copiedStyle: TopicStyleOverride | null;
  clipboardTopic: Topic | null;
  filter: ActiveFilter;
  lastCreatedTopicId: string | null;
  sessionTopicsCreated: number;
}

export const EMPTY_FILTER: ActiveFilter = {
  markers: [],
  labels: [],
  assignees: [],
  taskStatus: 'all',
};

export function createInitialStudioState(workbook?: Workbook): StudioState {
  const wb = workbook ?? loadWorkbookFromStorage();
  return {
    workbook: wb,
    past: [],
    future: [],
    selected: { kind: 'topic', id: wb.sheets[0]?.rootTopic.id ?? '' },
    copiedStyle: null,
    clipboardTopic: null,
    filter: EMPTY_FILTER,
    lastCreatedTopicId: null,
    sessionTopicsCreated: 0,
  };
}

export type StudioAction =
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'COMMIT_CHECKPOINT' }
  | { type: 'RESET_WORKBOOK' }
  | { type: 'SELECT'; entity: SelectedEntity }
  | { type: 'SET_FILTER'; filter: ActiveFilter }
  | { type: 'LOAD_WORKBOOK'; workbook: Workbook }
  | { type: 'RENAME_WORKBOOK'; title: string }
  | { type: 'SET_PASSWORD_HINT'; hint?: string }
  // Sheet ops
  | { type: 'SET_ACTIVE_SHEET'; sheetId: string; focusTopicId?: string }
  | { type: 'ADD_SHEET'; templateId?: string; sheet?: Sheet }
  | { type: 'RENAME_SHEET'; sheetId: string; title: string }
  | { type: 'DUPLICATE_SHEET'; sheetId: string }
  | { type: 'DELETE_SHEET'; sheetId: string }
  | { type: 'MERGE_SHEETS'; sheets: Sheet[] }
  | { type: 'UPDATE_SHEET'; patch: Partial<Pick<Sheet, 'structure' | 'themeId' | 'customTheme' | 'freePositioning' | 'multiBranchColors' | 'rainbowPalette' | 'lineStyle' | 'numbering' | 'skipNonWorkingDays'>> }
  // Theme ops
  | { type: 'SAVE_CUSTOM_THEME'; theme: MapTheme }
  | { type: 'DELETE_CUSTOM_THEME'; themeId: string }
  // Topic ops
  | { type: 'ADD_CHILD'; parentId: string; title?: string }
  | { type: 'ADD_SIBLING'; topicId: string; title?: string; before?: boolean }
  | { type: 'WRAP_PARENT'; topicId: string }
  | { type: 'DELETE_TOPIC'; topicId: string }
  | { type: 'DUPLICATE_TOPIC'; topicId: string }
  | { type: 'COPY_TOPIC'; topicId: string }
  | { type: 'PASTE_TOPIC'; parentId: string }
  | { type: 'UPDATE_TOPIC'; topicId: string; patch: Partial<Topic>; transient?: boolean }
  | { type: 'UPDATE_TOPIC_STYLE'; topicId: string; patch: Partial<TopicStyleOverride>; reset?: boolean }
  | { type: 'TOGGLE_COLLAPSE'; topicId: string }
  | { type: 'EXPAND_ALL'; collapsed: boolean }
  | { type: 'REPARENT_TOPIC'; topicId: string; newParentId: string; index?: number }
  | { type: 'INDENT_TOPIC'; topicId: string }
  | { type: 'OUTDENT_TOPIC'; topicId: string }
  | { type: 'ADD_FLOATING_TOPIC'; x?: number; y?: number; title?: string }
  | { type: 'UPDATE_TASK'; topicId: string; patch: Partial<TopicTask>; enable?: boolean; transient?: boolean }
  | { type: 'TOGGLE_MARKER'; topicId: string; markerId: string }
  | { type: 'ADD_LABEL'; topicId: string; label: string }
  | { type: 'REMOVE_LABEL'; topicId: string; label: string }
  | { type: 'ADD_ATTACHMENT'; topicId: string; attachment: TopicAttachment }
  | { type: 'REMOVE_ATTACHMENT'; topicId: string; attachmentId: string }
  | { type: 'ADD_AUDIO_NOTE'; topicId: string; audio: TopicAudioNote }
  | { type: 'REMOVE_AUDIO_NOTE'; topicId: string; audioId: string }
  | { type: 'SET_IMAGE'; topicId: string; image?: TopicImage }
  | { type: 'SET_LINK'; topicId: string; href?: string; topicLinkId?: TopicLinkRef }
  | { type: 'SET_CALLOUT'; topicId: string; callout?: Callout }
  // Format Painter
  | { type: 'COPY_STYLE'; topicId: string }
  | { type: 'PASTE_STYLE'; topicId: string }
  // Boundaries & Summaries & Relationships
  | { type: 'ADD_BOUNDARY'; topicId: string; shape?: Boundary['shape'] }
  | { type: 'UPDATE_BOUNDARY'; ownerId: string; boundaryId: string; patch: Partial<Boundary> }
  | { type: 'DELETE_BOUNDARY'; ownerId: string; boundaryId: string }
  | { type: 'ADD_SUMMARY'; topicId: string; braceStyle?: Summary['braceStyle'] }
  | { type: 'UPDATE_SUMMARY'; ownerId: string; summaryId: string; patch: Partial<Summary> }
  | { type: 'DELETE_SUMMARY'; ownerId: string; summaryId: string }
  | { type: 'ADD_RELATIONSHIP'; sourceId: string; targetId: string; label?: string }
  | { type: 'UPDATE_RELATIONSHIP'; relId: string; patch: Partial<Relationship>; transient?: boolean }
  | { type: 'DELETE_RELATIONSHIP'; relId: string }
  // Bulk Find & Replace
  | { type: 'REPLACE_ALL_TEXT'; query: string; replacement: string; caseSensitive?: boolean };

function commitWorkbook(
  state: StudioState,
  nextWb: Workbook,
  extra: Partial<StudioState> = {},
  transient = false,
): StudioState {
  nextWb.updatedAt = new Date().toISOString();
  if (transient) {
    return {
      ...state,
      workbook: nextWb,
      ...extra,
    };
  }
  return {
    ...state,
    past: [...state.past.slice(-(MAX_HISTORY - 1)), state.workbook],
    future: [],
    workbook: nextWb,
    ...extra,
  };
}

function getActiveSheet(wb: Workbook): Sheet {
  return wb.sheets.find((s) => s.id === wb.activeSheetId) ?? wb.sheets[0];
}

function reassignIds(topic: Topic): Topic {
  return {
    ...topic,
    id: uid('t'),
    children: topic.children.map(reassignIds),
    boundaries: undefined,
    summaries: undefined,
  };
}

export function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      return {
        ...state,
        workbook: prev,
        past: state.past.slice(0, -1),
        future: [state.workbook, ...state.future.slice(0, MAX_HISTORY - 1)],
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        ...state,
        workbook: next,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), state.workbook],
        future: state.future.slice(1),
      };
    }
    case 'COMMIT_CHECKPOINT': {
      return {
        ...state,
        past: [...state.past.slice(-(MAX_HISTORY - 1)), cloneDeep(state.workbook)],
        future: [],
      };
    }
    case 'RESET_WORKBOOK': {
      const fresh = createStarterWorkbook();
      return {
        ...state,
        workbook: fresh,
        past: [],
        future: [],
        selected: { kind: 'topic', id: fresh.sheets[0].rootTopic.id },
        filter: EMPTY_FILTER,
        copiedStyle: null,
      };
    }
    case 'SELECT':
      return { ...state, selected: action.entity };
    case 'SET_FILTER':
      return { ...state, filter: action.filter };
    case 'LOAD_WORKBOOK': {
      const safe = sanitizeWorkbook(cloneDeep(action.workbook));
      const active = getActiveSheet(safe);
      return {
        ...state,
        workbook: safe,
        past: [],
        future: [],
        selected: active ? { kind: 'topic', id: active.rootTopic.id } : null,
        filter: EMPTY_FILTER,
      };
    }
    case 'RENAME_WORKBOOK': {
      const wb = cloneDeep(state.workbook);
      wb.title = action.title.trim() || 'Untitled Workbook';
      return commitWorkbook(state, wb);
    }
    case 'SET_PASSWORD_HINT': {
      const wb = cloneDeep(state.workbook);
      wb.passwordHint = action.hint;
      return commitWorkbook(state, wb);
    }
    case 'SET_ACTIVE_SHEET': {
      const target = state.workbook.sheets.find((s) => s.id === action.sheetId);
      if (!target) return state;
      const wb = cloneDeep(state.workbook);
      wb.activeSheetId = target.id;
      return {
        ...state,
        workbook: wb,
        selected: { kind: 'topic', id: action.focusTopicId ?? target.rootTopic.id },
        filter: EMPTY_FILTER,
      };
    }
    case 'ADD_SHEET': {
      const wb = cloneDeep(state.workbook);
      const sheet = action.sheet ? cloneDeep(action.sheet) : createSheetFromTemplate(action.templateId ?? 'classic-mindmap');
      wb.sheets.push(sheet);
      wb.activeSheetId = sheet.id;
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: sheet.rootTopic.id } });
    }
    case 'RENAME_SHEET': {
      const wb = cloneDeep(state.workbook);
      const s = wb.sheets.find((sh) => sh.id === action.sheetId);
      if (!s) return state;
      s.title = action.title.trim() || s.title;
      return commitWorkbook(state, wb);
    }
    case 'DUPLICATE_SHEET': {
      const src = state.workbook.sheets.find((sh) => sh.id === action.sheetId);
      if (!src) return state;
      const wb = cloneDeep(state.workbook);
      const copy = cloneDeep(src);
      copy.id = uid('sheet');
      copy.title = `${src.title} Copy`;
      copy.rootTopic = reassignIds(copy.rootTopic);
      copy.floatingTopics = copy.floatingTopics.map(reassignIds);
      copy.relationships = [];
      wb.sheets.push(copy);
      wb.activeSheetId = copy.id;
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: copy.rootTopic.id } });
    }
    case 'DELETE_SHEET': {
      if (state.workbook.sheets.length <= 1) return state;
      const wb = cloneDeep(state.workbook);
      wb.sheets = wb.sheets.filter((sh) => sh.id !== action.sheetId);
      if (!wb.sheets.some((sh) => sh.id === wb.activeSheetId)) {
        wb.activeSheetId = wb.sheets[0].id;
      }
      const active = getActiveSheet(wb);
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: active.rootTopic.id } });
    }
    case 'MERGE_SHEETS': {
      if (action.sheets.length === 0) return state;
      const wb = cloneDeep(state.workbook);
      const merged = action.sheets.map((s) => {
        const copy = cloneDeep(s);
        copy.id = uid('sheet');
        return copy;
      });
      wb.sheets.push(...merged);
      wb.activeSheetId = merged[0].id;
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: merged[0].rootTopic.id } });
    }
    case 'UPDATE_SHEET': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      Object.assign(s, action.patch);
      return commitWorkbook(state, wb);
    }
    case 'SAVE_CUSTOM_THEME': {
      const wb = cloneDeep(state.workbook);
      const idx = wb.customThemes.findIndex((t) => t.id === action.theme.id);
      if (idx >= 0) wb.customThemes[idx] = cloneDeep(action.theme);
      else wb.customThemes.push(cloneDeep(action.theme));
      const s = getActiveSheet(wb);
      s.themeId = action.theme.id;
      s.customTheme = undefined;
      return commitWorkbook(state, wb);
    }
    case 'DELETE_CUSTOM_THEME': {
      const wb = cloneDeep(state.workbook);
      wb.customThemes = wb.customThemes.filter((t) => t.id !== action.themeId);
      wb.sheets.forEach((s) => {
        if (s.themeId === action.themeId) s.themeId = 'default-crisp';
      });
      return commitWorkbook(state, wb);
    }
    case 'ADD_CHILD': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.parentId);
      if (!hit) return state;
      const child = makeTopic(action.title ?? 'Subtopic');
      hit.topic.children.push(child);
      hit.topic.collapsed = false;
      return commitWorkbook(state, wb, {
        selected: { kind: 'topic', id: child.id },
        lastCreatedTopicId: child.id,
        sessionTopicsCreated: state.sessionTopicsCreated + 1,
      });
    }
    case 'ADD_SIBLING': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      // Root has no sibling -> add child instead
      if (!hit.parent) {
        const child = makeTopic(action.title ?? 'Main Topic');
        hit.topic.children.push(child);
        hit.topic.collapsed = false;
        return commitWorkbook(state, wb, {
          selected: { kind: 'topic', id: child.id },
          lastCreatedTopicId: child.id,
          sessionTopicsCreated: state.sessionTopicsCreated + 1,
        });
      }
      if (hit.isSummaryTopic) return state;
      const sib = makeTopic(action.title ?? 'Topic');
      const insertIdx = action.before ? hit.index : hit.index + 1;
      hit.parent.children.splice(insertIdx, 0, sib);
      return commitWorkbook(state, wb, {
        selected: { kind: 'topic', id: sib.id },
        lastCreatedTopicId: sib.id,
        sessionTopicsCreated: state.sessionTopicsCreated + 1,
      });
    }
    case 'WRAP_PARENT': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit || !hit.parent || hit.isSummaryTopic) return state;
      const wrapper = makeTopic('Parent Topic');
      const [original] = hit.parent.children.splice(hit.index, 1, wrapper);
      wrapper.children.push(original);
      return commitWorkbook(state, wb, {
        selected: { kind: 'topic', id: wrapper.id },
        lastCreatedTopicId: wrapper.id,
        sessionTopicsCreated: state.sessionTopicsCreated + 1,
      });
    }
    case 'DELETE_TOPIC': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      if (hit.topic.id === s.rootTopic.id) return state;
      if (hit.isSummaryTopic && hit.summaryOwner && hit.summaryId) {
        hit.summaryOwner.summaries = (hit.summaryOwner.summaries ?? []).filter((sm) => sm.id !== hit.summaryId);
        return commitWorkbook(state, wb, { selected: { kind: 'topic', id: hit.summaryOwner.id } });
      }
      let nextSelectId = s.rootTopic.id;
      if (hit.isFloating && !hit.parent) {
        s.floatingTopics.splice(hit.index, 1);
      } else if (hit.parent) {
        hit.parent.children.splice(hit.index, 1);
        const sib = hit.parent.children[Math.min(hit.index, hit.parent.children.length - 1)];
        nextSelectId = sib ? sib.id : hit.parent.id;
      }
      // Clean dangling relationships & boundary/summary references
      const stillExists = (id: string) => Boolean(findTopic(s, id));
      s.relationships = s.relationships.filter((r) => stillExists(r.sourceId) && stillExists(r.targetId));
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: nextSelectId } });
    }
    case 'DUPLICATE_TOPIC': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit || !hit.parent || hit.isSummaryTopic) return state;
      const dup = reassignIds(cloneDeep(hit.topic));
      dup.title = `${dup.title} Copy`;
      hit.parent.children.splice(hit.index + 1, 0, dup);
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: dup.id } });
    }
    case 'COPY_TOPIC': {
      const s = getActiveSheet(state.workbook);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      return { ...state, clipboardTopic: cloneDeep(hit.topic) };
    }
    case 'PASTE_TOPIC': {
      if (!state.clipboardTopic) return state;
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.parentId);
      if (!hit) return state;
      const pasted = reassignIds(cloneDeep(state.clipboardTopic));
      hit.topic.children.push(pasted);
      hit.topic.collapsed = false;
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: pasted.id } });
    }
    case 'UPDATE_TOPIC': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      Object.assign(hit.topic, action.patch);
      return commitWorkbook(state, wb, {}, action.transient);
    }
    case 'UPDATE_TOPIC_STYLE': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      if (action.reset) {
        hit.topic.style = undefined;
      } else {
        hit.topic.style = { ...(hit.topic.style ?? {}), ...action.patch };
      }
      return commitWorkbook(state, wb);
    }
    case 'TOGGLE_COLLAPSE': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit || hit.topic.children.length === 0) return state;
      hit.topic.collapsed = !hit.topic.collapsed;
      return commitWorkbook(state, wb);
    }
    case 'EXPAND_ALL': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const walk = (node: Topic, depth: number) => {
        if (depth >= 1 && node.children.length > 0) node.collapsed = action.collapsed;
        if (depth === 0) node.collapsed = false;
        node.children.forEach((c) => walk(c, depth + 1));
      };
      walk(s.rootTopic, 0);
      return commitWorkbook(state, wb);
    }
    case 'REPARENT_TOPIC': {
      if (action.topicId === action.newParentId) return state;
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      if (action.topicId === s.rootTopic.id) return state;
      const src = findTopic(s, action.topicId);
      const tgt = findTopic(s, action.newParentId);
      if (!src || !tgt || src.isSummaryTopic || tgt.isSummaryTopic) return state;
      // Cycle guard: cannot move a topic into its own descendant!
      if (containsTopicId(src.topic, tgt.topic.id)) return state;
      // Detach
      let moving: Topic;
      if (src.isFloating && !src.parent) {
        [moving] = s.floatingTopics.splice(src.index, 1);
      } else if (src.parent) {
        [moving] = src.parent.children.splice(src.index, 1);
      } else {
        return state;
      }
      moving.freeOffset = undefined;
      if (tgt.topic.id !== s.rootTopic.id) {
        moving.side = undefined;
      }
      const insertAt = action.index !== undefined ? Math.max(0, Math.min(tgt.topic.children.length, action.index)) : tgt.topic.children.length;
      tgt.topic.children.splice(insertAt, 0, moving);
      tgt.topic.collapsed = false;
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: moving.id } });
    }
    case 'INDENT_TOPIC': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit || !hit.parent || hit.index <= 0 || hit.isSummaryTopic) return state;
      const prevSib = hit.parent.children[hit.index - 1];
      const [moving] = hit.parent.children.splice(hit.index, 1);
      prevSib.children.push(moving);
      prevSib.collapsed = false;
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: moving.id } });
    }
    case 'OUTDENT_TOPIC': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit || !hit.parent || hit.isSummaryTopic) return state;
      const parentHit = findTopic(s, hit.parent.id);
      if (!parentHit || !parentHit.parent) return state;
      const [moving] = hit.parent.children.splice(hit.index, 1);
      parentHit.parent.children.splice(parentHit.index + 1, 0, moving);
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: moving.id } });
    }
    case 'ADD_FLOATING_TOPIC': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const flt = makeTopic(action.title ?? 'Floating Topic', {
        freeOffset: action.x !== undefined && action.y !== undefined ? { x: action.x, y: action.y } : undefined,
      });
      s.floatingTopics.push(flt);
      return commitWorkbook(state, wb, {
        selected: { kind: 'topic', id: flt.id },
        lastCreatedTopicId: flt.id,
        sessionTopicsCreated: state.sessionTopicsCreated + 1,
      });
    }
    case 'UPDATE_TASK': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      if (action.enable === false) {
        hit.topic.task = undefined;
      } else {
        const cur: TopicTask = hit.topic.task ?? {
          enabled: true,
          done: false,
          progress: 0,
          priority: 'medium',
          dependencies: [],
        };
        const next: TopicTask = { ...cur, ...action.patch, enabled: true };
        if (action.patch.done === true) next.progress = 100;
        if (action.patch.done === false && next.progress === 100) next.progress = 0;
        if (action.patch.progress === 100) next.done = true;
        if (action.patch.progress !== undefined && action.patch.progress < 100 && action.patch.done === undefined) {
          next.done = false;
        }
        hit.topic.task = next;
      }
      return commitWorkbook(state, wb, {}, action.transient);
    }
    case 'TOGGLE_MARKER': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      const exists = hit.topic.markers.includes(action.markerId);
      if (exists) {
        hit.topic.markers = hit.topic.markers.filter((m) => m !== action.markerId);
      } else {
        // Keep only one marker from same priority/task category
        const cat = action.markerId.split('-')[0];
        if (cat === 'priority' || cat === 'task') {
          hit.topic.markers = hit.topic.markers.filter((m) => !m.startsWith(`${cat}-`));
        }
        hit.topic.markers.push(action.markerId);
      }
      return commitWorkbook(state, wb);
    }
    case 'ADD_LABEL': {
      const label = action.label.trim();
      if (!label) return state;
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      if (!hit.topic.labels.includes(label)) hit.topic.labels.push(label);
      return commitWorkbook(state, wb);
    }
    case 'REMOVE_LABEL': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      hit.topic.labels = hit.topic.labels.filter((l) => l !== action.label);
      return commitWorkbook(state, wb);
    }
    case 'ADD_ATTACHMENT': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      hit.topic.attachments.push(action.attachment);
      return commitWorkbook(state, wb);
    }
    case 'REMOVE_ATTACHMENT': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      hit.topic.attachments = hit.topic.attachments.filter((a) => a.id !== action.attachmentId);
      return commitWorkbook(state, wb);
    }
    case 'ADD_AUDIO_NOTE': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      hit.topic.audioNotes.push(action.audio);
      return commitWorkbook(state, wb);
    }
    case 'REMOVE_AUDIO_NOTE': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      hit.topic.audioNotes = hit.topic.audioNotes.filter((a) => a.id !== action.audioId);
      return commitWorkbook(state, wb);
    }
    case 'SET_IMAGE': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      hit.topic.image = action.image;
      return commitWorkbook(state, wb);
    }
    case 'SET_LINK': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      if ('href' in action) hit.topic.href = action.href?.trim() || undefined;
      if ('topicLinkId' in action) hit.topic.topicLinkId = action.topicLinkId;
      return commitWorkbook(state, wb);
    }
    case 'SET_CALLOUT': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      hit.topic.callout = action.callout;
      return commitWorkbook(state, wb);
    }
    case 'COPY_STYLE': {
      const s = getActiveSheet(state.workbook);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      return { ...state, copiedStyle: cloneDeep(hit.topic.style ?? {}) };
    }
    case 'PASTE_STYLE': {
      if (!state.copiedStyle) return state;
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      hit.topic.style = cloneDeep(state.copiedStyle);
      return commitWorkbook(state, wb);
    }
    case 'ADD_BOUNDARY': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      const owner = hit.parent ?? hit.topic;
      const rangeIds = hit.parent ? [hit.topic.id] : hit.topic.children.map((c) => c.id);
      if (rangeIds.length === 0) rangeIds.push(hit.topic.id);
      const b: Boundary = {
        id: uid('bnd'),
        rangeTopicIds: rangeIds,
        title: 'Boundary',
        shape: action.shape ?? 'rounded',
        fill: 'rgba(47, 111, 237, 0.08)',
        stroke: '#2F6FED',
        strokeStyle: 'dashed',
      };
      owner.boundaries = [...(owner.boundaries ?? []), b];
      return commitWorkbook(state, wb, { selected: { kind: 'boundary', id: b.id, ownerId: owner.id } });
    }
    case 'UPDATE_BOUNDARY': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const owner = findTopic(s, action.ownerId);
      if (!owner) return state;
      const b = owner.topic.boundaries?.find((x) => x.id === action.boundaryId);
      if (!b) return state;
      Object.assign(b, action.patch);
      return commitWorkbook(state, wb);
    }
    case 'DELETE_BOUNDARY': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const owner = findTopic(s, action.ownerId);
      if (!owner) return state;
      owner.topic.boundaries = (owner.topic.boundaries ?? []).filter((x) => x.id !== action.boundaryId);
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: owner.topic.id } });
    }
    case 'ADD_SUMMARY': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const hit = findTopic(s, action.topicId);
      if (!hit) return state;
      const owner = hit.parent ?? hit.topic;
      const rangeIds = hit.parent ? [hit.topic.id] : hit.topic.children.map((c) => c.id);
      if (rangeIds.length === 0) return state;
      const summaryTopic = makeTopic('Summary');
      const sum: Summary = {
        id: uid('sum'),
        rangeTopicIds: rangeIds,
        braceStyle: action.braceStyle ?? 'curly',
        summaryTopic,
      };
      owner.summaries = [...(owner.summaries ?? []), sum];
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: summaryTopic.id } });
    }
    case 'UPDATE_SUMMARY': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const owner = findTopic(s, action.ownerId);
      if (!owner) return state;
      const sm = owner.topic.summaries?.find((x) => x.id === action.summaryId);
      if (!sm) return state;
      Object.assign(sm, action.patch);
      return commitWorkbook(state, wb);
    }
    case 'DELETE_SUMMARY': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const owner = findTopic(s, action.ownerId);
      if (!owner) return state;
      owner.topic.summaries = (owner.topic.summaries ?? []).filter((x) => x.id !== action.summaryId);
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: owner.topic.id } });
    }
    case 'ADD_RELATIONSHIP': {
      if (action.sourceId === action.targetId) return state;
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const rel: Relationship = {
        id: uid('rel'),
        sourceId: action.sourceId,
        targetId: action.targetId,
        label: action.label ?? 'Relationship',
        color: '#E84335',
        lineStyle: 'dashed',
        startArrow: 'dot',
        endArrow: 'arrow',
      };
      s.relationships.push(rel);
      return commitWorkbook(state, wb, { selected: { kind: 'relationship', id: rel.id } });
    }
    case 'UPDATE_RELATIONSHIP': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      const rel = s.relationships.find((r) => r.id === action.relId);
      if (!rel) return state;
      Object.assign(rel, action.patch);
      return commitWorkbook(state, wb, {}, action.transient);
    }
    case 'DELETE_RELATIONSHIP': {
      const wb = cloneDeep(state.workbook);
      const s = getActiveSheet(wb);
      s.relationships = s.relationships.filter((r) => r.id !== action.relId);
      return commitWorkbook(state, wb, { selected: { kind: 'topic', id: s.rootTopic.id } });
    }
    case 'REPLACE_ALL_TEXT': {
      if (!action.query) return state;
      const wb = cloneDeep(state.workbook);
      const flags = action.caseSensitive ? 'g' : 'gi';
      const escaped = action.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, flags);
      const walk = (node: Topic) => {
        if (re.test(node.title)) node.title = node.title.replace(re, action.replacement);
        re.lastIndex = 0;
        if (node.notes && re.test(node.notes)) node.notes = node.notes.replace(re, action.replacement);
        re.lastIndex = 0;
        node.children.forEach(walk);
        node.summaries?.forEach((sm) => walk(sm.summaryTopic));
      };
      wb.sheets.forEach((sh) => {
        walk(sh.rootTopic);
        sh.floatingTopics.forEach(walk);
      });
      return commitWorkbook(state, wb);
    }
    default:
      return state;
  }
}
