import JSZip from 'jszip';
import type { Sheet, Topic } from '../types/mindmap';
import { collectAllTopics } from '../store/treeHelpers';
import { addCalendarDays, todayIso } from '../utils/dates';
import { escapeXml } from './download';

export function exportSheetToMarkdown(sheet: Sheet): string {
  const lines: string[] = [];
  const walk = (node: Topic, depth: number) => {
    const taskBox = node.task?.enabled ? (node.task.done ? '[x] ' : '[ ] ') : '';
    const labels = node.labels.length > 0 ? ` \`${node.labels.join('` `')}\`` : '';
    if (depth <= 1) {
      lines.push(`${'#'.repeat(depth + 1)} ${taskBox}${node.title}${labels}`);
    } else {
      const indent = '  '.repeat(depth - 2);
      lines.push(`${indent}- ${taskBox}${node.title}${labels}`);
    }
    if (node.equation) {
      const indent = depth <= 1 ? '' : '  '.repeat(depth - 1);
      lines.push(`${indent}$${node.equation}$`);
    }
    if (node.href) {
      const indent = depth <= 1 ? '' : '  '.repeat(depth - 1);
      lines.push(`${indent}[Link](${node.href})`);
    }
    if (node.notes) {
      const indent = depth <= 1 ? '' : '  '.repeat(depth - 1);
      node.notes.split('\n').forEach((nl) => lines.push(`${indent}> ${nl}`));
    }
    if (node.task?.enabled && (node.task.startDate || node.task.assignee)) {
      const indent = depth <= 1 ? '' : '  '.repeat(depth - 1);
      const meta = [
        node.task.assignee ? `Assignee: ${node.task.assignee}` : '',
        node.task.startDate ? `Start: ${node.task.startDate}` : '',
        node.task.endDate ? `End: ${node.task.endDate}` : '',
        `Progress: ${node.task.progress}%`,
      ].filter(Boolean).join(' · ');
      lines.push(`${indent}_${meta}_`);
    }
    node.children.forEach((c) => walk(c, depth + 1));
  };
  walk(sheet.rootTopic, 0);
  return lines.join('\n') + '\n';
}

export function exportSheetToOpml(sheet: Sheet): string {
  const walk = (node: Topic, indent: string): string => {
    const attrs = [
      `text="${escapeXml(node.title)}"`,
      node.notes ? `_note="${escapeXml(node.notes)}"` : '',
      node.href ? `url="${escapeXml(node.href)}"` : '',
    ].filter(Boolean).join(' ');
    if (node.children.length === 0) {
      return `${indent}<outline ${attrs} />`;
    }
    const inner = node.children.map((c) => walk(c, indent + '  ')).join('\n');
    return `${indent}<outline ${attrs}>\n${inner}\n${indent}</outline>`;
  };
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head>',
    `    <title>${escapeXml(sheet.title)}</title>`,
    '  </head>',
    '  <body>',
    walk(sheet.rootTopic, '    '),
    '  </body>',
    '</opml>',
  ].join('\n');
}

export function exportSheetToCsv(sheet: Sheet): string {
  const rows = collectAllTopics(sheet);
  const header = ['Title', 'Depth', 'Path', 'Is Task', 'Status', 'Assignee', 'Priority', 'Start Date', 'End Date', 'Progress %', 'Labels', 'Equation', 'Notes'];
  const esc = (v: string | number | boolean | undefined) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [header.map(esc).join(',')];
  for (const r of rows) {
    const tk = r.topic.task;
    lines.push(
      [
        r.topic.title,
        r.depth,
        r.path,
        tk?.enabled ? 'Yes' : 'No',
        tk?.enabled ? (tk.done ? 'Done' : 'In Progress') : '',
        tk?.assignee ?? '',
        tk?.priority ?? '',
        tk?.startDate ?? '',
        tk?.endDate ?? '',
        tk?.enabled ? tk.progress : '',
        r.topic.labels.join('; '),
        r.topic.equation ?? '',
        r.topic.notes ?? '',
      ].map(esc).join(','),
    );
  }
  return lines.join('\r\n');
}

