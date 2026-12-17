export type TaskPriority = "low" | "medium" | "high" | "critical";

export type TaskStatus = "todo" | "in_progress" | "completed";

export type TaskCategory = "personal" | "work" | "other";

export interface Subtask {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  created_at: string;
  updated_at: string;
}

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

export interface TaskComment {
  id: string;
  task_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export type CreateTaskInput = Omit<
  Task,
  "id" | "user_id" | "created_at" | "updated_at" | "completed_at"
> & {
  subtasks: string[];
};

export type UpdateTaskInput = Partial<CreateTaskInput>;

export interface TaskActivity {
  id: string;
  task_id: string;
  user_id: string;
  action: string;
  description: string;
  created_at: string;
}
