import { supabase } from "../../../lib/supabase";

import type { Subtask } from "../types/subtask.types";

/**
 * Fields stored in the remote subtasks table.
 */
export type RemoteSubtaskPayload = Pick<
  Subtask,
  "id" | "task_id" | "title" | "is_completed" | "created_at" | "updated_at"
>;

const SUBTASK_TABLE = "subtasks";

/**
 * Creates or replaces a remote subtask.
 */
export async function createRemoteSubtask(
  subtask: RemoteSubtaskPayload,
): Promise<void> {
  const { error } = await supabase.from(SUBTASK_TABLE).upsert(subtask, {
    onConflict: "id",
  });

  if (error) {
    throw error;
  }
}

/**
 * Updates a remote subtask.
 */
export async function updateRemoteSubtask(
  subtaskId: string,
  updates: Partial<
    Pick<RemoteSubtaskPayload, "title" | "is_completed" | "task_id">
  >,
): Promise<void> {
  const { error } = await supabase
    .from(SUBTASK_TABLE)
    .update(updates)
    .eq("id", subtaskId);

  if (error) {
    throw error;
  }
}

/**
 * Deletes a remote subtask.
 */
export async function deleteRemoteSubtask(subtaskId: string): Promise<void> {
  const { error } = await supabase
    .from(SUBTASK_TABLE)
    .delete()
    .eq("id", subtaskId);

  if (error) {
    throw error;
  }
}

/**
 * Fetches all subtasks belonging to a task.
 */
export async function getRemoteSubtasks(
  taskId: string,
): Promise<RemoteSubtaskPayload[]> {
  const { data, error } = await supabase
    .from(SUBTASK_TABLE)
    .select("id, task_id, title, is_completed, created_at")
    .eq("task_id", taskId)
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as RemoteSubtaskPayload[];
}
