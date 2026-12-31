import * as Crypto from "expo-crypto";
import {
  getTaskDatabase,
  withTaskTransaction,
} from "../../database/taskDatabase";
import type {
  ConflictEntityType,
  ParsedSyncConflict,
  SyncConflictRecord,
} from "../../sync/conflicts/conflict.types";

function parseObject(value: string | null): Record<string, unknown> | null {
  if (!value) return null;
  const parsed: unknown = JSON.parse(value);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
    throw new Error("Invalid conflict JSON payload.");
  return parsed as Record<string, unknown>;
}

function parseConflict(row: SyncConflictRecord): ParsedSyncConflict {
  return {
    ...row,
    base_payload: parseObject(row.base_payload) ?? {},
    local_payload: parseObject(row.local_payload) ?? {},
    server_payload: parseObject(row.server_payload) ?? {},
    conflicting_fields: JSON.parse(row.conflicting_fields) as string[],
    resolution_payload: parseObject(row.resolution_payload),
  };
}

export async function getOpenConflicts(
  userId: string,
): Promise<ParsedSyncConflict[]> {
  const db = await getTaskDatabase();
  const rows = await db.getAllAsync<SyncConflictRecord>(
    `SELECT * FROM sync_conflicts WHERE user_id = ? AND status = 'OPEN' ORDER BY created_at DESC`,
    userId,
  );
  return rows.map(parseConflict);
}

export async function getConflictById(
  id: string,
  userId: string,
): Promise<ParsedSyncConflict | null> {
  const db = await getTaskDatabase();
  const row = await db.getFirstAsync<SyncConflictRecord>(
    `SELECT * FROM sync_conflicts WHERE id = ? AND user_id = ?`,
    id,
    userId,
  );
  return row ? parseConflict(row) : null;
}

export interface ApplyConflictResolutionParams {
  conflict: ParsedSyncConflict;
  strategy: "LOCAL_WINS" | "SERVER_WINS" | "MANUAL";
  resolvedPayload?: Record<string, unknown>;
}

const TABLES: Record<ConflictEntityType, string> = {
  task: "tasks",
  subtask: "subtasks",
  comment: "task_comments",
};
const FIELDS: Record<ConflictEntityType, readonly string[]> = {
  task: [
    "title",
    "description",
    "priority",
    "status",
    "category",
    "due_date",
    "reminder_at",
    "estimated_hours",
    "updated_at",
    "completed_at",
  ],
  subtask: ["title", "is_completed", "updated_at"],
  comment: ["content", "updated_at"],
};

function toSqlValue(
  entityType: ConflictEntityType,
  field: string,
  value: unknown,
): unknown {
  if (entityType === "subtask" && field === "is_completed")
    return value ? 1 : 0;
  return value ?? null;
}

/** Applies server-wins immediately, or queues local/manual resolution against the latest server version. */
export async function applyConflictResolution({
  conflict,
  strategy,
  resolvedPayload,
}: ApplyConflictResolutionParams): Promise<void> {
  const db = await getTaskDatabase();
  const now = new Date().toISOString();
  await withTaskTransaction(async (db) => {
    const current = await db.getFirstAsync<{ id: string; status: string }>(
      `SELECT id, status FROM sync_conflicts WHERE id = ? AND user_id = ?`,
      conflict.id,
      conflict.user_id,
    );
    if (!current || current.status !== "OPEN")
      throw new Error("This conflict is no longer open.");

    // Supersede older queued edits for this entity. Otherwise a stale pending
    // UPDATE could run after the user resolves the conflict.
    await db.runAsync(
      `UPDATE sync_queue SET status = 'FAILED', last_error = 'Superseded by conflict resolution', updated_at = ?
       WHERE entity_type = ? AND entity_id = ? AND user_id = ?
         AND operation = 'UPDATE' AND status IN ('PENDING', 'FAILED')`,
      now,
      conflict.entity_type,
      conflict.entity_id,
      conflict.user_id,
    );

    if (strategy === "SERVER_WINS") {
      const values = conflict.server_payload;
      const assignments = FIELDS[conflict.entity_type].filter(
        (key) => key in values,
      );
      const setSql = assignments.map((key) => `${key} = ?`).join(", ");
      const params = assignments.map((key) =>
        toSqlValue(conflict.entity_type, key, values[key]),
      );
      await db.runAsync(
        `UPDATE ${TABLES[conflict.entity_type]} SET ${setSql}${setSql ? ", " : ""}server_version = ?, sync_status = 'synced', last_sync_error = NULL WHERE id = ?`,
        ...params,
        conflict.server_version,
        conflict.entity_id,
      );
      await db.runAsync(
        `UPDATE sync_conflicts SET status = 'RESOLVED_SERVER', resolution_payload = ?, resolved_at = ? WHERE id = ? AND status = 'OPEN'`,
        JSON.stringify(values),
        now,
        conflict.id,
      );
      return;
    }

    const payload = resolvedPayload ?? conflict.local_payload;
    const localVersion =
      Math.max(conflict.local_version, Number(payload.local_version ?? 0)) + 1;
    const nextPayload = {
      ...payload,
      id: conflict.entity_id,
      updated_at: now,
      local_version: localVersion,
      server_version: conflict.server_version,
    };
    const assignments = FIELDS[conflict.entity_type].filter(
      (key) => key in nextPayload,
    );
    const setSql = assignments.map((key) => `${key} = ?`).join(", ");
    const params = assignments.map((key) =>
      toSqlValue(conflict.entity_type, key, nextPayload[key]),
    );

    await db.runAsync(
      `UPDATE ${TABLES[conflict.entity_type]} SET ${setSql}${setSql ? ", " : ""}local_version = ?, server_version = ?, sync_status = 'pending', last_sync_error = NULL WHERE id = ?`,
      ...params,
      localVersion,
      conflict.server_version,
      conflict.entity_id,
    );

    // Mark the chosen payload but keep the conflict OPEN until Supabase confirms the queued update.
    await db.runAsync(
      `UPDATE sync_conflicts SET resolution_payload = ? WHERE id = ? AND status = 'OPEN'`,
      JSON.stringify(nextPayload),
      conflict.id,
    );

    await db.runAsync(
      `INSERT INTO sync_queue (id, entity_type, entity_id, user_id, operation, payload, base_payload, base_version, status, created_at, updated_at, idempotency_key, resolution_conflict_id)
       VALUES (?, ?, ?, ?, 'UPDATE', ?, ?, ?, 'PENDING', ?, ?, ?, ?)`,
      Crypto.randomUUID(),
      conflict.entity_type,
      conflict.entity_id,
      conflict.user_id,
      JSON.stringify(nextPayload),
      JSON.stringify(conflict.server_payload),
      conflict.server_version,
      now,
      now,
      `${conflict.entity_type}:${conflict.entity_id}:RESOLVE:${conflict.id}:${localVersion}`,
      conflict.id,
    );
  });
}
