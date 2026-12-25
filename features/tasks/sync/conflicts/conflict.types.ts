export type ConflictEntityType = "task" | "subtask" | "comment";
export type ConflictStatus = "OPEN" | "RESOLVED_LOCAL" | "RESOLVED_SERVER" | "RESOLVED_MERGED";
export type ConflictChoice = "LOCAL" | "SERVER" | "CUSTOM";

export interface SyncConflictRecord {
  id: string;
  entity_type: ConflictEntityType;
  entity_id: string;
  user_id: string;
  base_version: number;
  local_version: number;
  server_version: number;
  base_payload: string;
  local_payload: string;
  server_payload: string;
  conflicting_fields: string;
  status: ConflictStatus;
  resolution_payload: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface ParsedSyncConflict extends Omit<SyncConflictRecord, "base_payload" | "local_payload" | "server_payload" | "conflicting_fields" | "resolution_payload"> {
  base_payload: Record<string, unknown>;
  local_payload: Record<string, unknown>;
  server_payload: Record<string, unknown>;
  conflicting_fields: string[];
  resolution_payload: Record<string, unknown> | null;
}

export interface MergeResult {
  merged: Record<string, unknown>;
  conflictingFields: string[];
  automaticallyMergedFields: string[];
}
