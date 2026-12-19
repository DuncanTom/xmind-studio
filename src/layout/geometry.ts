import type { Boundary, LineStyle, Point, Rect, Relationship, Summary } from '../types/mindmap';

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function buildEdgePath(
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  lineStyle: LineStyle,
  orientation: 'horizontal' | 'vertical' | 'diagonal',
  seedKey: string,
  depth: number,
): { path: string; isFilled: boolean } {
  if (lineStyle === 'straight') {
    return { path: `M ${sx} ${sy} L ${ex} ${ey}`, isFilled: false };
  }

  if (lineStyle === 'elbow') {
    if (orientation === 'vertical') {
      const my = sy + (ey - sy) * 0.5;
      return {
        path: `M ${sx} ${sy} L ${sx} ${my} L ${ex} ${my} L ${ex} ${ey}`,
        isFilled: false,
      };
    }
    const mx = sx + (ex - sx) * 0.45;
    return {
      path: `M ${sx} ${sy} L ${mx} ${sy} L ${mx} ${ey} L ${ex} ${ey}`,
      isFilled: false,
    };
  }

  if (lineStyle === 'handdrawn') {
    const r = hashString(seedKey);
    const amp = 4 + r * 4;
    if (orientation === 'vertical') {
      const my = (sy + ey) / 2;
      const cx1 = sx + (r - 0.5) * amp * 2;
      const cx2 = ex - (r - 0.5) * amp * 2;
      return { path: `M ${sx} ${sy} C ${cx1} ${my}, ${cx2} ${my}, ${ex} ${ey}`, isFilled: false };
    }
    const mx = (sx + ex) / 2;
    const cy1 = sy + (r - 0.5) * amp * 2;
    const cy2 = ey - (r - 0.5) * amp * 2;
    return { path: `M ${sx} ${sy} C ${mx} ${cy1}, ${mx} ${cy2}, ${ex} ${ey}`, isFilled: false };
  }

  if (lineStyle === 'tapered' && orientation === 'horizontal' && depth <= 2) {
    const halfBase = depth === 1 ? 6.5 : 3.2;
    const halfTip = depth === 1 ? 1.6 : 1.0;
    const dx = ex - sx;
    const c1x = sx + dx * 0.42;
    const c2x = sx + dx * 0.62;
    const path = [
      `M ${sx} ${sy - halfBase}`,
      `C ${c1x} ${sy - halfBase * 0.7}, ${c2x} ${ey - halfTip}, ${ex} ${ey - halfTip}`,
      `L ${ex} ${ey + halfTip}`,
      `C ${c2x} ${ey + halfTip}, ${c1x} ${sy + halfBase * 0.7}, ${sx} ${sy + halfBase}`,
      'Z',
    ].join(' ');
    return { path, isFilled: true };
  }

  // Curved (smooth Bezier)
  if (orientation === 'vertical') {
    const my = sy + (ey - sy) * 0.52;
    return { path: `M ${sx} ${sy} C ${sx} ${my}, ${ex} ${my}, ${ex} ${ey}`, isFilled: false };
  }
  const dx = ex - sx;
  return {
    path: `M ${sx} ${sy} C ${sx + dx * 0.48} ${sy}, ${sx + dx * 0.52} ${ey}, ${ex} ${ey}`,
    isFilled: false,
  };
}

