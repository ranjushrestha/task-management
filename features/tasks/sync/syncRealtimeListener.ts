import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "../../../lib/supabase";
import { withTaskTransaction } from "../database/taskDatabase";
import { pullRemoteData } from "./syncPull";

type RealtimeTable = "tasks" | "subtasks" | "task_comments" | "task_activity";

const DEBOUNCE_MS = 350;

let activeChannel: RealtimeChannel | null = null;
let activeUserId: string | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let pullInProgress = false;
let pullRequestedAgain = false;

/**
 * A Realtime DELETE is not returned by a later SELECT, so it must be
 * reflected locally from the DELETE event itself. Only synced rows are
 * changed; pending local work is deliberately preserved.
 */
async function applyRemoteDelete(
  table: RealtimeTable,
  oldRecord: Record<string, unknown>,
): Promise<void> {
  const id = typeof oldRecord.id === "string" ? oldRecord.id : null;
  if (!id) return;

  await withTaskTransaction(async (db) => {
    if (table === "tasks") {
      await db.runAsync(
        `UPDATE tasks
         SET is_deleted = 1, server_updated_at = ?
         WHERE id = ? AND sync_status = 'synced'`,
        new Date().toISOString(),
        id,
      );

      // Hide remote-deleted child rows too, without touching local pending work.
      await db.runAsync(
        `UPDATE subtasks SET is_deleted = 1
         WHERE task_id = ? AND sync_status = 'synced'`,
        id,
      );
      await db.runAsync(
        `UPDATE task_comments SET is_deleted = 1
         WHERE task_id = ? AND sync_status = 'synced'`,
        id,
      );
      await db.runAsync(
        `UPDATE task_activity SET is_deleted = 1
         WHERE task_id = ? AND sync_status = 'synced'`,
        id,
      );
      return;
    }

    const localTable = {
      subtasks: "subtasks",
      task_comments: "task_comments",
      task_activity: "task_activity",
    } as const;

    await db.runAsync(
      `UPDATE ${localTable[table]}
       SET is_deleted = 1
       WHERE id = ? AND sync_status = 'synced'`,
      id,
    );
  });
}

async function pullLatestRemoteData(userId: string): Promise<void> {
  if (activeUserId !== userId) return;

  if (pullInProgress) {
    pullRequestedAgain = true;
    return;
  }

  pullInProgress = true;

  try {
    do {
      pullRequestedAgain = false;
      if (activeUserId !== userId) return;

      console.log("[Realtime] Pulling remote changes into SQLite.");
      const result = await pullRemoteData();
      console.log("[Realtime] Remote changes applied:", result);
    } while (pullRequestedAgain && activeUserId === userId);
  } catch (error) {
    console.error("[Realtime] Failed to apply remote changes:", error);
  } finally {
    pullInProgress = false;
  }
}

function scheduleRemotePull(userId: string): void {
  if (debounceTimer) clearTimeout(debounceTimer);

  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void pullLatestRemoteData(userId);
  }, DEBOUNCE_MS);
}

function subscribeToTable(
  channel: RealtimeChannel,
  table: RealtimeTable,
  userId: string,
): RealtimeChannel {
  // Child tables without user_id are still protected by Supabase RLS.
  const filter =
    table === "tasks" || table === "task_comments" || table === "task_activity"
      ? { filter: `user_id=eq.${userId}` }
      : {};

  return channel.on(
    "postgres_changes",
    {
      event: "*",
      schema: "public",
      table,
      ...filter,
    },
    (payload) => {
      if (activeUserId !== userId) return;

      console.log(`[Realtime] ${table} ${payload.eventType}`);

      if (payload.eventType === "DELETE") {
        void applyRemoteDelete(
          table,
          payload.old as Record<string, unknown>,
        ).catch((error) => {
          console.error(`[Realtime] ${table} delete handling failed:`, error);
        });
        return;
      }

      // Reuse the existing pull + SQLite transaction code. It already avoids
      // overwriting rows whose local sync_status is not 'synced'.
      scheduleRemotePull(userId);
    },
  );
}

/** Start listening for remote changes for the authenticated user. */
export function startSyncRealtimeListener(userId: string): () => void {
  if (activeChannel && activeUserId === userId) {
    return stopSyncRealtimeListener;
  }

  stopSyncRealtimeListener();
  activeUserId = userId;
  pullRequestedAgain = false;

  let channel = supabase.channel(`taskflow-realtime-${userId}`);
  channel = subscribeToTable(channel, "tasks", userId);
  channel = subscribeToTable(channel, "subtasks", userId);
  channel = subscribeToTable(channel, "task_comments", userId);
  channel = subscribeToTable(channel, "task_activity", userId);

  activeChannel = channel;

  channel.subscribe((status) => {
    console.log("[Realtime] Subscription status:", status);
    if (status === "SUBSCRIBED") {
      // Reconcile after subscribing to cover changes made during connection.
      scheduleRemotePull(userId);
    }
  });

  return stopSyncRealtimeListener;
}

/** Stop the active Realtime subscription and pending debounce timer. */
export function stopSyncRealtimeListener(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }

  const channel = activeChannel;
  activeChannel = null;
  activeUserId = null;
  pullRequestedAgain = false;

  if (channel) {
    void supabase.removeChannel(channel);
  }
}
