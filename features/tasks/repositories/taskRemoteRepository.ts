import { supabase } from "../../../lib/supabase";

import type { Task } from "../types/task.types";

/**
 * Fields that are actually stored in the Supabase tasks table.
 * SQLite-only synchronization fields are intentionally excluded.
 */
export type RemoteTaskPayload = Pick<
  Task,
  | "id"
  | "user_id"
  | "title"
  | "description"
  | "priority"
  | "status"
  | "category"
  | "due_date"
  | "reminder_at"
  | "estimated_hours"
  | "created_at"
  | "updated_at"
  | "completed_at"
>;

const TASK_TABLE = "tasks";

/**
 * Creates or replaces a task on Supabase.
 *
 * Upsert makes retrying a CREATE operation safer because
 * the task ID remains the same.
 */
export async function createRemoteTask(task: RemoteTaskPayload): Promise<void> {
  const { error } = await supabase.from(TASK_TABLE).upsert(task, {
    onConflict: "id",
  });

  if (error) {
    throw error;
  }
}

/**
 * Updates an existing remote task.
 */
export async function updateRemoteTask(
  taskId: string,
  updates: Partial<Omit<RemoteTaskPayload, "id" | "user_id" | "created_at">>,
): Promise<void> {
  const { error } = await supabase
    .from(TASK_TABLE)
    .update(updates)
    .eq("id", taskId);

  if (error) {
    throw error;
  }
}

/**
 * Deletes a remote task.
 *
 * Child records must be deleted first if your foreign keys
 * use ON DELETE RESTRICT.
 */
export async function deleteRemoteTask(taskId: string): Promise<void> {
  const { error } = await supabase.from(TASK_TABLE).delete().eq("id", taskId);

  if (error) {
    throw error;
  }
}

/**
 * Fetches one remote task.
 */
export async function getRemoteTask(
  taskId: string,
): Promise<RemoteTaskPayload | null> {
  const { data, error } = await supabase
    .from(TASK_TABLE)
    .select(
      `
      id,
      user_id,
      title,
      description,
      priority,
      status,
      category,
      due_date,
      reminder_at,
      estimated_hours,
      created_at,
      updated_at,
      completed_at
      `,
    )
    .eq("id", taskId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as RemoteTaskPayload | null;
}

export async function getRemoteTasksForUser(
  userId: string,
): Promise<RemoteTaskPayload[]> {
  const pageSize = 1000;
  let from = 0;
  const tasks: RemoteTaskPayload[] = [];

  while (true) {
    const { data, error } = await supabase
      .from(TASK_TABLE)
      .select(
        `id,user_id,title,description,priority,status,category,
         due_date,reminder_at,estimated_hours,created_at,updated_at,completed_at`,
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) throw error;

    const page = (data ?? []) as RemoteTaskPayload[];
    tasks.push(...page);

    if (page.length < pageSize) break;

    from += pageSize;
  }

  return tasks;
}
