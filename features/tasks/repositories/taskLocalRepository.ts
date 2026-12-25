import * as Crypto from "expo-crypto";
import type * as SQLite from "expo-sqlite";

import NetInfo from "@react-native-community/netinfo";
import { getTaskDatabase, withTaskTransaction } from "../database/taskDatabase";
import { updateOpenConflictLocalSnapshot } from "../sync/syncConflictResolver";
import { syncNow } from "../sync/syncEngine";

import type { TaskActivity } from "../types/activity.types";
import type { TaskComment } from "../types/comment.types";
import type { Subtask } from "../types/subtask.types";
import type { CreateTaskInput, Task, TaskStatus } from "../types/task.types";

import { insertActivityInTransaction } from "./activityRepository";

// Task fields that can be edited.
// Subtasks are reconciled separately.
type TaskUpdateSubtask = {
  id?: string;
  title: string;
  is_completed: boolean;
};

type TaskUpdateFields = Partial<Omit<CreateTaskInput, "subtasks">> & {
  subtasks?: TaskUpdateSubtask[];
};

interface CreateTaskLocallyResult {
  task: Task;
  subtasks: Subtask[];
}

export interface TaskDetails {
  task: Task;
  subtasks: Subtask[];
  comments: TaskComment[];
  activity: TaskActivity[];
}

type LocalSubtaskOperation = "CREATE" | "UPDATE" | "DELETE";

// --------------------------------------------------
// AUTOMATIC SYNC HELPER
// --------------------------------------------------

async function triggerSyncAfterLocalMutation(action: string): Promise<void> {
  try {
    const networkState = await NetInfo.fetch();

    const isOnline =
      networkState.isConnected === true &&
      networkState.isInternetReachable !== false;

    if (!isOnline) {
      console.log(
        `[Task] ${action} saved locally. Waiting for internet connection.`,
      );
      return;
    }

    console.log(
      `[Task] ${action} saved locally. Triggering synchronization...`,
    );

    const result = await syncNow();

    console.log(`[Task] ${action} synchronization result:`, result);
  } catch (error: unknown) {
    console.warn(
      `[Task] ${action} saved locally, but synchronization could not complete.`,
      error,
    );
  }
}
// --------------------------------------------------
// ACTIVITY HELPER
// --------------------------------------------------

