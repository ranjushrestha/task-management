import type * as SQLite from "expo-sqlite";

/**
 * Rebuild child tables with ON DELETE CASCADE.
 *
 * Existing records and synchronization metadata are preserved.
 */
export async function up(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    -- Rebuild subtasks
    CREATE TABLE subtasks_new (
      id TEXT PRIMARY KEY NOT NULL,
      task_id TEXT NOT NULL,
      title TEXT NOT NULL,
      is_completed INTEGER NOT NULL DEFAULT 0
        CHECK (is_completed IN (0, 1)),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (sync_status IN ('synced', 'pending', 'syncing', 'failed')),
      local_version INTEGER NOT NULL DEFAULT 1,
      server_version INTEGER NOT NULL DEFAULT 0,
      server_updated_at TEXT,
      is_deleted INTEGER NOT NULL DEFAULT 0
        CHECK (is_deleted IN (0, 1)),
      last_sync_error TEXT,
      FOREIGN KEY (task_id)
        REFERENCES tasks(id)
        ON DELETE CASCADE
    );

    INSERT INTO subtasks_new (
      id, task_id, title, is_completed,
      created_at, updated_at, sync_status,
      local_version, server_version, server_updated_at,
      is_deleted, last_sync_error
    )
    SELECT
      id, task_id, title, is_completed,
      created_at, updated_at, sync_status,
      local_version, server_version, server_updated_at,
      is_deleted, last_sync_error
    FROM subtasks;

    DROP TABLE subtasks;
    ALTER TABLE subtasks_new RENAME TO subtasks;


    -- Rebuild task_comments
    CREATE TABLE task_comments_new (
      id TEXT PRIMARY KEY NOT NULL,
      task_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (sync_status IN ('synced', 'pending', 'syncing', 'failed')),
      local_version INTEGER NOT NULL DEFAULT 1,
      server_version INTEGER NOT NULL DEFAULT 0,
      server_updated_at TEXT,
      is_deleted INTEGER NOT NULL DEFAULT 0
        CHECK (is_deleted IN (0, 1)),
      last_sync_error TEXT,
      FOREIGN KEY (task_id)
        REFERENCES tasks(id)
        ON DELETE CASCADE
    );

    INSERT INTO task_comments_new (
      id, task_id, user_id, content,
      created_at, updated_at, sync_status,
      local_version, server_version, server_updated_at,
      is_deleted, last_sync_error
    )
    SELECT
      id, task_id, user_id, content,
      created_at, updated_at, sync_status,
      local_version, server_version, server_updated_at,
      is_deleted, last_sync_error
    FROM task_comments;

    DROP TABLE task_comments;
    ALTER TABLE task_comments_new RENAME TO task_comments;


    -- Rebuild task_activity
    CREATE TABLE task_activity_new (
      id TEXT PRIMARY KEY NOT NULL,
      task_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (sync_status IN ('synced', 'pending', 'syncing', 'failed')),
      local_version INTEGER NOT NULL DEFAULT 1,
      server_version INTEGER NOT NULL DEFAULT 0,
      is_deleted INTEGER NOT NULL DEFAULT 0
        CHECK (is_deleted IN (0, 1)),
      last_sync_error TEXT,
      FOREIGN KEY (task_id)
        REFERENCES tasks(id)
        ON DELETE CASCADE
    );

    INSERT INTO task_activity_new (
      id, task_id, user_id, action, description,
      created_at, sync_status, local_version,
      server_version, is_deleted, last_sync_error
    )
    SELECT
      id, task_id, user_id, action, description,
      created_at, sync_status, local_version,
      server_version, is_deleted, last_sync_error
    FROM task_activity;

    DROP TABLE task_activity;
    ALTER TABLE task_activity_new RENAME TO task_activity;


    -- Restore indexes removed when the original tables were dropped.
    CREATE INDEX IF NOT EXISTS idx_subtasks_task
      ON subtasks(task_id, created_at);

    CREATE INDEX IF NOT EXISTS idx_comments_task
      ON task_comments(task_id, created_at);

    CREATE INDEX IF NOT EXISTS idx_activity_task
      ON task_activity(task_id, created_at DESC);
  `);

  const violations = await db.getAllAsync("PRAGMA foreign_key_check;");

  if (violations.length > 0) {
    throw new Error(
      "Foreign key violations detected during cascade migration.",
    );
  }
}
