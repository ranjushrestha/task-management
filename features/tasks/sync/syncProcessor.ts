import type * as SQLite from "expo-sqlite";

import NetInfo from "@react-native-community/netinfo";
import * as Crypto from "expo-crypto";
import { supabase } from "../../../lib/supabase";
import { getTaskDatabase } from "../database/taskDatabase";

import {
  createRemoteTask,
  deleteRemoteTask,
  updateRemoteTask,
} from "../repositories/taskRemoteRepository";

import {
  createRemoteSubtask,
  deleteRemoteSubtask,
  updateRemoteSubtask,
} from "../repositories/subtaskRemoteRepository";

import {
  createRemoteComment,
  deleteRemoteComment,
  updateRemoteComment,
} from "../repositories/commentRemoteRepository";

import type {
  SyncEntityType,
  SyncOperationResult,
  SyncQueueItem,
  SyncResult,
} from "./sync.types";

import {
  getEligibleOperationCount,
  getEligibleOperations,
  markOperationBlockedByConflict,
  markOperationComplete,
  markOperationFailed,
  markOperationProcessing,
  recoverStuckOperations,
} from "./syncQueueRepository";

import { emitSyncConflictChanged } from "./syncConflictEvents";
import {
  saveSyncConflict,
  updateOpenConflictLocalSnapshot,
} from "./syncConflictResolver";
import {
  logOperationCompleted,
  logOperationFailed,
  logOperationStarted,
  logSyncCompleted,
  logSyncStarted,
} from "./syncLogger";
import { scheduleRetry } from "./syncRetry";

const BATCH_SIZE = 50;
const MAX_RETRIES = 5;

/**
 * Removes SQLite-only properties and returns only
 * columns that belong to the corresponding Supabase table.
 */
function buildRemotePayload(
  entityType: SyncEntityType,
  payload: Record<string, unknown>,
): Record<string, unknown> {
  switch (entityType) {
    case "task":
      return pickFields(payload, [
        "id",
        "user_id",
        "title",
        "description",
        "priority",
        "status",
        "category",
        "due_date",
        "reminder_at",
        "estimated_hours",
        "created_at",
        "updated_at",
        "completed_at",
      ]);

    case "subtask":
      return pickFields(payload, [
        "id",
        "task_id",
        "title",
        "is_completed",
        "created_at",
        "updated_at",
      ]);

    case "comment":
      return pickFields(payload, [
        "id",
        "task_id",
        "user_id",
        "content",
        "created_at",
        "updated_at",
      ]);

    case "activity":
      return pickFields(payload, [
        "id",
        "task_id",
        "user_id",
        "action",
        "description",
        "created_at",
      ]);

    default:
      throw new Error(`Unsupported entity type: ${entityType}`);
  }
}

/**
 * Picks only allowed properties from an object.
 */
function pickFields(
  source: Record<string, unknown>,
  allowedFields: string[],
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const field of allowedFields) {
    if (field in source) {
      result[field] = source[field];
    }
  }

  return result;
}

/**
 * Parses the JSON payload stored in SQLite.
 */
