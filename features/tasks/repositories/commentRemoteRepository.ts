import { supabase } from "../../../lib/supabase";

import type { TaskComment } from "../types/comment.types";

/**
 * Fields stored in the remote task_comments table.
 */
export type RemoteCommentPayload = Pick<
  TaskComment,
  "id" | "task_id" | "user_id" | "content" | "created_at" | "updated_at"
>;

const COMMENT_TABLE = "task_comments";

export interface CommentVersionUpdateResult {
  status: "success" | "conflict" | "not_found" | "unauthorized";
  version: number | null;
  data: RemoteCommentPayload | null;
}

/**
 * Creates or replaces a remote comment.
 */
export async function createRemoteComment(
  comment: RemoteCommentPayload,
): Promise<void> {
  const { error } = await supabase.from(COMMENT_TABLE).upsert(comment, {
    onConflict: "id",
  });

  if (error) {
    throw error;
  }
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
): Promise<RemoteCommentPayload[]> {
  const { data, error } = await supabase
    .from(COMMENT_TABLE)
    .select("id, task_id, user_id, content, created_at, updated_at")
    .eq("task_id", taskId)
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as RemoteCommentPayload[];
}

export async function getRemoteCommentsForTasks(
  taskIds: string[],
): Promise<RemoteCommentPayload[]> {
  const results: RemoteCommentPayload[] = [];
  const chunkSize = 100;
  const pageSize = 1000;

  for (let i = 0; i < taskIds.length; i += chunkSize) {
    const taskIdChunk = taskIds.slice(i, i + chunkSize);
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from(COMMENT_TABLE)
        .select("id,task_id,user_id,content,created_at,updated_at")
        .in("task_id", taskIdChunk)
        .order("created_at", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) throw error;

      const page = (data ?? []) as RemoteCommentPayload[];
      results.push(...page);

      if (page.length < pageSize) break;

      from += pageSize;
    }
  }

  return results;
}
