import type { LocalSyncStatus } from "./task.types";

export interface Subtask {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  created_at: string;
  updated_at: string;

  // SQLite-only fields
  sync_status: LocalSyncStatus;
  local_version: number;
  server_version: number;
  is_deleted: number;
}

export interface SubtaskCreatePayload {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  created_at: string;
  updated_at: string;
}

export type SubtaskUpdatePayload = Partial<
  Pick<SubtaskCreatePayload, "title" | "is_completed" | "updated_at">
>;
