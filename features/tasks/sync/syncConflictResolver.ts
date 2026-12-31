import * as Crypto from "expo-crypto";
import * as SQLite from "expo-sqlite";
import { withTaskTransaction } from "../database/taskDatabase";
import type { SyncEntityType } from "./sync.types";
import { emitSyncConflictChanged } from "./syncConflictEvents";
import { logConflictDetected, logConflictResolved } from "./syncLogger";

export type ConflictResolutionStrategy =
  | "LOCAL_WINS"
  | "SERVER_WINS"
  | "MANUAL";

export interface SyncConflict {
  entityType: SyncEntityType;
  entityId: string;
  localVersion: number;
  serverVersion: number;
  baseVersion: number;
  localData: Record<string, unknown>;
  serverData: Record<string, unknown>;
}

export interface ConflictResolutionResult {
  strategy: ConflictResolutionStrategy;
  resolved: boolean;
  data: Record<string, unknown> | null;
  message: string;
}

export function hasConflict(
  baseVersion: number,
  serverVersion: number,
): boolean {
  return serverVersion !== baseVersion;
}

export function resolveConflict(
  conflict: SyncConflict,
  strategy: ConflictResolutionStrategy,
): ConflictResolutionResult {
  switch (strategy) {
    case "LOCAL_WINS":
      return resolveLocalWins(conflict);
    case "SERVER_WINS":
      return resolveServerWins(conflict);
    case "MANUAL":
      return resolveManual(conflict);
    default:
      return {
        strategy,
        resolved: false,
        data: null,
        message: "Unsupported conflict resolution strategy",
      };
  }
}

function resolveLocalWins(conflict: SyncConflict): ConflictResolutionResult {
  return {
    strategy: "LOCAL_WINS",
    resolved: true,
    data: conflict.localData,
    message: "Local data selected",
  };
}

function resolveServerWins(conflict: SyncConflict): ConflictResolutionResult {
  return {
    strategy: "SERVER_WINS",
    resolved: true,
    data: conflict.serverData,
    message: "Server data selected",
  };
}

function resolveManual(conflict: SyncConflict): ConflictResolutionResult {
  return {
    strategy: "MANUAL",
    resolved: false,
    data: null,
    message: "Manual conflict resolution required",
  };
}

export function createSyncConflict(
  entityType: SyncEntityType,
  entityId: string,
  baseVersion: number,
  localVersion: number,
  serverVersion: number,
  localData: Record<string, unknown>,
  serverData: Record<string, unknown>,
): SyncConflict | null {
  if (!hasConflict(baseVersion, serverVersion)) {
    return null;
  }

  return {
    entityType,
    entityId,
    baseVersion,
    localVersion,
    serverVersion,
    localData,
    serverData,
  };
}

interface SaveConflictParams {
  id: string;
  entityType: "task" | "subtask" | "comment";
  entityId: string;
  userId: string;
  baseVersion: number;
  localVersion: number;
  serverVersion: number;
  basePayload: Record<string, unknown>;
  localPayload: Record<string, unknown>;
  serverPayload: Record<string, unknown>;
  conflictingFields: string[];
}

export async function updateOpenConflictLocalSnapshot(
  db: SQLite.SQLiteDatabase,
  params: {
    entityType: "task" | "subtask" | "comment";
    entityId: string;
    userId: string;
    localPayload: Record<string, unknown>;
  },
): Promise<boolean> {
  const existing = await db.getFirstAsync<{
    id: string;
    base_payload: string;
    server_payload: string;
  }>(
    `SELECT id, base_payload, server_payload
     FROM sync_conflicts
     WHERE entity_type = ?
       AND entity_id = ?
       AND user_id = ?
       AND status = 'OPEN'
     ORDER BY created_at DESC
     LIMIT 1`,
    params.entityType,
    params.entityId,
    params.userId,
  );

  if (!existing) return false;

  const base = JSON.parse(existing.base_payload) as Record<string, unknown>;
  const server = JSON.parse(existing.server_payload) as Record<string, unknown>;

  const fields =
    params.entityType === "task"
      ? [
          "title",
          "description",
          "priority",
          "status",
          "category",
          "due_date",
          "reminder_at",
          "estimated_hours",
          "completed_at",
        ]
      : params.entityType === "subtask"
        ? ["title", "is_completed"]
        : ["content"];

  const equal = (left: unknown, right: unknown) =>
    JSON.stringify(left ?? null) === JSON.stringify(right ?? null);

  const conflictingFields = fields.filter(
    (field) =>
      !equal(base[field], params.localPayload[field]) &&
      !equal(base[field], server[field]),
  );

  const localVersion =
    typeof params.localPayload.local_version === "number"
      ? params.localPayload.local_version
      : 0;

  const result = await db.runAsync(
    `UPDATE sync_conflicts
     SET local_payload = ?,
         local_version = ?,
         conflicting_fields = ?
     WHERE id = ? AND status = 'OPEN'`,
    JSON.stringify(params.localPayload),
    localVersion,
    JSON.stringify(conflictingFields),
    existing.id,
  );

  if (result.changes > 0) {
    emitSyncConflictChanged({
      entityType: params.entityType,
      entityId: params.entityId,
      userId: params.userId,
    });
  }

  return result.changes > 0;
}

