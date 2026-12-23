export type TaskPriority = "low" | "medium" | "high" | "critical";
export type TaskStatus = "todo" | "in_progress" | "completed";
export type TaskCategory = "personal" | "work" | "other";

export type LocalSyncStatus = "synced" | "pending" | "syncing" | "failed";

export interface Task {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  category: TaskCategory;
  due_date: string | null;
  reminder_at: string | null;
  estimated_hours: number | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;

  // SQLite-only fields
  sync_status: LocalSyncStatus;
  local_version: number;
  server_version: number;
  server_updated_at: string | null;
  is_deleted: number;
  last_sync_error: string | null;
}

export interface CreateTaskInput {
  title: string;
  description?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  category: TaskCategory;
  due_date?: string | null;
  reminder_at?: string | null;
  estimated_hours?: number | null;
  subtasks: string[];
}

export type UpdateTaskInput = Partial<CreateTaskInput>;

export type TaskCreatePayload = Omit<
  Task,
  | "sync_status"
  | "local_version"
  | "server_version"
  | "server_updated_at"
  | "is_deleted"
  | "last_sync_error"
>;

export type TaskUpdatePayload = Partial<
  Pick<
    TaskCreatePayload,
    | "title"
    | "description"
    | "priority"
    | "status"
    | "category"
    | "due_date"
    | "reminder_at"
    | "estimated_hours"
    | "updated_at"
    | "completed_at"
  >
>;

export interface TaskActivity {
  id: string;
  task_id: string;
  user_id: string;
  action: string;
  description: string;
  created_at: string;
}
