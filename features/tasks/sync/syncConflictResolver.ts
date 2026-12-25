import * as SQLite from "expo-sqlite";
import type { SyncEntityType } from "./sync.types";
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

/**
 * Checks whether a local record conflicts with the server record.
 *
 * A conflict exists when the server version has changed
 * since the local operation was created.
 */
export function hasConflict(
  baseVersion: number,
  serverVersion: number,
): boolean {
  return serverVersion > baseVersion;
}

/**
 * Resolves a synchronization conflict using the selected strategy.
 */
export function resolveConflict(
  conflict: SyncConflict,
  strategy: ConflictResolutionStrategy,
): ConflictResolutionResult {
  logConflictDetected(
    conflict.entityType,
    conflict.entityId,
    conflict.baseVersion,
    conflict.serverVersion,
  );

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

/**
 * Keeps the local data and prepares it for another server update.
 */
function resolveLocalWins(conflict: SyncConflict): ConflictResolutionResult {
  logConflictResolved(conflict.entityType, conflict.entityId, "LOCAL_WINS");

  return {
    strategy: "LOCAL_WINS",
    resolved: true,
    data: conflict.localData,
    message: "Local data selected",
  };
}

/**
 * Keeps the latest server data.
 */
function resolveServerWins(conflict: SyncConflict): ConflictResolutionResult {
  logConflictResolved(conflict.entityType, conflict.entityId, "SERVER_WINS");

  return {
    strategy: "SERVER_WINS",
    resolved: true,
    data: conflict.serverData,
    message: "Server data selected",
  };
}

/**
 * Does not automatically choose either version.
 * The application must ask the user to resolve the conflict.
 */
function resolveManual(conflict: SyncConflict): ConflictResolutionResult {
  return {
    strategy: "MANUAL",
    resolved: false,
    data: null,
    message: "Manual conflict resolution required",
  };
}

/**
 * Creates a conflict object from local and server records.
 */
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

export async function saveSyncConflict(
  db: SQLite.SQLiteDatabase,
  conflict: SaveConflictParams,
): Promise<void> {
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
    new Date().toISOString(),
  );
}

export async function markSyncConflictResolved(
  db: SQLite.SQLiteDatabase,
  conflictId: string,
  strategy: Exclude<ConflictResolutionStrategy, "MANUAL">,
  resolutionPayload: Record<string, unknown>,
): Promise<void> {
  const status =
    strategy === "LOCAL_WINS" ? "RESOLVED_LOCAL" : "RESOLVED_SERVER";

  const result = await db.runAsync(
    `UPDATE sync_conflicts
     SET
       status = ?,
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

  logConflictResolved(
    "task", // Replace with the actual entity type if logging here.
    conflictId,
    strategy,
  );
}
