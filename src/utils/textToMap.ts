import type { Topic } from '../types/mindmap';
import { uid } from './ids';
import { addCalendarDays, todayIso } from './dates';

export function makeTopic(title: string, partial: Partial<Topic> = {}): Topic {
  return {
    id: partial.id ?? uid('t'),
    title,
    markers: partial.markers ?? [],
    labels: partial.labels ?? [],
    attachments: partial.attachments ?? [],
    audioNotes: partial.audioNotes ?? [],
    children: partial.children ?? [],
    ...partial,
  };
}

/**
 * Converts Markdown headings/bullets, indented outlines, or paragraphs into a Topic tree.
 */
export function parseTextToTopicTree(input: string, fallbackRootTitle = 'Imported Mind Map'): Topic {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.replace(/\t/g, '  '))
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return makeTopic(fallbackRootTitle);
  }

  const parsed: Array<{ level: number; text: string; done?: boolean; isTask?: boolean }> = [];
  let hasMarkdownHeadings = false;
  for (const line of lines) {
    if (/^#{1,6}\s+/.test(line.trim())) {
      hasMarkdownHeadings = true;
      break;
    }
  }

  let currentHeadingLevel = 0;

  for (const raw of lines) {
    const trimmed = raw.trim();
    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      const lvl = headingMatch[1].length;
      currentHeadingLevel = lvl;
      parsed.push({ level: lvl - 1, text: headingMatch[2].trim() });
      continue;
    }

    const leadingSpaces = raw.length - raw.trimStart().length;
    const indentLevel = Math.floor(leadingSpaces / 2);

    const taskMatch = /^[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(trimmed);
    if (taskMatch) {
      const base = hasMarkdownHeadings ? currentHeadingLevel : 1;
      parsed.push({
        level: base + indentLevel,
        text: taskMatch[2].trim(),
        isTask: true,
        done: taskMatch[1].toLowerCase() === 'x',
      });
      continue;
    }

    const bulletMatch = /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(trimmed);
    if (bulletMatch) {
      const base = hasMarkdownHeadings ? currentHeadingLevel : 1;
      parsed.push({ level: base + indentLevel, text: bulletMatch[1].trim() });
      continue;
    }

    // Plain line: use indentation if any, otherwise child of heading or sentence split
    const base = hasMarkdownHeadings ? currentHeadingLevel : indentLevel > 0 ? indentLevel : 1;
    parsed.push({ level: parsed.length === 0 ? 0 : base + (hasMarkdownHeadings ? indentLevel : 0), text: trimmed });
  }

  // If the first item isn't level 0, wrap with fallback root
  let root: Topic;
  let startIdx = 0;
  if (parsed[0].level === 0) {
    root = makeTopic(parsed[0].text || fallbackRootTitle);
    startIdx = 1;
  } else {
    root = makeTopic(fallbackRootTitle);
  }

  const stack: Array<{ level: number; topic: Topic }> = [{ level: 0, topic: root }];

  for (let i = startIdx; i < parsed.length; i++) {
    const item = parsed[i];
    const level = Math.max(1, item.level);
    const topic = makeTopic(item.text, {
      task: item.isTask
        ? {
            enabled: true,
            done: Boolean(item.done),
            progress: item.done ? 100 : 0,
          }
        : undefined,
    });

    while (stack.length > 1 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }
    stack[stack.length - 1].topic.children.push(topic);
    stack.push({ level, topic });
  }

  return root;
}

/**
 * Assigns sequential working dates to leaf topics (or existing task topics) to instantly build a Gantt plan.
 */
export function convertActionItemsToTasks(root: Topic, startDate?: string): Topic {
  const base = startDate ?? todayIso();
  let cursor = 0;

  const walk = (node: Topic, depth: number): Topic => {
    const nextChildren = node.children.map((c) => walk(c, depth + 1));
    const shouldTask =
      node.task?.enabled ||
      (depth >= 2 && nextChildren.length === 0) ||
      /^(build|ship|launch|design|test|review|write|create|deploy|finalize|research|plan|prep|audit)\b/i.test(
        node.title.trim(),
      );

    if (shouldTask && nextChildren.length === 0) {
      const start = node.task?.startDate ?? addCalendarDays(base, cursor * 2);
      const dur = node.task?.durationDays ?? 3;
      const end = node.task?.endDate ?? addCalendarDays(start, dur);
      cursor += 1;
      return {
        ...node,
        children: nextChildren,
        task: {
          enabled: true,
          done: node.task?.done ?? false,
          startDate: start,
          endDate: end,
          durationDays: dur,
          progress: node.task?.done ? 100 : node.task?.progress ?? 0,
          priority: node.task?.priority ?? 'medium',
          assignee: node.task?.assignee,
          milestone: node.task?.milestone,
          dependencies: node.task?.dependencies ?? [],
        },
      };
    }
    return { ...node, children: nextChildren };
  };

  return walk(root, 0);
}
