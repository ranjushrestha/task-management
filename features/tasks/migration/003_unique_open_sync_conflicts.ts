import type * as SQLite from "expo-sqlite";

export async function up(db: SQLite.SQLiteDatabase): Promise<void> {
  // Preserve every historical conflict, but close older duplicate OPEN rows.
  // The newest OPEN snapshot for each entity/user remains active.
  await db.execAsync(`
    UPDATE sync_conflicts
    SET
      status = 'RESOLVED_MERGED',
      resolution_payload = '{"reason":"superseded_duplicate_open_conflict"}',
      resolved_at = datetime('now')
    WHERE status = 'OPEN'
      AND EXISTS (
        SELECT 1
        FROM sync_conflicts AS newer
        WHERE newer.entity_type = sync_conflicts.entity_type
          AND newer.entity_id = sync_conflicts.entity_id
          AND newer.user_id = sync_conflicts.user_id
          AND newer.status = 'OPEN'
          AND (
            newer.created_at > sync_conflicts.created_at
            OR (
              newer.created_at = sync_conflicts.created_at
              AND newer.id > sync_conflicts.id
            )
          )
      );

    UPDATE tasks
    SET server_version = (
          SELECT conflict.server_version
          FROM sync_conflicts AS conflict
          WHERE conflict.entity_type = 'task'
            AND conflict.entity_id = tasks.id
            AND conflict.user_id = tasks.user_id
            AND conflict.status = 'OPEN'
          LIMIT 1
        ),
        sync_status = 'failed',
        last_sync_error = 'Unresolved synchronization conflict'
    WHERE EXISTS (
      SELECT 1 FROM sync_conflicts AS conflict
      WHERE conflict.entity_type = 'task'
        AND conflict.entity_id = tasks.id
        AND conflict.user_id = tasks.user_id
        AND conflict.status = 'OPEN'
    );

    UPDATE subtasks
    SET server_version = (
          SELECT conflict.server_version
          FROM sync_conflicts AS conflict
          JOIN tasks ON tasks.id = subtasks.task_id
          WHERE conflict.entity_type = 'subtask'
            AND conflict.entity_id = subtasks.id
            AND conflict.user_id = tasks.user_id
            AND conflict.status = 'OPEN'
          LIMIT 1
        ),
        sync_status = 'failed',
        last_sync_error = 'Unresolved synchronization conflict'
    WHERE EXISTS (
      SELECT 1
      FROM sync_conflicts AS conflict
      JOIN tasks ON tasks.id = subtasks.task_id
      WHERE conflict.entity_type = 'subtask'
        AND conflict.entity_id = subtasks.id
        AND conflict.user_id = tasks.user_id
        AND conflict.status = 'OPEN'
    );

    UPDATE task_comments
    SET server_version = (
          SELECT conflict.server_version
          FROM sync_conflicts AS conflict
          WHERE conflict.entity_type = 'comment'
            AND conflict.entity_id = task_comments.id
            AND conflict.user_id = task_comments.user_id
            AND conflict.status = 'OPEN'
          LIMIT 1
        ),
        sync_status = 'failed',
        last_sync_error = 'Unresolved synchronization conflict'
    WHERE EXISTS (
      SELECT 1 FROM sync_conflicts AS conflict
      WHERE conflict.entity_type = 'comment'
        AND conflict.entity_id = task_comments.id
        AND conflict.user_id = task_comments.user_id
        AND conflict.status = 'OPEN'
    );

    UPDATE sync_queue
    SET status = 'FAILED',
        last_error = 'Blocked by existing unresolved synchronization conflict',
        next_retry_at = NULL,
        processing_started_at = NULL,
        updated_at = datetime('now')
    WHERE operation = 'UPDATE'
      AND status IN ('PENDING', 'PROCESSING')
      AND EXISTS (
        SELECT 1 FROM sync_conflicts AS conflict
        WHERE conflict.entity_type = sync_queue.entity_type
          AND conflict.entity_id = sync_queue.entity_id
          AND conflict.user_id = sync_queue.user_id
          AND conflict.status = 'OPEN'
      );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_one_open_conflict_per_entity_user
      ON sync_conflicts(entity_type, entity_id, user_id)
      WHERE status = 'OPEN';
  `);
}