function parseQueuePayload(operation: SyncQueueItem): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(operation.payload);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      throw new Error("Queue payload must be a JSON object.");
    }

    return parsed as Record<string, unknown>;
  } catch (error) {
    throw new Error(
      `Invalid payload for operation ${operation.id}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

/**
 * Executes a CREATE operation using the correct remote repository.
 */
async function createRemoteEntity(
  entityType: SyncEntityType,
  payload: Record<string, unknown>,
): Promise<number | null> {
  const remotePayload = buildRemotePayload(entityType, payload);

  switch (entityType) {
    case "task":
      return await createRemoteTask(
        remotePayload as Parameters<typeof createRemoteTask>[0],
      );

    case "subtask":
      return await createRemoteSubtask(
        remotePayload as Parameters<typeof createRemoteSubtask>[0],
      );

    case "comment":
      return await createRemoteComment(
        remotePayload as Parameters<typeof createRemoteComment>[0],
      );

    case "activity": {
      const { error } = await supabase
        .from("task_activity")
        .upsert(remotePayload, {
          onConflict: "id",
          ignoreDuplicates: true,
        });

      if (error) throw error;
      return null;
    }

    default:
      throw new Error(`Unsupported entity type: ${entityType}`);
  }
}

interface RemoteVersionUpdateResult {
  status: "success" | "conflict" | "not_found" | "unauthorized";
  data: Record<string, unknown> | null;
  version: number | null;
}

// Executes an UPDATE operation and preserves the RPC result for conflict handling.

async function updateRemoteEntity(
  entityType: SyncEntityType,
  entityId: string,
  baseVersion: number,
  payload: Record<string, unknown>,
): Promise<RemoteVersionUpdateResult> {
  switch (entityType) {
    case "task": {
      const updates = pickFields(payload, [
        "title",
        "description",
        "priority",
        "status",
        "category",
        "due_date",
        "reminder_at",
        "estimated_hours",
        "completed_at",
      ]);

      return (await updateRemoteTask(
        entityId,
        baseVersion,
        updates,
      )) as unknown as RemoteVersionUpdateResult;
    }

    case "subtask": {
      const updates = pickFields(payload, ["title", "is_completed"]);

      return (await updateRemoteSubtask(
        entityId,
        baseVersion,
        updates,
      )) as unknown as RemoteVersionUpdateResult;
    }

    case "comment": {
      const updates = pickFields(payload, ["content"]);

      return (await updateRemoteComment(
        entityId,
        baseVersion,
        updates,
      )) as unknown as RemoteVersionUpdateResult;
    }

    case "activity":
      throw new Error("Activity records are immutable and cannot be updated.");

    default:
      throw new Error(`Unsupported entity type: ${entityType}`);
  }
}
/**
 * Executes a DELETE operation using the correct remote repository.
 */
async function deleteRemoteEntity(
  entityType: SyncEntityType,
  entityId: string,
): Promise<void> {
  switch (entityType) {
    case "task":
      await deleteRemoteTask(entityId);
      return;

    case "subtask":
      await deleteRemoteSubtask(entityId);
      return;

    case "comment":
      await deleteRemoteComment(entityId);
      return;

    case "activity": {
      const { error } = await supabase
        .from("task_activity")
        .delete()
        .eq("id", entityId);

      if (error) throw error;
      return;
    }

    default:
      throw new Error(`Unsupported entity type: ${entityType}`);
  }
}

/**
 * Sends one queue operation to Supabase.
 */
async function executeRemoteOperation(
  operation: SyncQueueItem,
  payload: Record<string, unknown>,
): Promise<RemoteVersionUpdateResult | null> {
  switch (operation.operation) {
    case "CREATE": {
      const version = await createRemoteEntity(operation.entity_type, payload);
      return version === null
        ? null
        : { status: "success", data: null, version };
    }

    case "UPDATE":
      return await updateRemoteEntity(
        operation.entity_type,
        operation.entity_id,
        operation.base_version,
        payload,
      );

    case "DELETE":
      await deleteRemoteEntity(operation.entity_type, operation.entity_id);
      return null;

    default:
      throw new Error(`Unsupported operation: ${operation.operation}`);
  }
}

/**
 * Gets the corresponding local SQLite table.
 */
function getLocalTable(entityType: SyncEntityType): string {
  switch (entityType) {
    case "task":
      return "tasks";

    case "subtask":
      return "subtasks";

    case "comment":
      return "task_comments";

    case "activity":
      return "task_activity";

    default:
      throw new Error(`Unsupported entity type: ${entityType}`);
  }
}

/**
 * Updates local synchronization metadata after Supabase confirms
 * the remote operation.
 */
async function updateLocalSyncStatus(
  db: SQLite.SQLiteDatabase,
  operation: SyncQueueItem,
  payload: Record<string, unknown>,
  confirmedServerVersion: number | null = null,
  confirmedServerData: Record<string, unknown> | null = null,
): Promise<void> {
  const table = getLocalTable(operation.entity_type);
  const payloadVersion =
    typeof payload.local_version === "number" ? payload.local_version : null;

  if (operation.operation === "DELETE") {
    if (
      operation.entity_type === "task" ||
      operation.entity_type === "subtask"
    ) {
      await db.runAsync(
        `UPDATE ${table}
         SET sync_status = 'synced',
             last_sync_error = NULL
         WHERE id = ?`,
        operation.entity_id,
      );
    }
    return;
  }

  if (payloadVersion !== null) {
    await db.runAsync(
      `UPDATE ${table}
       SET sync_status = CASE
             WHEN local_version = ? THEN 'synced'
             ELSE 'pending'
           END,
           server_version = COALESCE(?, server_version + 1),
           last_sync_error = NULL
       WHERE id = ?`,
      payloadVersion,
      confirmedServerVersion,
      operation.entity_id,
    );

    if (operation.operation === "CREATE") {
      const createdRow = await db.getFirstAsync<{ server_version: number }>(
        `SELECT server_version FROM ${table} WHERE id = ?`,
        operation.entity_id,
      );

      if (createdRow) {
        await db.runAsync(
          `UPDATE sync_queue
           SET base_version = ?,
               base_payload = ?,
               updated_at = ?
           WHERE entity_type = ?
             AND entity_id = ?
             AND operation = 'UPDATE'
             AND status = 'PENDING'`,
          createdRow.server_version,
          JSON.stringify(payload),
          new Date().toISOString(),
          operation.entity_type,
          operation.entity_id,
        );
      }
    }

    if (
      operation.operation === "UPDATE" &&
      confirmedServerVersion !== null &&
      confirmedServerData !== null
    ) {
      await db.runAsync(
        `UPDATE sync_queue
         SET base_version = ?,
             base_payload = ?,
             updated_at = ?
         WHERE entity_type = ?
           AND entity_id = ?
           AND operation = 'UPDATE'
           AND status = 'PENDING'
           AND id != ?`,
        confirmedServerVersion,
        JSON.stringify(confirmedServerData),
        new Date().toISOString(),
        operation.entity_type,
        operation.entity_id,
        operation.id,
      );
    }
    return;
  }

  await db.runAsync(
    `UPDATE ${table}
     SET sync_status = 'synced',
         server_version = COALESCE(?, server_version + 1),
         last_sync_error = NULL
     WHERE id = ?`,
    confirmedServerVersion,
    operation.entity_id,
  );
}

/**
 * Records a synchronization error on the local entity.
 */
async function updateLocalSyncError(
  db: SQLite.SQLiteDatabase,
  operation: SyncQueueItem,
  errorMessage: string,
  permanentlyFailed: boolean,
): Promise<void> {
  const table = getLocalTable(operation.entity_type);

  await db.runAsync(
    `UPDATE ${table}
     SET
       sync_status = ?,
       last_sync_error = ?
     WHERE id = ?`,
    permanentlyFailed ? "failed" : "pending",
    errorMessage,
    operation.entity_id,
  );
}

function parseBasePayload(operation: SyncQueueItem): Record<string, unknown> {
  if (!operation.base_payload) {
    throw new Error(
      `Missing base_payload for ${operation.entity_type} UPDATE ${operation.entity_id}. Recreate this update after applying the base_payload queue changes.`,
    );
  }

  const parsed: unknown = JSON.parse(operation.base_payload);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`Invalid base_payload for operation ${operation.id}.`);
  }
  return parsed as Record<string, unknown>;
}

function getEditableFields(entityType: SyncEntityType): string[] {
  switch (entityType) {
    case "task":
      return [
        "title",
        "description",
        "priority",
        "status",
        "category",
        "due_date",
        "reminder_at",
        "estimated_hours",
        "completed_at",
      ];
    case "subtask":
      return ["title", "is_completed"];
    case "comment":
      return ["content"];
    case "activity":
      return [];
  }
}

function valuesEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}

function isRemoteStateAlreadyApplied(
  entityType: SyncEntityType,
  localPayload: Record<string, unknown>,
  serverPayload: Record<string, unknown>,
): boolean {
  const fields = getEditableFields(entityType);
  const changedFields = fields.filter((field) => field in localPayload);
  return (
    changedFields.length > 0 &&
    changedFields.every((field) =>
      valuesEqual(localPayload[field], serverPayload[field]),
    )
  );
}

function findConflictingFields(
  entityType: SyncEntityType,
  base: Record<string, unknown>,
  local: Record<string, unknown>,
  server: Record<string, unknown>,
): string[] {
  return getEditableFields(entityType).filter(
    (field) =>
      !valuesEqual(base[field], local[field]) &&
      !valuesEqual(base[field], server[field]),
  );
}

async function persistVersionConflict(
  db: SQLite.SQLiteDatabase,
  operation: SyncQueueItem,
  localPayload: Record<string, unknown>,
  result: RemoteVersionUpdateResult,
): Promise<void> {
  if (!result.data || result.version === null) {
    throw new Error(
      "The RPC reported a conflict without returning the current server row and version.",
    );
  }

  if (operation.entity_type === "activity") {
    throw new Error("Activity records cannot have version conflicts.");
  }

  const basePayload = parseBasePayload(operation);
  const localVersion =
    typeof localPayload.local_version === "number"
      ? localPayload.local_version
      : operation.base_version + 1;

  await saveSyncConflict(db, {
    id: Crypto.randomUUID(),
    entityType: operation.entity_type,
    entityId: operation.entity_id,
    userId: operation.user_id,
    baseVersion: operation.base_version,
    localVersion,
    serverVersion: result.version,
    basePayload,
    localPayload,
    serverPayload: result.data,
    conflictingFields: findConflictingFields(
      operation.entity_type,
      basePayload,
      localPayload,
      result.data,
    ),
  });

  // server_version means the latest server version we have observed, even
  // while the local content remains unresolved and unsynchronized.
  const table = getLocalTable(operation.entity_type);
  await db.runAsync(
    `UPDATE ${table}
     SET server_version = ?
     WHERE id = ?`,
    result.version,
    operation.entity_id,
  );
}

/**
 * Converts an unknown error into a readable string.
 */
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  try {
    return JSON.stringify(error);
  } catch {
    return "Unknown synchronization error";
  }
}

/**
 * Closes the conflict associated with a resolution UPDATE.
 *
 * This must run inside the same SQLite transaction that updates local
 * sync metadata and completes the queue operation.
 */
async function completeResolutionConflict(
  db: SQLite.SQLiteDatabase,
  operation: SyncQueueItem,
  payload: Record<string, unknown>,
): Promise<{
  entityType: "task" | "subtask" | "comment";
  entityId: string;
  userId: string;
} | null> {
  const conflictId = operation.resolution_conflict_id;
  if (!conflictId) return null;

  const conflict = await db.getFirstAsync<{
    id: string;
    entity_type: "task" | "subtask" | "comment";
    entity_id: string;
    user_id: string;
    local_payload: string;
    status: string;
  }>(
    `SELECT id, entity_type, entity_id, user_id, local_payload, status
     FROM sync_conflicts
     WHERE id = ?
       AND entity_type = ?
       AND entity_id = ?
       AND user_id = ?
     LIMIT 1`,
    conflictId,
    operation.entity_type,
    operation.entity_id,
    operation.user_id,
  );

  if (!conflict || conflict.status !== "OPEN") {
    throw new Error(
      `Resolution conflict ${conflictId} is missing or is no longer OPEN.`,
    );
  }

  const localPayload = JSON.parse(conflict.local_payload) as Record<
    string,
    unknown
  >;
  const fields = getEditableFields(operation.entity_type);
  const isLocalResolution = fields.every((field) =>
    valuesEqual(payload[field], localPayload[field]),
  );
  const status = isLocalResolution ? "RESOLVED_LOCAL" : "RESOLVED_MERGED";

  const result = await db.runAsync(
    `UPDATE sync_conflicts
     SET status = ?,
         resolution_payload = ?,
         resolved_at = ?
     WHERE id = ?
       AND status = 'OPEN'`,
    status,
    JSON.stringify(payload),
    new Date().toISOString(),
    conflictId,
  );

  if (result.changes !== 1) {
    throw new Error(
      `Conflict ${conflictId} could not be closed after successful remote synchronization.`,
    );
  }

  return {
    entityType: conflict.entity_type,
    entityId: conflict.entity_id,
    userId: conflict.user_id,
  };
}

/**
 * Processes one queue operation.
 */
export async function processOneOperation(
  db: SQLite.SQLiteDatabase,
  operation: SyncQueueItem,
): Promise<SyncOperationResult> {
  if (
    operation.operation === "UPDATE" &&
    operation.entity_type !== "activity"
  ) {
    const openConflict = await db.getFirstAsync<{ id: string }>(
      `SELECT id
       FROM sync_conflicts
       WHERE entity_type = ?
         AND entity_id = ?
         AND user_id = ?
         AND status = 'OPEN'
       AND (? IS NULL OR id = ?)
       LIMIT 1`,
      operation.entity_type,
      operation.entity_id,
      operation.user_id,
      operation.resolution_conflict_id,
      operation.resolution_conflict_id,
    );

    const isThisConflictResolution =
      !!openConflict && operation.resolution_conflict_id === openConflict.id;

    if (openConflict && !isThisConflictResolution) {
      const blockedPayload = parseQueuePayload(operation);
      const message = `Blocked by unresolved conflict for ${operation.entity_type} ${operation.entity_id}.`;
      await db.withTransactionAsync(async () => {
        await updateOpenConflictLocalSnapshot(db, {
          entityType: operation.entity_type as "task" | "subtask" | "comment",
          entityId: operation.entity_id,
          userId: operation.user_id,
          localPayload: blockedPayload,
        });
        await markOperationBlockedByConflict(db, operation.id, message);
        await updateLocalSyncError(db, operation, message, true);
      });
      return {
        success: false,
        operationId: operation.id,
        entityType: operation.entity_type,
        entityId: operation.entity_id,
        error: message,
      };
    }
  }

  // A resolution UPDATE must still point to the exact OPEN conflict it
  // was created for. Never let a stale resolution operation bypass the guard.
  if (operation.resolution_conflict_id) {
    const linkedConflict = await db.getFirstAsync<{ id: string }>(
      `SELECT id
       FROM sync_conflicts
       WHERE id = ?
         AND entity_type = ?
         AND entity_id = ?
         AND user_id = ?
         AND status = 'OPEN'
       LIMIT 1`,
      operation.resolution_conflict_id,
      operation.entity_type,
      operation.entity_id,
      operation.user_id,
    );

    if (!linkedConflict) {
      const message = `Resolution conflict ${operation.resolution_conflict_id} is no longer OPEN or does not match this operation.`;
      await markOperationBlockedByConflict(db, operation.id, message);
      await updateLocalSyncError(db, operation, message, true);
      return {
        success: false,
        operationId: operation.id,
        entityType: operation.entity_type,
        entityId: operation.entity_id,
        error: message,
      };
    }
  }

  const claimed = await markOperationProcessing(db, operation.id);

  if (!claimed) {
    return {
      success: false,
      operationId: operation.id,
      entityType: operation.entity_type,
      entityId: operation.entity_id,
      error: "Operation could not be claimed.",
    };
  }

  logOperationStarted(
    operation.id,
    operation.entity_type,
    operation.entity_id,
    operation.operation,
  );

  try {
    const payload = parseQueuePayload(operation);

    const remoteResult = await executeRemoteOperation(operation, payload);

    if (
      remoteResult &&
      remoteResult.status === "conflict" &&
      remoteResult.data &&
      isRemoteStateAlreadyApplied(
        operation.entity_type,
        payload,
        remoteResult.data,
      )
    ) {
      // The previous attempt may have reached Supabase but crashed before the
      // local queue was committed. Treat matching remote values as idempotent success.
      remoteResult.status = "success";
    } else if (remoteResult && remoteResult.status === "conflict") {
      const message = `Version conflict detected for ${operation.entity_type} ${operation.entity_id}. Review the OPEN conflict in sync_conflicts.`;
      await db.withTransactionAsync(async () => {
        await persistVersionConflict(db, operation, payload, remoteResult);
        await markOperationFailed(db, operation.id, message);
        await updateLocalSyncError(db, operation, message, true);
      });
      logOperationFailed(
        operation.id,
        operation.entity_type,
        operation.entity_id,
        operation.operation,
        message,
        operation.retry_count + 1,
      );
      return {
        success: false,
        operationId: operation.id,
        entityType: operation.entity_type,
        entityId: operation.entity_id,
        error: message,
      };
    }

    if (remoteResult && remoteResult.status !== "success") {
      const message = `Remote ${remoteResult.status} response for ${operation.entity_type} ${operation.entity_id}.`;
      await markOperationFailed(db, operation.id, message);
      await updateLocalSyncError(db, operation, message, true);
      return {
        success: false,
        operationId: operation.id,
        entityType: operation.entity_type,
        entityId: operation.entity_id,
        error: message,
      };
    }

    if (
      operation.operation === "UPDATE" &&
      operation.entity_type !== "activity" &&
      (typeof remoteResult?.version !== "number" ||
        !Number.isFinite(remoteResult.version) ||
        !remoteResult.data)
    ) {
      throw new Error(
        `Successful ${operation.entity_type} UPDATE did not return a valid server version.`,
      );
    }

    // Commit local version metadata and queue completion together. This closes
    // the local crash window between updating server_version and completing
    // the durable outbox operation.
    const resolvedConflictEvent: {
      value: {
        entityType: "task" | "subtask" | "comment";
        entityId: string;
        userId: string;
      } | null;
    } = { value: null };

    await db.withTransactionAsync(async () => {
      await updateLocalSyncStatus(
        db,
        operation,
        payload,
        remoteResult?.version ?? null,
        remoteResult?.data ?? null,
      );

      resolvedConflictEvent.value = await completeResolutionConflict(
        db,
        operation,
        payload,
      );

      const completed = await markOperationComplete(db, operation.id);
      if (!completed) {
        throw new Error(
          "Remote operation succeeded, but the local queue could not be marked completed.",
        );
      }
    });

    if (resolvedConflictEvent.value) {
      emitSyncConflictChanged(resolvedConflictEvent.value);
    }

    logOperationCompleted(
      operation.id,
      operation.entity_type,
      operation.entity_id,
      operation.operation,
    );

    return {
      success: true,
      operationId: operation.id,
      entityType: operation.entity_type,
      entityId: operation.entity_id,
    };
  } catch (error) {
    const errorMessage = getErrorMessage(error);

    logOperationFailed(
      operation.id,
      operation.entity_type,
      operation.entity_id,
      operation.operation,
      error,
      operation.retry_count + 1,
    );

    // Older queued UPDATEs may predate base_payload capture. Their original
    // snapshot cannot be reconstructed safely, so stop rather than retrying
    // an operation that can never produce a valid conflict record.
    const missingBaseSnapshot = errorMessage.includes("Missing base_payload");

    if (missingBaseSnapshot) {
      await markOperationFailed(db, operation.id, errorMessage);
      await updateLocalSyncError(db, operation, errorMessage, true);
    } else {
      await scheduleRetry(db, operation, error);
      const permanentlyFailed = operation.retry_count + 1 >= MAX_RETRIES;
      await updateLocalSyncError(
        db,
        operation,
        errorMessage,
        permanentlyFailed,
      );
    }

    return {
      success: false,
      operationId: operation.id,
      entityType: operation.entity_type,
      entityId: operation.entity_id,
      error: errorMessage,
    };
  }
}

/**
 * Processes all currently eligible queue operations.
 */

export async function processSyncQueue(): Promise<SyncResult> {
  const db = await getTaskDatabase();
  const networkState = await NetInfo.fetch();

  const isOnline =
    networkState.isConnected === true &&
    networkState.isInternetReachable !== false;

  if (!isOnline) {
    console.log(
      "[SyncProcessor] Device is offline. Keeping operations in the queue.",
    );

    return {
      total: 0,
      successful: 0,
      failed: 0,
      skipped: 0,
    };
  }
  const startedAt = Date.now();

  // Read the locally persisted session. The network listener is started only
  // after AuthProvider restores authentication, but this guard also protects
  // against logout or an early listener event.
  const {
    data: { session },
    error: authError,
  } = await supabase.auth.getSession();

  const result: SyncResult = {
    total: 0,
    successful: 0,
    failed: 0,
    skipped: 0,
  };

  if (authError || !session?.user) {
    console.log(
      "[SyncProcessor] Skipping synchronization: no authenticated session.",
    );

    return result;
  }

  const user = session.user;

  await recoverStuckOperations(db);

  const eligibleCount = await getEligibleOperationCount(db, user.id);
  logSyncStarted(eligibleCount);

  // Continue until no more immediately eligible operations exist.
  while (true) {
    const operations = await getEligibleOperations(db, user.id, BATCH_SIZE);

    if (operations.length === 0) {
      break;
    }

    for (const operation of operations) {
      result.total += 1;

      const operationResult = await processOneOperation(db, operation);

      if (operationResult.success) {
        result.successful += 1;
      } else {
        result.failed += 1;
      }
    }
  }

  logSyncCompleted(
    result.successful,
    result.failed,
    result.skipped,
    Date.now() - startedAt,
  );

  return result;
}
