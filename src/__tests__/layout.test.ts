import { describe, expect, it } from 'vitest';
import { createStarterWorkbook } from '../data/sampleWorkbook';
import { PRESET_THEMES } from '../themes/presets';
import { computeSheetLayout } from '../layout/engine';
import type { Rect, StructureType } from '../types/mindmap';

const ALL_STRUCTURES: StructureType[] = [
  'mindmap',
  'logic-right',
  'logic-left',
  'org-down',
  'tree-right',
  'timeline',
  'fishbone',
  'matrix',
];

function rectsOverlap(a: Rect, b: Rect, tolerance = 1): boolean {
  return (
    a.x < b.x + b.width - tolerance &&
    a.x + a.width > b.x + tolerance &&
    a.y < b.y + b.height - tolerance &&
    a.y + a.height > b.y + tolerance
  );
}

describe('Layout Engine', () => {
  it('produces finite coordinates and edges for all 8 structures', () => {
    const wb = createStarterWorkbook();
    const theme = PRESET_THEMES[0];

    for (const structure of ALL_STRUCTURES) {
      const sheet = { ...wb.sheets[0], structure };
      const layout = computeSheetLayout(sheet, theme);
      expect(layout.orderedNodes.length).toBeGreaterThan(5);
      for (const n of layout.orderedNodes) {
        expect(Number.isFinite(n.x)).toBe(true);
        expect(Number.isFinite(n.y)).toBe(true);
        expect(n.width).toBeGreaterThan(0);
        expect(n.height).toBeGreaterThan(0);
      }
      expect(Number.isFinite(layout.bounds.width)).toBe(true);
      expect(layout.bounds.width).toBeGreaterThan(100);
    }
  });

  it('produces zero node-node and callout-node overlaps in core structures', () => {
    const wb = createStarterWorkbook();
    const theme = PRESET_THEMES[0];
    const checked: StructureType[] = ['mindmap', 'org-down', 'timeline', 'fishbone', 'matrix'];

    for (const structure of checked) {
      const sheet = { ...wb.sheets[0], structure };
      const layout = computeSheetLayout(sheet, theme);
      const nodes = layout.orderedNodes;

      // Node vs Node overlap check
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const overlap = rectsOverlap(nodes[i], nodes[j]);
          expect(
            overlap,
            `[${structure}] Overlap between "${nodes[i].topic.title}" and "${nodes[j].topic.title}"`,
          ).toBe(false);
        }
      }

      // Callout vs any other node overlap check
      for (const co of layout.callouts) {
        for (const n of nodes) {
          if (n.id === co.topicId) continue;
          const overlap = rectsOverlap(co, n);
          expect(
            overlap,
            `[${structure}] Callout "${co.callout.text}" overlaps "${n.topic.title}"`,
          ).toBe(false);
        }
      }
    }
  });

  it('applies per-branch structureOverride and freeOffset accurately', () => {
    const wb = createStarterWorkbook();
    const sheet = structuredClone(wb.sheets[0]);
    const targetBranch = sheet.rootTopic.children[0];
    targetBranch.structureOverride = 'org-down';
    const baseLayout = computeSheetLayout(sheet, PRESET_THEMES[0]);
    const baseNode = baseLayout.nodes.get(targetBranch.id)!;
    expect(baseNode.structure).toBe('org-down');

    // Enable free positioning and shift node
    sheet.freePositioning = true;
    targetBranch.freeOffset = { x: 42, y: -25 };
    const shiftedLayout = computeSheetLayout(sheet, PRESET_THEMES[0]);
    const shiftedNode = shiftedLayout.nodes.get(targetBranch.id)!;
    expect(Math.round(shiftedNode.x - baseNode.x)).toBe(42);
    expect(Math.round(shiftedNode.y - baseNode.y)).toBe(-25);
  });

  it('computes boundaries, summaries, callouts, and hierarchical numbering', () => {
    const wb = createStarterWorkbook();
    const sheet = { ...wb.sheets[0], numbering: 'decimal' as const };
    const layout = computeSheetLayout(sheet, PRESET_THEMES[0]);
    expect(layout.boundaries.length).toBeGreaterThan(0);
    expect(layout.summaries.length).toBeGreaterThan(0);
    expect(layout.callouts.length).toBeGreaterThan(0);
    expect(layout.numberingMap.get(sheet.rootTopic.children[0].id)).toBe('1');
    expect(layout.numberingMap.get(sheet.rootTopic.children[0].children[0].id)).toBe('1.1');
  });
});
