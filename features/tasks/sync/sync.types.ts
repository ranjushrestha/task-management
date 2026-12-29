/**
 * Entity types supported by the synchronization system.
 */
export type SyncEntityType = "task" | "subtask" | "comment" | "activity";

/**
 * Operations that can be performed remotely.
 */
export type SyncOperationType = "CREATE" | "UPDATE" | "DELETE";

/**
 * Lifecycle states of a queue operation.
 */
export type SyncQueueStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";

/**
 * Represents one row in the SQLite sync_queue table.
 *
 * These properties match the actual SQLite columns.
 */
export interface SyncQueueItem {
  id: string;

  entity_type: SyncEntityType;
  entity_id: string;
  user_id: string;

  operation: SyncOperationType;

  /**
   * JSON string containing the local entity payload.
   */
  payload: string;

  /** Original entity snapshot before the first queued UPDATE. */
  base_payload: string | null;

  /**
   * Server version on which this operation is based.
   */
  base_version: number;

  status: SyncQueueStatus;

  retry_count: number;
  next_retry_at: string | null;

  created_at: string;
  updated_at: string;

  last_error: string | null;

  idempotency_key: string;

  /** Conflict this UPDATE was created to resolve, if any. */
  resolution_conflict_id: string | null;

  /**
   * Queue operation that must complete before this one.
   */
  depends_on_operation_id: string | null;

  processing_started_at: string | null;
  completed_at: string | null;
}

/**
 * Parsed version of a queue payload.
 */
export interface ParsedSyncQueueItem extends Omit<SyncQueueItem, "payload"> {
  payload: Record<string, unknown>;
}

/**
 * Result returned after processing one queue operation.
 */
export interface SyncOperationResult {
  success: boolean;
  operationId: string;
  entityType: SyncEntityType;
  entityId: string;
  error?: string;
}

/**
 * Overall result of one synchronization run.
 */
export interface SyncResult {
  total: number;
  successful: number;
  failed: number;
  skipped: number;
}

/**
 * Overall synchronization state exposed to the application.
 */
export type SyncState = "idle" | "syncing" | "success" | "error" | "offline";

/**
 * Information about a synchronization error.
 */
export interface SyncError {
  operationId: string;
  entityType: SyncEntityType;
  entityId: string;
  message: string;
  retryCount: number;
}
