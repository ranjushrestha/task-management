import type { SyncEntityType, SyncOperationType } from "./sync.types";

export type SyncLogLevel = "INFO" | "WARN" | "ERROR";

export type SyncLogEvent =
  | "SYNC_STARTED"
  | "SYNC_COMPLETED"
  | "SYNC_FAILED"
  | "OPERATION_STARTED"
  | "OPERATION_COMPLETED"
  | "OPERATION_FAILED"
  | "OPERATION_SKIPPED"
  | "OPERATION_RETRIED"
  | "OPERATION_RECOVERED"
  | "DEPENDENCY_BLOCKED"
  | "NETWORK_OFFLINE"
  | "NETWORK_ONLINE"
  | "CONFLICT_DETECTED"
  | "CONFLICT_RESOLVED";

export interface SyncLogDetails {
  operationId?: string;
  entityId?: string;
  entityType?: SyncEntityType;
  operation?: SyncOperationType;
  retryCount?: number;
  message?: string;
  error?: unknown;
  durationMs?: number;
  metadata?: Record<string, unknown>;
}

export interface SyncLogEntry {
  timestamp: string;
  level: SyncLogLevel;
  event: SyncLogEvent;
  message: string;
  details?: SyncLogDetails;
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
    return "Unknown error";
  }

  try {
    return JSON.stringify(error);
  } catch {
    return "An unknown error occurred";
  }
}

/**
 * Creates a structured log entry.
 */
function createLogEntry(
  level: SyncLogLevel,
  event: SyncLogEvent,
  message: string,
  details?: SyncLogDetails,
): SyncLogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    event,
    message,
    details,
  };
}

/**
 * Writes a structured log entry to the console.
 */
function writeLog(entry: SyncLogEntry): void {
  const prefix = `[SYNC][${entry.level}][${entry.event}]`;

  const output = {
    timestamp: entry.timestamp,
    message: entry.message,
    ...entry.details,
  };

  switch (entry.level) {
    case "INFO":
      // console.info(prefix, output);
      break;

    case "WARN":
      // console.warn(prefix, output);
      break;

    case "ERROR":
      // console.error(prefix, output);
      break;
  }
}

/**
 * General synchronization logger.
 */
export function logSync(
  level: SyncLogLevel,
  event: SyncLogEvent,
  message: string,
  details?: SyncLogDetails,
): void {
  const entry = createLogEntry(level, event, message, details);

  writeLog(entry);
}

/**
 * Logs when the synchronization process starts.
 */
export function logSyncStarted(totalOperations: number): void {
  logSync("INFO", "SYNC_STARTED", "Synchronization started", {
    metadata: {
      totalOperations,
    },
  });
}

/**
 * Logs when the synchronization process completes.
 */
export function logSyncCompleted(
  successful: number,
  failed: number,
  skipped: number,
  durationMs: number,
): void {
  logSync(
    failed > 0 ? "WARN" : "INFO",
    "SYNC_COMPLETED",
    "Synchronization completed",
    {
      durationMs,
      metadata: {
        successful,
        failed,
        skipped,
        total: successful + failed + skipped,
      },
    },
  );
}

/**
 * Logs when the entire synchronization process fails.
 */
export function logSyncFailed(error: unknown): void {
  logSync("ERROR", "SYNC_FAILED", "Synchronization process failed", {
    message: getErrorMessage(error),
  });
}

/**
 * Logs when an individual operation starts.
 */
export function logOperationStarted(
  operationId: string,
  entityType: SyncEntityType,
  entityId: string,
  operation: SyncOperationType,
): void {
  logSync(
    "INFO",
    "OPERATION_STARTED",
    `${operation} ${entityType} operation started`,
    {
      operationId,
      entityType,
      entityId,
      operation,
    },
  );
}

/**
 * Logs when an individual operation succeeds.
 */
export function logOperationCompleted(
  operationId: string,
  entityType: SyncEntityType,
  entityId: string,
  operation: SyncOperationType,
  durationMs?: number,
): void {
  logSync(
    "INFO",
    "OPERATION_COMPLETED",
    `${operation} ${entityType} operation completed`,
    {
      operationId,
      entityType,
      entityId,
      operation,
      durationMs,
    },
  );
}

/**
 * Logs when an individual operation fails.
 */
export function logOperationFailed(
  operationId: string,
  entityType: SyncEntityType,
  entityId: string,
  operation: SyncOperationType,
  error: unknown,
  retryCount?: number,
): void {
  logSync(
    "ERROR",
    "OPERATION_FAILED",
    `${operation} ${entityType} operation failed`,
    {
      operationId,
      entityType,
      entityId,
      operation,
      retryCount,
      message: getErrorMessage(error),
    },
  );
}

/**
 * Logs when an operation is skipped.
 */
export function logOperationSkipped(operationId: string, reason: string): void {
  logSync("WARN", "OPERATION_SKIPPED", "Synchronization operation skipped", {
    operationId,
    message: reason,
  });
}

/**
 * Logs when an operation is scheduled for retry.
 */
export function logOperationRetried(
  operationId: string,
  retryCount: number,
  nextRetryAt: string,
  error?: unknown,
): void {
  logSync(
    "WARN",
    "OPERATION_RETRIED",
    "Synchronization operation scheduled for retry",
    {
      operationId,
      retryCount,
      message: error ? getErrorMessage(error) : "Operation scheduled for retry",
      metadata: {
        nextRetryAt,
      },
    },
  );
}

/**
 * Logs when an interrupted operation is recovered.
 */
export function logOperationRecovered(operationId: string): void {
  logSync(
    "WARN",
    "OPERATION_RECOVERED",
    "Interrupted synchronization operation recovered",
    {
      operationId,
    },
  );
}

/**
 * Logs when an operation is blocked by an incomplete dependency.
 */
export function logDependencyBlocked(
  operationId: string,
  dependencyOperationId: string,
): void {
  logSync(
    "WARN",
    "DEPENDENCY_BLOCKED",
    "Operation is waiting for its dependency",
    {
      operationId,
      metadata: {
        dependencyOperationId,
      },
    },
  );
}

/**
 * Logs network connectivity changes.
 */
export function logNetworkStatus(isConnected: boolean): void {
  logSync(
    isConnected ? "INFO" : "WARN",
    isConnected ? "NETWORK_ONLINE" : "NETWORK_OFFLINE",
    isConnected
      ? "Network connection available"
      : "Network connection unavailable",
  );
}

/**
 * Logs when a synchronization conflict is detected.
 */
export function logConflictDetected(
  entityType: SyncEntityType,
  entityId: string,
  baseVersion: number,
  serverVersion: number,
): void {
  logSync(
    "WARN",
    "CONFLICT_DETECTED",
    `Synchronization conflict detected for ${entityType}`,
    {
      entityType,
      entityId,
      metadata: {
        baseVersion,
        serverVersion,
      },
    },
  );
}

/**
 * Logs when a synchronization conflict is resolved.
 */
export function logConflictResolved(
  entityType: SyncEntityType,
  entityId: string,
  resolution: string,
): void {
  logSync(
    "INFO",
    "CONFLICT_RESOLVED",
    `Synchronization conflict resolved for ${entityType}`,
    {
      entityType,
      entityId,
      metadata: {
        resolution,
      },
    },
  );
}
