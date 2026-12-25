import { supabase } from "../../../lib/supabase";
import type { Subtask } from "../types/subtask.types";

/**
 * Fields stored in the remote subtasks table.
 */
export type RemoteSubtaskPayload = Pick<
  Subtask,
  "id" | "task_id" | "title" | "is_completed" | "created_at" | "updated_at"
>;

export type RemoteSubtaskRecord = RemoteSubtaskPayload & { version: number };

export interface SubtaskVersionUpdateResult {
  status: "success" | "conflict" | "not_found" | "unauthorized";
  version: number | null;
  data: RemoteSubtaskRecord | null;
}

const SUBTASK_TABLE = "subtasks";

export async function createRemoteSubtask(
  subtask: RemoteSubtaskPayload,
): Promise<number> {
  const { data, error } = await supabase
    .from(SUBTASK_TABLE)
    .upsert(subtask, { onConflict: "id" })
    .select("version")
    .single();

  if (error) throw error;
  if (typeof data?.version !== "number") {
    throw new Error("Subtask CREATE did not return a valid server version.");
  }
  return data.version;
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
): Promise<RemoteSubtaskRecord[]> {
  const { data, error } = await supabase
    .from(SUBTASK_TABLE)
    .select("id, task_id, title, is_completed, created_at, updated_at, version")
    .eq("task_id", taskId)
    .order("created_at", { ascending: true });

  if (error) throw error;

  return (data ?? []) as RemoteSubtaskRecord[];
}

export async function getRemoteSubtasksForTasks(
  taskIds: string[],
): Promise<RemoteSubtaskRecord[]> {
  const results: RemoteSubtaskRecord[] = [];
  const chunkSize = 100;
  const pageSize = 1000;

  for (let i = 0; i < taskIds.length; i += chunkSize) {
    const taskIdChunk = taskIds.slice(i, i + chunkSize);
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from(SUBTASK_TABLE)
        .select("id,task_id,title,is_completed,created_at,updated_at,version")
        .in("task_id", taskIdChunk)
        .order("created_at", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) throw error;

      const page = (data ?? []) as RemoteSubtaskRecord[];
      results.push(...page);

      if (page.length < pageSize) break;

      from += pageSize;
    }
  }

  return results;
}