export function buildBoundaryPath(rect: Rect, shape: Boundary['shape']): string {
  const { x, y, width: w, height: h } = rect;
  if (shape === 'cloud') {
    const bumpsX = Math.max(3, Math.round(w / 46));
    const bumpsY = Math.max(2, Math.round(h / 40));
    const stepX = w / bumpsX;
    const stepY = h / bumpsY;
    const parts: string[] = [`M ${x} ${y}`];
    for (let i = 0; i < bumpsX; i++) {
      const nx = x + (i + 1) * stepX;
      parts.push(`Q ${x + (i + 0.5) * stepX} ${y - 12}, ${nx} ${y}`);
    }
    for (let i = 0; i < bumpsY; i++) {
      const ny = y + (i + 1) * stepY;
      parts.push(`Q ${x + w + 12} ${y + (i + 0.5) * stepY}, ${x + w} ${ny}`);
    }
    for (let i = bumpsX; i > 0; i--) {
      const nx = x + (i - 1) * stepX;
      parts.push(`Q ${x + (i - 0.5) * stepX} ${y + h + 12}, ${nx} ${y + h}`);
    }
    for (let i = bumpsY; i > 0; i--) {
      const ny = y + (i - 1) * stepY;
      parts.push(`Q ${x - 12} ${y + (i - 0.5) * stepY}, ${x} ${ny}`);
    }
    parts.push('Z');
    return parts.join(' ');
  }

  if (shape === 'jagged') {
    const seg = 22;
    const pts: Point[] = [];
    for (let cx = x; cx < x + w; cx += seg) {
      pts.push({ x: cx, y: y - ((Math.floor(cx) % 2 === 0) ? 4 : -4) });
    }
    for (let cy = y; cy < y + h; cy += seg) {
      pts.push({ x: x + w + ((Math.floor(cy) % 2 === 0) ? 4 : -4), y: cy });
    }
    for (let cx = x + w; cx > x; cx -= seg) {
      pts.push({ x: cx, y: y + h + ((Math.floor(cx) % 2 === 0) ? 4 : -4) });
    }
    for (let cy = y + h; cy > y; cy -= seg) {
      pts.push({ x: x - ((Math.floor(cy) % 2 === 0) ? 4 : -4), y: cy });
    }
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ') + ' Z';
  }

  const r = shape === 'tension' ? Math.min(24, w * 0.14, h * 0.22) : 14;
  return [
    `M ${x + r} ${y}`,
    `L ${x + w - r} ${y}`,
    `Q ${x + w} ${y} ${x + w} ${y + r}`,
    `L ${x + w} ${y + h - r}`,
    `Q ${x + w} ${y + h} ${x + w - r} ${y + h}`,
    `L ${x + r} ${y + h}`,
    `Q ${x} ${y + h} ${x} ${y + h - r}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    'Z',
  ].join(' ');
}

export function buildSummaryBracePath(
  rect: Rect,
  side: 'left' | 'right' | 'bottom',
  braceStyle: Summary['braceStyle'],
): string {
  const { x, y, width: w, height: h } = rect;
  const my = y + h / 2;

  if (side === 'bottom') {
    const mx = x + w / 2;
    if (braceStyle === 'bracket') {
      return `M ${x} ${y} L ${x} ${y + h} L ${x + w} ${y + h} L ${x + w} ${y}`;
    }
    if (braceStyle === 'elbow') {
      return `M ${x} ${y} L ${x} ${y + h * 0.65} L ${mx} ${y + h} L ${x + w} ${y + h * 0.65} L ${x + w} ${y}`;
    }
    return `M ${x} ${y} Q ${x} ${y + h * 0.65} ${mx - 8} ${y + h * 0.65} Q ${mx} ${y + h * 0.65} ${mx} ${y + h} Q ${mx} ${y + h * 0.65} ${mx + 8} ${y + h * 0.65} Q ${x + w} ${y + h * 0.65} ${x + w} ${y}`;
  }

  const dir = side === 'right' ? 1 : -1;
  const baseX = side === 'right' ? x : x + w;
  const tipX = side === 'right' ? x + w : x;
  const midX = baseX + dir * (w * 0.55);

  if (braceStyle === 'bracket') {
    return `M ${baseX} ${y} L ${midX} ${y} L ${midX} ${y + h} L ${baseX} ${y + h} M ${midX} ${my} L ${tipX} ${my}`;
  }
  if (braceStyle === 'elbow') {
    return `M ${baseX} ${y} L ${midX} ${y} L ${midX} ${my} L ${tipX} ${my} M ${midX} ${my} L ${midX} ${y + h} L ${baseX} ${y + h}`;
  }
  return [
    `M ${baseX} ${y}`,
    `Q ${midX} ${y} ${midX} ${y + Math.min(18, h * 0.25)}`,
    `L ${midX} ${my - Math.min(14, h * 0.2)}`,
    `Q ${midX} ${my} ${tipX} ${my}`,
    `Q ${midX} ${my} ${midX} ${my + Math.min(14, h * 0.2)}`,
    `L ${midX} ${y + h - Math.min(18, h * 0.25)}`,
    `Q ${midX} ${y + h} ${baseX} ${y + h}`,
  ].join(' ');
}

export function computeRelationshipCurve(
  src: Rect,
  tgt: Rect,
  rel: Relationship,
): { start: Point; end: Point; cp1: Point; cp2: Point; mid: Point; path: string } {
  const scx = src.x + src.width / 2;
  const scy = src.y + src.height / 2;
  const tcx = tgt.x + tgt.width / 2;
  const tcy = tgt.y + tgt.height / 2;

  const dx = tcx - scx;
  const dy = tcy - scy;

  const start: Point =
    Math.abs(dx) >= Math.abs(dy)
      ? { x: dx >= 0 ? src.x + src.width : src.x, y: scy }
      : { x: scx, y: dy >= 0 ? src.y + src.height : src.y };

  const end: Point =
    Math.abs(dx) >= Math.abs(dy)
      ? { x: dx >= 0 ? tgt.x : tgt.x + tgt.width, y: tcy }
      : { x: tcx, y: dy >= 0 ? tgt.y : tgt.y + tgt.height };

  const arch = Math.min(110, Math.max(48, Math.hypot(end.x - start.x, end.y - start.y) * 0.28));
  const nx = Math.abs(dx) >= Math.abs(dy) ? 0 : arch;
  const ny = Math.abs(dx) >= Math.abs(dy) ? -arch : 0;

  const cp1: Point = {
    x: start.x + (end.x - start.x) * 0.3 + nx + (rel.cp1Offset?.x ?? 0),
    y: start.y + (end.y - start.y) * 0.3 + ny + (rel.cp1Offset?.y ?? 0),
  };
  const cp2: Point = {
    x: start.x + (end.x - start.x) * 0.7 + nx + (rel.cp2Offset?.x ?? 0),
    y: start.y + (end.y - start.y) * 0.7 + ny + (rel.cp2Offset?.y ?? 0),
  };

  // Cubic Bezier midpoint at t = 0.5
  const mid: Point = {
    x: 0.125 * start.x + 0.375 * cp1.x + 0.375 * cp2.x + 0.125 * end.x,
    y: 0.125 * start.y + 0.375 * cp1.y + 0.375 * cp2.y + 0.125 * end.y,
  };

  const path = `M ${start.x} ${start.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${end.x} ${end.y}`;
  return { start, end, cp1, cp2, mid, path };
}

export function buildShapePath(shape: string, x: number, y: number, w: number, h: number, radius = 10): string {
  switch (shape) {
    case 'diamond':
      return `M ${x + w / 2} ${y} L ${x + w} ${y + h / 2} L ${x + w / 2} ${y + h} L ${x} ${y + h / 2} Z`;
    case 'hexagon': {
      const s = Math.min(18, w * 0.15);
      return `M ${x + s} ${y} L ${x + w - s} ${y} L ${x + w} ${y + h / 2} L ${x + w - s} ${y + h} L ${x + s} ${y + h} L ${x} ${y + h / 2} Z`;
    }
    case 'parallelogram': {
      const s = Math.min(16, w * 0.14);
      return `M ${x + s} ${y} L ${x + w} ${y} L ${x + w - s} ${y + h} L ${x} ${y + h} Z`;
    }
    case 'ellipse': {
      const rx = w / 2;
      const ry = h / 2;
      const cx = x + rx;
      const cy = y + ry;
      return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
    }
    case 'pill': {
      const r = h / 2;
      return `M ${x + r} ${y} L ${x + w - r} ${y} A ${r} ${r} 0 0 1 ${x + w - r} ${y + h} L ${x + r} ${y + h} A ${r} ${r} 0 0 1 ${x + r} ${y} Z`;
    }
    case 'rect':
      return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
    case 'underline':
      return `M ${x} ${y + h} L ${x + w} ${y + h}`;
    case 'rounded':
    default: {
      const r = Math.min(radius, w / 2, h / 2);
      return [
        `M ${x + r} ${y}`,
        `L ${x + w - r} ${y}`,
        `Q ${x + w} ${y} ${x + w} ${y + r}`,
        `L ${x + w} ${y + h - r}`,
        `Q ${x + w} ${y + h} ${x + w - r} ${y + h}`,
        `L ${x + r} ${y + h}`,
        `Q ${x} ${y + h} ${x} ${y + h - r}`,
        `L ${x} ${y + r}`,
        `Q ${x} ${y} ${x + r} ${y}`,
        'Z',
      ].join(' ');
    }
  }
}
