import * as Crypto from "expo-crypto";
import type * as SQLite from "expo-sqlite";

import { getTaskDatabase, withTaskTransaction } from "../database/taskDatabase";
import { updateOpenConflictLocalSnapshot } from "../sync/syncConflictResolver";

import { insertActivityInTransaction } from "./activityRepository";

import type { TaskActivity } from "../types/activity.types";
import type { Subtask } from "../types/subtask.types";

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

const getNow = () => new Date().toISOString();

/**
 * Finds an unfinished CREATE operation for a task.
 */
async function getUnfinishedTaskCreate(
  db: SQLite.SQLiteDatabase,
  taskId: string,
): Promise<{ id: string } | null> {
  return db.getFirstAsync<{ id: string }>(
    `SELECT id
     FROM sync_queue
     WHERE entity_type = 'task'
       AND entity_id = ?
       AND operation = 'CREATE'
       AND status != 'COMPLETED'
     ORDER BY created_at ASC
     LIMIT 1`,
    taskId,
  );
}

/**
 * Records a subtask activity inside the current transaction.
 *
 * Activity CREATE waits for the parent task CREATE if necessary.
 */
async function recordSubtaskActivity(
  db: SQLite.SQLiteDatabase,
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
): Promise<void> {
  const unfinishedTaskCreate = await getUnfinishedTaskCreate(db, taskId);

  const activity: TaskActivity = {
    id: Crypto.randomUUID(),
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
    Crypto.randomUUID(),
    unfinishedTaskCreate?.id,
  );
}

// --------------------------------------------------
// QUEUE SUBTASK OPERATION
// --------------------------------------------------

