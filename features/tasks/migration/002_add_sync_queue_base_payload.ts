import type * as SQLite from "expo-sqlite";

export async function up(db: SQLite.SQLiteDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>(
    "PRAGMA table_info(sync_queue);",
  );

  const exists = columns.some((column) => column.name === "base_payload");

  if (!exists) {
    await db.execAsync(`
      ALTER TABLE sync_queue
      ADD COLUMN base_payload TEXT;
    `);
  }
}
