import * as Crypto from "expo-crypto";

import { getTaskDatabase, withTaskTransaction } from "../database/taskDatabase";
import { updateOpenConflictLocalSnapshot } from "../sync/syncConflictResolver";

import { insertActivityInTransaction } from "./activityRepository";

import type { TaskActivity } from "../types/activity.types";

interface LocalComment {
  id: string;
  task_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  sync_status: "synced" | "pending" | "syncing" | "failed";
  local_version: number;
  server_version: number;
}

type QueueOperation = "CREATE" | "UPDATE" | "DELETE";

type TaskDatabase = Awaited<ReturnType<typeof getTaskDatabase>>;

const createId = () => Crypto.randomUUID();

const getNow = () => new Date().toISOString();

//IMP - Immediate sync trigger after mutation

/**
 * Finds an unfinished CREATE operation for an entity.
 */
const getUnfinishedCreate = async (
  db: TaskDatabase,
  entityType: "task" | "comment",
  entityId: string,
) => {
  return db.getFirstAsync<{ id: string; status: string }>(
    `SELECT id, status
     FROM sync_queue
     WHERE entity_type = ?
       AND entity_id = ?
       AND operation = 'CREATE'
       AND status != 'COMPLETED'
     ORDER BY created_at ASC
     LIMIT 1`,
    entityType,
    entityId,
  );
};

/**
 * Records a comment activity inside the current transaction.
 *
 * The activity waits for its parent task CREATE operation
 * if the task has not synced yet.
 */
const recordCommentActivity = async (
  db: TaskDatabase,
  {
    taskId,
    userId,
    action,
    description,
    now,
  }: {
    taskId: string;
    userId: string;
    action: string;
    description: string;
    now: string;
  },
): Promise<void> => {
  const unfinishedTaskCreate = await getUnfinishedCreate(db, "task", taskId);

  const activity: TaskActivity = {
    id: createId(),
    task_id: taskId,
    user_id: userId,
    action,
    description,
    created_at: now,
    sync_status: "pending",
    local_version: 1,
    server_version: 0,
    is_deleted: 0,
    last_sync_error: null,
  };

  await insertActivityInTransaction(
    db,
    activity,
    createId(),
    unfinishedTaskCreate?.id,
  );
};

/**
 * Adds an operation to the sync queue.
 */
const insertQueueOperation = async (
  db: TaskDatabase,
  {
    entityId,
    userId,
    operation,
    payload,
    baseVersion,
    basePayload = null,
    dependsOnOperationId = null,
  }: {
    entityId: string;
    userId: string;
    operation: QueueOperation;
    payload: Record<string, unknown>;
    baseVersion: number;
    dependsOnOperationId?: string | null;
    basePayload?: Record<string, unknown> | null;
  },
): Promise<void> => {
  const now = getNow();

  await db.runAsync(
    `INSERT INTO sync_queue (
      id,
      entity_type,
      entity_id,
      user_id,
      operation,
      payload,
      base_payload,
      base_version,
      status,
      retry_count,
      next_retry_at,
      created_at,
      updated_at,
      last_error,
      idempotency_key,
      depends_on_operation_id,
      processing_started_at,
      completed_at
    ) VALUES (
      ?, 'comment', ?, ?, ?, ?, ?, ?, 'PENDING',
      0, NULL, ?, ?, NULL, ?, ?, NULL, NULL
    )`,
    createId(),
    entityId,
    userId,
    operation,
    JSON.stringify(payload),
    basePayload ? JSON.stringify(basePayload) : null,
    baseVersion,
    now,
    now,
    `${operation.toLowerCase()}_comment_${entityId}_${createId()}`,
    dependsOnOperationId,
  );
};

/**
 * Queues a comment UPDATE.
 *
 * If CREATE is still pending, update its payload instead.
 * Otherwise, coalesce an existing pending UPDATE.
 */
