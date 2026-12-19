import type { TaskRollup, Topic } from '../types/mindmap';

const MS_PER_DAY = 86_400_000;

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayIso(): string {
  const now = new Date();
  return formatIsoDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0)));
}

export function isWeekend(iso: string): boolean {
  const day = parseIsoDate(iso).getUTCDay();
  return day === 0 || day === 6;
}

export function addCalendarDays(iso: string, days: number): string {
  const dt = parseIsoDate(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDate(dt);
}

export function diffCalendarDays(startIso: string, endIso: string): number {
  const a = parseIsoDate(startIso).getTime();
  const b = parseIsoDate(endIso).getTime();
  return Math.round((b - a) / MS_PER_DAY);
}

export function addWorkingDays(iso: string, days: number): string {
  if (days === 0) return iso;
  const step = days > 0 ? 1 : -1;
  let remaining = Math.abs(days);
  let cursor = iso;
  while (remaining > 0) {
    cursor = addCalendarDays(cursor, step);
    if (!isWeekend(cursor)) {
      remaining -= 1;
    }
  }
  return cursor;
}

export function diffWorkingDays(startIso: string, endIso: string): number {
  if (startIso === endIso) return 0;
  const forward = startIso < endIso;
  let cursor = forward ? startIso : endIso;
  const target = forward ? endIso : startIso;
  let count = 0;
  while (cursor < target) {
    cursor = addCalendarDays(cursor, 1);
    if (!isWeekend(cursor)) count += 1;
  }
  return forward ? count : -count;
}

export function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const dt = parseIsoDate(iso);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function computeTaskRollups(root: Topic): Map<string, TaskRollup> {
  const result = new Map<string, TaskRollup>();

  const walk = (topic: Topic): TaskRollup => {
    const childRollups = topic.children.map(walk);
    const activeChildren = childRollups.filter((r) => r.taskCount > 0 || r.startDate || r.endDate);

    const ownTask = topic.task?.enabled ? topic.task : undefined;
    if (activeChildren.length > 0) {
      let minStart = ownTask?.startDate;
      let maxEnd = ownTask?.endDate;
      let totalWeight = 0;
      let weightedProgress = 0;
      let taskCount = ownTask ? 1 : 0;
      let doneCount = ownTask?.done ? 1 : 0;

      for (const cr of activeChildren) {
        if (cr.startDate && (!minStart || cr.startDate < minStart)) minStart = cr.startDate;
        if (cr.endDate && (!maxEnd || cr.endDate > maxEnd)) maxEnd = cr.endDate;
        const w = Math.max(1, cr.taskCount);
        totalWeight += w;
        weightedProgress += cr.progress * w;
        taskCount += cr.taskCount;
        doneCount += cr.doneCount;
      }

      const rollup: TaskRollup = {
        startDate: minStart,
        endDate: maxEnd,
        progress: totalWeight > 0 ? Math.round(weightedProgress / totalWeight) : ownTask?.progress ?? 0,
        taskCount,
        doneCount,
        isRollup: true,
      };
      result.set(topic.id, rollup);
      return rollup;
    }

    const ownRollup: TaskRollup = {
      startDate: ownTask?.startDate,
      endDate: ownTask?.endDate ?? ownTask?.startDate,
      progress: ownTask ? (ownTask.done ? 100 : ownTask.progress) : 0,
      taskCount: ownTask ? 1 : 0,
      doneCount: ownTask?.done ? 1 : 0,
      isRollup: false,
    };
    result.set(topic.id, ownRollup);
    return ownRollup;
  };

  walk(root);
  return result;
}
