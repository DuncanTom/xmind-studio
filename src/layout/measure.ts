import type { MapTheme, NodeThemeTokens, NumberingStyle, Topic } from '../types/mindmap';

export function getNodeTokens(topic: Topic, depth: number, theme: MapTheme, isFloating = false): NodeThemeTokens {
  if (isFloating) return theme.floating;
  if (depth === 0) return theme.central;
  if (depth === 1) return theme.main;
  return theme.sub;
}

export function formatNumber(index: number, style: NumberingStyle): string {
  const n = index + 1;
  switch (style) {
    case 'decimal':
      return String(n);
    case 'roman': {
      const vals: Array<[number, string]> = [
        [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
        [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
      ];
      let rem = n;
      let out = '';
      for (const [v, s] of vals) {
        while (rem >= v) {
          out += s;
          rem -= v;
        }
      }
      return out || String(n);
    }
    case 'alpha-upper': {
      let rem = n;
      let out = '';
      while (rem > 0) {
        rem -= 1;
        out = String.fromCharCode(65 + (rem % 26)) + out;
        rem = Math.floor(rem / 26);
      }
      return out;
    }
    case 'alpha-lower':
      return formatNumber(index, 'alpha-upper').toLowerCase();
    case 'none':
    default:
      return '';
  }
}

export function wrapTextLines(text: string, maxCharsPerLine: number): string[] {
  const clean = (text || 'Untitled').replace(/\s+/g, ' ').trim();
  if (!clean) return ['Untitled'];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (current.length === 0) {
      if (word.length > maxCharsPerLine + 8) {
        // break very long word
        let rest = word;
        while (rest.length > maxCharsPerLine) {
          lines.push(rest.slice(0, maxCharsPerLine));
          rest = rest.slice(maxCharsPerLine);
        }
        current = rest;
      } else {
        current = word;
      }
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function measureTopic(
  topic: Topic,
  depth: number,
  theme: MapTheme,
  numberingLabel = '',
  isFloating = false,
): { width: number; height: number } {
  const tokens = getNodeTokens(topic, depth, theme, isFloating);
  const fontSize = topic.style?.fontSize ?? tokens.fontSize;
  const shape = topic.style?.shape ?? tokens.shape;
  const charW = fontSize * 0.60;
  const maxChars = depth === 0 ? 28 : depth === 1 ? 26 : 30;

  const displayText = numberingLabel ? `${numberingLabel} ${topic.title}` : topic.title;
  const lines = wrapTextLines(displayText, maxChars);
  const longestLine = lines.reduce((m, l) => Math.max(m, l.length), 4);

  let extraLeftW = 0;
  if (topic.task?.enabled) extraLeftW += 22;
  if (topic.markers.length > 0) extraLeftW += topic.markers.length * 19 + 4;
  if (topic.sticker) extraLeftW += 28;

  let extraRightW = 0;
  const hasIcons =
    Boolean(topic.notes) ||
    Boolean(topic.href) ||
    Boolean(topic.topicLinkId) ||
    topic.attachments.length > 0 ||
    topic.audioNotes.length > 0;
  if (hasIcons) {
    extraRightW +=
      (topic.notes ? 17 : 0) +
      (topic.href ? 17 : 0) +
      (topic.topicLinkId ? 17 : 0) +
      (topic.attachments.length > 0 ? 17 : 0) +
      (topic.audioNotes.length > 0 ? 19 : 0) +
      6;
  }

  const textW = Math.ceil(longestLine * charW) + extraLeftW + extraRightW;
  let width = Math.max(depth === 0 ? 156 : depth === 1 ? 112 : 84, Math.min(340, textW + tokens.paddingX * 2));

  const lineH = Math.ceil(fontSize * 1.38);
  let height = Math.max(depth === 0 ? 52 : 34, lines.length * lineH + tokens.paddingY * 2);

  if (topic.sticker && height < 42) height = 42;
  if (topic.image?.dataUrl) {
    const imgW = Math.max(80, Math.min(220, topic.image.width || 140));
    const imgH = Math.max(54, Math.min(150, topic.image.height || Math.round(imgW * 0.65)));
    width = Math.max(width, imgW + tokens.paddingX * 2);
    height += imgH + 8;
  }
  if (topic.equation?.trim()) {
    const eqW = Math.min(280, Math.max(90, topic.equation.length * 8 + 24));
    const isTall = /\\(frac|sum|int|begin|lim|sqrt)/.test(topic.equation);
    width = Math.max(width, eqW + tokens.paddingX * 2);
    height += isTall ? 46 : 32;
  }
  if (topic.labels.length > 0) {
    const labelTextW = topic.labels.reduce((s, l) => s + l.length * 6.5 + 16, 0);
    width = Math.max(width, Math.min(340, labelTextW + tokens.paddingX * 2));
    height += 20;
  }
  if (topic.task?.enabled && (topic.task.startDate || topic.task.assignee)) {
    height += 18;
    width = Math.max(width, 152);
  }

  // Compensate geometry for angled shapes
  if (shape === 'diamond') {
    width = Math.round(width * 1.35);
    height = Math.round(height * 1.45);
  } else if (shape === 'hexagon' || shape === 'parallelogram') {
    width = Math.round(width + 24);
  } else if (shape === 'ellipse') {
    width = Math.round(width * 1.15);
    height = Math.round(height * 1.15);
  }

  return { width: Math.round(width), height: Math.round(height) };
}