const queueCommentUpdate = async (
  db: TaskDatabase,
  comment: LocalComment,
  originalComment: LocalComment,
): Promise<void> => {
  const unfinishedCreate = await getUnfinishedCreate(db, "comment", comment.id);

  const payload = JSON.stringify(comment);
  const now = getNow();

  // Comment CREATE has not started yet.
  // Update its payload instead of adding another operation.
  if (unfinishedCreate?.status === "PENDING") {
    await db.runAsync(
      `UPDATE sync_queue
       SET payload = ?, updated_at = ?
       WHERE id = ?`,
      payload,
      now,
      unfinishedCreate.id,
    );

    return;
  }

  const conflictUpdated = await updateOpenConflictLocalSnapshot(db, {
    entityType: "comment",
    entityId: comment.id,
    userId: comment.user_id,
    localPayload: comment as unknown as Record<string, unknown>,
  });
  if (conflictUpdated) return;

  // Reuse an existing pending UPDATE.
  const existingUpdate = await db.getFirstAsync<{
    id: string;
    base_payload: string | null;
  }>(
    `SELECT id, base_payload
     FROM sync_queue
     WHERE entity_type = 'comment'
       AND entity_id = ?
       AND operation = 'UPDATE'
       AND status = 'PENDING'
     ORDER BY created_at DESC
     LIMIT 1`,
    comment.id,
  );

  if (existingUpdate) {
    await db.runAsync(
      `UPDATE sync_queue
       SET payload = ?, updated_at = ?
       WHERE id = ?`,
      payload,
      now,
      existingUpdate.id,
    );

    return;
  }

  await insertQueueOperation(db, {
    entityId: comment.id,
    userId: comment.user_id,
    operation: "UPDATE",
    payload: comment as unknown as Record<string, unknown>,
    baseVersion: comment.server_version,
    basePayload: originalComment as unknown as Record<string, unknown>,
    dependsOnOperationId: unfinishedCreate?.id ?? null,
  });
};

/**
 * ADD COMMENT LOCALLY
 *
 * Inserts the comment, queues CREATE, and records activity
 * in one transaction.
 */
