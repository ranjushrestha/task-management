import * as SQLite from "expo-sqlite";

import type { SyncQueueItem } from "./sync.types";

import { logOperationRetried } from "./syncLogger";

const BASE_DELAY_MS = 5_000; // 5 seconds
const MAX_DELAY_MS = 5 * 60 * 1_000; // 5 minutes
const MAX_RETRIES = 5;

/**
 * Calculates the delay before the next retry.
 *
 * Retry 1: 5 seconds
 * Retry 2: 10 seconds
 * Retry 3: 20 seconds
 * Retry 4: 40 seconds
 * Retry 5: 80 seconds
 *
 * Delay never exceeds MAX_DELAY_MS.
 */
export function calculateRetryDelay(retryCount: number): number {
  const safeRetryCount = Math.max(1, retryCount);

  const delay = BASE_DELAY_MS * Math.pow(2, safeRetryCount - 1);

  return Math.min(delay, MAX_DELAY_MS);
}

/**
 * Calculates the next retry timestamp.
 */
export function calculateNextRetryAt(retryCount: number): string {
  const delay = calculateRetryDelay(retryCount);

  return new Date(Date.now() + delay).toISOString();
}

/**
 * Determines whether another retry is allowed.
 */
export function canRetry(retryCount: number): boolean {
  return retryCount < MAX_RETRIES;
}

/**
 * Schedules a failed operation for retry.
 *
 * Retryable operations return to PENDING.
 * Operations that exceed MAX_RETRIES become FAILED.
 */
export async function scheduleRetry(
  db: SQLite.SQLiteDatabase,
  operation: SyncQueueItem,
  error: unknown,
): Promise<boolean> {
  const nextRetryCount = operation.retry_count + 1;

  const now = new Date().toISOString();

  // No more retries are allowed.
  if (!canRetry(nextRetryCount)) {
    const result = await db.runAsync(
      `UPDATE sync_queue
       SET
         status = 'FAILED',
         retry_count = ?,
         last_error = ?,
         next_retry_at = NULL,
         processing_started_at = NULL,
         updated_at = ?
       WHERE id = ?
         AND status = 'PROCESSING'`,
      nextRetryCount,
      getErrorMessage(error),
      now,
      operation.id,
    );

    return result.changes === 1;
  }

  const nextRetryAt = calculateNextRetryAt(nextRetryCount);

  const errorMessage = getErrorMessage(error);

  const result = await db.runAsync(
    `UPDATE sync_queue
     SET
       status = 'PENDING',
       retry_count = ?,
       next_retry_at = ?,
       last_error = ?,
       processing_started_at = NULL,
       updated_at = ?
     WHERE id = ?
       AND status = 'PROCESSING'`,
    nextRetryCount,
    nextRetryAt,
    errorMessage,
    now,
    operation.id,
  );

  if (result.changes === 1) {
    logOperationRetried(operation.id, nextRetryCount, nextRetryAt, error);
  }

  return result.changes === 1;
}

/**
 * Returns operations whose retry time has arrived.
 */
export async function getRetryableOperations(
  db: SQLite.SQLiteDatabase,
  limit = 50,
): Promise<SyncQueueItem[]> {
  const now = new Date().toISOString();

  return db.getAllAsync<SyncQueueItem>(
    `SELECT queue.*
     FROM sync_queue AS queue
     WHERE queue.status = 'PENDING'
       AND queue.next_retry_at IS NOT NULL
       AND queue.next_retry_at <= ?
       AND (
         queue.depends_on_operation_id IS NULL
         OR EXISTS (
           SELECT 1
           FROM sync_queue AS dependency
           WHERE dependency.id = queue.depends_on_operation_id
             AND dependency.status = 'COMPLETED'
         )
       )
     ORDER BY queue.next_retry_at ASC
     LIMIT ?`,
    now,
    limit,
  );
}

/**
 * Converts unknown errors into readable messages.
 */
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  if (error == null) {
    return "Unknown synchronization error";
  }

  try {
    return JSON.stringify(error);
  } catch {
    return "Unknown synchronization error";
  }
}
