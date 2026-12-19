import type { EncryptedEnvelope, Sheet, Topic, Workbook } from '../types/mindmap';
import { DEFAULT_RAINBOW_PALETTE } from '../data/markers';
import { uid } from '../utils/ids';
import { isEncryptedEnvelope } from '../utils/crypto';
import { makeTopic, parseTextToTopicTree } from '../utils/textToMap';
import { importXmindFromBuffer } from './xmindFormat';

export function parseOpmlToSheet(xmlText: string, titleFallback = 'Imported OPML'): Sheet {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const titleEl = doc.querySelector('head > title');
  const title = titleEl?.textContent?.trim() || titleFallback;

  const parseOutline = (el: Element): Topic => {
    const t = el.getAttribute('text') || el.getAttribute('title') || 'Topic';
    const notes = el.getAttribute('_note') || undefined;
    const href = el.getAttribute('url') || undefined;
    const children = Array.from(el.children)
      .filter((c) => c.tagName.toLowerCase() === 'outline')
      .map(parseOutline);
    return makeTopic(t, { notes, href, children });
  };

  const body = doc.querySelector('body');
  const topOutlines = body ? Array.from(body.children).filter((c) => c.tagName.toLowerCase() === 'outline') : [];
  let rootTopic: Topic;
  if (topOutlines.length === 1) {
    rootTopic = parseOutline(topOutlines[0]);
  } else {
    rootTopic = makeTopic(title, { children: topOutlines.map(parseOutline) });
  }

  return {
    id: uid('sheet'),
    title,
    structure: 'mindmap',
    themeId: 'default-crisp',
    rootTopic,
    floatingTopics: [],
    relationships: [],
    freePositioning: false,
    multiBranchColors: true,
    rainbowPalette: [...DEFAULT_RAINBOW_PALETTE],
    lineStyle: 'tapered',
    numbering: 'none',
    skipNonWorkingDays: true,
  };
}

export type ImportResult =
  | { kind: 'sheets'; sheets: Sheet[] }
  | { kind: 'workbook'; workbook: Workbook }
  | { kind: 'encrypted'; envelope: EncryptedEnvelope };

export async function importFile(file: File): Promise<ImportResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xmind')) {
    const buf = await file.arrayBuffer();
    const sheets = await importXmindFromBuffer(buf);
    return { kind: 'sheets', sheets };
  }
  const text = await file.text();
  if (name.endsWith('.opml') || name.endsWith('.xml')) {
    return { kind: 'sheets', sheets: [parseOpmlToSheet(text, file.name.replace(/\.[^.]+$/, ''))] };
  }
  if (name.endsWith('.md') || name.endsWith('.txt')) {
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const rootTopic = parseTextToTopicTree(text, baseName);
    return {
      kind: 'sheets',
      sheets: [
        {
          id: uid('sheet'),
          title: rootTopic.title || baseName,
          structure: 'mindmap',
          themeId: 'default-crisp',
          rootTopic,
          floatingTopics: [],
          relationships: [],
          freePositioning: false,
          multiBranchColors: true,
          rainbowPalette: [...DEFAULT_RAINBOW_PALETTE],
          lineStyle: 'tapered',
          numbering: 'none',
          skipNonWorkingDays: true,
        },
      ],
    };
  }
  // JSON or .xmindlock
  const parsed = JSON.parse(text) as unknown;
  if (isEncryptedEnvelope(parsed)) {
    return { kind: 'encrypted', envelope: parsed };
  }
  if (parsed && typeof parsed === 'object' && Array.isArray((parsed as Workbook).sheets)) {
    return { kind: 'workbook', workbook: parsed as Workbook };
  }
  throw new Error('Unsupported file format.');
}
