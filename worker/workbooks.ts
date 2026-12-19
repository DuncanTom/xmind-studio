import { getAuthenticatedUser } from './auth.ts';
import { randomId } from './crypto.ts';
import { BodyTooLargeError, errorResponse, InvalidJsonError, jsonResponse, readJsonBody } from './http.ts';
import type { CloudSnapshotSummary, CloudWorkbookSummary, Env } from './types.ts';

const MAX_SNAPSHOTS_PER_WORKBOOK = 30;

interface TopicLike {
  children?: unknown[];
  summaries?: Array<{ summaryTopic?: TopicLike }>;
}

interface WorkbookLike {
  id?: string;
  title?: string;
  sheets?: Array<{
    rootTopic?: TopicLike;
    floatingTopics?: TopicLike[];
  }>;
}

function countTopicsInTree(topic: TopicLike | undefined): number {
  if (!topic || typeof topic !== 'object') return 0;
  let total = 1;
  if (Array.isArray(topic.children)) {
    for (const child of topic.children) {
      total += countTopicsInTree(child as TopicLike);
    }
  }
  if (Array.isArray(topic.summaries)) {
    for (const s of topic.summaries) {
      if (s?.summaryTopic) total += countTopicsInTree(s.summaryTopic);
    }
  }
  return total;
}

function countWorkbookStats(workbook: WorkbookLike): { title: string; sheetCount: number; topicCount: number } {
  const title = typeof workbook.title === 'string' && workbook.title.trim() ? workbook.title.trim().slice(0, 160) : 'Untitled Workbook';
  const sheets = Array.isArray(workbook.sheets) ? workbook.sheets : [];
  let topicCount = 0;
  for (const sheet of sheets) {
    topicCount += countTopicsInTree(sheet?.rootTopic);
    if (Array.isArray(sheet?.floatingTopics)) {
      for (const flt of sheet.floatingTopics) {
        topicCount += countTopicsInTree(flt);
      }
    }
  }
  return { title, sheetCount: Math.max(1, sheets.length), topicCount: Math.max(1, topicCount) };
}

export async function handleListWorkbooks(request: Request, env: Env): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse('Authentication required.', 401, 'UNAUTHORIZED');

  const rows = await env.DB.prepare(
    `SELECT id, title, sheet_count, topic_count, revision, created_at, updated_at
     FROM workbooks
     WHERE user_id = ?
     ORDER BY updated_at DESC`,
  )
    .bind(user.id)
    .all<{
      id: string;
      title: string;
      sheet_count: number;
      topic_count: number;
      revision: number;
      created_at: string;
      updated_at: string;
    }>();

  const workbooks: CloudWorkbookSummary[] = (rows.results ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    sheetCount: r.sheet_count,
    topicCount: r.topic_count,
    revision: r.revision,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  return jsonResponse({ workbooks });
}

export async function handleGetWorkbook(request: Request, env: Env, workbookId: string): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse('Authentication required.', 401, 'UNAUTHORIZED');

  const row = await env.DB.prepare(
    `SELECT id, title, sheet_count, topic_count, data, revision, created_at, updated_at
     FROM workbooks
     WHERE id = ? AND user_id = ?
     LIMIT 1`,
  )
    .bind(workbookId, user.id)
    .first<{
      id: string;
      title: string;
      sheet_count: number;
      topic_count: number;
      data: string;
      revision: number;
      created_at: string;
      updated_at: string;
    }>();

  if (!row) return errorResponse('Workbook not found.', 404, 'NOT_FOUND');

  return jsonResponse({
    id: row.id,
    title: row.title,
    sheetCount: row.sheet_count,
    topicCount: row.topic_count,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    workbook: JSON.parse(row.data),
  });
}

