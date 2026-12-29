import * as SQLite from "expo-sqlite";

import type { SyncQueueItem } from "./sync.types";

/**
 * Retrieves all pending synchronization operations.
 *
 * Oldest operations are returned first.
 */
export async function getPendingOperations(
  db: SQLite.SQLiteDatabase,
  limit = 50,
): Promise<SyncQueueItem[]> {
  return db.getAllAsync<SyncQueueItem>(
    `SELECT *
     FROM sync_queue
     WHERE status = 'PENDING'
     ORDER BY created_at ASC
     LIMIT ?`,
    limit,
  );
}

/**
 * Counts currently eligible operations for accurate sync-start logging.
 */
export async function getEligibleOperationCount(
  db: SQLite.SQLiteDatabase,
  userId: string,
): Promise<number> {
  const now = new Date().toISOString();
  const result = await db.getFirstAsync<{ total: number }>(
    `SELECT COUNT(*) AS total
     FROM sync_queue AS queue
     WHERE queue.status = 'PENDING'
       AND queue.user_id = ?
       AND (
         (
           queue.resolution_conflict_id IS NOT NULL
           AND EXISTS (
             SELECT 1
             FROM sync_conflicts AS resolution
             WHERE resolution.id = queue.resolution_conflict_id
               AND resolution.entity_type = queue.entity_type
               AND resolution.entity_id = queue.entity_id
               AND resolution.user_id = queue.user_id
               AND resolution.status = 'OPEN'
           )
         )
         OR (
           queue.resolution_conflict_id IS NULL
           AND (
             queue.entity_type = 'activity'
             OR NOT EXISTS (
               SELECT 1
               FROM sync_conflicts AS conflict
               WHERE conflict.entity_type = queue.entity_type
                 AND conflict.entity_id = queue.entity_id
                 AND conflict.user_id = queue.user_id
                 AND conflict.status = 'OPEN'
             )
           )
         )
       )
       AND (queue.next_retry_at IS NULL OR queue.next_retry_at <= ?)
       AND (
         queue.depends_on_operation_id IS NULL
         OR EXISTS (
           SELECT 1
           FROM sync_queue AS dependency
           WHERE dependency.id = queue.depends_on_operation_id
             AND dependency.status = 'COMPLETED'
         )
       )`,
    userId,
    now,
  );
  return result?.total ?? 0;
}

/**
 * Retrieves operations that are ready to synchronize.
 *
 * Includes new operations and retry-scheduled operations (which are returned
 * to PENDING by the retry scheduler). Excludes ordinary operations for entities
 * with an OPEN conflict, but allows the specifically linked resolution UPDATE.
 * Only retrieves operations belonging to the authenticated user.
 */
export async function getEligibleOperations(
  db: SQLite.SQLiteDatabase,
  userId: string,
  limit = 50,
): Promise<SyncQueueItem[]> {
  const now = new Date().toISOString();

  return db.getAllAsync<SyncQueueItem>(
    `SELECT queue.*
     FROM sync_queue AS queue
     WHERE queue.status = 'PENDING'
       AND queue.user_id = ?
       AND (
         (
           queue.resolution_conflict_id IS NOT NULL
           AND EXISTS (
             SELECT 1
             FROM sync_conflicts AS resolution
             WHERE resolution.id = queue.resolution_conflict_id
               AND resolution.entity_type = queue.entity_type
               AND resolution.entity_id = queue.entity_id
               AND resolution.user_id = queue.user_id
               AND resolution.status = 'OPEN'
           )
         )
         OR (
           queue.resolution_conflict_id IS NULL
           AND (
             queue.entity_type = 'activity'
             OR NOT EXISTS (
               SELECT 1
               FROM sync_conflicts AS conflict
               WHERE conflict.entity_type = queue.entity_type
                 AND conflict.entity_id = queue.entity_id
                 AND conflict.user_id = queue.user_id
                 AND conflict.status = 'OPEN'
             )
           )
         )
       )
       AND (
         queue.next_retry_at IS NULL
         OR queue.next_retry_at <= ?
       )
       AND (
         queue.depends_on_operation_id IS NULL
         OR EXISTS (
           SELECT 1
           FROM sync_queue AS dependency
           WHERE dependency.id = queue.depends_on_operation_id
             AND dependency.status = 'COMPLETED'
         )
       )
     ORDER BY queue.created_at ASC
     LIMIT ?`,
    userId,
    now,
    limit,
  );
}

