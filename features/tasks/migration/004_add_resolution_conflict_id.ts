import type * as SQLite from "expo-sqlite";

/** Adds the link from a queued resolution UPDATE to its OPEN conflict row. */
export async function up(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(sync_queue);",
  );

  const exists = columns.some(
    (column) => column.name === "resolution_conflict_id",
  );

  if (!exists) {
    await db.execAsync(`
      ALTER TABLE sync_queue
      ADD COLUMN resolution_conflict_id TEXT;
    `);
  }

  await db.execAsync(`
    CREATE INDEX IF NOT EXISTS idx_sync_queue_resolution_conflict
    ON sync_queue(resolution_conflict_id)
    WHERE resolution_conflict_id IS NOT NULL;
  `);
}
