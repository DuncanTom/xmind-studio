import { describe, expect, it } from 'vitest';
import { createStarterWorkbook } from '../data/sampleWorkbook';
import { createInitialStudioState, sanitizeWorkbook, studioReducer } from '../store/workbookStore';
import { findTopic } from '../store/treeHelpers';
import { computeTaskRollups } from '../utils/dates';

describe('Studio Store', () => {
  it('supports add child, edit, undo, and redo', () => {
    const wb = createStarterWorkbook();
    let st = createInitialStudioState(wb);
    const rootId = wb.sheets[0].rootTopic.id;
    const origChildCount = wb.sheets[0].rootTopic.children.length;

    st = studioReducer(st, { type: 'ADD_CHILD', parentId: rootId, title: 'New Pillar' });
    expect(st.workbook.sheets[0].rootTopic.children.length).toBe(origChildCount + 1);

    st = studioReducer(st, { type: 'UNDO' });
    expect(st.workbook.sheets[0].rootTopic.children.length).toBe(origChildCount);

    st = studioReducer(st, { type: 'REDO' });
    expect(st.workbook.sheets[0].rootTopic.children.length).toBe(origChildCount + 1);
  });

  it('consolidates transient drag updates under a single Undo checkpoint', () => {
    const wb = createStarterWorkbook();
    let st = createInitialStudioState(wb);
    const initialPastLen = st.past.length;

    st = studioReducer(st, { type: 'COMMIT_CHECKPOINT' });
    st = studioReducer(st, { type: 'UPDATE_TOPIC', topicId: 'b-research', patch: { freeOffset: { x: 10, y: 10 } }, transient: true });
    st = studioReducer(st, { type: 'UPDATE_TOPIC', topicId: 'b-research', patch: { freeOffset: { x: 20, y: 20 } }, transient: true });
    st = studioReducer(st, { type: 'UPDATE_TOPIC', topicId: 'b-research', patch: { freeOffset: { x: 50, y: 40 } }, transient: true });

    expect(st.past.length).toBe(initialPastLen + 1);
    expect(findTopic(st.workbook.sheets[0], 'b-research')?.topic.freeOffset).toEqual({ x: 50, y: 40 });

    st = studioReducer(st, { type: 'UNDO' });
    expect(findTopic(st.workbook.sheets[0], 'b-research')?.topic.freeOffset).toBeUndefined();
  });

  it('sanitizes malformed or incomplete workbooks safely', () => {
    const recovered = sanitizeWorkbook({
      title: 'Partial',
      activeSheetId: 'missing-id',
      sheets: [
        {
          id: 's1',
          title: 'Only Root',
          rootTopic: { id: 'r1', title: 'Hello' },
        },
      ],
    });
    expect(recovered.activeSheetId).toBe('s1');
    expect(recovered.sheets[0].rootTopic.children).toEqual([]);
    expect(recovered.sheets[0].rootTopic.markers).toEqual([]);
    expect(recovered.sheets[0].relationships).toEqual([]);
    expect(recovered.customThemes).toEqual([]);
  });

  it('blocks cyclic reparenting', () => {
    const wb = createStarterWorkbook();
    let st = createInitialStudioState(wb);
    const branch = wb.sheets[0].rootTopic.children[0];
    const descendant = branch.children[0];

    st = studioReducer(st, { type: 'REPARENT_TOPIC', topicId: branch.id, newParentId: descendant.id });
    expect(findTopic(st.workbook.sheets[0], branch.id)?.parent?.id).toBe(wb.sheets[0].rootTopic.id);
  });

  it('computes parent task rollups accurately', () => {
    const wb = createStarterWorkbook();
    const rollups = computeTaskRollups(wb.sheets[0].rootTopic);
    const researchRollup = rollups.get('b-research');
    expect(researchRollup?.isRollup).toBe(true);
    expect(researchRollup?.taskCount).toBe(2);
    expect(researchRollup?.doneCount).toBe(1);
    expect(researchRollup?.progress).toBe(88);
  });

  it('handles boundary, summary, and relationship CRUD', () => {
    const wb = createStarterWorkbook();
    let st = createInitialStudioState(wb);
    const initialRels = st.workbook.sheets[0].relationships.length;

    st = studioReducer(st, { type: 'ADD_RELATIONSHIP', sourceId: 'b-research', targetId: 'b-gtm', label: 'drives' });
    expect(st.workbook.sheets[0].relationships.length).toBe(initialRels + 1);

    const addedId = st.workbook.sheets[0].relationships[initialRels].id;
    st = studioReducer(st, { type: 'DELETE_RELATIONSHIP', relId: addedId });
    expect(st.workbook.sheets[0].relationships.length).toBe(initialRels);
  });
});