export async function saveSyncConflict(
  db: SQLite.SQLiteDatabase,
  conflict: SaveConflictParams,
): Promise<void> {
  const now = new Date().toISOString();

  const existing = await db.getFirstAsync<{ id: string }>(
    `SELECT id
     FROM sync_conflicts
     WHERE entity_type = ?
       AND entity_id = ?
       AND user_id = ?
       AND status = 'OPEN'
     ORDER BY created_at DESC
     LIMIT 1`,
    conflict.entityType,
    conflict.entityId,
    conflict.userId,
  );

  if (existing) {
    const result = await db.runAsync(
      `UPDATE sync_conflicts
       SET local_version = ?,
           server_version = ?,
           local_payload = ?,
           server_payload = ?,
           conflicting_fields = ?
       WHERE id = ? AND status = 'OPEN'`,
      conflict.localVersion,
      conflict.serverVersion,
      JSON.stringify(conflict.localPayload),
      JSON.stringify(conflict.serverPayload),
      JSON.stringify(conflict.conflictingFields),
      existing.id,
    );

    if (result.changes > 0) {
      logConflictDetected(
        conflict.entityType,
        conflict.entityId,
        conflict.baseVersion,
        conflict.serverVersion,
      );

      emitSyncConflictChanged({
        entityType: conflict.entityType,
        entityId: conflict.entityId,
        userId: conflict.userId,
      });
    }

    return;
  }

  await db.runAsync(
    `INSERT INTO sync_conflicts (
      id,
      entity_type,
      entity_id,
      user_id,
      base_version,
      local_version,
      server_version,
      base_payload,
      local_payload,
      server_payload,
      conflicting_fields,
      status,
      created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)`,
    conflict.id,
    conflict.entityType,
    conflict.entityId,
    conflict.userId,
    conflict.baseVersion,
    conflict.localVersion,
    conflict.serverVersion,
    JSON.stringify(conflict.basePayload),
    JSON.stringify(conflict.localPayload),
    JSON.stringify(conflict.serverPayload),
    JSON.stringify(conflict.conflictingFields),
    now,
  );

  logConflictDetected(
    conflict.entityType,
    conflict.entityId,
    conflict.baseVersion,
    conflict.serverVersion,
  );

  emitSyncConflictChanged({
    entityType: conflict.entityType,
    entityId: conflict.entityId,
    userId: conflict.userId,
  });
}

export async function markSyncConflictResolved(
  db: SQLite.SQLiteDatabase,
  conflictId: string,
  strategy: Exclude<ConflictResolutionStrategy, "MANUAL">,
  resolutionPayload: Record<string, unknown>,
  entityType: "task" | "subtask" | "comment",
  entityId: string,
): Promise<void> {
  const conflict = await db.getFirstAsync<{ user_id: string }>(
    `SELECT user_id
     FROM sync_conflicts
     WHERE id = ? AND status = 'OPEN'`,
    conflictId,
  );

  if (!conflict) {
    throw new Error("Conflict was not found or has already been resolved.");
  }

  const status =
    strategy === "LOCAL_WINS" ? "RESOLVED_LOCAL" : "RESOLVED_SERVER";

  const result = await db.runAsync(
    `UPDATE sync_conflicts
     SET status = ?,
         resolution_payload = ?,
         resolved_at = ?
     WHERE id = ?
       AND status = 'OPEN'`,
    status,
    JSON.stringify(resolutionPayload),
    new Date().toISOString(),
    conflictId,
  );

  if (result.changes === 0) {
    throw new Error("Conflict was not found or has already been resolved.");
  }

  logConflictResolved(entityType, entityId, strategy);

  emitSyncConflictChanged({
    entityType,
    entityId,
    userId: conflict.user_id,
  });
}

