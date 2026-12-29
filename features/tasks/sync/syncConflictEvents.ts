import { DeviceEventEmitter } from "react-native";

export const SYNC_CONFLICT_CHANGED = "SYNC_CONFLICT_CHANGED";

export interface SyncConflictChangedEvent {
  entityType: "task" | "subtask" | "comment";
  entityId: string;
  userId: string;
}

export function emitSyncConflictChanged(event: SyncConflictChangedEvent): void {
  DeviceEventEmitter.emit(SYNC_CONFLICT_CHANGED, event);
}

export function subscribeSyncConflictChanged(
  callback: (event: SyncConflictChangedEvent) => void,
) {
  const subscription = DeviceEventEmitter.addListener(
    SYNC_CONFLICT_CHANGED,
    callback,
  );

  return () => subscription.remove();
}
