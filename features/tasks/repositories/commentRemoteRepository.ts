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
  updates: Partial<Pick<RemoteCommentPayload, "content" | "updated_at">>,
): Promise<void> {
  const { error } = await supabase
    .from(COMMENT_TABLE)
    .update(updates)
    .eq("id", commentId);

  if (error) {
    throw error;
  }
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
