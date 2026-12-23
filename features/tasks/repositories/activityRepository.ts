import * as Crypto from "expo-crypto";
import type * as SQLite from "expo-sqlite";

import { getTaskDatabase, withTaskTransaction } from "../database/taskDatabase";

import type {
    CreateActivityInput,
    TaskActivity,
} from "../types/activity.types";

/**
 * Creates an activity locally and queues it for remote synchronization.
 *
 * Pass dependsOnOperationId when the activity belongs to a task
 * whose CREATE operation has not yet synced.
 */
export async function addActivityLocally(
  input: CreateActivityInput,
  dependsOnOperationId?: string,
): Promise<TaskActivity> {
  const now = new Date().toISOString();

  const activity: TaskActivity = {
    id: Crypto.randomUUID(),
    task_id: input.task_id,
    user_id: input.user_id,
    action: input.action,
    description: input.description,
    created_at: now,

    sync_status: "pending",
    local_version: 1,
    server_version: 0,
    is_deleted: 0,
    last_sync_error: null,
  };

  const queueId = Crypto.randomUUID();

  await withTaskTransaction(async (db: SQLite.SQLiteDatabase) => {
    await insertActivityInTransaction(
      db,
      activity,
      queueId,
      dependsOnOperationId,
    );
  });

  return activity;
}

/**
 * Inserts an activity and its queue operation using an existing
 * transaction. Use this when recording activity alongside another
 * local mutation, such as creating or updating a task.
 */
export async function insertActivityInTransaction(
  db: SQLite.SQLiteDatabase,
  activity: TaskActivity,
  queueId: string = Crypto.randomUUID(),
  dependsOnOperationId?: string,
): Promise<void> {
  // 1. Insert activity into SQLite.
  await db.runAsync(
    `INSERT INTO task_activity (
      id,
      task_id,
      user_id,
      action,
      description,
      created_at,
      sync_status,
      local_version,
      server_version,
      is_deleted,
      last_sync_error
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    activity.id,
    activity.task_id,
    activity.user_id,
    activity.action,
    activity.description,
    activity.created_at,
    activity.sync_status,
    activity.local_version,
    activity.server_version,
    activity.is_deleted,
    activity.last_sync_error,
  );

  // 2. Queue activity CREATE.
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
      ?, 'activity', ?, ?, 'CREATE', ?, 0, 'PENDING',
      ?, ?, ?, ?
    )`,
    queueId,
    activity.id,
    activity.user_id,
    JSON.stringify(activity),
    activity.created_at,
    activity.created_at,
    `activity:${activity.id}:CREATE`,
    dependsOnOperationId ?? null,
  );
}

/**
 * Retrieves activities for a task from SQLite.
 * Excludes locally deleted activities.
 */
export async function getTaskActivityLocally(
  taskId: string,
): Promise<TaskActivity[]> {
  const db = await getTaskDatabase();

  return db.getAllAsync<TaskActivity>(
    `SELECT *
     FROM task_activity
     WHERE task_id = ?
       AND is_deleted = 0
     ORDER BY created_at DESC`,
    taskId,
  );
}

/**
 * Retrieves all activities for a user from SQLite.
 */
export async function getAllActivitiesLocally(
  userId: string,
): Promise<TaskActivity[]> {
  const db = await getTaskDatabase();

  return db.getAllAsync<TaskActivity>(
    `SELECT *
     FROM task_activity
     WHERE user_id = ?
       AND is_deleted = 0
     ORDER BY created_at DESC`,
    userId,
  );
}
