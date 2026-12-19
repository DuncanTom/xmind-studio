import type { MapTheme, Rect, Sheet, SheetLayout } from '../types/mindmap';
import { getNodeTokens, wrapTextLines } from '../layout/measure';
import { buildShapePath, computeRelationshipCurve } from '../layout/geometry';
import { downloadBlob, downloadText, escapeXml, safeFilename } from './download';
import { MARKER_MAP } from '../data/markers';

export function buildStandaloneSvg(
  sheet: Sheet,
  layout: SheetLayout,
  theme: MapTheme,
  options: { transparent?: boolean; cropRect?: Rect } = {},
): string {
  const bounds = options.cropRect ?? layout.bounds;
  const { x, y, width, height } = bounds;
  const bg = options.transparent
    ? ''
    : `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${escapeXml(theme.canvasBg)}" />`;

  const parts: string[] = [];

  // Spine lines (timeline / fishbone)
  for (const sp of layout.spineLines) {
    parts.push(
      `<line x1="${sp.x1}" y1="${sp.y1}" x2="${sp.x2}" y2="${sp.y2}" stroke="${escapeXml(sp.color)}" stroke-width="${sp.width}" stroke-linecap="round" />`,
    );
  }

  // Boundaries
  for (const b of layout.boundaries) {
    const dash = b.boundary.strokeStyle === 'dashed' ? 'stroke-dasharray="6 4"' : '';
    parts.push(
      `<path d="${b.path}" fill="${escapeXml(b.boundary.fill)}" stroke="${escapeXml(b.boundary.stroke)}" stroke-width="1.5" ${dash} />`,
    );
    if (b.boundary.title) {
      parts.push(
        `<text x="${b.rect.x + 12}" y="${b.rect.y + 15}" font-family="Inter, sans-serif" font-size="11" font-weight="600" fill="${escapeXml(b.boundary.stroke)}">${escapeXml(b.boundary.title)}</text>`,
      );
    }
  }

  // Edges
  for (const e of layout.edges) {
    if (e.isFilled) {
      parts.push(`<path d="${e.path}" fill="${escapeXml(e.color)}" opacity="0.92" />`);
    } else {
      const sw = e.depth === 1 ? 2.6 : 1.75;
      parts.push(
        `<path d="${e.path}" fill="none" stroke="${escapeXml(e.color)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" />`,
      );
    }
  }

  // Summary braces
  for (const s of layout.summaries) {
    parts.push(
      `<path d="${s.bracePath}" fill="none" stroke="${escapeXml(theme.central.fill)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.65" />`,
    );
  }

  // Relationships
  for (const rel of sheet.relationships) {
    const src = layout.nodes.get(rel.sourceId);
    const tgt = layout.nodes.get(rel.targetId);
    if (!src || !tgt) continue;
    const curve = computeRelationshipCurve(src, tgt, rel);
    const dash =
      rel.lineStyle === 'dashed' ? 'stroke-dasharray="7 5"' : rel.lineStyle === 'dotted' ? 'stroke-dasharray="2 4"' : '';
    parts.push(
      `<path d="${curve.path}" fill="none" stroke="${escapeXml(rel.color)}" stroke-width="2" ${dash} />`,
    );
    if (rel.endArrow === 'arrow') {
      const ang = Math.atan2(curve.end.y - curve.cp2.y, curve.end.x - curve.cp2.x);
      const ax1 = curve.end.x - 10 * Math.cos(ang - 0.45);
      const ay1 = curve.end.y - 10 * Math.sin(ang - 0.45);
      const ax2 = curve.end.x - 10 * Math.cos(ang + 0.45);
      const ay2 = curve.end.y - 10 * Math.sin(ang + 0.45);
      parts.push(
        `<path d="M ${ax1} ${ay1} L ${curve.end.x} ${curve.end.y} L ${ax2} ${ay2}" fill="none" stroke="${escapeXml(rel.color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`,
      );
    }
    if (rel.label) {
      const lw = rel.label.length * 6.5 + 14;
      parts.push(
        `<rect x="${curve.mid.x - lw / 2}" y="${curve.mid.y - 10}" width="${lw}" height="20" rx="10" fill="${escapeXml(theme.canvasBg)}" stroke="${escapeXml(rel.color)}" stroke-width="1" />`,
      );
      parts.push(
        `<text x="${curve.mid.x}" y="${curve.mid.y + 4}" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="500" fill="${escapeXml(rel.color)}">${escapeXml(rel.label)}</text>`,
      );
    }
  }

  // Callouts
  for (const co of layout.callouts) {
    const fill = co.callout.fill ?? '#FFF7E8';
    const textColor = co.callout.textColor ?? '#78350F';
    parts.push(`<path d="${co.tailPath}" fill="${escapeXml(fill)}" stroke="#E5A93C" stroke-width="1" />`);
    parts.push(
      `<rect x="${co.x}" y="${co.y}" width="${co.width}" height="${co.height}" rx="8" fill="${escapeXml(fill)}" stroke="#E5A93C" stroke-width="1" />`,
    );
    parts.push(
      `<text x="${co.x + co.width / 2}" y="${co.y + co.height / 2 + 4}" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="500" fill="${escapeXml(textColor)}">${escapeXml(co.callout.text)}</text>`,
    );
  }

  // Nodes (pure SVG, zero foreignObject!)
  for (const n of layout.orderedNodes) {
    const tokens = getNodeTokens(n.topic, n.depth, theme, n.isFloating);
    const shape = n.topic.style?.shape ?? tokens.shape;
    const fill = n.topic.style?.fill ?? tokens.fill;
    const stroke = n.topic.style?.borderColor ?? (shape === 'underline' ? n.branchColor : tokens.borderColor);
    const strokeW = n.topic.style?.borderWidth ?? (shape === 'underline' ? 2 : tokens.borderWidth);
    const textColor = n.topic.style?.textColor ?? tokens.textColor;
    const fontSize = n.topic.style?.fontSize ?? tokens.fontSize;
    const fontWeight = n.topic.style?.fontWeight ?? tokens.fontWeight;
    const fontStyle = n.topic.style?.italic ? 'italic' : 'normal';

    const shapePath = buildShapePath(shape, n.x, n.y, n.width, n.height, tokens.radius);
    if (shape === 'underline') {
      parts.push(`<path d="${shapePath}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${strokeW}" />`);
    } else {
      parts.push(
        `<path d="${shapePath}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeW}" />`,
      );
    }

    const display = n.numberingLabel ? `${n.numberingLabel} ${n.topic.title}` : n.topic.title;
    const lines = wrapTextLines(display, n.depth === 0 ? 28 : 26);
    const lineH = fontSize * 1.32;
    const totalTextH = lines.length * lineH;
    const textCenterY = n.topic.equation ? n.cy - 10 : n.cy;
    const startY = textCenterY - totalTextH / 2 + fontSize * 0.85;

    lines.forEach((line, idx) => {
      parts.push(
        `<text x="${n.cx}" y="${startY + idx * lineH}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${fontSize}" font-weight="${fontWeight}" font-style="${fontStyle}" fill="${escapeXml(textColor)}">${escapeXml(line)}</text>`,
      );
    });

    if (n.topic.equation) {
      parts.push(
        `<text x="${n.cx}" y="${n.y + n.height - 10}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10.5" fill="${escapeXml(textColor)}" opacity="0.82">${escapeXml(n.topic.equation)}</text>`,
      );
    }

    if (n.topic.markers.length > 0) {
      n.topic.markers.slice(0, 3).forEach((mid, i) => {
        const def = MARKER_MAP.get(mid);
        if (!def) return;
        const mx = n.x + 12 + i * 16;
        const my = n.y + 4;
        parts.push(
          `<circle cx="${mx}" cy="${my}" r="7" fill="${escapeXml(def.bg ?? def.color)}" stroke="#FFFFFF" stroke-width="1" />`,
        );
      });
    }
  }

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${width} ${height}" width="${Math.ceil(width)}" height="${Math.ceil(height)}">`,
    bg,
    ...parts,
    `</svg>`,
  ].join('\n');
}

