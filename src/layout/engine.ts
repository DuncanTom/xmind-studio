import type {
  LayoutBoundary,
  LayoutCallout,
  LayoutEdge,
  LayoutNode,
  LayoutSummary,
  LineStyle,
  MapTheme,
  NumberingStyle,
  Rect,
  Sheet,
  SheetLayout,
  StructureType,
  Topic,
} from '../types/mindmap';
import { formatNumber, measureTopic } from './measure';
import { buildBoundaryPath, buildEdgePath, buildSummaryBracePath } from './geometry';

const H_GAP_ROOT = 76;
const H_GAP_SUB = 48;
const V_GAP = 18;
const ORG_H_GAP = 28;
const ORG_V_GAP = 56;
const TREE_INDENT = 34;

interface SizeBox {
  w: number;
  h: number;
}

interface LayoutContext {
  sheet: Sheet;
  theme: MapTheme;
  nodes: Map<string, LayoutNode>;
  orderedNodes: LayoutNode[];
  edges: LayoutEdge[];
  boundaries: LayoutBoundary[];
  summaries: LayoutSummary[];
  callouts: LayoutCallout[];
  spineLines: Array<{ x1: number; y1: number; x2: number; y2: number; color: string; width: number }>;
  numberingMap: Map<string, string>;
  sizeCache: Map<string, SizeBox>;
}

function getSize(ctx: LayoutContext, topic: Topic, depth: number, isFloating = false): SizeBox {
  const key = `${topic.id}:${depth}:${isFloating ? 1 : 0}`;
  const cached = ctx.sizeCache.get(key);
  if (cached) return cached;
  const num = ctx.numberingMap.get(topic.id) ?? '';
  const m = measureTopic(topic, depth, ctx.theme, num, isFloating);
  const box = { w: m.width, h: m.height };
  ctx.sizeCache.set(key, box);
  return box;
}

function buildNumberingMap(sheet: Sheet): Map<string, string> {
  const map = new Map<string, string>();
  const walk = (topic: Topic, prefix: string, parentStyle: NumberingStyle) => {
    const activeStyle = topic.numbering ?? parentStyle;
    if (topic.children.length === 0) return;
    topic.children.forEach((child, idx) => {
      const styleForChild = activeStyle;
      if (styleForChild !== 'none') {
        const token = formatNumber(idx, styleForChild);
        const label = prefix ? `${prefix}.${token}` : `${token}`;
        map.set(child.id, label);
        walk(child, label, styleForChild);
      } else {
        walk(child, '', styleForChild);
      }
    });
  };
  walk(sheet.rootTopic, '', sheet.numbering);
  return map;
}

function pickBranchColor(sheet: Sheet, theme: MapTheme, topic: Topic, index: number, inherited: string): string {
  if (topic.style?.branchColor) return topic.style.branchColor;
  if (!sheet.multiBranchColors) {
    return theme.branchColors[0] ?? '#2F6FED';
  }
  const palette = sheet.rainbowPalette.length > 0 ? sheet.rainbowPalette : theme.branchColors;
  if (index >= 0) {
    return palette[index % palette.length];
  }
  return inherited;
}

function addNode(
  ctx: LayoutContext,
  topic: Topic,
  parentId: string | null,
  depth: number,
  x: number,
  y: number,
  side: LayoutNode['side'],
  branchIndex: number,
  branchColor: string,
  structure: StructureType,
  isFloating = false,
  isSummaryTopic = false,
  summaryOwnerId?: string,
): LayoutNode {
  const sz = getSize(ctx, topic, depth, isFloating);
  const ox = ctx.sheet.freePositioning && topic.freeOffset ? topic.freeOffset.x : 0;
  const oy = ctx.sheet.freePositioning && topic.freeOffset ? topic.freeOffset.y : 0;
  const nx = x + ox;
  const ny = y + oy;
  const node: LayoutNode = {
    id: topic.id,
    topic,
    parentId,
    depth,
    isFloating,
    isSummaryTopic,
    summaryOwnerId,
    side,
    branchIndex,
    branchColor,
    structure,
    x: nx,
    y: ny,
    width: sz.w,
    height: sz.h,
    cx: nx + sz.w / 2,
    cy: ny + sz.h / 2,
    numberingLabel: ctx.numberingMap.get(topic.id) ?? '',
  };
  ctx.nodes.set(topic.id, node);
  ctx.orderedNodes.push(node);
  return node;
}

function addEdge(
  ctx: LayoutContext,
  source: LayoutNode,
  target: LayoutNode,
  sx: number,
  sy: number,
  ex: number,
  ey: number,
  color: string,
  orientation: 'horizontal' | 'vertical' | 'diagonal',
  lineStyleOverride?: LineStyle,
) {
  const lineStyle = lineStyleOverride ?? ctx.sheet.lineStyle ?? ctx.theme.lineStyle;
  const { path, isFilled } = buildEdgePath(sx, sy, ex, ey, lineStyle, orientation, target.id, target.depth);
  ctx.edges.push({
    id: `e_${source.id}_${target.id}`,
    sourceId: source.id,
    targetId: target.id,
    color,
    depth: target.depth,
    structure: target.structure,
    lineStyle,
    startX: sx,
    startY: sy,
    endX: ex,
    endY: ey,
    side: target.side,
    path,
    isFilled,
  });
}