export const addCommentLocally = async (
  taskId: string,
  userId: string,
  content: string,
): Promise<LocalComment> => {
  const trimmedContent = content.trim();

  if (!trimmedContent) {
    throw new Error("Comment cannot be empty.");
  }

  return withTaskTransaction(async (db) => {
    const task = await db.getFirstAsync<{ id: string }>(
      `SELECT id
       FROM tasks
       WHERE id = ?
         AND user_id = ?
         AND is_deleted = 0`,
      taskId,
      userId,
    );

    if (!task) {
      throw new Error("Task not found.");
    }

    const now = getNow();

    const comment: LocalComment = {
      id: createId(),
      task_id: taskId,
      user_id: userId,
      content: trimmedContent,
      created_at: now,
      updated_at: now,
      sync_status: "pending",
      local_version: 1,
      server_version: 0,
    };

    // Save comment in SQLite.
    await db.runAsync(
      `INSERT INTO task_comments (
        id,
        task_id,
        user_id,
        content,
        created_at,
        updated_at,
        sync_status,
        local_version,
        server_version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      comment.id,
      comment.task_id,
      comment.user_id,
      comment.content,
      comment.created_at,
      comment.updated_at,
      comment.sync_status,
      comment.local_version,
      comment.server_version,
    );

    // If the parent task is not synced yet,
    // comment CREATE must wait for task CREATE.
    const unfinishedTaskCreate = await getUnfinishedCreate(db, "task", taskId);

    await insertQueueOperation(db, {
      entityId: comment.id,
      userId,
      operation: "CREATE",
      payload: comment as unknown as Record<string, unknown>,
      baseVersion: 0,
      dependsOnOperationId: unfinishedTaskCreate?.id ?? null,
    });

    // Record comment_added activity.
    await recordCommentActivity(db, {
      taskId,
      userId,
      action: "comment_added",
      description: JSON.stringify({
        title: trimmedContent,
        comment_id: comment.id,
      }),
      now,
    });

    return comment;
  });
};

/**
 * EDIT COMMENT LOCALLY
 *
 * Updates SQLite, queues UPDATE, and records activity
 * in one transaction.
 */
export const editCommentLocally = async (
  commentId: string,
  taskId: string,
  userId: string,
  content: string,
): Promise<LocalComment> => {
  const trimmedContent = content.trim();

  if (!trimmedContent) {
    throw new Error("Comment cannot be empty.");
  }

  return withTaskTransaction(async (db) => {
    const existing = await db.getFirstAsync<LocalComment>(
      `SELECT *
       FROM task_comments
       WHERE id = ?
         AND task_id = ?
         AND user_id = ?`,
      commentId,
      taskId,
      userId,
    );

    if (!existing) {
      throw new Error("Comment not found.");
    }

    const now = getNow();

    const updatedComment: LocalComment = {
      ...existing,
      content: trimmedContent,
      updated_at: now,
      local_version: existing.local_version + 1,
      sync_status: "pending",
    };

    await db.runAsync(
      `UPDATE task_comments
       SET content = ?,
           updated_at = ?,
           local_version = ?,
           sync_status = 'pending'
       WHERE id = ?
         AND task_id = ?
         AND user_id = ?`,
      updatedComment.content,
      updatedComment.updated_at,
      updatedComment.local_version,
      commentId,
      taskId,
      userId,
    );

    await queueCommentUpdate(db, updatedComment, existing);

    // Record comment_updated activity.
    await recordCommentActivity(db, {
      taskId,
      userId,
      action: "comment_updated",
      description: JSON.stringify({
        title: trimmedContent,
        comment_id: commentId,
        old_content: existing.content,
        new_content: trimmedContent,
      }),
      now,
    });

    return updatedComment;
  });
};

/**
 * DELETE COMMENT LOCALLY
 *
 * Removes the comment from SQLite, queues DELETE when needed,
 * and records activity in one transaction.
 */
export const deleteCommentLocally = async (
  commentId: string,
  taskId: string,
  userId: string,
): Promise<void> => {
  await withTaskTransaction(async (db) => {
    const existing = await db.getFirstAsync<LocalComment>(
      `SELECT *
       FROM task_comments
       WHERE id = ?
         AND task_id = ?
         AND user_id = ?`,
      commentId,
      taskId,
      userId,
    );

    if (!existing) {
      throw new Error("Comment not found.");
    }

    const unfinishedCreate = await getUnfinishedCreate(
      db,
      "comment",
      commentId,
    );

    // Record the deletion before removing the comment.
    await recordCommentActivity(db, {
      taskId,
      userId,
      action: "comment_deleted",
      description: JSON.stringify({
        title: existing.content,
        comment_id: commentId,
      }),
      now: getNow(),
    });

    // If CREATE is still pending, it has not been sent.
    // Cancel CREATE and remove the local comment.
    if (unfinishedCreate?.status === "PENDING") {
      await db.runAsync(
        `DELETE FROM sync_queue
         WHERE id = ?`,
        unfinishedCreate.id,
      );

      await db.runAsync(
        `DELETE FROM task_comments
         WHERE id = ?`,
        commentId,
      );

      return;
    }

    // Remove any pending UPDATE because DELETE replaces it.
    await db.runAsync(
      `DELETE FROM sync_queue
       WHERE entity_type = 'comment'
         AND entity_id = ?
         AND operation = 'UPDATE'
         AND status = 'PENDING'`,
      commentId,
    );

    // Remove locally so it disappears from the UI immediately.
    await db.runAsync(
      `DELETE FROM task_comments
       WHERE id = ?`,
      commentId,
    );

    // Queue DELETE. If CREATE is processing or failed,
    // DELETE must wait for CREATE to finish successfully.
    await insertQueueOperation(db, {
      entityId: commentId,
      userId,
      operation: "DELETE",
      payload: {
        id: commentId,
        task_id: taskId,
        user_id: userId,
      },
      baseVersion: existing.server_version,
      dependsOnOperationId: unfinishedCreate?.id ?? null,
    });
  });
};
