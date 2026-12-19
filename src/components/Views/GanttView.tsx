import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, Download, FileSpreadsheet } from 'lucide-react';
import type { SelectedEntity, Sheet, TopicTask } from '../../types/mindmap';
import { collectAllTopics } from '../../store/treeHelpers';
import {
  addCalendarDays,
  computeTaskRollups,
  diffCalendarDays,
  isWeekend,
  parseIsoDate,
  todayIso,
} from '../../utils/dates';
import { exportSheetToCsv, exportSheetToIcs, exportSheetToXlsxBlob } from '../../io/exportDocuments';
import { downloadBlob, downloadText, safeFilename } from '../../io/download';

type ZoomMode = 'day' | 'week' | 'month';

interface GanttViewProps {
  sheet: Sheet;
  selected: SelectedEntity;
  onSelect: (id: string) => void;
  onCheckpoint: () => void;
  onUpdateTask: (id: string, patch: Partial<TopicTask>, enable?: boolean, transient?: boolean) => void;
  onToast: (msg: string) => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  urgent: '#DC2626',
  high: '#E84335',
  medium: '#2F6FED',
  low: '#139A72',
};

const ROW_H = 36;

export const GanttView: React.FC<GanttViewProps> = ({ sheet, selected, onSelect, onCheckpoint, onUpdateTask, onToast }) => {
  const [zoom, setZoom] = useState<ZoomMode>('day');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'done'>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const syncingScrollRef = useRef<'left' | 'right' | null>(null);

  const rollups = useMemo(() => computeTaskRollups(sheet.rootTopic), [sheet.rootTopic]);
  const allRows = useMemo(() => collectAllTopics(sheet), [sheet]);

  const assignees = useMemo(() => {
    const s = new Set<string>();
    allRows.forEach((r) => {
      if (r.topic.task?.enabled && r.topic.task.assignee) s.add(r.topic.task.assignee);
    });
    return Array.from(s);
  }, [allRows]);

  const rows = useMemo(() => {
    return allRows.filter((r) => {
      const rollup = rollups.get(r.topic.id);
      const isRelevant = r.topic.task?.enabled || (rollup && rollup.taskCount > 0);
      if (!isRelevant) return false;
      if (statusFilter === 'active' && r.topic.task?.enabled && r.topic.task.done) return false;
      if (statusFilter === 'done' && r.topic.task?.enabled && !r.topic.task.done) return false;
      if (assigneeFilter !== 'all' && r.topic.task?.enabled && r.topic.task.assignee !== assigneeFilter) return false;
      return true;
    });
  }, [allRows, rollups, statusFilter, assigneeFilter]);

  const dayW = zoom === 'day' ? 36 : zoom === 'week' ? 20 : 10;
  const today = todayIso();

  const { rangeStart, totalDays } = useMemo(() => {
    let min = today;
    let max = addCalendarDays(today, 21);
    rows.forEach((r) => {
      const rl = rollups.get(r.topic.id);
      const s = r.topic.task?.startDate ?? rl?.startDate;
      const e = r.topic.task?.endDate ?? rl?.endDate;
      if (s && s < min) min = s;
      if (e && e > max) max = e;
    });
    const start = addCalendarDays(min, -5);
    const end = addCalendarDays(max, 12);
    return { rangeStart: start, totalDays: Math.max(28, diffCalendarDays(start, end)) };
  }, [rows, rollups, today]);

  const days = useMemo(() => {
    return Array.from({ length: totalDays }, (_, i) => addCalendarDays(rangeStart, i));
  }, [rangeStart, totalDays]);

  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'start' | 'end';
    startX: number;
    origStart: string;
    origEnd: string;
    checkpointed?: boolean;
  } | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const deltaDays = Math.round((e.clientX - d.startX) / dayW);
      if (deltaDays === 0) return;

      if (!d.checkpointed) {
        onCheckpoint();
        d.checkpointed = true;
      }

      if (d.mode === 'move') {
        const nextS = addCalendarDays(d.origStart, deltaDays);
        const nextE = addCalendarDays(d.origEnd, deltaDays);
        onUpdateTask(d.id, { startDate: nextS, endDate: nextE, durationDays: Math.max(1, diffCalendarDays(nextS, nextE)) }, undefined, true);
      } else if (d.mode === 'start') {
        const nextS = addCalendarDays(d.origStart, deltaDays);
        if (nextS <= d.origEnd) {
          onUpdateTask(d.id, { startDate: nextS, durationDays: Math.max(1, diffCalendarDays(nextS, d.origEnd)) }, undefined, true);
        }
      } else if (d.mode === 'end') {
        const nextE = addCalendarDays(d.origEnd, deltaDays);
        if (nextE >= d.origStart) {
          onUpdateTask(d.id, { endDate: nextE, durationDays: Math.max(1, diffCalendarDays(d.origStart, nextE)) }, undefined, true);
        }
      }
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dayW, onCheckpoint, onUpdateTask]);

  const rowIndexMap = useMemo(() => new Map(rows.map((r, i) => [r.topic.id, i])), [rows]);

  const barCoords = (id: string) => {
    const row = rows.find((r) => r.topic.id === id);
    if (!row) return null;
    const rl = rollups.get(id);
    const start = row.topic.task?.startDate ?? rl?.startDate;
    const end = row.topic.task?.endDate ?? rl?.endDate ?? start;
    if (!start || !end) return null;
    const left = diffCalendarDays(rangeStart, start) * dayW;
    const width = Math.max(dayW * 0.85, (diffCalendarDays(start, end) + 1) * dayW);
    return { left, width, start, end };
  };

  const todayX = diffCalendarDays(rangeStart, today) * dayW + dayW / 2;
  const gridWidth = totalDays * dayW;

  return (
    <div className="gantt-view">
      <div className="gantt-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>Gantt Timeline</strong>
          <div className="view-switcher">
            {(['day', 'week', 'month'] as ZoomMode[]).map((z) => (
              <button key={z} className={`view-tab ${zoom === z ? 'active' : ''}`} onClick={() => setZoom(z)}>
                {z[0].toUpperCase() + z.slice(1)}
              </button>
            ))}
          </div>
          <select className="insp-select" style={{ width: 112 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'done')}>
            <option value="all">All Tasks</option>
            <option value="active">Active</option>
            <option value="done">Completed</option>
          </select>
          {assignees.length > 0 && (
            <select className="insp-select" style={{ width: 120 }} value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)}>
              <option value="all">All Assignees</option>
              {assignees.map((a) => (
                <option key={a} value={a}>@{a}</option>
              ))}
            </select>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className="btn"
            style={{ height: 28, fontSize: 11.5 }}
            onClick={() => {
              downloadText(exportSheetToCsv(sheet), `${safeFilename(sheet.title)}-tasks.csv`, 'text/csv;charset=utf-8');
              onToast('Tasks CSV exported!');
            }}
          >
            <Download size={12} /> CSV
          </button>
          <button
            className="btn"
            style={{ height: 28, fontSize: 11.5 }}
            onClick={async () => {
              const blob = await exportSheetToXlsxBlob(sheet);
              downloadBlob(blob, `${safeFilename(sheet.title)}-tasks.xlsx`);
              onToast('Excel .xlsx exported!');
            }}
          >
            <FileSpreadsheet size={12} /> Excel
          </button>
          <button
            className="btn"
            style={{ height: 28, fontSize: 11.5 }}
            onClick={() => {
              downloadText(exportSheetToIcs(sheet), `${safeFilename(sheet.title)}.ics`, 'text/calendar;charset=utf-8');
              onToast('Calendar .ics exported!');
            }}
          >
            <Calendar size={12} /> .ICS
          </button>
        </div>
      </div>

      <div className="gantt-body">
        <div
          ref={leftRef}
          className="gantt-left"
          onScroll={() => {
            if (syncingScrollRef.current === 'right') return;
            syncingScrollRef.current = 'left';
            if (rightRef.current && leftRef.current) {
              rightRef.current.scrollTop = leftRef.current.scrollTop;
            }
            requestAnimationFrame(() => { syncingScrollRef.current = null; });
          }}
        >
          <div className="gantt-header-cell">Task Hierarchy ({rows.length})</div>
          {rows.length === 0 ? (
            <div style={{ padding: 18, color: 'var(--chrome-muted)', fontSize: 12 }}>
              Enable Task Tracking on topics in the right Inspector to plot them on the Gantt timeline.
            </div>
          ) : (
            rows.map((r) => {
              const isSel = selected?.kind === 'topic' && selected.id === r.topic.id;
              const rl = rollups.get(r.topic.id);
              return (
                <div
                  key={r.topic.id}
                  className={`gantt-task-row ${isSel ? 'selected' : ''}`}
                  style={{ paddingLeft: r.depth * 14 + 10 }}
                  onClick={() => onSelect(r.topic.id)}
                >
                  {r.topic.task?.enabled && (
                    <button
                      className={`topic-task-btn ${r.topic.task.done ? 'done' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateTask(r.topic.id, { done: !r.topic.task?.done });
                      }}
                    >
                      {r.topic.task.done && <Check size={10} strokeWidth={3} />}
                    </button>
                  )}
                  <span
                    className="gantt-task-title"
                    style={{ fontWeight: rl?.isRollup ? 600 : 400, textDecoration: r.topic.task?.done ? 'line-through' : undefined }}
                  >
                    {r.topic.title}
                  </span>
                  {r.topic.task?.assignee && <span className="gantt-assignee">@{r.topic.task.assignee}</span>}
                </div>
              );
            })
          )}
        </div>

        <div
          ref={rightRef}
          className="gantt-right"
          onScroll={() => {
            if (syncingScrollRef.current === 'left') return;
            syncingScrollRef.current = 'right';
            if (leftRef.current && rightRef.current) {
              leftRef.current.scrollTop = rightRef.current.scrollTop;
            }
            requestAnimationFrame(() => { syncingScrollRef.current = null; });
          }}
        >
          <div style={{ width: gridWidth, position: 'relative', minHeight: '100%' }}>
            {/* Header Days */}
            <div className="gantt-timeline-header">
              {days.map((iso) => {
                const dt = parseIsoDate(iso);
                const wknd = isWeekend(iso);
                const isToday = iso === today;
                const dNum = dt.getUTCDate();
                const mon = dt.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
                return (
                  <div key={iso} className={`gantt-day-cell ${wknd ? 'weekend' : ''} ${isToday ? 'today' : ''}`} style={{ width: dayW }}>
                    {zoom === 'day' && (
                      <>
                        <span style={{ fontSize: 9, opacity: 0.7 }}>{dNum === 1 ? mon : dt.toLocaleDateString('en-US', { weekday: 'narrow', timeZone: 'UTC' })}</span>
                        <span>{dNum}</span>
                      </>
                    )}
                    {zoom === 'week' && (dNum === 1 || dt.getUTCDay() === 1) && <span>{dNum === 1 ? mon : dNum}</span>}
                    {zoom === 'month' && dNum === 1 && <span>{mon}</span>}
                  </div>
                );
              })}
            </div>

            {/* Grid Body */}
            <div style={{ position: 'relative', height: Math.max(320, rows.length * ROW_H) }}>
              {/* Weekend columns */}
              {days.map((iso, i) =>
                isWeekend(iso) ? (
                  <div
                    key={`wk_${iso}`}
                    style={{
                      position: 'absolute',
                      left: i * dayW,
                      top: 0,
                      bottom: 0,
                      width: dayW,
                      background: 'rgba(148, 163, 184, 0.08)',
                      pointerEvents: 'none',
                    }}
                  />
                ) : null,
              )}

              {/* Today vertical line */}
              <div
                style={{
                  position: 'absolute',
                  left: todayX,
                  top: 0,
                  bottom: 0,
                  width: 2,
                  background: '#E84335',
                  opacity: 0.7,
                  zIndex: 4,
                  pointerEvents: 'none',
                }}
              />

              {/* Dependency arrows SVG */}
              <svg style={{ position: 'absolute', inset: 0, width: gridWidth, height: rows.length * ROW_H, pointerEvents: 'none', zIndex: 2 }}>
                <defs>
                  <marker id="gantt-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 0 L 8 4 L 0 8 Z" fill="#64748B" />
                  </marker>
                </defs>
                {rows.map((r, rIdx) => {
                  const deps = r.topic.task?.dependencies ?? [];
                  const targetPos = barCoords(r.topic.id);
                  if (!targetPos) return null;
                  return deps.map((depId) => {
                    const srcIdx = rowIndexMap.get(depId);
                    const srcPos = barCoords(depId);
                    if (srcIdx === undefined || !srcPos) return null;
                    const sx = srcPos.left + srcPos.width;
                    const sy = srcIdx * ROW_H + ROW_H / 2;
                    const ex = targetPos.left;
                    const ey = rIdx * ROW_H + ROW_H / 2;
                    const mx = sx + Math.max(12, (ex - sx) * 0.5);
                    return (
                      <path
                        key={`${depId}_${r.topic.id}`}
                        d={`M ${sx} ${sy} L ${mx} ${sy} L ${mx} ${ey} L ${ex} ${ey}`}
                        fill="none"
                        stroke="#64748B"
                        strokeWidth="1.4"
                        opacity="0.7"
                        markerEnd="url(#gantt-arrow)"
                      />
                    );
                  });
                })}
              </svg>

              {/* Row bars */}
              {rows.map((r, i) => {
                const rl = rollups.get(r.topic.id);
                const coords = barCoords(r.topic.id);
                const color = r.topic.task?.done
                  ? '#139A72'
                  : PRIORITY_COLORS[r.topic.task?.priority ?? 'medium'] ?? '#2F6FED';

                return (
                  <div
                    key={`row_${r.topic.id}`}
                    style={{
                      position: 'absolute',
                      top: i * ROW_H,
                      left: 0,
                      right: 0,
                      height: ROW_H,
                      borderBottom: '1px solid var(--chrome-border)',
                    }}
                  >
                    {coords && rl?.isRollup && !r.topic.task?.milestone && (
                      <div
                        className="gantt-rollup-bar"
                        style={{ left: coords.left, width: coords.width, background: 'var(--chrome-text)' }}
                        title={`${r.topic.title} (${rl.progress}% rollup)`}
                      />
                    )}

                    {coords && r.topic.task?.enabled && r.topic.task.milestone && (
                      <div
                        className="gantt-milestone"
                        style={{ left: coords.left + dayW / 2 - 8, background: color }}
                        title={`${r.topic.title} · Milestone (${coords.start})`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelect(r.topic.id);
                          dragRef.current = { id: r.topic.id, mode: 'move', startX: e.clientX, origStart: coords.start, origEnd: coords.end };
                        }}
                      />
                    )}

                    {coords && r.topic.task?.enabled && !r.topic.task.milestone && (
                      <div
                        className="gantt-bar"
                        style={{ left: coords.left, width: coords.width, background: color, zIndex: 5 }}
                        title={`${r.topic.title}: ${coords.start} → ${coords.end} (${r.topic.task.progress}%)`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelect(r.topic.id);
                          dragRef.current = { id: r.topic.id, mode: 'move', startX: e.clientX, origStart: coords.start, origEnd: coords.end };
                        }}
                      >
                        <div className="gantt-bar-progress" style={{ width: `${r.topic.task.progress}%` }} />
                        <div
                          className="gantt-bar-handle left"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            dragRef.current = { id: r.topic.id, mode: 'start', startX: e.clientX, origStart: coords.start, origEnd: coords.end };
                          }}
                        />
                        <span style={{ position: 'relative', zIndex: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.topic.title} · {r.topic.task.progress}%
                        </span>
                        <div
                          className="gantt-bar-handle right"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            dragRef.current = { id: r.topic.id, mode: 'end', startX: e.clientX, origStart: coords.start, origEnd: coords.end };
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
