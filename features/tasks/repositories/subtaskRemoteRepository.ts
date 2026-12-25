import { supabase } from "../../../lib/supabase";
import type { Subtask } from "../types/subtask.types";

/**
 * Fields stored in the remote subtasks table.
 */
export type RemoteSubtaskPayload = Pick<
  Subtask,
  "id" | "task_id" | "title" | "is_completed" | "created_at" | "updated_at"
>;

export interface SubtaskVersionUpdateResult {
  status: "success" | "conflict" | "not_found" | "unauthorized";
  version: number | null;
  data: RemoteSubtaskPayload | null;
}

const SUBTASK_TABLE = "subtasks";

export async function createRemoteSubtask(
  subtask: RemoteSubtaskPayload,
): Promise<void> {
  const { error } = await supabase.from(SUBTASK_TABLE).upsert(subtask, {
    onConflict: "id",
  });

  if (error) throw error;
}

export async function updateRemoteSubtask(
  subtaskId: string,
  baseVersion: number,
  updates: Partial<Pick<RemoteSubtaskPayload, "title" | "is_completed">>,
): Promise<SubtaskVersionUpdateResult> {
  const { data, error } = await supabase.rpc("update_subtask_with_version", {
    p_subtask_id: subtaskId,
    p_base_version: baseVersion,
    p_changes: updates,
  });

  if (error) throw error;

  return data as SubtaskVersionUpdateResult;
}

export async function deleteRemoteSubtask(subtaskId: string): Promise<void> {
  const { error } = await supabase
    .from(SUBTASK_TABLE)
    .delete()
    .eq("id", subtaskId);

  if (error) throw error;
}

export async function getRemoteSubtasks(
  taskId: string,
): Promise<RemoteSubtaskPayload[]> {
  const { data, error } = await supabase
    .from(SUBTASK_TABLE)
    .select("id, task_id, title, is_completed, created_at, updated_at")
    .eq("task_id", taskId)
    .order("created_at", { ascending: true });

  if (error) throw error;

  return (data ?? []) as RemoteSubtaskPayload[];
}

export async function getRemoteSubtasksForTasks(
  taskIds: string[],
): Promise<RemoteSubtaskPayload[]> {
  const results: RemoteSubtaskPayload[] = [];
  const chunkSize = 100;
  const pageSize = 1000;

  for (let i = 0; i < taskIds.length; i += chunkSize) {
    const taskIdChunk = taskIds.slice(i, i + chunkSize);
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from(SUBTASK_TABLE)
        .select("id,task_id,title,is_completed,created_at,updated_at")
        .in("task_id", taskIdChunk)
        .order("created_at", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) throw error;

      const page = (data ?? []) as RemoteSubtaskPayload[];
      results.push(...page);

      if (page.length < pageSize) break;

      from += pageSize;
    }
  }

  return results;
}