export async function handlePutWorkbook(request: Request, env: Env, workbookId: string): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse('Authentication required.', 401, 'UNAUTHORIZED');

  let body: { workbook?: WorkbookLike; expectedRevision?: number; force?: boolean };
  try {
    body = await readJsonBody(request);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return errorResponse(err.message, 413, 'PAYLOAD_TOO_LARGE');
    if (err instanceof InvalidJsonError) return errorResponse(err.message, 400, 'INVALID_JSON');
    return errorResponse('Invalid request body.', 400);
  }

  if (!body.workbook || typeof body.workbook !== 'object' || !Array.isArray(body.workbook.sheets)) {
    return errorResponse('Invalid workbook payload.', 400, 'INVALID_WORKBOOK');
  }

  const normalizedWorkbook: WorkbookLike = { ...body.workbook, id: workbookId };
  const stats = countWorkbookStats(normalizedWorkbook);
  const serialized = JSON.stringify(normalizedWorkbook);
  const now = new Date().toISOString();

  // Check if workbook ID exists at all (prevent overwriting another user's workbook)
  const existing = await env.DB.prepare(
    'SELECT id, user_id, revision, data, created_at FROM workbooks WHERE id = ? LIMIT 1',
  )
    .bind(workbookId)
    .first<{ id: string; user_id: string; revision: number; data: string; created_at: string }>();

  if (existing && existing.user_id !== user.id) {
    return errorResponse('Workbook not found.', 404, 'NOT_FOUND');
  }

  if (!existing) {
    await env.DB.prepare(
      `INSERT INTO workbooks (id, user_id, title, sheet_count, topic_count, data, revision, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    )
      .bind(workbookId, user.id, stats.title, stats.sheetCount, stats.topicCount, serialized, now, now)
      .run();

    return jsonResponse(
      {
        id: workbookId,
        title: stats.title,
        sheetCount: stats.sheetCount,
        topicCount: stats.topicCount,
        revision: 1,
        createdAt: now,
        updatedAt: now,
      },
      201,
    );
  }

  const expectedRevision = typeof body.expectedRevision === 'number' ? body.expectedRevision : undefined;
  if (!body.force && expectedRevision !== undefined && existing.revision !== expectedRevision) {
    return errorResponse('Revision conflict', 409, 'CONFLICT', {
      revision: existing.revision,
      workbook: JSON.parse(existing.data),
    });
  }

  const nextRevision = existing.revision + 1;
  await env.DB.prepare(
    `UPDATE workbooks
     SET title = ?, sheet_count = ?, topic_count = ?, data = ?, revision = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  )
    .bind(stats.title, stats.sheetCount, stats.topicCount, serialized, nextRevision, now, workbookId, user.id)
    .run();

  return jsonResponse({
    id: workbookId,
    title: stats.title,
    sheetCount: stats.sheetCount,
    topicCount: stats.topicCount,
    revision: nextRevision,
    createdAt: existing.created_at,
    updatedAt: now,
  });
}

export async function handleDeleteWorkbook(request: Request, env: Env, workbookId: string): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse('Authentication required.', 401, 'UNAUTHORIZED');

  const res = await env.DB.prepare('DELETE FROM workbooks WHERE id = ? AND user_id = ?')
    .bind(workbookId, user.id)
    .run();

  if (!res.meta || res.meta.changes === 0) {
    return errorResponse('Workbook not found.', 404, 'NOT_FOUND');
  }
  return jsonResponse({ ok: true });
}

export async function handleListSnapshots(request: Request, env: Env, workbookId: string): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse('Authentication required.', 401, 'UNAUTHORIZED');

  const ownsWorkbook = await env.DB.prepare('SELECT id FROM workbooks WHERE id = ? AND user_id = ? LIMIT 1')
    .bind(workbookId, user.id)
    .first<{ id: string }>();
  if (!ownsWorkbook) return errorResponse('Workbook not found.', 404, 'NOT_FOUND');

  const rows = await env.DB.prepare(
    `SELECT id, workbook_id, label, sheet_count, topic_count, data, created_at
     FROM snapshots
     WHERE workbook_id = ? AND user_id = ?
     ORDER BY created_at DESC`,
  )
    .bind(workbookId, user.id)
    .all<{
      id: string;
      workbook_id: string;
      label: string;
      sheet_count: number;
      topic_count: number;
      data: string;
      created_at: string;
    }>();

  const snapshots: Array<CloudSnapshotSummary & { data: unknown }> = (rows.results ?? []).map((r) => ({
    id: r.id,
    workbookId: r.workbook_id,
    label: r.label,
    sheetCount: r.sheet_count,
    topicCount: r.topic_count,
    timestamp: r.created_at,
    data: JSON.parse(r.data),
  }));

  return jsonResponse({ snapshots });
}

