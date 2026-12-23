import * as SQLite from "expo-sqlite";

import type { SyncQueueItem } from "./sync.types";

import { logOperationRetried } from "./syncLogger";

const BASE_DELAY_MS = 5_000;
const MAX_DELAY_MS = 5 * 60 * 1_000;
const MAX_RETRIES = 5;

/**
 * Calculates exponential backoff delay.
 */
export function calculateRetryDelay(retryCount: number): number {
  const safeRetryCount = Math.max(1, retryCount);

  return Math.min(
    BASE_DELAY_MS * Math.pow(2, safeRetryCount - 1),
    MAX_DELAY_MS,
  );
}

/**
 * Calculates the next retry timestamp.
 */
export function calculateNextRetryAt(retryCount: number): string {
  return new Date(Date.now() + calculateRetryDelay(retryCount)).toISOString();
}

/**
 * Checks whether another retry is allowed.
 */
export function canRetry(retryCount: number): boolean {
  return retryCount < MAX_RETRIES;
}

/**
 * Updates a failed queue operation and schedules its retry.
 *
 * After MAX_RETRIES, the operation becomes permanently FAILED.
 */
export async function scheduleRetry(
  db: SQLite.SQLiteDatabase,
  operation: SyncQueueItem,
  error: unknown,
): Promise<boolean> {
  const nextRetryCount = operation.retry_count + 1;
  const now = new Date().toISOString();
  const errorMessage = getErrorMessage(error);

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
      errorMessage,
      now,
      operation.id,
    );

    return result.changes === 1;
  }

  const nextRetryAt = calculateNextRetryAt(nextRetryCount);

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
 * Retrieves operations that are ready to execute.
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
    now,
    limit,
  );
}

/**
 * Converts an unknown error into a readable message.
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
