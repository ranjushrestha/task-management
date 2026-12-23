export type ActivitySyncStatus = "synced" | "pending" | "syncing" | "failed";

export interface TaskActivity {
  id: string;
  task_id: string;
  user_id: string;
  action: string;
  description: string;
  created_at: string;

  // SQLite synchronization metadata
  sync_status: ActivitySyncStatus;
  local_version: number;
  server_version: number;
  is_deleted: number;
  last_sync_error: string | null;
}

export interface CreateActivityInput {
  task_id: string;
  user_id: string;
  action: string;
  description: string;
}

export interface ActivityCreatePayload {
  id: string;
  task_id: string;
  user_id: string;
  action: string;
  description: string;
  created_at: string;
}
