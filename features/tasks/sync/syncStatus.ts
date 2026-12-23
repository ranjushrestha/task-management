import type { SyncError, SyncResult, SyncState } from "./sync.types";

/**
 * Current synchronization information shared across the app.
 */
export interface SyncStatusSnapshot {
  state: SyncState;
  lastSyncedAt: string | null;
  error: SyncError | null;
  lastResult: SyncResult | null;
}

/**
 * Initial synchronization state.
 */
const initialSyncStatus: SyncStatusSnapshot = {
  state: "idle",
  lastSyncedAt: null,
  error: null,
  lastResult: null,
};

/**
 * In-memory synchronization status.
 *
 * This is not the sync queue.
 * The actual pending operations remain stored in SQLite.
 */
let syncStatus: SyncStatusSnapshot = { ...initialSyncStatus };

/**
 * Functions registered to receive status changes.
 */
type SyncStatusListener = (status: SyncStatusSnapshot) => void;

const listeners = new Set<SyncStatusListener>();

/**
 * Returns the current synchronization status.
 */
export function getSyncStatus(): SyncStatusSnapshot {
  return { ...syncStatus };
}

/**
 * Notifies all subscribers when the status changes.
 */
function notifyListeners(): void {
  const snapshot = getSyncStatus();

  listeners.forEach((listener) => {
    listener(snapshot);
  });
}

/**
 * Updates one or more synchronization status properties.
 */
export function updateSyncStatus(updates: Partial<SyncStatusSnapshot>): void {
  syncStatus = {
    ...syncStatus,
    ...updates,
  };

  notifyListeners();
}

/**
 * Updates the overall synchronization state.
 */
export function setSyncState(state: SyncState): void {
  updateSyncStatus({ state });
}

/**
 * Stores the latest synchronization error.
 */
export function setSyncError(error: SyncError): void {
  updateSyncStatus({
    state: "error",
    error,
  });
}

/**
 * Clears the current synchronization error.
 */
export function clearSyncError(): void {
  updateSyncStatus({
    error: null,
  });
}

/**
 * Records a successfully completed synchronization run.
 */
export function setSyncCompleted(result: SyncResult): void {
  updateSyncStatus({
    state: "success",
    lastSyncedAt: new Date().toISOString(),
    error: null,
    lastResult: result,
  });
}

/**
 * Records that the device is offline.
 */
export function setSyncOffline(): void {
  updateSyncStatus({
    state: "offline",
  });
}

/**
 * Subscribes to synchronization status changes.
 *
 * Returns an unsubscribe function.
 */
export function subscribeToSyncStatus(
  listener: SyncStatusListener,
): () => void {
  listeners.add(listener);

  // Immediately provide the current status to the new subscriber.
  listener(getSyncStatus());

  return () => {
    listeners.delete(listener);
  };
}

/**
 * Resets the in-memory synchronization status.
 */
export function resetSyncStatus(): void {
  syncStatus = { ...initialSyncStatus };

  notifyListeners();
}
