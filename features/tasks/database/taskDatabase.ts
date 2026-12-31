import * as SQLite from "expo-sqlite";

import { up as addSyncQueueBasePayload } from "../migration/002_add_sync_queue_base_payload";
import { up as deduplicateOpenSyncConflicts } from "../migration/003_unique_open_sync_conflicts";
import { up as addResolutionConflictId } from "../migration/004_add_resolution_conflict_id";
import { up as enableCascadeDelete } from "../migration/005_cascade_delete";
import { runInTransactionQueue } from "./transactionQueue";

/**
 * Local-first database for tasks and their child records.
 *
 * IMPORTANT:
 * - Screens must read from SQLite, never directly from Supabase.
 * - Local mutations and sync_queue inserts must be performed in the SAME
 *   SQLite transaction (implemented in the repository layer).
 * - A row is marked synced only after Supabase confirms the operation.
 */

const DATABASE_NAME = "task-management.db";
const DATABASE_VERSION = 5;

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

const INITIAL_SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL CHECK (status IN ('todo', 'in_progress', 'completed')),
  category TEXT NOT NULL CHECK (category IN ('personal', 'work', 'other')),
  due_date TEXT,
  reminder_at TEXT,
  estimated_hours REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_at TEXT,

  sync_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (sync_status IN ('synced', 'pending', 'syncing', 'failed')),
  local_version INTEGER NOT NULL DEFAULT 1,
  server_version INTEGER NOT NULL DEFAULT 0,
  server_updated_at TEXT,
  is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
  last_sync_error TEXT
);