async function queueSubtaskOperation(
  db: SQLite.SQLiteDatabase,
  subtask: Subtask,
  userId: string,
  operation: "CREATE" | "UPDATE" | "DELETE",
  now: string,
  parentTaskCreateOperationId?: string | null,
  basePayload?: Subtask | null,
): Promise<void> {
  // If CREATE is pending, update its payload instead.
  const pendingCreate = await db.getFirstAsync<{ id: string }>(
    `SELECT id
     FROM sync_queue
     WHERE entity_type = 'subtask'
       AND entity_id = ?
       AND operation = 'CREATE'
       AND status = 'PENDING'
     LIMIT 1`,
    subtask.id,
  );

  if (pendingCreate && operation !== "DELETE") {
    await db.runAsync(
      `UPDATE sync_queue
       SET payload = ?,
           updated_at = ?
       WHERE id = ?`,
      JSON.stringify(subtask),
      now,
      pendingCreate.id,
    );

    return;
  }

  if (operation === "UPDATE") {
    const conflictUpdated = await updateOpenConflictLocalSnapshot(db, {
      entityType: "subtask",
      entityId: subtask.id,
      userId,
      localPayload: subtask as unknown as Record<string, unknown>,
    });
    if (conflictUpdated) return;
  }

  // Find an unfinished CREATE. Later operations must wait for it.
  const unfinishedCreate = await db.getFirstAsync<{ id: string }>(
    `SELECT id
     FROM sync_queue
     WHERE entity_type = 'subtask'
       AND entity_id = ?
       AND operation = 'CREATE'
       AND status != 'COMPLETED'
     ORDER BY created_at ASC
     LIMIT 1`,
    subtask.id,
  );

  // Coalesce an existing pending UPDATE.
  if (operation === "UPDATE") {
    const pendingUpdate = await db.getFirstAsync<{
      id: string;
      base_payload: string | null;
    }>(
      `SELECT id, base_payload
       FROM sync_queue
       WHERE entity_type = 'subtask'
         AND entity_id = ?
         AND operation = 'UPDATE'
         AND status = 'PENDING'
       LIMIT 1`,
      subtask.id,
    );

    if (pendingUpdate) {
      await db.runAsync(
        `UPDATE sync_queue
         SET payload = ?,
             updated_at = ?
         WHERE id = ?`,
        JSON.stringify(subtask),
        now,
        pendingUpdate.id,
      );

      return;
    }
  }

  // Insert a new operation.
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
      created_at,
      updated_at,
      idempotency_key,
      depends_on_operation_id
    ) VALUES (?, 'subtask', ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?)`,
    Crypto.randomUUID(),
    subtask.id,
    userId,
    operation,
    JSON.stringify(subtask),
    operation === "UPDATE" ? JSON.stringify(basePayload ?? subtask) : null,
    subtask.server_version,
    now,
    now,
    `subtask:${subtask.id}:${operation}:${subtask.local_version}`,
    unfinishedCreate?.id ?? parentTaskCreateOperationId ?? null,
  );
}

// --------------------------------------------------
// ADD SUBTASK LOCALLY
// --------------------------------------------------

export async function addSubtaskLocally(
  taskId: string,
  title: string,
  userId: string,
): Promise<Subtask> {
  const trimmedTitle = title.trim();

  if (!trimmedTitle) {
    throw new Error("Subtask title cannot be empty.");
  }

  const now = getNow();

  return withTaskTransaction(async (db: SQLite.SQLiteDatabase) => {
    // Verify that the parent task belongs to this user.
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
      throw new Error("Parent task not found.");
    }

    const subtask: Subtask = {
      id: Crypto.randomUUID(),
      task_id: taskId,
      title: trimmedTitle,
      is_completed: false,
      created_at: now,
      updated_at: now,
      sync_status: "pending",
      local_version: 1,
      server_version: 0,
      server_updated_at: null,
      last_sync_error: null,
      is_deleted: 0,
    };

    // Insert locally.
    await db.runAsync(
      `INSERT INTO subtasks (
        id,
        task_id,
        title,
        is_completed,
        created_at,
        updated_at,
        sync_status,
        local_version,
        server_version
      ) VALUES (?, ?, ?, 0, ?, ?, 'pending', 1, 0)`,
      subtask.id,
      taskId,
      trimmedTitle,
      now,
      now,
    );

    // A subtask CREATE must wait for its parent task CREATE.
    const unfinishedTaskCreate = await getUnfinishedTaskCreate(db, taskId);

    // Queue CREATE in the same transaction.
    await queueSubtaskOperation(
      db,
      subtask,
      userId,
      "CREATE",
      now,
      unfinishedTaskCreate?.id,
    );

    // Record subtask_added activity.
    await recordSubtaskActivity(db, {
      taskId,
      userId,
      action: "subtask_added",
      description: JSON.stringify({
        title: trimmedTitle,
        subtask_id: subtask.id,
      }),
      now,
    });

    return subtask;
  });
}

// --------------------------------------------------
// GET SUBTASKS LOCALLY
// --------------------------------------------------

export async function getSubtasksLocally(taskId: string): Promise<Subtask[]> {
  const db = await getTaskDatabase();

  return db.getAllAsync<Subtask>(
    `SELECT *
     FROM subtasks
     WHERE task_id = ?
       AND is_deleted = 0
     ORDER BY created_at ASC`,
    taskId,
  );
}

// --------------------------------------------------
// UPDATE SUBTASK TITLE LOCALLY
// --------------------------------------------------

export async function updateSubtaskLocally(
  subtaskId: string,
  title: string,
  userId: string,
): Promise<Subtask> {
  const trimmedTitle = title.trim();

  if (!trimmedTitle) {
    throw new Error("Subtask title cannot be empty.");
  }

  const now = getNow();

  return withTaskTransaction(async (db: SQLite.SQLiteDatabase) => {
    const existing = await db.getFirstAsync<Subtask>(
      `SELECT s.*
       FROM subtasks s
       JOIN tasks t ON t.id = s.task_id
       WHERE s.id = ?
         AND t.user_id = ?
         AND t.is_deleted = 0
         AND s.is_deleted = 0`,
      subtaskId,
      userId,
    );

    if (!existing) {
      throw new Error("Subtask not found.");
    }

    const subtask: Subtask = {
      ...existing,
      title: trimmedTitle,
      updated_at: now,
      local_version: existing.local_version + 1,
      sync_status: "pending",
      last_sync_error: null,
    };

    await db.runAsync(
      `UPDATE subtasks
       SET title = ?,
           updated_at = ?,
           local_version = ?,
           sync_status = 'pending',
           last_sync_error = NULL
       WHERE id = ?`,
      trimmedTitle,
      now,
      subtask.local_version,
      subtaskId,
    );

    await queueSubtaskOperation(
      db,
      subtask,
      userId,
      "UPDATE",
      now,
      null,
      existing,
    );

    // Record subtask_updated activity.
    await recordSubtaskActivity(db, {
      taskId: existing.task_id,
      userId,
      action: "subtask_updated",
      description: JSON.stringify({
        title: trimmedTitle,
        subtask_id: subtaskId,
        old_title: existing.title,
        new_title: trimmedTitle,
      }),
      now,
    });

    return subtask;
  });
}

// --------------------------------------------------
// TOGGLE SUBTASK LOCALLY
// --------------------------------------------------

export async function toggleSubtaskLocally(
  subtaskId: string,
  isCompleted: boolean,
  userId: string,
): Promise<Subtask> {
  const now = getNow();

  return withTaskTransaction(async (db: SQLite.SQLiteDatabase) => {
    const existing = await db.getFirstAsync<Subtask>(
      `SELECT s.*
       FROM subtasks s
       JOIN tasks t ON t.id = s.task_id
       WHERE s.id = ?
         AND t.user_id = ?
         AND t.is_deleted = 0
         AND s.is_deleted = 0`,
      subtaskId,
      userId,
    );

    if (!existing) {
      throw new Error("Subtask not found.");
    }

    // Avoid creating duplicate activity for an unchanged value.
    if (Boolean(existing.is_completed) === isCompleted) {
      return existing;
    }

    const subtask: Subtask = {
      ...existing,
      is_completed: isCompleted,
      updated_at: now,
      local_version: existing.local_version + 1,
      sync_status: "pending",
      last_sync_error: null,
    };

    await db.runAsync(
      `UPDATE subtasks
       SET is_completed = ?,
           updated_at = ?,
           local_version = ?,
           sync_status = 'pending',
           last_sync_error = NULL
       WHERE id = ?`,
      isCompleted ? 1 : 0,
      now,
      subtask.local_version,
      subtaskId,
    );

    await queueSubtaskOperation(
      db,
      subtask,
      userId,
      "UPDATE",
      now,
      null,
      existing,
    );

    // Record completion or reopening activity.
    await recordSubtaskActivity(db, {
      taskId: existing.task_id,
      userId,
      action: isCompleted ? "subtask_completed" : "subtask_reopened",
      description: JSON.stringify({
        title: existing.title,
        subtask_id: subtaskId,
        is_completed: isCompleted,
      }),
      now,
    });

    return subtask;
  });
}

// --------------------------------------------------
// DELETE SUBTASK LOCALLY
// --------------------------------------------------

export async function deleteSubtaskLocally(
  subtaskId: string,
  userId: string,
): Promise<void> {
  const now = getNow();

  await withTaskTransaction(async (db: SQLite.SQLiteDatabase) => {
    const existing = await db.getFirstAsync<Subtask>(
      `SELECT s.*
       FROM subtasks s
       JOIN tasks t ON t.id = s.task_id
       WHERE s.id = ?
         AND t.user_id = ?
         AND t.is_deleted = 0
         AND s.is_deleted = 0`,
      subtaskId,
      userId,
    );

    if (!existing) {
      throw new Error("Subtask not found.");
    }

    // Record deletion before removing or marking the subtask.
    await recordSubtaskActivity(db, {
      taskId: existing.task_id,
      userId,
      action: "subtask_deleted",
      description: JSON.stringify({
        title: existing.title,
        subtask_id: subtaskId,
      }),
      now,
    });

    // If CREATE is still pending, the subtask has never reached Supabase.
    // Cancel its CREATE and remove the local row.
    const pendingCreate = await db.getFirstAsync<{ id: string }>(
      `SELECT id
       FROM sync_queue
       WHERE entity_type = 'subtask'
         AND entity_id = ?
         AND operation = 'CREATE'
         AND status = 'PENDING'
       LIMIT 1`,
      subtaskId,
    );

    if (pendingCreate) {
      await db.runAsync(
        `DELETE FROM sync_queue
         WHERE id = ?`,
        pendingCreate.id,
      );

      await db.runAsync(
        `DELETE FROM subtasks
         WHERE id = ?`,
        subtaskId,
      );

      return;
    }

    // Preserve the local row as a deletion tombstone.
    const subtask: Subtask = {
      ...existing,
      updated_at: now,
      local_version: existing.local_version + 1,
      sync_status: "pending",
      last_sync_error: null,
      is_deleted: 1,
    };

    await db.runAsync(
      `UPDATE subtasks
       SET updated_at = ?,
           local_version = ?,
           sync_status = 'pending',
           last_sync_error = NULL,
           is_deleted = 1
       WHERE id = ?`,
      now,
      subtask.local_version,
      subtaskId,
    );

    // Check whether a DELETE is already waiting.
    const pendingDelete = await db.getFirstAsync<{ id: string }>(
      `SELECT id
       FROM sync_queue
       WHERE entity_type = 'subtask'
         AND entity_id = ?
         AND operation = 'DELETE'
         AND status = 'PENDING'
       LIMIT 1`,
      subtaskId,
    );

    if (pendingDelete) {
      await db.runAsync(
        `UPDATE sync_queue
         SET payload = ?,
             updated_at = ?
         WHERE id = ?`,
        JSON.stringify(subtask),
        now,
        pendingDelete.id,
      );

      return;
    }

    // If CREATE is processing, DELETE must wait for it.
    const unfinishedCreate = await db.getFirstAsync<{ id: string }>(
      `SELECT id
       FROM sync_queue
       WHERE entity_type = 'subtask'
         AND entity_id = ?
         AND operation = 'CREATE'
         AND status != 'COMPLETED'
       ORDER BY created_at ASC
       LIMIT 1`,
      subtaskId,
    );

    // Queue DELETE.
    await db.runAsync(
      `INSERT INTO sync_queue (
        id,
        entity_type,
        entity_id,
        user_id,
        operation,
        payload,
        base_version,
        status,
        created_at,
        updated_at,
        idempotency_key,
        depends_on_operation_id
      ) VALUES (
        ?, 'subtask', ?, ?, 'DELETE', ?, ?, 'PENDING', ?, ?, ?, ?
      )`,
      Crypto.randomUUID(),
      subtaskId,
      userId,
      JSON.stringify(subtask),
      subtask.server_version,
      now,
      now,
      `subtask:${subtaskId}:DELETE:${subtask.local_version}`,
      unfinishedCreate?.id ?? null,
    );
  });
}