/**
 * Marks a pending queue operation as PROCESSING.
 *
 * Returns true if successfully claimed.
 * Returns false if the operation is missing or no longer PENDING.
 */
export async function markOperationProcessing(
  db: SQLite.SQLiteDatabase,
  operationId: string,
): Promise<boolean> {
  const now = new Date().toISOString();

  const result = await db.runAsync(
    `UPDATE sync_queue
     SET
       status = 'PROCESSING',
       processing_started_at = ?,
       updated_at = ?,
       last_error = NULL
     WHERE id = ?
       AND status = 'PENDING'`,
    now,
    now,
    operationId,
  );

  return result.changes === 1;
}

/**
 * Marks a successfully synchronized operation as COMPLETED.
 *
 * Only PROCESSING operations can be completed.
 */
export async function markOperationComplete(
  db: SQLite.SQLiteDatabase,
  operationId: string,
): Promise<boolean> {
  const now = new Date().toISOString();

  const result = await db.runAsync(
    `UPDATE sync_queue
     SET
       status = 'COMPLETED',
       completed_at = ?,
       updated_at = ?,
       last_error = NULL
     WHERE id = ?
       AND status = 'PROCESSING'`,
    now,
    now,
    operationId,
  );

  return result.changes === 1;
}

/**
 * Marks a processing operation as FAILED.
 *
 * Increases retry_count and records the error.
 */
export async function markOperationFailed(
  db: SQLite.SQLiteDatabase,
  operationId: string,
  errorMessage: string,
): Promise<boolean> {
  const now = new Date().toISOString();

  const result = await db.runAsync(
    `UPDATE sync_queue
     SET
       status = 'FAILED',
       retry_count = retry_count + 1,
       last_error = ?,
       updated_at = ?,
       processing_started_at = NULL
     WHERE id = ?
       AND status = 'PROCESSING'`,
    errorMessage,
    now,
    operationId,
  );

  return result.changes === 1;
}

/**
 * Marks a queued operation as blocked by an unresolved version conflict.
 */
export async function markOperationBlockedByConflict(
  db: SQLite.SQLiteDatabase,
  operationId: string,
  errorMessage: string,
): Promise<boolean> {
  const now = new Date().toISOString();
  const result = await db.runAsync(
    `UPDATE sync_queue
     SET status = 'FAILED',
         last_error = ?,
         next_retry_at = NULL,
         processing_started_at = NULL,
         updated_at = ?
     WHERE id = ? AND status = 'PENDING'`,
    errorMessage,
    now,
    operationId,
  );
  return result.changes === 1;
}

/**
 * Recovers operations stuck in PROCESSING.
 *
 * Operations processing longer than the timeout
 * are returned to PENDING.
 *
 * Returns the number of recovered operations.
 */
export async function recoverStuckOperations(
  db: SQLite.SQLiteDatabase,
  timeoutMinutes = 5,
): Promise<number> {
  if (timeoutMinutes <= 0) {
    throw new Error("timeoutMinutes must be greater than zero");
  }

  const now = new Date().toISOString();

  const result = await db.runAsync(
    `UPDATE sync_queue
     SET
       status = 'PENDING',
       processing_started_at = NULL,
       updated_at = ?,
       last_error = 'Recovered after interrupted sync'
     WHERE status = 'PROCESSING'
       AND processing_started_at IS NOT NULL
       AND processing_started_at <= datetime('now', ?)`,
    now,
    `-${timeoutMinutes} minutes`,
  );

  return result.changes;
}