CREATE TABLE IF NOT EXISTS subtasks (
  id TEXT PRIMARY KEY NOT NULL,
  task_id TEXT NOT NULL,
  title TEXT NOT NULL,
  is_completed INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sync_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (sync_status IN ('synced', 'pending', 'syncing', 'failed')),
  local_version INTEGER NOT NULL DEFAULT 1,
  server_version INTEGER NOT NULL DEFAULT 0,
  server_updated_at TEXT,
  is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
  last_sync_error TEXT,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_comments (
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
  is_deleted INTEGER NOT NULL DEFAULT 0 CHECK (is_deleted IN (0, 1)),
  last_sync_error TEXT,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS task_activity (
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

  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

-- Durable outbox.
CREATE TABLE IF NOT EXISTS sync_queue (
  id TEXT PRIMARY KEY NOT NULL,
  entity_type TEXT NOT NULL
    CHECK (entity_type IN ('task', 'subtask', 'comment', 'activity')),
  entity_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('CREATE', 'UPDATE', 'DELETE')),
  payload TEXT NOT NULL,
  base_version INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'PROCESSING', 'FAILED', 'COMPLETED')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_error TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  depends_on_operation_id TEXT,
  processing_started_at TEXT,
  completed_at TEXT,
  FOREIGN KEY (depends_on_operation_id) REFERENCES sync_queue(id)
    ON DELETE SET NULL
);

-- Conflict records.
CREATE TABLE IF NOT EXISTS sync_conflicts (
  id TEXT PRIMARY KEY NOT NULL,
  entity_type TEXT NOT NULL
    CHECK (entity_type IN ('task', 'subtask', 'comment')),
  entity_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  base_version INTEGER NOT NULL,
  local_version INTEGER NOT NULL,
  server_version INTEGER NOT NULL,
  base_payload TEXT NOT NULL,
  local_payload TEXT NOT NULL,
  server_payload TEXT NOT NULL,
  conflicting_fields TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN', 'RESOLVED_LOCAL', 'RESOLVED_SERVER', 'RESOLVED_MERGED')),
  resolution_payload TEXT,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS sync_metadata (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Indexes.
CREATE INDEX IF NOT EXISTS idx_tasks_user_updated
  ON tasks(user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_tasks_user_status
  ON tasks(user_id, status, is_deleted);

CREATE INDEX IF NOT EXISTS idx_tasks_user_priority
  ON tasks(user_id, priority, is_deleted);

CREATE INDEX IF NOT EXISTS idx_tasks_user_category
  ON tasks(user_id, category, is_deleted);

CREATE INDEX IF NOT EXISTS idx_tasks_due_date
  ON tasks(user_id, due_date, is_deleted);

CREATE INDEX IF NOT EXISTS idx_subtasks_task
  ON subtasks(task_id, created_at);

CREATE INDEX IF NOT EXISTS idx_comments_task
  ON task_comments(task_id, created_at);

CREATE INDEX IF NOT EXISTS idx_activity_task
  ON task_activity(task_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sync_queue_ready
  ON sync_queue(status, next_retry_at, created_at);

CREATE INDEX IF NOT EXISTS idx_sync_queue_entity
  ON sync_queue(entity_type, entity_id, status);

CREATE INDEX IF NOT EXISTS idx_sync_conflicts_open
  ON sync_conflicts(user_id, status, created_at DESC);
`;

export async function getTaskDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);

      // Enable foreign-key enforcement on this connection.
      await db.execAsync("PRAGMA foreign_keys = ON;");

      const result = await db.getFirstAsync<{ user_version: number }>(
        "PRAGMA user_version;",
      );

      let currentVersion = result?.user_version ?? 0;

      // Version 1: Create original database schema.
      if (currentVersion < 1) {
        await db.execAsync(INITIAL_SCHEMA);
        await db.execAsync("PRAGMA user_version = 1;");
        currentVersion = 1;
      }

      // Version 2: Add sync queue base payload.
      if (currentVersion < 2) {
        await db.withTransactionAsync(async () => {
          await addSyncQueueBasePayload(db);
          await db.execAsync("PRAGMA user_version = 2;");
        });

        currentVersion = 2;
      }

      // Version 3: Keep one active conflict per entity and user.
      if (currentVersion < 3) {
        await db.withTransactionAsync(async () => {
          await deduplicateOpenSyncConflicts(db);
          await db.execAsync("PRAGMA user_version = 3;");
        });

        currentVersion = 3;
      }

      // Version 4: Link resolution UPDATEs to their conflict row.
      if (currentVersion < 4) {
        await db.withTransactionAsync(async () => {
          await addResolutionConflictId(db);
          await db.execAsync("PRAGMA user_version = 4;");
        });

        currentVersion = 4;
      }

      // Version 5: Enable ON DELETE CASCADE for task child tables.
      if (currentVersion < 5) {
        // PRAGMA foreign_keys cannot be changed inside a transaction.
        await db.execAsync("PRAGMA foreign_keys = OFF;");

        try {
          await db.withTransactionAsync(async () => {
            await enableCascadeDelete(db);
            await db.execAsync("PRAGMA user_version = 5;");
          });

          currentVersion = 5;
        } finally {
          // Restore foreign-key enforcement.
          await db.execAsync("PRAGMA foreign_keys = ON;");
        }
      }

      // Verify foreign-key enforcement.
      const foreignKeyStatus = await db.getFirstAsync<{
        foreign_keys: number;
      }>("PRAGMA foreign_keys;");

      if (foreignKeyStatus?.foreign_keys !== 1) {
        throw new Error("SQLite foreign-key enforcement is disabled.");
      }

      // Verify database version.
      if (currentVersion !== DATABASE_VERSION) {
        throw new Error(
          `Database version mismatch. Current: ${currentVersion}, Expected: ${DATABASE_VERSION}`,
        );
      }

      return db;
    })().catch((error) => {
      databasePromise = null;
      throw error;
    });
  }

  return databasePromise;
}

/**
 * Run related local writes as one atomic SQLite transaction.
 * concurrent SQLite transaction handling using a centralized transaction queue.
 */

export async function withTaskTransaction<T>(
  callback: (db: SQLite.SQLiteDatabase) => Promise<T>,
): Promise<T> {
  return runInTransactionQueue(async () => {
    const db = await getTaskDatabase();

    let result!: T;

    await db.withTransactionAsync(async () => {
      result = await callback(db);
    });

    return result;
  });
}

/**
 * Check database tables, task columns and foreign-key configuration.
 */
export async function checkTaskDatabase() {
  const db = await getTaskDatabase();

  const tables = await db.getAllAsync(
    `SELECT name FROM sqlite_master WHERE type = 'table'`,
  );

  console.log("DATABASE TABLES:", tables);

  const columns = await db.getAllAsync(`PRAGMA table_info(tasks)`);

  console.log("TASK TABLE COLUMNS:", columns);

  const version = await db.getFirstAsync(`PRAGMA user_version`);

  console.log("DATABASE VERSION:", version);

  const subtasksForeignKeys = await db.getAllAsync(
    `PRAGMA foreign_key_list(subtasks)`,
  );

  const commentsForeignKeys = await db.getAllAsync(
    `PRAGMA foreign_key_list(task_comments)`,
  );

  const activityForeignKeys = await db.getAllAsync(
    `PRAGMA foreign_key_list(task_activity)`,
  );

  console.log("SUBTASK FOREIGN KEYS:", subtasksForeignKeys);
  console.log("COMMENT FOREIGN KEYS:", commentsForeignKeys);
  console.log("ACTIVITY FOREIGN KEYS:", activityForeignKeys);

  const violations = await db.getAllAsync(`PRAGMA foreign_key_check`);

  console.log("FOREIGN KEY VIOLATIONS:", violations);
}