function estimateCalloutHeight(topic: Topic): number {
  const co = topic.callout;
  if (!co) return 0;
  const textLen = (co.text || 'Callout').length;
  const w = Math.max(92, Math.min(220, textLen * 7.2 + 24));
  const lines = Math.max(1, Math.ceil((textLen * 7.2) / Math.max(80, w - 20)));
  return lines * 18 + 34;
}

function measureHorizontalSubtreeHeight(ctx: LayoutContext, topic: Topic, depth: number): number {
  const selfSz = getSize(ctx, topic, depth);
  const calloutPad = estimateCalloutHeight(topic);
  const selfTotal = selfSz.h + calloutPad;
  const boundaryPad = !topic.collapsed && topic.boundaries?.length ? 36 : 0;
  if (topic.collapsed || topic.children.length === 0) return selfTotal;
  const override = depth >= 1 ? topic.structureOverride : undefined;
  if (override === 'org-down') {
    return Math.max(selfTotal, measureOrgSubtreeSize(ctx, topic, depth).h) + boundaryPad;
  }
  if (override === 'tree-right') {
    let total = selfTotal;
    for (const c of topic.children) {
      total += V_GAP * 0.75 + measureHorizontalSubtreeHeight(ctx, c, depth + 1);
    }
    return total + boundaryPad;
  }
  let sum = 0;
  topic.children.forEach((c, i) => {
    if (i > 0) sum += V_GAP;
    sum += measureHorizontalSubtreeHeight(ctx, c, depth + 1);
  });
  return Math.max(selfTotal, sum + boundaryPad);
}

function measureOrgSubtreeSize(ctx: LayoutContext, topic: Topic, depth: number): SizeBox {
  const selfSz = getSize(ctx, topic, depth);
  const calloutPad = estimateCalloutHeight(topic);
  const selfW = selfSz.w;
  const selfH = selfSz.h + calloutPad;
  if (topic.collapsed || topic.children.length === 0) return { w: selfW, h: selfH };
  let totalW = 0;
  let maxH = 0;
  topic.children.forEach((c, i) => {
    const cs = measureOrgSubtreeSize(ctx, c, depth + 1);
    if (i > 0) totalW += ORG_H_GAP;
    totalW += cs.w;
    maxH = Math.max(maxH, cs.h);
  });
  return {
    w: Math.max(selfW, totalW),
    h: selfH + ORG_V_GAP + maxH,
  };
}

function layoutHorizontalSubtree(
  ctx: LayoutContext,
  topic: Topic,
  parent: LayoutNode,
  depth: number,
  side: 'left' | 'right',
  anchorX: number,
  centerY: number,
  branchIndex: number,
  branchColor: string,
  structure: StructureType,
): LayoutNode {
  const sz = getSize(ctx, topic, depth);
  const calloutPad = estimateCalloutHeight(topic);
  const x = side === 'right' ? anchorX : anchorX - sz.w;
  const y = centerY - sz.h / 2 + calloutPad / 2;
  const effectiveStructure = depth >= 1 && topic.structureOverride ? topic.structureOverride : structure;

  const node = addNode(ctx, topic, parent.id, depth, x, y, side, branchIndex, branchColor, effectiveStructure);

  const sx = parent.depth === 0 ? parent.cx : side === 'right' ? parent.x + parent.width : parent.x;
  const sy = parent.cy;
  const ex = side === 'right' ? node.x : node.x + node.width;
  const ey = node.cy;
  addEdge(ctx, parent, node, sx, sy, ex, ey, branchColor, 'horizontal');

  if (topic.collapsed || topic.children.length === 0) return node;

  // Per-branch structure override!
  if (topic.structureOverride === 'org-down') {
    const childBoxes = topic.children.map((c) => measureOrgSubtreeSize(ctx, c, depth + 1));
    const totalW = childBoxes.reduce((s, b, i) => s + b.w + (i > 0 ? ORG_H_GAP : 0), 0);
    let cursorX = node.cx - totalW / 2;
    const childTopY = node.y + node.height + ORG_V_GAP;
    topic.children.forEach((child, i) => {
      const box = childBoxes[i];
      layoutOrgSubtree(ctx, child, node, depth + 1, cursorX + box.w / 2, childTopY, branchIndex, branchColor);
      cursorX += box.w + ORG_H_GAP;
    });
    return node;
  }

  if (topic.structureOverride === 'tree-right') {
    layoutTreeChildren(ctx, topic, node, depth, branchIndex, branchColor);
    return node;
  }

  const heights = topic.children.map((c) => measureHorizontalSubtreeHeight(ctx, c, depth + 1));
  const totalH = heights.reduce((s, h, i) => s + h + (i > 0 ? V_GAP : 0), 0);
  let cursorY = node.cy - totalH / 2;
  const nextAnchorX = side === 'right' ? node.x + node.width + H_GAP_SUB : node.x - H_GAP_SUB;

  topic.children.forEach((child, i) => {
    const ch = heights[i];
    const childCenterY = cursorY + ch / 2;
    layoutHorizontalSubtree(ctx, child, node, depth + 1, side, nextAnchorX, childCenterY, branchIndex, branchColor, effectiveStructure);
    cursorY += ch + V_GAP;
  });

  return node;
}

