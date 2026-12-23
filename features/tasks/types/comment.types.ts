import type { LocalSyncStatus } from "./task.types";

/**
 * Complete comment stored in local SQLite.
 */
export interface TaskComment {
  id: string;
  task_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;

  // Local synchronization metadata
  sync_status: LocalSyncStatus;
  local_version: number;
  server_version: number;
  server_updated_at: string | null;
  is_deleted: number;
  last_sync_error: string | null;
}

/**
 * Input for creating a comment locally.
 */
export interface CreateCommentInput {
  task_id: string;
  user_id: string;
  content: string;
}

/**
 * Payload sent to Supabase when creating a comment.
 */
export interface CommentCreatePayload {
  id: string;
  task_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

/**
 * Payload sent to Supabase when updating a comment.
 */
export type CommentUpdatePayload = Partial<
  Pick<CommentCreatePayload, "content" | "updated_at">
>;

/**
 * Payload used for remote deletion.
 */
export interface CommentDeletePayload {
  id: string;
}