export async function handleCreateSnapshot(request: Request, env: Env, workbookId: string): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse('Authentication required.', 401, 'UNAUTHORIZED');

  const ownsWorkbook = await env.DB.prepare('SELECT id FROM workbooks WHERE id = ? AND user_id = ? LIMIT 1')
    .bind(workbookId, user.id)
    .first<{ id: string }>();
  if (!ownsWorkbook) return errorResponse('Workbook not found.', 404, 'NOT_FOUND');

  let body: { label?: string; data?: WorkbookLike };
  try {
    body = await readJsonBody(request);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return errorResponse(err.message, 413, 'PAYLOAD_TOO_LARGE');
    if (err instanceof InvalidJsonError) return errorResponse(err.message, 400, 'INVALID_JSON');
    return errorResponse('Invalid request body.', 400);
  }

  if (!body.data || typeof body.data !== 'object' || !Array.isArray(body.data.sheets)) {
    return errorResponse('Invalid snapshot data.', 400, 'INVALID_SNAPSHOT');
  }

  const stats = countWorkbookStats(body.data);
  const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 140) : `Checkpoint (${stats.topicCount} topics)`;
  const snapId = randomId('snap');
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO snapshots (id, workbook_id, user_id, label, sheet_count, topic_count, data, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(snapId, workbookId, user.id, label, stats.sheetCount, stats.topicCount, JSON.stringify(body.data), now)
    .run();

  // Prune snapshots beyond the 30 newest for this workbook
  await env.DB.prepare(
    `DELETE FROM snapshots
     WHERE workbook_id = ? AND user_id = ? AND id NOT IN (
       SELECT id FROM snapshots
       WHERE workbook_id = ? AND user_id = ?
       ORDER BY created_at DESC, rowid DESC
       LIMIT ?
     )`,
  )
    .bind(workbookId, user.id, workbookId, user.id, MAX_SNAPSHOTS_PER_WORKBOOK)
    .run();

  return jsonResponse(
    {
      snapshot: {
        id: snapId,
        workbookId,
        label,
        sheetCount: stats.sheetCount,
        topicCount: stats.topicCount,
        timestamp: now,
        data: body.data,
      },
    },
    201,
  );
}

export async function handleDeleteSnapshot(
  request: Request,
  env: Env,
  workbookId: string,
  snapshotId: string,
): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse('Authentication required.', 401, 'UNAUTHORIZED');

  const res = await env.DB.prepare(
    'DELETE FROM snapshots WHERE id = ? AND workbook_id = ? AND user_id = ?',
  )
    .bind(snapshotId, workbookId, user.id)
    .run();

  if (!res.meta || res.meta.changes === 0) {
    return errorResponse('Snapshot not found.', 404, 'NOT_FOUND');
  }
  return jsonResponse({ ok: true });
}

export async function handlePutPreferences(request: Request, env: Env): Promise<Response> {
  const user = await getAuthenticatedUser(request, env);
  if (!user) return errorResponse('Authentication required.', 401, 'UNAUTHORIZED');

  let body: { uiTheme?: unknown; activeWorkbookId?: unknown; onboarding?: unknown };
  try {
    body = await readJsonBody(request, 32 * 1024);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return errorResponse(err.message, 413, 'PAYLOAD_TOO_LARGE');
    if (err instanceof InvalidJsonError) return errorResponse(err.message, 400, 'INVALID_JSON');
    return errorResponse('Invalid request body.', 400);
  }

  const uiTheme = body.uiTheme === 'dark' ? 'dark' : 'light';
  const activeWorkbookId = typeof body.activeWorkbookId === 'string' && body.activeWorkbookId ? body.activeWorkbookId : null;
  const onboardingJson =
    body.onboarding && typeof body.onboarding === 'object' ? JSON.stringify(body.onboarding) : null;
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO user_preferences (user_id, ui_theme, active_workbook_id, onboarding_json, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       ui_theme = excluded.ui_theme,
       active_workbook_id = excluded.active_workbook_id,
       onboarding_json = excluded.onboarding_json,
       updated_at = excluded.updated_at`,
  )
    .bind(user.id, uiTheme, activeWorkbookId, onboardingJson, now)
    .run();

  return jsonResponse({
    preferences: {
      uiTheme,
      activeWorkbookId,
      onboarding: body.onboarding && typeof body.onboarding === 'object' ? body.onboarding : null,
      updatedAt: now,
    },
  });
}