function layoutOrgSubtree(
  ctx: LayoutContext,
  topic: Topic,
  parent: LayoutNode | null,
  depth: number,
  centerX: number,
  topY: number,
  branchIndex: number,
  branchColor: string,
): LayoutNode {
  const sz = getSize(ctx, topic, depth);
  const calloutPad = estimateCalloutHeight(topic);
  const node = addNode(
    ctx,
    topic,
    parent ? parent.id : null,
    depth,
    centerX - sz.w / 2,
    topY + calloutPad,
    'bottom',
    branchIndex,
    branchColor,
    'org-down',
  );
  if (parent) {
    addEdge(ctx, parent, node, parent.cx, parent.y + parent.height, node.cx, node.y, branchColor, 'vertical', ctx.sheet.lineStyle === 'tapered' ? 'elbow' : ctx.sheet.lineStyle);
  }
  if (topic.collapsed || topic.children.length === 0) return node;

  const boxes = topic.children.map((c) => measureOrgSubtreeSize(ctx, c, depth + 1));
  const totalW = boxes.reduce((s, b, i) => s + b.w + (i > 0 ? ORG_H_GAP : 0), 0);
  let cursorX = node.cx - totalW / 2;
  const nextY = node.y + node.height + ORG_V_GAP;

  topic.children.forEach((child, i) => {
    const b = boxes[i];
    const cColor = depth === 0 ? pickBranchColor(ctx.sheet, ctx.theme, child, i, branchColor) : branchColor;
    layoutOrgSubtree(ctx, child, node, depth + 1, cursorX + b.w / 2, nextY, depth === 0 ? i : branchIndex, cColor);
    cursorX += b.w + ORG_H_GAP;
  });

  return node;
}

function layoutTreeChildren(
  ctx: LayoutContext,
  topic: Topic,
  parentNode: LayoutNode,
  depth: number,
  branchIndex: number,
  branchColor: string,
): number {
  let cursorY = parentNode.y + parentNode.height + V_GAP * 0.9;
  const childX = parentNode.x + TREE_INDENT;

  for (const child of topic.children) {
    const sz = getSize(ctx, child, depth + 1);
    const calloutPad = estimateCalloutHeight(child);
    const childColor = depth === 0 ? pickBranchColor(ctx.sheet, ctx.theme, child, branchIndex, branchColor) : branchColor;
    const node = addNode(
      ctx,
      child,
      parentNode.id,
      depth + 1,
      childX,
      cursorY + calloutPad,
      'right',
      branchIndex,
      childColor,
      'tree-right',
    );
    const sx = parentNode.x + 16;
    const sy = parentNode.y + parentNode.height;
    const path = `M ${sx} ${sy} L ${sx} ${node.cy} L ${node.x} ${node.cy}`;
    ctx.edges.push({
      id: `e_${parentNode.id}_${node.id}`,
      sourceId: parentNode.id,
      targetId: node.id,
      color: childColor,
      depth: depth + 1,
      structure: 'tree-right',
      lineStyle: 'elbow',
      startX: sx,
      startY: sy,
      endX: node.x,
      endY: node.cy,
      side: 'right',
      path,
      isFilled: false,
    });
    if (!child.collapsed && child.children.length > 0) {
      cursorY = layoutTreeChildren(ctx, child, node, depth + 1, branchIndex, childColor);
    } else {
      cursorY += calloutPad + sz.h + V_GAP * 0.7;
    }
  }
  return cursorY;
}

