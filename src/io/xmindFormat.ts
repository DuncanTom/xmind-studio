import JSZip from 'jszip';
import type { Relationship, Sheet, StructureType, Topic, Workbook } from '../types/mindmap';
import { DEFAULT_RAINBOW_PALETTE } from '../data/markers';
import { uid } from '../utils/ids';
import { makeTopic } from '../utils/textToMap';

interface XmindTopicJson {
  id: string;
  class?: string;
  title: string;
  structureClass?: string;
  labels?: string[];
  markers?: Array<{ markerId: string }>;
  notes?: { plain?: { content: string } };
  href?: string;
  branch?: 'folded' | 'unfolded';
  position?: { x: number; y: number };
  children?: {
    attached?: XmindTopicJson[];
    detached?: XmindTopicJson[];
    summary?: XmindTopicJson[];
  };
  boundaries?: Array<{
    id: string;
    range: string;
    title?: string;
  }>;
  summaries?: Array<{
    id: string;
    range: string;
    topicId: string;
  }>;
  // Extended Xmind Studio metadata for lossless round-trip
  extensions?: {
    xmindStudio?: Record<string, unknown>;
  };
}

interface XmindSheetJson {
  id: string;
  class: 'sheet';
  title: string;
  rootTopic: XmindTopicJson;
  relationships?: Array<{
    id: string;
    end1Id: string;
    end2Id: string;
    title?: string;
    style?: { strokeColor?: string; lineStyle?: string };
  }>;
  theme?: Record<string, unknown>;
  extensions?: {
    xmindStudio?: {
      structure: StructureType;
      themeId: string;
      freePositioning: boolean;
      multiBranchColors: boolean;
      rainbowPalette: string[];
      lineStyle: Sheet['lineStyle'];
      numbering: Sheet['numbering'];
      skipNonWorkingDays: boolean;
    };
  };
}

function structureToClass(structure: StructureType): string {
  switch (structure) {
    case 'logic-right': return 'org.xmind.ui.logic.right';
    case 'logic-left': return 'org.xmind.ui.logic.left';
    case 'org-down': return 'org.xmind.ui.org-chart.down';
    case 'tree-right': return 'org.xmind.ui.tree.right';
    case 'timeline': return 'org.xmind.ui.timeline.horizontal';
    case 'fishbone': return 'org.xmind.ui.fishbone.rightHeaded';
    case 'matrix': return 'org.xmind.ui.spreadsheet';
    case 'mindmap':
    default:
      return 'org.xmind.ui.map.unbalanced';
  }
}

function classToStructure(cls?: string): StructureType {
  if (!cls) return 'mindmap';
  if (cls.includes('logic.left')) return 'logic-left';
  if (cls.includes('logic')) return 'logic-right';
  if (cls.includes('org-chart')) return 'org-down';
  if (cls.includes('tree')) return 'tree-right';
  if (cls.includes('timeline')) return 'timeline';
  if (cls.includes('fishbone')) return 'fishbone';
  if (cls.includes('spreadsheet') || cls.includes('matrix')) return 'matrix';
  return 'mindmap';
}