export function exportSvgFile(sheet: Sheet, layout: SheetLayout, theme: MapTheme, cropRect?: Rect): void {
  const svg = buildStandaloneSvg(sheet, layout, theme, { transparent: false, cropRect });
  downloadText(svg, `${safeFilename(sheet.title)}.svg`, 'image/svg+xml;charset=utf-8');
}

export async function exportPngFile(
  sheet: Sheet,
  layout: SheetLayout,
  theme: MapTheme,
  options: { scale?: number; transparent?: boolean; cropRect?: Rect } = {},
): Promise<void> {
  const scale = options.scale ?? 2;
  const bounds = options.cropRect ?? layout.bounds;
  const svgStr = buildStandaloneSvg(sheet, layout, theme, {
    transparent: options.transparent,
    cropRect: options.cropRect,
  });
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to rasterize SVG to PNG.'));
      img.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(bounds.width * scale));
    canvas.height = Math.max(1, Math.ceil(bounds.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    if (!options.transparent) {
      ctx.fillStyle = theme.canvasBg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
    });
    downloadBlob(pngBlob, `${safeFilename(sheet.title)}@${scale}x.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function exportPdfPrint(sheet: Sheet, layout: SheetLayout, theme: MapTheme): void {
  const svg = buildStandaloneSvg(sheet, layout, theme, { transparent: false });
  const win = window.open('', '_blank', 'width=1100,height=780');
  if (!win) return;
  win.document.write(`<!doctype html><html><head><title>${escapeXml(sheet.title)}</title>
    <style>
      @page { size: landscape; margin: 12mm; }
      body { margin: 0; background: ${escapeXml(theme.canvasBg)}; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; font-family: Inter, sans-serif; }
      svg { max-width: 100%; max-height: 92vh; height: auto; }
    </style>
  </head><body>${svg}<script>setTimeout(()=>window.print(), 250);</script></body></html>`);
  win.document.close();
}