function layoutTimeline(ctx: LayoutContext) {
  const root = ctx.sheet.rootTopic;
  const rootSz = getSize(ctx, root, 0);
  const rootNode = addNode(ctx, root, null, 0, -rootSz.w / 2, -rootSz.h / 2, 'center', -1, ctx.theme.branchColors[0], 'timeline');
  if (root.collapsed || root.children.length === 0) return;

  const spacing = 260;
  let cursorX = rootNode.x + rootNode.width + 90;
  const spineY = 0;

  root.children.forEach((child, i) => {
    const color = pickBranchColor(ctx.sheet, ctx.theme, child, i, ctx.theme.branchColors[0]);
    const isTop = i % 2 === 0;
    const sz = getSize(ctx, child, 1);
    const childCalloutPad = estimateCalloutHeight(child);
    const nodeY = isTop ? spineY - 78 - sz.h : spineY + 78 + childCalloutPad;
    const node = addNode(ctx, child, rootNode.id, 1, cursorX, nodeY, isTop ? 'top' : 'bottom', i, color, 'timeline');

    let colMaxW = sz.w;
    const stemY = isTop ? node.y + node.height : node.y;
    ctx.edges.push({
      id: `e_${rootNode.id}_${node.id}`,
      sourceId: rootNode.id,
      targetId: node.id,
      color,
      depth: 1,
      structure: 'timeline',
      lineStyle: 'straight',
      startX: node.cx,
      startY: spineY,
      endX: node.cx,
      endY: stemY,
      side: isTop ? 'top' : 'bottom',
      path: `M ${node.cx} ${spineY} L ${node.cx} ${stemY}`,
      isFilled: false,
    });

    // Stack children vertically outward from milestone with callout clearance
    if (!child.collapsed && child.children.length > 0) {
      let cy = isTop ? node.y - 16 - childCalloutPad : node.y + node.height + 16;
      child.children.forEach((sub) => {
        const sSz = getSize(ctx, sub, 2);
        const sCallout = estimateCalloutHeight(sub);
        const sy = isTop ? cy - sSz.h : cy + sCallout;
        const subNode = addNode(ctx, sub, node.id, 2, node.x + 12, sy, isTop ? 'top' : 'bottom', i, color, 'timeline');
        colMaxW = Math.max(colMaxW, sSz.w + 16);
        addEdge(
          ctx,
          node,
          subNode,
          node.x + 6,
          isTop ? node.y : node.y + node.height,
          subNode.x,
          subNode.cy,
          color,
          'horizontal',
          'elbow',
        );
        cy = isTop ? sy - 14 - sCallout : sy + sSz.h + 14;
      });
    }

    cursorX += Math.max(spacing, colMaxW + 58);
  });

  ctx.spineLines.push({
    x1: rootNode.x + rootNode.width,
    y1: spineY,
    x2: cursorX - 30,
    y2: spineY,
    color: ctx.theme.central.fill,
    width: 4,
  });
}