export function exportSheetToIcs(sheet: Sheet): string {
  const rows = collectAllTopics(sheet).filter((r) => r.topic.task?.enabled && r.topic.task.startDate);
  const fmtDate = (iso: string) => iso.replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Xmind Studio//Project Timeline//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${sheet.title}`,
  ];
  for (const r of rows) {
    const tk = r.topic.task!;
    const start = tk.startDate ?? todayIso();
    const end = tk.endDate ?? start;
    // ICS DTEND for all-day VALUE=DATE is exclusive (+1 day)
    const endExclusive = addCalendarDays(end, 1);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${r.topic.id}@xmind-studio.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${fmtDate(start)}`,
      `DTEND;VALUE=DATE:${fmtDate(endExclusive)}`,
      `SUMMARY:${r.topic.title.replace(/[\r\n]+/g, ' ')}`,
      `DESCRIPTION:${[r.path, tk.assignee ? `Assignee: ${tk.assignee}` : '', `Progress: ${tk.progress}%`, r.topic.notes ?? ''].filter(Boolean).join('\\n')}`,
      `STATUS:${tk.done ? 'COMPLETED' : 'CONFIRMED'}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export async function exportSheetToDocxBlob(sheet: Sheet): Promise<Blob> {
  const zip = new JSZip();
  const paragraphs: string[] = [];

  const addPara = (text: string, sizeHalfPts = 22, bold = false, indentLeft = 0, color = '1E293B') => {
    const pPr = `<w:pPr><w:ind w:left="${indentLeft}"/><w:spacing w:after="100"/></w:pPr>`;
    const rPr = `<w:rPr>${bold ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${sizeHalfPts}"/></w:rPr>`;
    paragraphs.push(`<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`);
  };

  const walk = (node: Topic, depth: number) => {
    const prefix = depth >= 2 ? '• ' : '';
    const check = node.task?.enabled ? (node.task.done ? '☑ ' : '☐ ') : '';
    const size = depth === 0 ? 36 : depth === 1 ? 26 : 22;
    const color = depth === 0 ? 'E84335' : depth === 1 ? '181C24' : '334155';
    addPara(`${prefix}${check}${node.title}`, size, depth <= 1, Math.max(0, depth - 1) * 320, color);
    if (node.equation) addPara(`Formula: ${node.equation}`, 20, false, Math.max(0, depth) * 320, '2F6FED');
    if (node.notes) addPara(node.notes, 20, false, Math.max(0, depth) * 320, '64748B');
    node.children.forEach((c) => walk(c, depth + 1));
  };
  walk(sheet.rootTopic, 0);

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join('\n    ')}
    <w:sectPr/>
  </w:body>
</w:document>`,
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

export async function exportSheetToXlsxBlob(sheet: Sheet): Promise<Blob> {
  const zip = new JSZip();
  const rows = collectAllTopics(sheet);

  const cell = (ref: string, val: string | number) => {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return `<c r="${ref}"><v>${val}</v></c>`;
    }
    return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(String(val))}</t></is></c>`;
  };
  const colLetter = (idx: number) => String.fromCharCode(65 + idx);

  const headers = ['Title', 'Depth', 'Path', 'Task', 'Status', 'Assignee', 'Priority', 'Start Date', 'End Date', 'Progress %', 'Labels', 'Notes'];
  const xmlRows: string[] = [
    `<row r="1">${headers.map((h, i) => cell(`${colLetter(i)}1`, h)).join('')}</row>`,
  ];
  rows.forEach((r, idx) => {
    const rowNum = idx + 2;
    const tk = r.topic.task;
    const vals: Array<string | number> = [
      r.topic.title,
      r.depth,
      r.path,
      tk?.enabled ? 'Yes' : 'No',
      tk?.enabled ? (tk.done ? 'Done' : 'Active') : '',
      tk?.assignee ?? '',
      tk?.priority ?? '',
      tk?.startDate ?? '',
      tk?.endDate ?? '',
      tk?.enabled ? tk.progress : 0,
      r.topic.labels.join(', '),
      r.topic.notes ?? '',
    ];
    xmlRows.push(`<row r="${rowNum}">${vals.map((v, ci) => cell(`${colLetter(ci)}${rowNum}`, v)).join('')}</row>`);
  });

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
  );
  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${escapeXml(sheet.title.slice(0, 31) || 'Tasks')}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`,
  );
  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`,
  );
  zip.file(
    'xl/worksheets/sheet1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${xmlRows.join('')}</sheetData>
</worksheet>`,
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