function createLocalActivity(
  taskId: string,
  userId: string,
  action: string,
  description: string,
  now: string,
): TaskActivity {
  return {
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
}

// --------------------------------------------------
// TASK SYNC QUEUE
// --------------------------------------------------

async function queueTaskUpdate(
  db: SQLite.SQLiteDatabase,
  task: Task,
  originalTask: Task,
  userId: string,
  now: string,
): Promise<void> {
  const taskCreate = await db.getFirstAsync<{
    id: string;
    status: string;
  }>(
    `SELECT id, status
     FROM sync_queue
     WHERE entity_type = 'task'
       AND entity_id = ?
       AND operation = 'CREATE'
       AND status != 'COMPLETED'
     LIMIT 1`,
    task.id,
  );

  // Coalesce UPDATE into an unprocessed CREATE.
  if (taskCreate?.status === "PENDING") {
    await db.runAsync(
      `UPDATE sync_queue
       SET payload = ?,
           updated_at = ?
       WHERE id = ?`,
      JSON.stringify(task),
      now,
      taskCreate.id,
    );

    return;
  }

  const conflictUpdated = await updateOpenConflictLocalSnapshot(db, {
    entityType: "task",
    entityId: task.id,
    userId,
    localPayload: task as unknown as Record<string, unknown>,
  });
  if (conflictUpdated) return;

  const pendingUpdate = await db.getFirstAsync<{
    id: string;
    base_payload: string | null;
  }>(
    `SELECT id, base_payload
     FROM sync_queue
     WHERE entity_type = 'task'
       AND entity_id = ?
       AND operation = 'UPDATE'
       AND status = 'PENDING'
     LIMIT 1`,
    task.id,
  );

  if (pendingUpdate) {
    await db.runAsync(
      `UPDATE sync_queue
       SET payload = ?,
           updated_at = ?
       WHERE id = ?`,
      JSON.stringify(task),
      now,
      pendingUpdate.id,
    );

    return;
  }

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
    ) VALUES (?, 'task', ?, ?, 'UPDATE', ?, ?, ?, 'PENDING', ?, ?, ?, ?)`,
    Crypto.randomUUID(),
    task.id,
    userId,
    JSON.stringify(task),
    JSON.stringify(originalTask),
    task.server_version,
    now,
    now,
    `task:${task.id}:UPDATE:${task.local_version}`,
    taskCreate?.id ?? null,
  );
}

// --------------------------------------------------
// SUBTASK SYNC QUEUE HELPERS
// --------------------------------------------------

async function getUnfinishedSubtaskCreate(
  db: SQLite.SQLiteDatabase,
  subtaskId: string,
): Promise<{ id: string; status: string } | null> {
  return db.getFirstAsync<{ id: string; status: string }>(
    `SELECT id, status
     FROM sync_queue
     WHERE entity_type = 'subtask'
       AND entity_id = ?
       AND operation = 'CREATE'
       AND status != 'COMPLETED'
     LIMIT 1`,
    subtaskId,
  );
}

async function insertSubtaskQueueOperation(
  db: SQLite.SQLiteDatabase,
  subtask: Subtask,
  userId: string,
  operation: LocalSubtaskOperation,
  now: string,
  dependsOnOperationId: string | null = null,
  basePayload: Subtask | null = null,
): Promise<void> {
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
    operation === "UPDATE" && basePayload ? JSON.stringify(basePayload) : null,
    subtask.server_version,
    now,
    now,
    `subtask:${subtask.id}:${operation}:${subtask.local_version}`,
    dependsOnOperationId,
  );
}

async function queueSubtaskUpdate(
  db: SQLite.SQLiteDatabase,
  subtask: Subtask,
  originalSubtask: Subtask,
  userId: string,
  now: string,
): Promise<void> {
  const unfinishedCreate = await getUnfinishedSubtaskCreate(db, subtask.id);

  // Update the pending CREATE payload instead of
  // adding another operation.
  if (unfinishedCreate?.status === "PENDING") {
    await db.runAsync(
      `UPDATE sync_queue
       SET payload = ?,
           updated_at = ?
       WHERE id = ?`,
      JSON.stringify(subtask),
      now,
      unfinishedCreate.id,
    );

    return;
  }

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

  await insertSubtaskQueueOperation(
    db,
    subtask,
    userId,
    "UPDATE",
    now,
    unfinishedCreate?.id ?? null,
    originalSubtask,
  );
}

// --------------------------------------------------
// CREATE TASK + INITIAL SUBTASKS LOCALLY
// --------------------------------------------------

export async function createTaskLocally(
  userId: string,
  input: CreateTaskInput,
): Promise<CreateTaskLocallyResult> {
  const now = new Date().toISOString();

  const taskId = Crypto.randomUUID();
  const taskQueueId = Crypto.randomUUID();

  const task: Task = {
    id: taskId,
    user_id: userId,
    title: input.title,
    description: input.description ?? null,
    priority: input.priority,
    status: input.status,
    category: input.category,
    due_date: input.due_date ?? null,
    reminder_at: input.reminder_at ?? null,
    estimated_hours: input.estimated_hours ?? null,
    created_at: now,
    updated_at: now,
    completed_at: input.status === "completed" ? now : null,

    sync_status: "pending",
    local_version: 1,
    server_version: 0,
    server_updated_at: null,
    is_deleted: 0,
    last_sync_error: null,
  };

  const subtasks: Subtask[] = (input.subtasks ?? [])
    .map((title) => title.trim())
    .filter(Boolean)
    .map((title) => ({
      id: Crypto.randomUUID(),
      task_id: taskId,
      title,
      is_completed: false,
      created_at: now,
      updated_at: now,

      sync_status: "pending",
      local_version: 1,
      server_version: 0,
      server_updated_at: null,
      is_deleted: 0,
      last_sync_error: null,
    }));

  // Save the task and all related queue operations atomically.
  await withTaskTransaction(async (db: SQLite.SQLiteDatabase) => {
    // 1. Insert task locally.
    await db.runAsync(
      `INSERT INTO tasks (
        id, user_id, title, description, priority, status,
        category, due_date, reminder_at, estimated_hours,
        created_at, updated_at, completed_at,
        sync_status, local_version, server_version
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        'pending', 1, 0
      )`,
      task.id,
      task.user_id,
      task.title,
      task.description,
      task.priority,
      task.status,
      task.category,
      task.due_date,
      task.reminder_at,
      task.estimated_hours,
      task.created_at,
      task.updated_at,
      task.completed_at,
    );

    // 2. Queue task CREATE.
    await db.runAsync(
      `INSERT INTO sync_queue (
        id, entity_type, entity_id, user_id,
        operation, payload, base_version, status,
        created_at, updated_at, idempotency_key
      ) VALUES (
        ?, 'task', ?, ?, 'CREATE', ?, 0, 'PENDING', ?, ?, ?
      )`,
      taskQueueId,
      task.id,
      userId,
      JSON.stringify(task),
      now,
      now,
      `task:${task.id}:CREATE`,
    );

    // 3. Create task_created activity locally.
    // Its CREATE operation depends on the task CREATE.
    const activity = createLocalActivity(
      task.id,
      userId,
      "task_created",
      JSON.stringify({ title: task.title }),
      now,
    );

    await insertActivityInTransaction(
      db,
      activity,
      Crypto.randomUUID(),
      taskQueueId,
    );

    // 4. Insert subtasks and queue their CREATE operations.
    // Every subtask CREATE depends on the task CREATE.
    for (const subtask of subtasks) {
      const subtaskQueueId = Crypto.randomUUID();

      await db.runAsync(
        `INSERT INTO subtasks (
          id, task_id, title, is_completed,
          created_at, updated_at,
          sync_status, local_version, server_version,
          is_deleted
        ) VALUES (?, ?, ?, 0, ?, ?, 'pending', 1, 0, 0)`,
        subtask.id,
        subtask.task_id,
        subtask.title,
        subtask.created_at,
        subtask.updated_at,
      );

      await db.runAsync(
        `INSERT INTO sync_queue (
          id, entity_type, entity_id, user_id,
          operation, payload, base_version, status,
          created_at, updated_at, idempotency_key,
          depends_on_operation_id
        ) VALUES (
          ?, 'subtask', ?, ?, 'CREATE', ?, 0, 'PENDING',
          ?, ?, ?, ?
        )`,
        subtaskQueueId,
        subtask.id,
        userId,
        JSON.stringify(subtask),
        now,
        now,
        `subtask:${subtask.id}:CREATE`,
        taskQueueId,
      );
    }
  });

  // 5. Trigger synchronization AFTER the transaction commits.
  triggerSyncAfterLocalMutation("Task creation");

  return { task, subtasks };
}

// --------------------------------------------------
// GET ALL TASKS LOCALLY
// --------------------------------------------------

export async function getTasksLocally(userId: string): Promise<Task[]> {
  const db = await getTaskDatabase();

  return db.getAllAsync<Task>(
    `SELECT *
     FROM tasks
     WHERE user_id = ?
       AND is_deleted = 0
     ORDER BY created_at DESC`,
    userId,
  );
}

// --------------------------------------------------
// GET ONE TASK WITH RELATED DATA
// --------------------------------------------------

export async function getTaskDetailsLocally(
  taskId: string,
): Promise<TaskDetails> {
  const db = await getTaskDatabase();

  const task = await db.getFirstAsync<Task>(
    `SELECT *
     FROM tasks
     WHERE id = ?
       AND is_deleted = 0`,
    taskId,
  );

  if (!task) {
    throw new Error("Task not found in local database.");
  }

  const subtasks = await db.getAllAsync<Subtask>(
    `SELECT *
     FROM subtasks
     WHERE task_id = ?
       AND is_deleted = 0
     ORDER BY created_at ASC`,
    taskId,
  );

  const comments = await db.getAllAsync<TaskComment>(
    `SELECT *
     FROM task_comments
     WHERE task_id = ?
     ORDER BY created_at ASC`,
    taskId,
  );

  const activity = await db.getAllAsync<TaskActivity>(
    `SELECT *
     FROM task_activity
     WHERE task_id = ?
       AND is_deleted = 0
     ORDER BY created_at DESC`,
    taskId,
  );

  return {
    task,
    subtasks,
    comments,
    activity,
  };
}

// --------------------------------------------------
// UPDATE TASK LOCALLY
// --------------------------------------------------

export async function updateTaskLocally(
  taskId: string,
  input: TaskUpdateFields,
  userId: string,
): Promise<Task> {
  const now = new Date().toISOString();

  const updatedTask = await withTaskTransaction(
    async (db: SQLite.SQLiteDatabase) => {
      // 1. GET EXISTING TASK

      const task = await db.getFirstAsync<Task>(
        `SELECT *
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

      // 2. UPDATE TASK FIELDS

      const status = input.status ?? task.status;

      const completedAt =
        input.status !== undefined
          ? status === "completed"
            ? task.status === "completed"
              ? task.completed_at
              : now
            : null
          : task.completed_at;

      const updatedTask: Task = {
        ...task,
        ...input,
        completed_at: completedAt,
        updated_at: now,
        local_version: task.local_version + 1,
        sync_status: "pending",
        last_sync_error: null,
      };

      await db.runAsync(
        `UPDATE tasks
         SET title = ?,
             description = ?,
             priority = ?,
             status = ?,
             category = ?,
             due_date = ?,
             reminder_at = ?,
             estimated_hours = ?,
             completed_at = ?,
             updated_at = ?,
             local_version = ?,
             sync_status = 'pending',
             last_sync_error = NULL
         WHERE id = ?
           AND user_id = ?`,
        updatedTask.title,
        updatedTask.description ?? null,
        updatedTask.priority,
        updatedTask.status,
        updatedTask.category,
        updatedTask.due_date ?? null,
        updatedTask.reminder_at ?? null,
        updatedTask.estimated_hours ?? null,
        updatedTask.completed_at,
        now,
        updatedTask.local_version,
        taskId,
        userId,
      );

      await queueTaskUpdate(db, updatedTask, task, userId, now);

      // 3. RECORD STATUS CHANGE ACTIVITY

      if (task.status !== updatedTask.status) {
        const activity = createLocalActivity(
          taskId,
          userId,
          "status_changed",
          JSON.stringify({
            old_status: task.status,
            new_status: updatedTask.status,
          }),
          now,
        );

        const taskCreate = await db.getFirstAsync<{ id: string }>(
          `SELECT id
           FROM sync_queue
           WHERE entity_type = 'task'
             AND entity_id = ?
             AND operation = 'CREATE'
             AND status != 'COMPLETED'
           LIMIT 1`,
          taskId,
        );

        await insertActivityInTransaction(
          db,
          activity,
          Crypto.randomUUID(),
          taskCreate?.id,
        );
      }

      // 4. RECONCILE SUBTASKS

      if (input.subtasks !== undefined) {
        const existingSubtasks = await db.getAllAsync<Subtask>(
          `SELECT *
           FROM subtasks
           WHERE task_id = ?
           ORDER BY created_at ASC`,
          taskId,
        );

        const submittedSubtasks = input.subtasks;

        const submittedExistingIds = new Set(
          submittedSubtasks.filter((item) => item.id).map((item) => item.id!),
        );

        const existingById = new Map(
          existingSubtasks.map((item) => [item.id, item]),
        );

        // 4A. FIND PARENT TASK CREATE

        const taskCreate = await db.getFirstAsync<{
          id: string;
          status: string;
        }>(
          `SELECT id, status
           FROM sync_queue
           WHERE entity_type = 'task'
             AND entity_id = ?
             AND operation = 'CREATE'
             AND status != 'COMPLETED'
           LIMIT 1`,
          taskId,
        );

        // 4B. ADD NEW SUBTASKS

        for (const item of submittedSubtasks) {
          const title = item.title.trim();

          if (!title) {
            continue;
          }

          if (!item.id) {
            const newSubtask: Subtask = {
              id: Crypto.randomUUID(),
              task_id: taskId,
              title,
              is_completed: item.is_completed,
              created_at: now,
              updated_at: now,

              sync_status: "pending",
              local_version: 1,
              server_version: 0,
              server_updated_at: null,
              last_sync_error: null,
              is_deleted: 0,
            };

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
                server_version,
                is_deleted
              ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 1, 0, 0)`,
              newSubtask.id,
              newSubtask.task_id,
              newSubtask.title,
              newSubtask.is_completed ? 1 : 0,
              newSubtask.created_at,
              newSubtask.updated_at,
            );

            await insertSubtaskQueueOperation(
              db,
              newSubtask,
              userId,
              "CREATE",
              now,
              taskCreate?.id ?? null,
            );

            continue;
          }

          // 4C. UPDATE EXISTING SUBTASKS

          const existing = existingById.get(item.id);

          if (!existing) {
            throw new Error(`Subtask ${item.id} does not belong to this task.`);
          }

          const hasChanged =
            existing.title !== title ||
            Boolean(existing.is_completed) !== item.is_completed;

          if (!hasChanged) {
            continue;
          }

          const updatedSubtask: Subtask = {
            ...existing,
            title,
            is_completed: item.is_completed,
            updated_at: now,
            local_version: existing.local_version + 1,
            sync_status: "pending",
            last_sync_error: null,
            is_deleted: existing.is_deleted,
          };

          await db.runAsync(
            `UPDATE subtasks
             SET title = ?,
                 is_completed = ?,
                 updated_at = ?,
                 local_version = ?,
                 sync_status = 'pending',
                 last_sync_error = NULL
             WHERE id = ?
               AND task_id = ?`,
            updatedSubtask.title,
            updatedSubtask.is_completed ? 1 : 0,
            updatedSubtask.updated_at,
            updatedSubtask.local_version,
            updatedSubtask.id,
            taskId,
          );

          await queueSubtaskUpdate(db, updatedSubtask, existing, userId, now);
        }

        // 4D. DELETE REMOVED SUBTASKS

        for (const existing of existingSubtasks) {
          if (submittedExistingIds.has(existing.id)) {
            continue;
          }

          const unfinishedCreate = await getUnfinishedSubtaskCreate(
            db,
            existing.id,
          );

          // If CREATE has not started, cancel it.
          if (unfinishedCreate?.status === "PENDING") {
            await db.runAsync(
              `DELETE FROM sync_queue
               WHERE id = ?
                 AND status = 'PENDING'`,
              unfinishedCreate.id,
            );

            await db.runAsync(
              `DELETE FROM subtasks
               WHERE id = ?
                 AND task_id = ?`,
              existing.id,
              taskId,
            );

            continue;
          }

          // Remove any pending UPDATE.
          await db.runAsync(
            `DELETE FROM sync_queue
             WHERE entity_type = 'subtask'
               AND entity_id = ?
               AND operation = 'UPDATE'
               AND status = 'PENDING'`,
            existing.id,
          );

          const deletedSubtask: Subtask = {
            ...existing,
            is_deleted: 1,
            updated_at: now,
            local_version: existing.local_version + 1,
            sync_status: "pending",
            last_sync_error: null,
          };

          // Remove locally so it disappears from the UI.
          await db.runAsync(
            `DELETE FROM subtasks
             WHERE id = ?
               AND task_id = ?`,
            existing.id,
            taskId,
          );

          // Queue DELETE.
          await insertSubtaskQueueOperation(
            db,
            deletedSubtask,
            userId,
            "DELETE",
            now,
            unfinishedCreate?.id ?? null,
          );
        }
      }

      return updatedTask;
    },
  );

  // Transaction has committed before synchronization starts.
  triggerSyncAfterLocalMutation("Task update");

  return updatedTask;
}

// --------------------------------------------------
// UPDATE TASK STATUS LOCALLY
// --------------------------------------------------

export async function updateTaskStatusLocally(
  taskId: string,
  status: TaskStatus,
  userId: string,
): Promise<Task> {
  return updateTaskLocally(taskId, { status }, userId);
}

// --------------------------------------------------
// DELETE TASK LOCALLY (SOFT DELETE)
// --------------------------------------------------

export async function deleteTaskLocally(
  taskId: string,
  userId: string,
): Promise<void> {
  const now = new Date().toISOString();

  await withTaskTransaction(async (db: SQLite.SQLiteDatabase) => {
    const task = await db.getFirstAsync<Task>(
      `SELECT *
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

    const createOperation = await db.getFirstAsync<{
      id: string;
      status: string;
    }>(
      `SELECT id, status
       FROM sync_queue
       WHERE entity_type = 'task'
         AND entity_id = ?
         AND operation = 'CREATE'
       ORDER BY created_at DESC
       LIMIT 1`,
      taskId,
    );

    // CASE 1:
    // Task has never synced and CREATE is not processing.

    if (
      task.server_version === 0 &&
      (!createOperation || createOperation.status === "PENDING")
    ) {
      // Remove pending child operations.
      // PROCESSING operations must not be cancelled.

      await db.runAsync(
        `DELETE FROM sync_queue
         WHERE entity_type IN ('subtask', 'comment', 'activity')
           AND entity_id IN (
             SELECT id FROM subtasks WHERE task_id = ?
             UNION
             SELECT id FROM task_comments WHERE task_id = ?
             UNION
             SELECT id FROM task_activity WHERE task_id = ?
           )
           AND status = 'PENDING'`,
        taskId,
        taskId,
        taskId,
      );

      // Remove task CREATE.
      if (createOperation) {
        await db.runAsync(
          `DELETE FROM sync_queue
           WHERE id = ?
             AND status = 'PENDING'`,
          createOperation.id,
        );
      }

      // Remove remaining pending task operations.
      await db.runAsync(
        `DELETE FROM sync_queue
         WHERE entity_type = 'task'
           AND entity_id = ?
           AND status = 'PENDING'`,
        taskId,
      );

      // Delete local child records.
      await db.runAsync(`DELETE FROM subtasks WHERE task_id = ?`, taskId);

      await db.runAsync(`DELETE FROM task_comments WHERE task_id = ?`, taskId);

      await db.runAsync(`DELETE FROM task_activity WHERE task_id = ?`, taskId);

      // Finally delete the task.
      await db.runAsync(
        `DELETE FROM tasks
         WHERE id = ?
           AND user_id = ?`,
        taskId,
        userId,
      );

      return;
    }

    // CASE 2:
    // Task has synced or CREATE is processing.
    // Retain the local row until remote deletion succeeds.

    await db.runAsync(
      `UPDATE tasks
       SET is_deleted = 1,
           updated_at = ?,
           local_version = local_version + 1,
           sync_status = 'pending',
           last_sync_error = NULL
       WHERE id = ?
         AND user_id = ?`,
      now,
      taskId,
      userId,
    );

    // Avoid duplicate pending DELETE operations.
    const pendingDelete = await db.getFirstAsync<{ id: string }>(
      `SELECT id
       FROM sync_queue
       WHERE entity_type = 'task'
         AND entity_id = ?
         AND operation = 'DELETE'
         AND status = 'PENDING'
       LIMIT 1`,
      taskId,
    );

    if (pendingDelete) {
      await db.runAsync(
        `UPDATE sync_queue
         SET payload = ?,
             updated_at = ?
         WHERE id = ?`,
        JSON.stringify({ id: taskId }),
        now,
        pendingDelete.id,
      );

      return;
    }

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
        ?, 'task', ?, ?, 'DELETE', ?, ?, 'PENDING', ?, ?, ?, ?
      )`,
      Crypto.randomUUID(),
      taskId,
      userId,
      JSON.stringify({ id: taskId }),
      task.server_version,
      now,
      now,
      `task:${taskId}:DELETE:${task.local_version + 1}`,
      createOperation?.status === "PROCESSING" ? createOperation.id : null,
    );
  });

  // Transaction has committed before synchronization starts.
  triggerSyncAfterLocalMutation("Task deletion");
}