function layoutFishbone(ctx: LayoutContext) {
  const root = ctx.sheet.rootTopic;
  const rootSz = getSize(ctx, root, 0);
  // Head sits on the right
  const headX = 480;
  const spineY = 0;
  const rootNode = addNode(ctx, root, null, 0, headX, spineY - rootSz.h / 2, 'center', -1, ctx.theme.branchColors[0], 'fishbone');

  if (root.collapsed || root.children.length === 0) return;

  let maxSubW = 0;
  let maxBoneW = 0;
  root.children.forEach((bone) => {
    maxBoneW = Math.max(maxBoneW, getSize(ctx, bone, 1).w);
    if (!bone.collapsed) {
      bone.children.forEach((sub) => {
        maxSubW = Math.max(maxSubW, getSize(ctx, sub, 2).w);
      });
    }
  });

  const pairs = Math.ceil(root.children.length / 2);
  const ribSpacing = Math.max(360, maxSubW + 190, Math.round(maxBoneW * 0.7) + 190);
  const minSpineX = headX - pairs * ribSpacing - 90;

  ctx.spineLines.push({
    x1: minSpineX,
    y1: spineY,
    x2: headX,
    y2: spineY,
    color: ctx.theme.central.fill,
    width: 4,
  });

  const SUB_GAP = 16;

  root.children.forEach((bone, i) => {
    const color = pickBranchColor(ctx.sheet, ctx.theme, bone, i, ctx.theme.branchColors[0]);
    const isTop = i % 2 === 0;
    const pairIdx = Math.floor(i / 2);
    const attachX = headX - 95 - pairIdx * ribSpacing;
    const subItems = bone.collapsed ? [] : bone.children;

    // Cumulative vertical slot heights based on real topic + callout + boundary padding
    const slotHeights = subItems.map((s) => getSize(ctx, s, 2).h + estimateCalloutHeight(s));
    const extraBefore = subItems.map(() => 0);
    const extraAfter = subItems.map(() => 0);
    if (bone.boundaries?.length && subItems.length > 0) {
      for (const b of bone.boundaries) {
        const idxs = b.rangeTopicIds
          .map((id) => subItems.findIndex((s) => s.id === id))
          .filter((idx) => idx >= 0);
        if (idxs.length > 0) {
          const minIdx = Math.min(...idxs);
          const maxIdx = Math.max(...idxs);
          const labelPad = b.title ? 16 : 0;
          if (isTop) {
            // Top ribs grow upward: maxIdx is highest (boundary top/label extends above it)
            extraBefore[minIdx] += 14;
            extraAfter[maxIdx] += 22 + labelPad;
          } else {
            // Bottom ribs grow downward: minIdx is highest (boundary top/label extends above it)
            extraBefore[minIdx] += 22 + labelPad;
            extraAfter[maxIdx] += 14;
          }
        }
      }
    }
    const totalExtra = extraBefore.reduce((s, v, idx) => s + v + extraAfter[idx], 0);
    const totalSubH = slotHeights.reduce((sum, h, idx) => sum + h + (idx > 0 ? SUB_GAP : 0), 0) + totalExtra;
    const ribH = Math.max(185, totalSubH + 74);
    const tipX = attachX - Math.max(96, Math.round(ribH * 0.34));
    const tipY = isTop ? spineY - ribH : spineY + ribH;

    const sz = getSize(ctx, bone, 1);
    const nodeY = isTop ? tipY - sz.h : tipY;
    const boneNode = addNode(ctx, bone, rootNode.id, 1, tipX - sz.w / 2, nodeY, isTop ? 'top' : 'bottom', i, color, 'fishbone');

    // Angled rib
    ctx.edges.push({
      id: `e_${rootNode.id}_${boneNode.id}`,
      sourceId: rootNode.id,
      targetId: boneNode.id,
      color,
      depth: 1,
      structure: 'fishbone',
      lineStyle: 'straight',
      startX: attachX,
      startY: spineY,
      endX: tipX,
      endY: tipY,
      side: isTop ? 'top' : 'bottom',
      path: `M ${attachX} ${spineY} L ${tipX} ${tipY}`,
      isFilled: false,
    });

    // Sub-causes branching horizontally into the rib with zero vertical overlap
    if (subItems.length > 0) {
      let distFromSpine = 34;
      subItems.forEach((sub, j) => {
        distFromSpine += extraBefore[j];
        const sSz = getSize(ctx, sub, 2);
        const sCallout = estimateCalloutHeight(sub);
        const slotH = slotHeights[j];
        // Center of the subtopic box inside its reserved slot (leaving callout room above)
        const centerOffset = distFromSpine + (isTop ? sSz.h / 2 : sCallout + sSz.h / 2);
        const t = Math.max(0.08, Math.min(0.92, centerOffset / ribH));
        const rx = attachX + (tipX - attachX) * t;
        const ry = isTop ? spineY - centerOffset : spineY + centerOffset;
        const subNode = addNode(ctx, sub, boneNode.id, 2, rx - sSz.w - 28, ry - sSz.h / 2, 'left', i, color, 'fishbone');
        ctx.edges.push({
          id: `e_${boneNode.id}_${subNode.id}`,
          sourceId: boneNode.id,
          targetId: subNode.id,
          color,
          depth: 2,
          structure: 'fishbone',
          lineStyle: 'straight',
          startX: rx,
          startY: ry,
          endX: subNode.x + subNode.width,
          endY: subNode.cy,
          side: 'left',
          path: `M ${rx} ${ry} L ${subNode.x + subNode.width} ${subNode.cy}`,
          isFilled: false,
        });
        distFromSpine += slotH + extraAfter[j] + SUB_GAP;
      });
    }
  });
}

function layoutMatrix(ctx: LayoutContext) {
  const root = ctx.sheet.rootTopic;
  const rootSz = getSize(ctx, root, 0);
  const cols = root.children.length <= 4 ? 2 : 3;

  // Dynamic column width so wide topics and equations never overflow matrix cards
  let maxItemW = 250;
  root.children.forEach((cell) => {
    maxItemW = Math.max(maxItemW, getSize(ctx, cell, 1).w);
    if (!cell.collapsed) {
      cell.children.forEach((sub) => {
        maxItemW = Math.max(maxItemW, getSize(ctx, sub, 2).w + 16);
      });
    }
  });
  const colW = Math.max(310, Math.min(440, maxItemW + 52));
  const gap = 24;
  const totalW = cols * colW + (cols - 1) * gap;
  const rootNode = addNode(ctx, root, null, 0, -rootSz.w / 2, -rootSz.h / 2 - 40, 'center', -1, ctx.theme.branchColors[0], 'matrix');

  if (root.collapsed || root.children.length === 0) return;

  const startX = -totalW / 2;
  let rowTopY = rootNode.y + rootNode.height + 36;
  let rowMaxH = 0;

  root.children.forEach((cell, i) => {
    const col = i % cols;
    if (col === 0 && i > 0) {
      rowTopY += rowMaxH + gap;
      rowMaxH = 0;
    }
    const cx = startX + col * (colW + gap);
    const color = pickBranchColor(ctx.sheet, ctx.theme, cell, i, ctx.theme.branchColors[0]);
    const sz = getSize(ctx, cell, 1);
    const cellCallout = estimateCalloutHeight(cell);
    const cellNode = addNode(ctx, cell, rootNode.id, 1, cx + 14, rowTopY + 14 + cellCallout, 'bottom', i, color, 'matrix');

    let subY = cellNode.y + cellNode.height + 14;
    if (!cell.collapsed) {
      cell.children.forEach((sub) => {
        const sSz = getSize(ctx, sub, 2);
        const sCallout = estimateCalloutHeight(sub);
        const subNode = addNode(ctx, sub, cellNode.id, 2, cx + 26, subY + sCallout, 'bottom', i, color, 'matrix');
        addEdge(ctx, cellNode, subNode, cx + 16, subNode.cy, subNode.x, subNode.cy, color, 'horizontal', 'straight');
        subY += sCallout + sSz.h + 12;
      });
    }
    const cardH = Math.max(sz.h + cellCallout + 44, subY - rowTopY + 12);
    rowMaxH = Math.max(rowMaxH, cardH);

    // Subtle visual card container using boundary
    ctx.boundaries.push({
      id: `matrix_card_${cell.id}`,
      ownerId: cell.id,
      boundary: {
        id: `matrix_card_${cell.id}`,
        rangeTopicIds: [cell.id],
        shape: 'rounded',
        fill: ctx.theme.uiTone === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.75)',
        stroke: color,
        strokeStyle: 'solid',
      },
      rect: { x: cx, y: rowTopY, width: colW, height: cardH },
      path: buildBoundaryPath({ x: cx, y: rowTopY, width: colW, height: cardH }, 'rounded'),
    });
  });
}