function serializeTopic(topic: Topic, isRoot = false, floating: Topic[] = []): XmindTopicJson {
  const out: XmindTopicJson = {
    id: topic.id,
    class: 'topic',
    title: topic.title,
  };
  if (topic.structureOverride) out.structureClass = structureToClass(topic.structureOverride);
  if (topic.labels.length > 0) out.labels = [...topic.labels];
  if (topic.markers.length > 0) out.markers = topic.markers.map((m) => ({ markerId: m }));
  if (topic.notes) out.notes = { plain: { content: topic.notes } };
  if (topic.href) out.href = topic.href;
  if (topic.collapsed) out.branch = 'folded';
  if (topic.freeOffset) out.position = { x: topic.freeOffset.x, y: topic.freeOffset.y };

  const attached = topic.children.map((c) => serializeTopic(c));
  const detached = isRoot ? floating.map((f) => serializeTopic(f)) : [];
  const summaryTopics = (topic.summaries ?? []).map((s) => serializeTopic(s.summaryTopic));

  if (attached.length > 0 || detached.length > 0 || summaryTopics.length > 0) {
    out.children = {};
    if (attached.length > 0) out.children.attached = attached;
    if (detached.length > 0) out.children.detached = detached;
    if (summaryTopics.length > 0) out.children.summary = summaryTopics;
  }

  if (topic.boundaries?.length) {
    out.boundaries = topic.boundaries.map((b) => {
      const idxs = b.rangeTopicIds
        .map((rid) => topic.children.findIndex((c) => c.id === rid))
        .filter((i) => i >= 0);
      const start = idxs.length ? Math.min(...idxs) : 0;
      const end = idxs.length ? Math.max(...idxs) : 0;
      return { id: b.id, range: `(${start},${end})`, title: b.title };
    });
  }

  if (topic.summaries?.length) {
    out.summaries = topic.summaries.map((s) => {
      const idxs = s.rangeTopicIds
        .map((rid) => topic.children.findIndex((c) => c.id === rid))
        .filter((i) => i >= 0);
      const start = idxs.length ? Math.min(...idxs) : 0;
      const end = idxs.length ? Math.max(...idxs) : 0;
      return { id: s.id, range: `(${start},${end})`, topicId: s.summaryTopic.id };
    });
  }

  out.extensions = {
    xmindStudio: {
      side: topic.side,
      style: topic.style,
      sticker: topic.sticker,
      topicLinkId: topic.topicLinkId,
      equation: topic.equation,
      image: topic.image,
      attachments: topic.attachments,
      audioNotes: topic.audioNotes,
      task: topic.task,
      callout: topic.callout,
      numbering: topic.numbering,
      pitchLayout: topic.pitchLayout,
      boundariesMeta: topic.boundaries,
      summariesMeta: topic.summaries?.map((s) => ({ id: s.id, braceStyle: s.braceStyle, rangeTopicIds: s.rangeTopicIds })),
    },
  };

  return out;
}

function parseRange(range: string | undefined, children: Topic[]): string[] {
  if (!range) return children.map((c) => c.id);
  const m = /\((\d+),(\d+)\)/.exec(range);
  if (!m) return children.map((c) => c.id);
  const start = Math.max(0, Number(m[1]));
  const end = Math.min(children.length - 1, Number(m[2]));
  const ids: string[] = [];
  for (let i = start; i <= end; i++) {
    if (children[i]) ids.push(children[i].id);
  }
  return ids;
}

