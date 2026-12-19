import type { Sheet, Topic } from '../types/mindmap';

export interface FoundTopic {
  topic: Topic;
  parent: Topic | null;
  index: number;
  isFloating?: boolean;
  isSummaryTopic?: boolean;
  summaryOwner?: Topic;
  summaryId?: string;
}

export function countTopicsInTopic(topic: Topic): number {
  let count = 1;
  for (const c of topic.children) {
    count += countTopicsInTopic(c);
  }
  if (topic.summaries) {
    for (const s of topic.summaries) {
      count += countTopicsInTopic(s.summaryTopic);
    }
  }
  return count;
}

export function countTopicsInSheet(sheet: Sheet): number {
  let count = countTopicsInTopic(sheet.rootTopic);
  for (const f of sheet.floatingTopics) {
    count += countTopicsInTopic(f);
  }
  return count;
}

export function findTopic(sheet: Sheet, id: string): FoundTopic | null {
  const search = (node: Topic, parent: Topic | null, index: number, isFloating = false): FoundTopic | null => {
    if (node.id === id) return { topic: node, parent, index, isFloating };
    if (node.summaries) {
      for (const s of node.summaries) {
        if (s.summaryTopic.id === id) {
          return {
            topic: s.summaryTopic,
            parent: node,
            index: -1,
            isSummaryTopic: true,
            summaryOwner: node,
            summaryId: s.id,
          };
        }
      }
    }
    for (let i = 0; i < node.children.length; i++) {
      const hit = search(node.children[i], node, i, isFloating);
      if (hit) return hit;
    }
    return null;
  };

  const inRoot = search(sheet.rootTopic, null, 0, false);
  if (inRoot) return inRoot;
  for (let i = 0; i < sheet.floatingTopics.length; i++) {
    const inFloat = search(sheet.floatingTopics[i], null, i, true);
    if (inFloat) return inFloat;
  }
  return null;
}

export function containsTopicId(root: Topic, targetId: string): boolean {
  if (root.id === targetId) return true;
  return root.children.some((c) => containsTopicId(c, targetId));
}

export function collectAllTopics(sheet: Sheet): Array<{ topic: Topic; depth: number; path: string; parentId: string | null }> {
  const out: Array<{ topic: Topic; depth: number; path: string; parentId: string | null }> = [];
  const walk = (node: Topic, depth: number, pathParts: string[], parentId: string | null) => {
    const nextPath = [...pathParts, node.title];
    out.push({ topic: node, depth, path: nextPath.join(' / '), parentId });
    for (const c of node.children) {
      walk(c, depth + 1, nextPath, node.id);
    }
  };
  walk(sheet.rootTopic, 0, [], null);
  return out;
}

export function collectSheetFacets(sheet: Sheet): {
  markers: string[];
  labels: string[];
  assignees: string[];
} {
  const markers = new Set<string>();
  const labels = new Set<string>();
  const assignees = new Set<string>();

  const walk = (node: Topic) => {
    node.markers.forEach((m) => markers.add(m));
    node.labels.forEach((l) => labels.add(l));
    if (node.task?.enabled && node.task.assignee?.trim()) {
      assignees.add(node.task.assignee.trim());
    }
    node.children.forEach(walk);
    node.summaries?.forEach((s) => walk(s.summaryTopic));
  };
  walk(sheet.rootTopic);
  sheet.floatingTopics.forEach(walk);
  return {
    markers: Array.from(markers),
    labels: Array.from(labels),
    assignees: Array.from(assignees),
  };
}
