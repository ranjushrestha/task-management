import { supabase } from "../../../lib/supabase";

import type { TaskComment } from "../types/comment.types";

/**
 * Fields stored in the remote task_comments table.
 */
export type RemoteCommentPayload = Pick<
  TaskComment,
  "id" | "task_id" | "user_id" | "content" | "created_at" | "updated_at"
>;

export type RemoteCommentRecord = RemoteCommentPayload & { version: number };

const COMMENT_TABLE = "task_comments";

export interface CommentVersionUpdateResult {
  status: "success" | "conflict" | "not_found" | "unauthorized";
  version: number | null;
  data: RemoteCommentRecord | null;
}

/**
 * Creates or replaces a remote comment.
 */
export async function createRemoteComment(
  comment: RemoteCommentPayload,
): Promise<number> {
  const { data, error } = await supabase
    .from(COMMENT_TABLE)
    .upsert(comment, { onConflict: "id" })
    .select("version")
    .single();

  if (error) throw error;
  if (typeof data?.version !== "number") {
    throw new Error("Comment CREATE did not return a valid server version.");
  }
  return data.version;
}

/**
 * Updates a remote comment.
 */
export async function updateRemoteComment(
  commentId: string,
  baseVersion: number,
  updates: Partial<Pick<RemoteCommentPayload, "content">>,
): Promise<CommentVersionUpdateResult> {
  const { data, error } = await supabase.rpc(
    "update_task_comment_with_version",
    {
      p_comment_id: commentId,
      p_base_version: baseVersion,
      p_changes: updates,
    },
  );

  if (error) {
    throw error;
  }

  return data as CommentVersionUpdateResult;
}

/**
 * Deletes a remote comment.
 */
export async function deleteRemoteComment(commentId: string): Promise<void> {
  const { error } = await supabase
    .from(COMMENT_TABLE)
    .delete()
    .eq("id", commentId);

  if (error) {
    throw error;
  }
}

/**
 * Fetches all comments belonging to a task.
 */
export async function getRemoteComments(
  taskId: string,
): Promise<RemoteCommentRecord[]> {
  const { data, error } = await supabase
    .from(COMMENT_TABLE)
    .select("id, task_id, user_id, content, created_at, updated_at, version")
    .eq("task_id", taskId)
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as RemoteCommentRecord[];
}

export async function getRemoteCommentsForTasks(
  taskIds: string[],
): Promise<RemoteCommentRecord[]> {
  const results: RemoteCommentRecord[] = [];
  const chunkSize = 100;
  const pageSize = 1000;

  for (let i = 0; i < taskIds.length; i += chunkSize) {
    const taskIdChunk = taskIds.slice(i, i + chunkSize);
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from(COMMENT_TABLE)
        .select("id,task_id,user_id,content,created_at,updated_at,version")
        .in("task_id", taskIdChunk)
        .order("created_at", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) throw error;

      const page = (data ?? []) as RemoteCommentRecord[];
      results.push(...page);

      if (page.length < pageSize) break;

      from += pageSize;
    }
  }

  return results;
}