function deserializeTopic(json: XmindTopicJson): Topic {
  const ext = (json.extensions?.xmindStudio ?? {}) as Partial<Topic> & {
    boundariesMeta?: Topic['boundaries'];
    summariesMeta?: Array<{ id: string; braceStyle: 'curly' | 'bracket' | 'elbow'; rangeTopicIds: string[] }>;
  };

  const children = (json.children?.attached ?? []).map(deserializeTopic);
  const summaryTopicsMap = new Map<string, Topic>();
  (json.children?.summary ?? []).forEach((st) => {
    const parsed = deserializeTopic(st);
    summaryTopicsMap.set(parsed.id, parsed);
  });

  const boundaries = ext.boundariesMeta
    ? ext.boundariesMeta
    : (json.boundaries ?? []).map((b) => ({
        id: b.id || uid('bnd'),
        rangeTopicIds: parseRange(b.range, children),
        title: b.title,
        shape: 'rounded' as const,
        fill: 'rgba(47, 111, 237, 0.08)',
        stroke: '#2F6FED',
        strokeStyle: 'dashed' as const,
      }));

  const summaries = (json.summaries ?? [])
    .map((s) => {
      const sumTopic = summaryTopicsMap.get(s.topicId);
      if (!sumTopic) return null;
      const meta = ext.summariesMeta?.find((m) => m.id === s.id);
      return {
        id: s.id || uid('sum'),
        rangeTopicIds: meta?.rangeTopicIds ?? parseRange(s.range, children),
        braceStyle: meta?.braceStyle ?? 'curly',
        summaryTopic: sumTopic,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  return makeTopic(json.title || 'Untitled', {
    id: json.id || uid('t'),
    collapsed: json.branch === 'folded',
    side: ext.side,
    structureOverride: json.structureClass ? classToStructure(json.structureClass) : ext.structureOverride,
    freeOffset: json.position ?? ext.freeOffset,
    style: ext.style,
    markers: (json.markers ?? []).map((m) => m.markerId).filter(Boolean),
    labels: json.labels ?? [],
    sticker: ext.sticker,
    notes: json.notes?.plain?.content,
    href: json.href,
    topicLinkId: ext.topicLinkId,
    equation: ext.equation,
    image: ext.image,
    attachments: Array.isArray(ext.attachments) ? ext.attachments : [],
    audioNotes: Array.isArray(ext.audioNotes) ? ext.audioNotes : [],
    task: ext.task,
    callout: ext.callout,
    numbering: ext.numbering,
    pitchLayout: ext.pitchLayout,
    children,
    boundaries: boundaries.length ? boundaries : undefined,
    summaries: summaries.length ? summaries : undefined,
  });
}

export async function exportWorkbookToXmindBlob(workbook: Workbook): Promise<Blob> {
  const zip = new JSZip();
  const sheetsJson: XmindSheetJson[] = workbook.sheets.map((sheet) => ({
    id: sheet.id,
    class: 'sheet',
    title: sheet.title,
    rootTopic: serializeTopic(sheet.rootTopic, true, sheet.floatingTopics),
    relationships: sheet.relationships.map((r) => ({
      id: r.id,
      end1Id: r.sourceId,
      end2Id: r.targetId,
      title: r.label,
      style: { strokeColor: r.color, lineStyle: r.lineStyle },
    })),
    extensions: {
      xmindStudio: {
        structure: sheet.structure,
        themeId: sheet.themeId,
        freePositioning: sheet.freePositioning,
        multiBranchColors: sheet.multiBranchColors,
        rainbowPalette: sheet.rainbowPalette,
        lineStyle: sheet.lineStyle,
        numbering: sheet.numbering,
        skipNonWorkingDays: sheet.skipNonWorkingDays,
      },
    },
  }));

  zip.file('content.json', JSON.stringify(sheetsJson, null, 2));
  zip.file(
    'metadata.json',
    JSON.stringify({
      creator: { name: 'Xmind Studio', version: '1.0.0' },
      activeSheetId: workbook.activeSheetId,
      title: workbook.title,
    }),
  );
  zip.file(
    'manifest.json',
    JSON.stringify({
      'file-entries': {
        'content.json': {},
        'metadata.json': {},
      },
    }),
  );

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function importXmindFromBuffer(buffer: ArrayBuffer | Uint8Array): Promise<Sheet[]> {
  const zip = await JSZip.loadAsync(buffer);
  const contentFile = zip.file('content.json');
  if (!contentFile) {
    throw new Error('This .xmind archive does not contain content.json (Xmind 2020+ format required).');
  }
  const text = await contentFile.async('string');
  const rawSheets = JSON.parse(text) as XmindSheetJson[];
  if (!Array.isArray(rawSheets) || rawSheets.length === 0) {
    throw new Error('No sheets found inside .xmind file.');
  }

  return rawSheets.map((raw) => {
    const ext = raw.extensions?.xmindStudio;
    const rootTopic = deserializeTopic(raw.rootTopic);
    const floatingTopics = (raw.rootTopic.children?.detached ?? []).map(deserializeTopic);
    const relationships: Relationship[] = (raw.relationships ?? []).map((r) => ({
      id: r.id || uid('rel'),
      sourceId: r.end1Id,
      targetId: r.end2Id,
      label: r.title,
      color: r.style?.strokeColor ?? '#E84335',
      lineStyle: (r.style?.lineStyle as Relationship['lineStyle']) ?? 'dashed',
      startArrow: 'dot',
      endArrow: 'arrow',
    }));

    return {
      id: raw.id || uid('sheet'),
      title: raw.title || rootTopic.title || 'Imported Sheet',
      structure: ext?.structure ?? classToStructure(raw.rootTopic.structureClass),
      themeId: ext?.themeId ?? 'default-crisp',
      rootTopic,
      floatingTopics,
      relationships,
      freePositioning: ext?.freePositioning ?? false,
      multiBranchColors: ext?.multiBranchColors ?? true,
      rainbowPalette: ext?.rainbowPalette ?? [...DEFAULT_RAINBOW_PALETTE],
      lineStyle: ext?.lineStyle ?? 'tapered',
      numbering: ext?.numbering ?? 'none',
      skipNonWorkingDays: ext?.skipNonWorkingDays ?? true,
    };
  });
}

export function mergeXmindSheetsIntoWorkbook(workbook: Workbook, incomingSheets: Sheet[]): Workbook {
  const newSheets = incomingSheets.map((s) => ({
    ...s,
    id: uid('sheet'),
    title: workbook.sheets.some((existing) => existing.title === s.title) ? `${s.title} (Merged)` : s.title,
  }));
  return {
    ...workbook,
    sheets: [...workbook.sheets, ...newSheets],
    activeSheetId: newSheets[0]?.id ?? workbook.activeSheetId,
    updatedAt: new Date().toISOString(),
  };
}