function getSubtreeBounds(ctx: LayoutContext, topic: Topic): Rect | null {
  const n = ctx.nodes.get(topic.id);
  if (!n) return null;
  let minX = n.x;
  let minY = n.y;
  let maxX = n.x + n.width;
  let maxY = n.y + n.height;

  if (!topic.collapsed) {
    for (const c of topic.children) {
      const cb = getSubtreeBounds(ctx, c);
      if (cb) {
        minX = Math.min(minX, cb.x);
        minY = Math.min(minY, cb.y);
        maxX = Math.max(maxX, cb.x + cb.width);
        maxY = Math.max(maxY, cb.y + cb.height);
      }
    }
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function unionRects(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  let minX = rects[0].x;
  let minY = rects[0].y;
  let maxX = rects[0].x + rects[0].width;
  let maxY = rects[0].y + rects[0].height;
  for (let i = 1; i < rects.length; i++) {
    minX = Math.min(minX, rects[i].x);
    minY = Math.min(minY, rects[i].y);
    maxX = Math.max(maxX, rects[i].x + rects[i].width);
    maxY = Math.max(maxY, rects[i].y + rects[i].height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function collectBoundariesAndSummaries(ctx: LayoutContext, topic: Topic) {
  const ownerNode = ctx.nodes.get(topic.id);
  if (!ownerNode) return;

  if (!topic.collapsed) {
    topic.children.forEach((c) => collectBoundariesAndSummaries(ctx, c));

    // Boundaries defined on owner referencing subset of its children (or self)
    if (topic.boundaries?.length) {
      for (const b of topic.boundaries) {
        const rects: Rect[] = [];
        for (const tid of b.rangeTopicIds) {
          const child = topic.children.find((c) => c.id === tid) ?? (tid === topic.id ? topic : undefined);
          if (child) {
            const rb = getSubtreeBounds(ctx, child);
            if (rb) rects.push(rb);
          }
        }
        const union = unionRects(rects);
        if (union) {
          const pad = 16;
          const rect: Rect = {
            x: union.x - pad,
            y: union.y - pad - (b.title ? 14 : 0),
            width: union.width + pad * 2,
            height: union.height + pad * 2 + (b.title ? 14 : 0),
          };
          ctx.boundaries.push({
            id: b.id,
            ownerId: topic.id,
            boundary: b,
            rect,
            path: buildBoundaryPath(rect, b.shape),
          });
        }
      }
    }

    // Summaries defined on owner referencing subset of its children
    if (topic.summaries?.length) {
      for (const s of topic.summaries) {
        const rects: Rect[] = [];
        for (const tid of s.rangeTopicIds) {
          const child = topic.children.find((c) => c.id === tid);
          if (child) {
            const rb = getSubtreeBounds(ctx, child);
            if (rb) rects.push(rb);
          }
        }
        const union = unionRects(rects);
        if (union) {
          const side: 'left' | 'right' | 'bottom' =
            ownerNode.side === 'left' ? 'left' : ownerNode.structure === 'org-down' ? 'bottom' : 'right';
          const braceGap = 14;
          const braceThickness = 18;
          const braceRect: Rect =
            side === 'right'
              ? { x: union.x + union.width + braceGap, y: union.y - 4, width: braceThickness, height: union.height + 8 }
              : side === 'left'
              ? { x: union.x - braceGap - braceThickness, y: union.y - 4, width: braceThickness, height: union.height + 8 }
              : { x: union.x - 4, y: union.y + union.height + braceGap, width: union.width + 8, height: braceThickness };

          const bracePath = buildSummaryBracePath(braceRect, side, s.braceStyle);
          const sSz = getSize(ctx, s.summaryTopic, 1);
          const sx =
            side === 'right'
              ? braceRect.x + braceRect.width + 10
              : side === 'left'
              ? braceRect.x - 10 - sSz.w
              : braceRect.x + braceRect.width / 2 - sSz.w / 2;
          const sy =
            side === 'bottom'
              ? braceRect.y + braceRect.height + 10
              : braceRect.y + braceRect.height / 2 - sSz.h / 2;

          addNode(
            ctx,
            s.summaryTopic,
            topic.id,
            2,
            sx,
            sy,
            side === 'bottom' ? 'bottom' : side,
            ownerNode.branchIndex,
            ownerNode.branchColor,
            ownerNode.structure,
            false,
            true,
            topic.id,
          );

          ctx.summaries.push({
            id: s.id,
            ownerId: topic.id,
            summary: s,
            braceRect,
            bracePath,
            side,
            topicId: s.summaryTopic.id,
          });
        }
      }
    }
  }
}

function collectCallouts(ctx: LayoutContext) {
  for (const node of ctx.orderedNodes) {
    const co = node.topic.callout;
    if (!co) continue;
    const textLen = (co.text || 'Callout').length;
    const w = Math.max(92, Math.min(220, textLen * 7.2 + 24));
    const lines = Math.max(1, Math.ceil((textLen * 7.2) / Math.max(80, w - 20)));
    const h = lines * 18 + 16;
    const ox = co.offset?.x ?? 0;
    const oy = co.offset?.y ?? 0;
    const x = node.cx - w / 2 + ox;
    const y = node.y - h - 18 + oy;
    const tailX = Math.max(x + 16, Math.min(x + w - 16, node.cx));
    const tailPath = `M ${tailX - 7} ${y + h - 1} L ${node.cx} ${node.y - 2} L ${tailX + 7} ${y + h - 1} Z`;
    ctx.callouts.push({
      id: co.id,
      topicId: node.id,
      callout: co,
      x,
      y,
      width: w,
      height: h,
      tailPath,
    });
  }
}

export function computeSheetLayout(sheet: Sheet, theme: MapTheme): SheetLayout {
  const numberingMap = buildNumberingMap(sheet);
  const ctx: LayoutContext = {
    sheet,
    theme,
    nodes: new Map(),
    orderedNodes: [],
    edges: [],
    boundaries: [],
    summaries: [],
    callouts: [],
    spineLines: [],
    numberingMap,
    sizeCache: new Map(),
  };

  const root = sheet.rootTopic;
  const rootSz = getSize(ctx, root, 0);

  if (sheet.structure === 'org-down') {
    layoutOrgSubtree(ctx, root, null, 0, 0, 0, -1, theme.branchColors[0]);
  } else if (sheet.structure === 'timeline') {
    layoutTimeline(ctx);
  } else if (sheet.structure === 'fishbone') {
    layoutFishbone(ctx);
  } else if (sheet.structure === 'matrix') {
    layoutMatrix(ctx);
  } else if (sheet.structure === 'tree-right') {
    const rootNode = addNode(ctx, root, null, 0, 0, 0, 'right', -1, theme.branchColors[0], 'tree-right');
    if (!root.collapsed) {
      layoutTreeChildren(ctx, root, rootNode, 0, 0, theme.branchColors[0]);
    }
  } else if (sheet.structure === 'logic-right' || sheet.structure === 'logic-left') {
    const side: 'left' | 'right' = sheet.structure === 'logic-left' ? 'left' : 'right';
    const rootNode = addNode(ctx, root, null, 0, -rootSz.w / 2, -rootSz.h / 2, side, -1, theme.branchColors[0], sheet.structure);
    if (!root.collapsed && root.children.length > 0) {
      const heights = root.children.map((c) => measureHorizontalSubtreeHeight(ctx, c, 1));
      const totalH = heights.reduce((s, h, i) => s + h + (i > 0 ? V_GAP * 1.3 : 0), 0);
      let cursorY = rootNode.cy - totalH / 2;
      const anchorX = side === 'right' ? rootNode.x + rootNode.width + H_GAP_ROOT : rootNode.x - H_GAP_ROOT;
      root.children.forEach((child, i) => {
        const ch = heights[i];
        const color = pickBranchColor(sheet, theme, child, i, theme.branchColors[0]);
        layoutHorizontalSubtree(ctx, child, rootNode, 1, side, anchorX, cursorY + ch / 2, i, color, sheet.structure);
        cursorY += ch + V_GAP * 1.3;
      });
    }
  } else {
    // Balanced Mind Map
    const rootNode = addNode(ctx, root, null, 0, -rootSz.w / 2, -rootSz.h / 2, 'center', -1, theme.branchColors[0], 'mindmap');
    if (!root.collapsed && root.children.length > 0) {
      const rightChildren: Array<{ child: Topic; idx: number }> = [];
      const leftChildren: Array<{ child: Topic; idx: number }> = [];
      root.children.forEach((child, idx) => {
        if (child.side === 'left') leftChildren.push({ child, idx });
        else if (child.side === 'right') rightChildren.push({ child, idx });
        else if (idx < Math.ceil(root.children.length / 2)) rightChildren.push({ child, idx });
        else leftChildren.push({ child, idx });
      });

      const placeSide = (items: Array<{ child: Topic; idx: number }>, side: 'left' | 'right') => {
        if (items.length === 0) return;
        const heights = items.map(({ child }) => measureHorizontalSubtreeHeight(ctx, child, 1));
        const totalH = heights.reduce((s, h, i) => s + h + (i > 0 ? V_GAP * 1.45 : 0), 0);
        let cursorY = rootNode.cy - totalH / 2;
        const anchorX = side === 'right' ? rootNode.x + rootNode.width + H_GAP_ROOT : rootNode.x - H_GAP_ROOT;
        items.forEach(({ child, idx }, i) => {
          const ch = heights[i];
          const color = pickBranchColor(sheet, theme, child, idx, theme.branchColors[0]);
          layoutHorizontalSubtree(ctx, child, rootNode, 1, side, anchorX, cursorY + ch / 2, idx, color, 'mindmap');
          cursorY += ch + V_GAP * 1.45;
        });
      };

      placeSide(rightChildren, 'right');
      placeSide(leftChildren, 'left');
    }
  }

  // Compute main bounds before placing floating topics
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of ctx.orderedNodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }
  if (!Number.isFinite(minX)) {
    minX = -200; minY = -120; maxX = 200; maxY = 120;
  }

  // Place floating topics cleanly below main map unless manually positioned
  sheet.floatingTopics.forEach((flt, i) => {
    const fSz = getSize(ctx, flt, 1, true);
    const fx = flt.freeOffset ? flt.freeOffset.x : (minX + maxX) / 2 - fSz.w / 2 + i * 40;
    const fy = flt.freeOffset ? flt.freeOffset.y : maxY + 64 + i * (fSz.h + 24);
    const node: LayoutNode = {
      id: flt.id,
      topic: flt,
      parentId: null,
      depth: 1,
      isFloating: true,
      side: 'center',
      branchIndex: -1,
      branchColor: theme.floating.borderColor,
      structure: sheet.structure,
      x: fx,
      y: fy,
      width: fSz.w,
      height: fSz.h,
      cx: fx + fSz.w / 2,
      cy: fy + fSz.h / 2,
      numberingLabel: '',
    };
    ctx.nodes.set(flt.id, node);
    ctx.orderedNodes.push(node);

    // Floating topic children
    if (!flt.collapsed && flt.children.length > 0) {
      const hs = flt.children.map((c) => measureHorizontalSubtreeHeight(ctx, c, 2));
      const th = hs.reduce((s, h, j) => s + h + (j > 0 ? V_GAP : 0), 0);
      let cy = node.cy - th / 2;
      flt.children.forEach((c, j) => {
        layoutHorizontalSubtree(ctx, c, node, 2, 'right', node.x + node.width + H_GAP_SUB, cy + hs[j] / 2, -1, theme.floating.borderColor, 'logic-right');
        cy += hs[j] + V_GAP;
      });
    }
  });

  if (sheet.structure !== 'matrix') {
    collectBoundariesAndSummaries(ctx, root);
  }
  collectCallouts(ctx);

  // Final bounds including boundaries, summaries, callouts, floating topics
  for (const n of ctx.orderedNodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }
  for (const b of ctx.boundaries) {
    minX = Math.min(minX, b.rect.x);
    minY = Math.min(minY, b.rect.y);
    maxX = Math.max(maxX, b.rect.x + b.rect.width);
    maxY = Math.max(maxY, b.rect.y + b.rect.height);
  }
  for (const s of ctx.summaries) {
    minX = Math.min(minX, s.braceRect.x);
    minY = Math.min(minY, s.braceRect.y);
    maxX = Math.max(maxX, s.braceRect.x + s.braceRect.width);
    maxY = Math.max(maxY, s.braceRect.y + s.braceRect.height);
  }
  for (const c of ctx.callouts) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + c.width);
    maxY = Math.max(maxY, c.y + c.height);
  }

  return {
    nodes: ctx.nodes,
    orderedNodes: ctx.orderedNodes,
    edges: ctx.edges,
    boundaries: ctx.boundaries,
    summaries: ctx.summaries,
    callouts: ctx.callouts,
    spineLines: ctx.spineLines,
    bounds: { x: minX - 80, y: minY - 80, width: maxX - minX + 160, height: maxY - minY + 160 },
    numberingMap,
  };
}
