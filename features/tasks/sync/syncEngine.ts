import type { SyncResult } from "./sync.types";

import { processSyncQueue } from "./syncProcessor";

import { clearSyncError, setSyncCompleted, setSyncState } from "./syncStatus";

/**
 * Keeps track of the currently running sync operation.
 *
 * This prevents multiple parts of the app from starting
 * duplicate synchronization processes simultaneously.
 */
let syncPromise: Promise<SyncResult> | null = null;

/**
 * Returns whether synchronization is currently running.
 */
export function isSyncRunning(): boolean {
  return syncPromise !== null;
}

/**
 * Executes one synchronization run.
 *
 * 1. Changes status to syncing.
 * 2. Processes pending SQLite queue operations.
 * 3. Updates the global sync status.
 * 4. Returns the synchronization result.
 */
async function executeSync(): Promise<SyncResult> {
  setSyncState("syncing");
  clearSyncError();

  try {
    const result = await processSyncQueue();

    if (result.failed > 0) {
      setSyncState("error");
    } else {
      setSyncCompleted(result);
    }

    return result;
  } catch (error) {
    setSyncState("error");

    console.error("[SyncEngine] Synchronization failed:", error);

    throw error;
  }
}

/**
 * Starts synchronization.
 *
 * If synchronization is already running, returns the existing
 * promise instead of starting another process.
 */
export function syncNow(): Promise<SyncResult> {
  if (syncPromise) {
    return syncPromise;
  }

  syncPromise = executeSync().finally(() => {
    syncPromise = null;
  });

  return syncPromise;
}
