import React, { useState } from 'react';
import {
  Calendar,
  Download,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
  X,
} from 'lucide-react';
import type { MapTheme, Sheet, SheetLayout, Workbook } from '../../types/mindmap';
import { exportPdfPrint, exportPngFile, exportSvgFile } from '../../io/exportImages';
import { exportWorkbookToXmindBlob } from '../../io/xmindFormat';
import {
  exportSheetToCsv,
  exportSheetToDocxBlob,
  exportSheetToIcs,
  exportSheetToMarkdown,
  exportSheetToOpml,
  exportSheetToXlsxBlob,
} from '../../io/exportDocuments';
import { downloadBlob, downloadText, safeFilename } from '../../io/download';

interface ExportModalProps {
  workbook: Workbook;
  sheet: Sheet;
  layout: SheetLayout;
  theme: MapTheme;
  onOpenPasswordExport: () => void;
  onToast: (msg: string) => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  workbook,
  sheet,
  layout,
  theme,
  onOpenPasswordExport,
  onToast,
  onClose,
}) => {
  const [pngScale, setPngScale] = useState<number>(2);
  const [transparentBg, setTransparentBg] = useState(false);

  const run = async (label: string, fn: () => void | Promise<void>) => {
    try {
      await fn();
      onToast(`${label} exported (no watermark)!`);
    } catch (err) {
      onToast(`Export failed: ${(err as Error).message}`);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2><Download size={17} /> Export Hub — Watermark-Free Pro Exports</h2>
          <button className="tb-btn icon-only" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 9, background: 'var(--chrome-surface)', border: '1px solid var(--chrome-border)', fontSize: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span>PNG Scale:</span>
              {[1, 2, 3].map((s) => (
                <button key={s} className={`pill-btn ${pngScale === s ? 'active' : ''}`} onClick={() => setPngScale(s)}>
                  {s}x
                </button>
              ))}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={transparentBg} onChange={(e) => setTransparentBg(e.target.checked)} />
              Transparent Background
            </label>
          </div>

          <div className="export-grid">
            <button className="export-tile" onClick={() => run(`PNG ${pngScale}x`, () => exportPngFile(sheet, layout, theme, { scale: pngScale, transparent: transparentBg }))}>
              <div className="export-tile-title"><FileImage size={15} color="#E84335" /> High-DPI PNG</div>
              <div className="export-tile-desc">Crisp {pngScale}x raster image with optional transparency</div>
            </button>

            <button className="export-tile" onClick={() => run('SVG', () => exportSvgFile(sheet, layout, theme))}>
              <div className="export-tile-title"><FileCode2 size={15} color="#2F6FED" /> Vector SVG</div>
              <div className="export-tile-desc">Infinitely scalable standalone vector graphic</div>
            </button>

            <button className="export-tile" onClick={() => run('PDF Print', () => exportPdfPrint(sheet, layout, theme))}>
              <div className="export-tile-title"><Printer size={15} color="#0F766E" /> PDF / Print</div>
              <div className="export-tile-desc">Landscape vector print sheet ready to save as PDF</div>
            </button>

            <button className="export-tile" onClick={() => run('.xmind Archive', async () => downloadBlob(await exportWorkbookToXmindBlob(workbook), `${safeFilename(workbook.title)}.xmind`))}>
              <div className="export-tile-title"><Download size={15} color="#E84335" /> Native .xmind</div>
              <div className="export-tile-desc">Xmind 2020+ ZIP bundle with all sheets & Pro data</div>
            </button>

            <button className="export-tile" onClick={() => run('Markdown', () => downloadText(exportSheetToMarkdown(sheet), `${safeFilename(sheet.title)}.md`, 'text/markdown;charset=utf-8'))}>
              <div className="export-tile-title"><FileText size={15} color="#475569" /> Markdown (.md)</div>
              <div className="export-tile-desc">Headings, checklists, notes, links & LaTeX formulas</div>
            </button>

            <button className="export-tile" onClick={() => run('OPML 2.0', () => downloadText(exportSheetToOpml(sheet), `${safeFilename(sheet.title)}.opml`, 'application/xml;charset=utf-8'))}>
              <div className="export-tile-title"><FileCode2 size={15} color="#0284C7" /> OPML 2.0</div>
              <div className="export-tile-desc">Universal outline format for OmniOutliner & Workflowy</div>
            </button>

            <button className="export-tile" onClick={() => run('Word .docx', async () => downloadBlob(await exportSheetToDocxBlob(sheet), `${safeFilename(sheet.title)}.docx`))}>
              <div className="export-tile-title"><FileText size={15} color="#2563EB" /> Word (.docx)</div>
              <div className="export-tile-desc">Formatted OOXML document ready for Word / Docs</div>
            </button>

            <button className="export-tile" onClick={() => run('Excel .xlsx', async () => downloadBlob(await exportSheetToXlsxBlob(sheet), `${safeFilename(sheet.title)}.xlsx`))}>
              <div className="export-tile-title"><FileSpreadsheet size={15} color="#16A34A" /> Excel (.xlsx)</div>
              <div className="export-tile-desc">Structured spreadsheet with tasks, dates & progress</div>
            </button>

            <button className="export-tile" onClick={() => run('CSV', () => downloadText(exportSheetToCsv(sheet), `${safeFilename(sheet.title)}.csv`, 'text/csv;charset=utf-8'))}>
              <div className="export-tile-title"><FileSpreadsheet size={15} color="#0D9488" /> Tasks CSV</div>
              <div className="export-tile-desc">Flat UTF-8 table for Notion, Jira, or Sheets</div>
            </button>

            <button className="export-tile" onClick={() => run('Calendar .ics', () => downloadText(exportSheetToIcs(sheet), `${safeFilename(sheet.title)}.ics`, 'text/calendar;charset=utf-8'))}>
              <div className="export-tile-title"><Calendar size={15} color="#D97706" /> Calendar (.ics)</div>
              <div className="export-tile-desc">Import dated tasks into Google, Apple, or Outlook</div>
            </button>

            <button className="export-tile" onClick={() => { onClose(); onOpenPasswordExport(); }}>
              <div className="export-tile-title"><Lock size={15} color="#139A72" /> Encrypted .xmindlock</div>
              <div className="export-tile-desc">AES-256-GCM password-protected archive</div>
            </button>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn primary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};
