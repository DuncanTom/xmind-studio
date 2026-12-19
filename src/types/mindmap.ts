export type StructureType =
  | 'mindmap'
  | 'logic-right'
  | 'logic-left'
  | 'org-down'
  | 'tree-right'
  | 'timeline'
  | 'fishbone'
  | 'matrix';

export type NodeShape =
  | 'rounded'
  | 'pill'
  | 'rect'
  | 'underline'
  | 'diamond'
  | 'parallelogram'
  | 'ellipse'
  | 'hexagon';

export type LineStyle = 'curved' | 'tapered' | 'elbow' | 'straight' | 'handdrawn';

export type NumberingStyle = 'none' | 'decimal' | 'roman' | 'alpha-upper' | 'alpha-lower';

export type PitchLayout = 'auto' | 'hero' | 'bullets' | 'cards' | 'map';

export type ViewMode = 'map' | 'outliner' | 'gantt' | 'pitch' | 'zen';

export interface TopicTask {
  enabled: boolean;
  done: boolean;
  startDate?: string; // ISO YYYY-MM-DD
  endDate?: string;   // ISO YYYY-MM-DD
  durationDays?: number;
  progress: number;   // 0..100
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  assignee?: string;
  milestone?: boolean;
  dependencies?: string[]; // topic IDs this task depends on
}

export interface TopicAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export interface TopicAudioNote {
  id: string;
  name: string;
  durationSec: number;
  mimeType: string;
  dataUrl: string;
  createdAt: string;
}

export interface TopicImage {
  dataUrl: string;
  width: number;
  height?: number;
  alt?: string;
}

export interface TopicStyleOverride {
  fill?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: number;
  shape?: NodeShape;
  fontSize?: number;
  fontWeight?: number;
  italic?: boolean;
  branchColor?: string;
}

export interface Boundary {
  id: string;
  rangeTopicIds: string[];
  title?: string;
  shape: 'rounded' | 'cloud' | 'jagged' | 'tension';
  fill: string;
  stroke: string;
  strokeStyle: 'solid' | 'dashed';
}

export interface Summary {
  id: string;
  rangeTopicIds: string[];
  braceStyle: 'curly' | 'bracket' | 'elbow';
  summaryTopic: Topic;
}

export interface Relationship {
  id: string;
  sourceId: string;
  targetId: string;
  label?: string;
  color: string;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  startArrow: 'none' | 'dot' | 'arrow';
  endArrow: 'arrow' | 'dot' | 'none';
  cp1Offset?: { x: number; y: number };
  cp2Offset?: { x: number; y: number };
}

export interface Callout {
  id: string;
  text: string;
  fill?: string;
  textColor?: string;
  offset?: { x: number; y: number };
}

export interface TopicLinkRef {
  sheetId: string;
  topicId: string;
}

export interface Topic {
  id: string;
  title: string;
  collapsed?: boolean;
  side?: 'left' | 'right';
  structureOverride?: StructureType;
  freeOffset?: { x: number; y: number };
  style?: TopicStyleOverride;
  markers: string[];
  labels: string[];
  sticker?: string;
  notes?: string;
  href?: string;
  topicLinkId?: TopicLinkRef;
  equation?: string;
  image?: TopicImage;
  attachments: TopicAttachment[];
  audioNotes: TopicAudioNote[];
  task?: TopicTask;
  callout?: Callout;
  numbering?: NumberingStyle;
  pitchLayout?: PitchLayout;
  children: Topic[];
  boundaries?: Boundary[];
  summaries?: Summary[];
}

export interface NodeThemeTokens {
  fill: string;
  textColor: string;
  borderColor: string;
  borderWidth: number;
  shape: NodeShape;
  fontSize: number;
  fontWeight: number;
  paddingX: number;
  paddingY: number;
  radius: number;
}

export interface MapTheme {
  id: string;
  name: string;
  isCustom?: boolean;
  canvasBg: string;
  uiTone: 'light' | 'dark';
  lineStyle: LineStyle;
  branchColors: string[];
  central: NodeThemeTokens;
  main: NodeThemeTokens;
  sub: NodeThemeTokens;
  floating: NodeThemeTokens;
}

export interface Sheet {
  id: string;
  title: string;
  structure: StructureType;
  themeId: string;
  customTheme?: MapTheme;
  rootTopic: Topic;
  floatingTopics: Topic[];
  relationships: Relationship[];
  freePositioning: boolean;
  multiBranchColors: boolean;
  rainbowPalette: string[];
  lineStyle: LineStyle;
  numbering: NumberingStyle;
  skipNonWorkingDays: boolean;
}

export interface Workbook {
  id: string;
  title: string;
  sheets: Sheet[];
  activeSheetId: string;
  customThemes: MapTheme[];
  updatedAt: string;
  passwordHint?: string;
}

export interface VersionSnapshot {
  id: string;
  workbookId: string;
  label: string;
  timestamp: string;
  sheetCount: number;
  topicCount: number;
  data: Workbook;
}

export interface ActiveFilter {
  markers: string[];
  labels: string[];
  assignees: string[];
  taskStatus: 'all' | 'active' | 'done' | 'unassigned';
}

export interface EncryptedEnvelope {
  format: 'xmind-studio-encrypted-v1';
  salt: string;
  iv: string;
  ciphertext: string;
  hint?: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface LayoutNode {
  id: string;
  topic: Topic;
  parentId: string | null;
  depth: number;
  isFloating?: boolean;
  isSummaryTopic?: boolean;
  summaryOwnerId?: string;
  side: 'left' | 'right' | 'center' | 'top' | 'bottom';
  branchIndex: number;
  branchColor: string;
  structure: StructureType;
  x: number; // left edge
  y: number; // top edge
  width: number;
  height: number;
  cx: number;
  cy: number;
  numberingLabel: string;
  hidden?: boolean;
  anchorIn?: Point;
  anchorOut?: Point;
}

export interface LayoutEdge {
  id: string;
  sourceId: string;
  targetId: string;
  color: string;
  depth: number;
  structure: StructureType;
  lineStyle: LineStyle;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  side: 'left' | 'right' | 'center' | 'top' | 'bottom';
  path: string;
  isFilled?: boolean;
}

export interface LayoutBoundary {
  id: string;
  ownerId: string;
  boundary: Boundary;
  rect: Rect;
  path: string;
}

export interface LayoutSummary {
  id: string;
  ownerId: string;
  summary: Summary;
  braceRect: Rect;
  bracePath: string;
  side: 'left' | 'right' | 'bottom';
  topicId: string;
}

export interface LayoutCallout {
  id: string;
  topicId: string;
  callout: Callout;
  x: number;
  y: number;
  width: number;
  height: number;
  tailPath: string;
}

export interface SheetLayout {
  nodes: Map<string, LayoutNode>;
  orderedNodes: LayoutNode[];
  edges: LayoutEdge[];
  boundaries: LayoutBoundary[];
  summaries: LayoutSummary[];
  callouts: LayoutCallout[];
  spineLines: Array<{ x1: number; y1: number; x2: number; y2: number; color: string; width: number }>;
  bounds: Rect;
  numberingMap: Map<string, string>;
}

export interface TaskRollup {
  startDate?: string;
  endDate?: string;
  progress: number;
  taskCount: number;
  doneCount: number;
  isRollup: boolean;
}

export type SelectedEntity =
  | { kind: 'topic'; id: string }
  | { kind: 'relationship'; id: string }
  | { kind: 'boundary'; id: string; ownerId: string }
  | { kind: 'summary'; id: string; ownerId: string }
  | null;
