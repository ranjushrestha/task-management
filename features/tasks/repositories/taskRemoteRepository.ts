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

export type RemoteTaskRecord = RemoteTaskPayload & { version: number };

const TASK_TABLE = "tasks";

/**
 * Creates or replaces a task on Supabase.
 *
 * Upsert makes retrying a CREATE operation safer because
 * the task ID remains the same.
 */
export async function createRemoteTask(
  task: RemoteTaskPayload,
): Promise<number> {
  const { data, error } = await supabase
    .from(TASK_TABLE)
    .upsert(task, { onConflict: "id" })
    .select("version")
    .single();

  if (error) throw error;
  if (typeof data?.version !== "number") {
    throw new Error("Task CREATE did not return a valid server version.");
  }
  return data.version;
}

/**
 * Updates an existing remote task.
 */
export interface VersionUpdateResult<T> {
  status: "success" | "conflict" | "not_found" | "unauthorized";
  data: T | null;
  version: number | null;
}

export type TaskUpdateFields = Partial<
  Pick<
    RemoteTaskPayload,
    | "title"
    | "description"
    | "priority"
    | "status"
    | "category"
    | "due_date"
    | "reminder_at"
    | "estimated_hours"
    | "completed_at"
  >
>;

export async function updateRemoteTask(
  taskId: string,
  baseVersion: number,
  updates: TaskUpdateFields,
): Promise<VersionUpdateResult<RemoteTaskRecord>> {
  const allowedFields: (keyof TaskUpdateFields)[] = [
    "title",
    "description",
    "priority",
    "status",
    "category",
    "due_date",
    "reminder_at",
    "estimated_hours",
    "completed_at",
  ];

  const changes = Object.fromEntries(
    Object.entries(updates).filter(([key]) =>
      allowedFields.includes(key as keyof TaskUpdateFields),
    ),
  );

  if (Object.keys(changes).length === 0) {
    throw new Error("No valid task update fields provided.");
  }

  const { data, error } = await supabase.rpc("update_task_with_version", {
    p_task_id: taskId,
    p_base_version: baseVersion,
    p_changes: changes,
  });

  if (error) {
    console.error("[Task Sync] RPC error:", error);
    throw error;
  }

  console.log("[Task Sync] RPC result:", data);

  return data as VersionUpdateResult<RemoteTaskRecord>;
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
): Promise<RemoteTaskRecord | null> {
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
      completed_at,
      version
      `,
    )
    .eq("id", taskId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data as RemoteTaskRecord | null;
}

export async function getRemoteTasksForUser(
  userId: string,
): Promise<RemoteTaskRecord[]> {
  const pageSize = 1000;
  let from = 0;
  const tasks: RemoteTaskRecord[] = [];

  while (true) {
    const { data, error } = await supabase
      .from(TASK_TABLE)
      .select(
        `id,user_id,title,description,priority,status,category,
         due_date,reminder_at,estimated_hours,created_at,updated_at,completed_at,version`,
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) throw error;

    const page = (data ?? []) as RemoteTaskRecord[];
    tasks.push(...page);

    if (page.length < pageSize) break;

    from += pageSize;
  }

  return tasks;
}