interface StoredSyncConflict {
  id: string;
  entity_type: "task" | "subtask" | "comment";
  entity_id: string;
  user_id: string;
  server_version: number;
  local_payload: string;
  server_payload: string;
}

interface ResolvedEntity {
  entityType: "task" | "subtask" | "comment";
  entityId: string;
  userId: string;
}

export async function applySyncConflictResolution(
  db: SQLite.SQLiteDatabase,
  conflictId: string,
  strategy: Exclude<ConflictResolutionStrategy, "MANUAL"> | "MANUAL",
  mergedPayload?: Record<string, unknown>,
): Promise<void> {
  // Store the result of the transaction here.
  // The explicit type prevents TypeScript from inferring `never`.
  let resolvedEntity: ResolvedEntity | undefined;

  await withTaskTransaction(async (db) => {
    const conflict = await db.getFirstAsync<StoredSyncConflict>(
      `SELECT id, entity_type, entity_id, user_id, server_version,
              local_payload, server_payload
       FROM sync_conflicts
       WHERE id = ? AND status = 'OPEN'`,
      conflictId,
    );

    if (!conflict) {
      throw new Error("Open synchronization conflict not found.");
    }

    const parseObject = (value: string, label: string) => {
      const parsed: unknown = JSON.parse(value);

      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        throw new Error(`Invalid ${label} in synchronization conflict.`);
      }

      return parsed as Record<string, unknown>;
    };

    const localPayload = parseObject(conflict.local_payload, "local payload");
    const serverPayload = parseObject(
      conflict.server_payload,
      "server payload",
    );

    let chosenPayload =
      strategy === "SERVER_WINS"
        ? serverPayload
        : strategy === "MANUAL"
          ? mergedPayload
          : localPayload;

    if (!chosenPayload) {
      throw new Error("Manual resolution requires a merged payload.");
    }

    if (strategy === "MANUAL") {
      const previousLocalVersion =
        typeof localPayload.local_version === "number"
          ? localPayload.local_version
          : 0;

      chosenPayload = {
        ...chosenPayload,
        local_version: previousLocalVersion + 1,
        updated_at: new Date().toISOString(),
      };
    }

    const table =
      conflict.entity_type === "task"
        ? "tasks"
        : conflict.entity_type === "subtask"
          ? "subtasks"
          : "task_comments";

    const editableFields =
      conflict.entity_type === "task"
        ? [
            "title",
            "description",
            "priority",
            "status",
            "category",
            "due_date",
            "reminder_at",
            "estimated_hours",
            "completed_at",
          ]
        : conflict.entity_type === "subtask"
          ? ["title", "is_completed"]
          : ["content"];

    const fields = editableFields.filter((field) => field in chosenPayload);

    if ("updated_at" in chosenPayload) {
      fields.push("updated_at");
    }

    if (fields.length === 0) {
      throw new Error(
        "The selected conflict resolution contains no editable fields.",
      );
    }

    const assignments = fields.map((field) => `${field} = ?`);

    const values = fields.map(
      (field) => chosenPayload[field] as string | number | null | boolean,
    );

    if (strategy === "SERVER_WINS") {
      assignments.push(
        "server_version = ?",
        "sync_status = 'synced'",
        "last_sync_error = NULL",
        "local_version = local_version + 1",
      );

      values.push(conflict.server_version);

      const entityUpdate = await db.runAsync(
        `UPDATE ${table}
         SET ${assignments.join(", ")}
         WHERE id = ?
         AND ${conflict.entity_type === "comment" ? "user_id = ?" : "1 = 1"}`,
        ...values,
        conflict.entity_id,
        ...(conflict.entity_type === "comment" ? [conflict.user_id] : []),
      );

      if (entityUpdate.changes !== 1) {
        throw new Error(
          "Local entity was not found while applying SERVER_WINS.",
        );
      }

      await db.runAsync(
        `UPDATE sync_queue
         SET status = 'FAILED',
             last_error = 'Superseded by SERVER_WINS conflict resolution',
             next_retry_at = NULL,
             processing_started_at = NULL,
             updated_at = ?
         WHERE entity_type = ?
           AND entity_id = ?
           AND user_id = ?
           AND operation = 'UPDATE'
           AND status IN ('PENDING', 'FAILED')`,
        new Date().toISOString(),
        conflict.entity_type,
        conflict.entity_id,
        conflict.user_id,
      );
    } else {
      if (strategy === "MANUAL") {
        assignments.push("local_version = ?");
        values.push(chosenPayload.local_version as number);
      }

      assignments.push(
        "server_version = ?",
        "sync_status = 'pending'",
        "last_sync_error = NULL",
      );

      values.push(conflict.server_version);

      const entityUpdate = await db.runAsync(
        `UPDATE ${table}
         SET ${assignments.join(", ")}
         WHERE id = ?
         AND ${conflict.entity_type === "comment" ? "user_id = ?" : "1 = 1"}`,
        ...values,
        conflict.entity_id,
        ...(conflict.entity_type === "comment" ? [conflict.user_id] : []),
      );

      if (entityUpdate.changes !== 1) {
        throw new Error(
          "Local entity was not found while applying conflict resolution.",
        );
      }

      const queuePayload = JSON.stringify(chosenPayload);
      const basePayload = JSON.stringify(serverPayload);

      await db.runAsync(
        `UPDATE sync_queue
         SET status = 'FAILED',
             last_error = 'Superseded by conflict resolution',
             next_retry_at = NULL,
             processing_started_at = NULL,
             updated_at = ?
         WHERE entity_type = ?
           AND entity_id = ?
           AND user_id = ?
           AND operation = 'UPDATE'
           AND status IN ('PENDING', 'FAILED')`,
        new Date().toISOString(),
        conflict.entity_type,
        conflict.entity_id,
        conflict.user_id,
      );

      const pendingOrFailed = await db.getFirstAsync<{ id: string }>(
        `SELECT id
         FROM sync_queue
         WHERE entity_type = ?
           AND entity_id = ?
           AND user_id = ?
           AND operation = 'UPDATE'
           AND status IN ('FAILED', 'PENDING')
         ORDER BY created_at DESC
         LIMIT 1`,
        conflict.entity_type,
        conflict.entity_id,
        conflict.user_id,
      );

      if (pendingOrFailed) {
        await db.runAsync(
          `UPDATE sync_queue
           SET payload = ?,
               base_payload = ?,
               base_version = ?,
               status = 'PENDING',
               retry_count = 0,
               next_retry_at = NULL,
               last_error = NULL,
               processing_started_at = NULL,
               completed_at = NULL,
               updated_at = ?
           WHERE id = ?`,
          queuePayload,
          basePayload,
          conflict.server_version,
          new Date().toISOString(),
          pendingOrFailed.id,
        );
      } else {
        const now = new Date().toISOString();

        await db.runAsync(
          `INSERT INTO sync_queue (
            id, entity_type, entity_id, user_id, operation, payload,
            base_payload, base_version, status, retry_count, next_retry_at,
            created_at, updated_at, last_error, idempotency_key,
            depends_on_operation_id, processing_started_at, completed_at
          ) VALUES (?, ?, ?, ?, 'UPDATE', ?, ?, ?, 'PENDING', 0, NULL, ?, ?, NULL, ?, NULL, NULL, NULL)`,
          Crypto.randomUUID(),
          conflict.entity_type,
          conflict.entity_id,
          conflict.user_id,
          queuePayload,
          basePayload,
          conflict.server_version,
          now,
          now,
          `conflict-resolution:${conflict.id}`,
        );
      }
    }

    const status =
      strategy === "LOCAL_WINS"
        ? "RESOLVED_LOCAL"
        : strategy === "SERVER_WINS"
          ? "RESOLVED_SERVER"
          : "RESOLVED_MERGED";

    const resolution = await db.runAsync(
      `UPDATE sync_conflicts
       SET status = ?,
           resolution_payload = ?,
           resolved_at = ?
       WHERE id = ? AND status = 'OPEN'`,
      status,
      JSON.stringify(chosenPayload),
      new Date().toISOString(),
      conflict.id,
    );

    if (resolution.changes !== 1) {
      throw new Error("Conflict could not be marked as resolved.");
    }

    // Assign the actual conflict details inside the transaction.
    resolvedEntity = {
      entityType: conflict.entity_type,
      entityId: conflict.entity_id,
      userId: conflict.user_id,
    };
  });

  // Emit only after the transaction has committed.
  if (resolvedEntity) {
    logConflictResolved(
      resolvedEntity.entityType,
      resolvedEntity.entityId,
      strategy,
    );

    emitSyncConflictChanged(resolvedEntity);
  }
}
