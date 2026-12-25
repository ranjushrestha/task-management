import type * as SQLite from "expo-sqlite";

import { RemoteActivityPayload } from "../repositories/activityRemoteRepository";
import type { RemoteCommentRecord } from "../repositories/commentRemoteRepository";
import type { RemoteSubtaskRecord } from "../repositories/subtaskRemoteRepository";
import type { RemoteTaskRecord } from "../repositories/taskRemoteRepository";

export interface PullData {
  tasks: RemoteTaskRecord[];
  subtasks: RemoteSubtaskRecord[];
  comments: RemoteCommentRecord[];
  activities: RemoteActivityPayload[];
}

export async function savePulledDataLocally(
  db: SQLite.SQLiteDatabase,
  data: PullData,
): Promise<void> {
  // Parent records must be inserted before child records
  // because of the SQLite foreign key constraints.

  for (const task of data.tasks) {
    await db.runAsync(
      `INSERT INTO tasks (
        id, user_id, title, description, priority, status, category,
        due_date, reminder_at, estimated_hours, created_at, updated_at,
        completed_at, sync_status, local_version, server_version,
        server_updated_at, is_deleted, last_sync_error
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', 1, ?, ?, 0, NULL)
      ON CONFLICT(id) DO UPDATE SET
        user_id = excluded.user_id,
        title = excluded.title,
        description = excluded.description,
        priority = excluded.priority,
        status = excluded.status,
        category = excluded.category,
        due_date = excluded.due_date,
        reminder_at = excluded.reminder_at,
        estimated_hours = excluded.estimated_hours,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        completed_at = excluded.completed_at,
        server_version = excluded.server_version,
         server_updated_at = excluded.server_updated_at,
        is_deleted = 0
      WHERE tasks.sync_status = 'synced'`,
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
      task.version,
      task.updated_at,
    );
  }

  for (const subtask of data.subtasks) {
    await db.runAsync(
      `INSERT INTO subtasks (
        id, task_id, title, is_completed, created_at, updated_at,
        sync_status, local_version, server_version,
        server_updated_at, is_deleted, last_sync_error
      )
      VALUES (?, ?, ?, ?, ?, ?, 'synced', 1, ?, ?, 0, NULL)
      ON CONFLICT(id) DO UPDATE SET
        task_id = excluded.task_id,
        title = excluded.title,
        is_completed = excluded.is_completed,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        server_version = excluded.server_version,
         server_updated_at = excluded.server_updated_at,
        is_deleted = 0
      WHERE subtasks.sync_status = 'synced'`,
      subtask.id,
      subtask.task_id,
      subtask.title,
      subtask.is_completed ? 1 : 0,
      subtask.created_at,
      subtask.updated_at,
      subtask.version,
      subtask.updated_at,
    );
  }

  for (const comment of data.comments) {
    await db.runAsync(
      `INSERT INTO task_comments (
        id, task_id, user_id, content, created_at, updated_at,
        sync_status, local_version, server_version,
        server_updated_at, is_deleted, last_sync_error
      )
      VALUES (?, ?, ?, ?, ?, ?, 'synced', 1, ?, ?, 0, NULL)
      ON CONFLICT(id) DO UPDATE SET
        task_id = excluded.task_id,
        user_id = excluded.user_id,
        content = excluded.content,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        server_version = excluded.server_version,
         server_updated_at = excluded.server_updated_at,
        is_deleted = 0
      WHERE task_comments.sync_status = 'synced'`,
      comment.id,
      comment.task_id,
      comment.user_id,
      comment.content,
      comment.created_at,
      comment.updated_at,
      comment.version,
      comment.updated_at,
    );
  }

  for (const activity of data.activities) {
    await db.runAsync(
      `INSERT INTO task_activity (
        id, task_id, user_id, action, description, created_at,
        sync_status, local_version, server_version,
        is_deleted, last_sync_error
      )
      VALUES (?, ?, ?, ?, ?, ?, 'synced', 1, 0, 0, NULL)
      ON CONFLICT(id) DO UPDATE SET
        task_id = excluded.task_id,
        user_id = excluded.user_id,
        action = excluded.action,
        description = excluded.description,
        created_at = excluded.created_at,
        is_deleted = 0
      WHERE task_activity.sync_status = 'synced'`,
      activity.id,
      activity.task_id,
      activity.user_id,
      activity.action,
      activity.description,
      activity.created_at,
    );
  }
}
