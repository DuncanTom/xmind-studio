import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { createStarterWorkbook } from '../data/sampleWorkbook';
import { PRESET_THEMES } from '../themes/presets';
import { computeSheetLayout } from '../layout/engine';
import { exportWorkbookToXmindBlob, importXmindFromBuffer, mergeXmindSheetsIntoWorkbook } from '../io/xmindFormat';
import { buildStandaloneSvg } from '../io/exportImages';
import {
  exportSheetToCsv,
  exportSheetToDocxBlob,
  exportSheetToIcs,
  exportSheetToMarkdown,
  exportSheetToOpml,
  exportSheetToXlsxBlob,
} from '../io/exportDocuments';

function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe('Import / Export Pipeline', () => {
  it('round-trips native .xmind ZIP archive and merges sheets', async () => {
    const wb = createStarterWorkbook();
    const blob = await exportWorkbookToXmindBlob(wb);
    const buf = await blobToArrayBuffer(blob);
    const sheets = await importXmindFromBuffer(buf);

    expect(sheets.length).toBe(2);
    expect(sheets[0].rootTopic.title).toBe('Product Launch Roadmap');
    expect(sheets[0].rootTopic.children[0].children[2].equation).toContain('frac');
    expect(sheets[0].relationships.length).toBe(1);

    const merged = mergeXmindSheetsIntoWorkbook(wb, [sheets[0]]);
    expect(merged.sheets.length).toBe(3);
  });

  it('generates watermark-free standalone SVG without foreignObject', () => {
    const wb = createStarterWorkbook();
    const theme = PRESET_THEMES[0];
    const layout = computeSheetLayout(wb.sheets[0], theme);
    const svg = buildStandaloneSvg(wb.sheets[0], layout, theme);

    expect(svg).toContain('<svg ');
    expect(svg).toContain('Product Launch Roadmap');
    expect(svg).not.toContain('<foreignObject');
  });

  it('exports Markdown, OPML, CSV, Calendar ICS, Word DOCX, and Excel XLSX', async () => {
    const wb = createStarterWorkbook();
    const sheet = wb.sheets[0];

    const md = exportSheetToMarkdown(sheet);
    expect(md).toContain('# Product Launch Roadmap');
    expect(md).toContain('$G =');

    const opml = exportSheetToOpml(sheet);
    expect(opml).toContain('<opml version="2.0">');

    const csv = exportSheetToCsv(sheet);
    expect(csv).toContain('Title,Depth,Path');
    expect(csv).toContain('Customer Discovery Interviews');

    const ics = exportSheetToIcs(sheet);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');

    const docxBlob = await exportSheetToDocxBlob(sheet);
    const docxZip = await JSZip.loadAsync(await blobToArrayBuffer(docxBlob));
    expect(docxZip.file('word/document.xml')).not.toBeNull();

    const xlsxBlob = await exportSheetToXlsxBlob(sheet);
    const xlsxZip = await JSZip.loadAsync(await blobToArrayBuffer(xlsxBlob));
    expect(xlsxZip.file('xl/worksheets/sheet1.xml')).not.toBeNull();
  });
});
