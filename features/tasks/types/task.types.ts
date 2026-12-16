export type TaskPriority = "low" | "medium" | "high" | "critical";

export type TaskStatus = "todo" | "in_progress" | "completed";

export type TaskCategory = "personal" | "work" | "other";

export interface Task {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  category: TaskCategory;
  due_date?: string | null;
  reminder_at?: string | null;
  estimated_hours?: number | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export type CreateTaskInput = Omit<
  Task,
  "id" | "user_id" | "created_at" | "updated_at" | "completed_at"
>;

export type UpdateTaskInput = Partial<CreateTaskInput>;
