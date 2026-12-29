import type { RealtimeChannel } from "@supabase/supabase-js";

import { supabase } from "../../../lib/supabase";
import { withTaskTransaction } from "../database/taskDatabase";
import { pullRemoteData } from "./syncPull";

type RealtimeTable = "tasks" | "subtasks" | "task_comments" | "task_activity";

const DEBOUNCE_MS = 150;
const RECONNECT_DELAY_MS = 1000;

let activeChannel: RealtimeChannel | null = null;
let activeUserId: string | null = null;

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

let pullInProgress = false;
let pullRequestedAgain = false;

let generation = 0;
let reconnecting = false;

let onRemoteDataApplied: (() => void) | null = null;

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

      for (const childTable of ["subtasks", "task_comments", "task_activity"]) {
        await db.runAsync(
          `UPDATE ${childTable}
           SET is_deleted = 1
           WHERE task_id = ? AND sync_status = 'synced'`,
          id,
        );
      }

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

      console.log("[Realtime] Pulling remote changes.");

      const result = await pullRemoteData();

      console.log("[Realtime] Remote changes applied:", result);

      // Refresh React Query after SQLite has been updated.
      onRemoteDataApplied?.();
    } while (pullRequestedAgain && activeUserId === userId);
  } catch (error) {
    console.error("[Realtime] Pull failed:", error);
  } finally {
    pullInProgress = false;
  }
}

function scheduleRemotePull(userId: string): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }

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
          console.error(`[Realtime] Delete failed (${table}):`, error);
        });

        return;
      }

      scheduleRemotePull(userId);
    },
  );
}

function clearTimers(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

async function reconnectRealtime(
  userId: string,
  currentGeneration: number,
): Promise<void> {
  if (
    activeUserId !== userId ||
    generation !== currentGeneration ||
    reconnecting
  ) {
    return;
  }

  reconnecting = true;

  try {
    const oldChannel = activeChannel;

    activeChannel = null;

    if (oldChannel) {
      console.log("[Realtime] Removing failed channel.");

      await supabase.removeChannel(oldChannel);
    }

    if (activeUserId !== userId || generation !== currentGeneration) {
      return;
    }

    console.log("[Realtime] Reconnecting...");

    createRealtimeChannel(userId, currentGeneration);
  } catch (error) {
    console.error("[Realtime] Reconnection failed:", error);

    scheduleReconnect(userId, currentGeneration);
  } finally {
    reconnecting = false;
  }
}

function scheduleReconnect(userId: string, currentGeneration: number): void {
  if (activeUserId !== userId || generation !== currentGeneration) {
    return;
  }

  if (reconnectTimer) return;

  console.warn(`[Realtime] Reconnecting in ${RECONNECT_DELAY_MS}ms`);

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;

    void reconnectRealtime(userId, currentGeneration);
  }, RECONNECT_DELAY_MS);
}

function createRealtimeChannel(
  userId: string,
  currentGeneration: number,
): void {
  if (activeUserId !== userId || generation !== currentGeneration) {
    return;
  }

  if (activeChannel) {
    return;
  }

  let channel = supabase.channel(`taskflow-realtime-${userId}`);

  channel = subscribeToTable(channel, "tasks", userId);
  channel = subscribeToTable(channel, "subtasks", userId);
  channel = subscribeToTable(channel, "task_comments", userId);
  channel = subscribeToTable(channel, "task_activity", userId);

  activeChannel = channel;

  channel.subscribe((status, error) => {
    // Ignore callbacks from old or replaced channels.
    if (
      activeUserId !== userId ||
      generation !== currentGeneration ||
      activeChannel !== channel
    ) {
      return;
    }

    console.log("[Realtime] Subscription status:", status);

    if (error) {
      console.error("[Realtime] Subscription error:", error);
    }

    if (status === "SUBSCRIBED") {
      console.log("[Realtime] Successfully connected.");

      scheduleRemotePull(userId);
      return;
    }

    if (
      status === "CHANNEL_ERROR" ||
      status === "TIMED_OUT" ||
      status === "CLOSED"
    ) {
      console.error("[Realtime] Connection lost. Scheduling recovery.", status);

      scheduleReconnect(userId, currentGeneration);
    }
  });
}

export function startSyncRealtimeListener(
  userId: string,
  onDataApplied?: () => void,
): () => void {
  if (activeChannel && activeUserId === userId) {
    console.log("[Realtime] Listener already running.");

    onRemoteDataApplied = onDataApplied ?? null;

    return stopSyncRealtimeListener;
  }

  stopSyncRealtimeListener();

  generation += 1;

  const currentGeneration = generation;

  activeUserId = userId;
  onRemoteDataApplied = onDataApplied ?? null;
  pullRequestedAgain = false;

  console.log("[Realtime] Starting listener for user:", userId);

  createRealtimeChannel(userId, currentGeneration);

  return stopSyncRealtimeListener;
}
export function stopSyncRealtimeListener(): void {
  generation += 1;

  clearTimers();

  const channel = activeChannel;

  activeChannel = null;
  activeUserId = null;

  pullRequestedAgain = false;

  if (channel) {
    console.log("[Realtime] Stopping listener.");

    void supabase.removeChannel(channel);
  }
  onRemoteDataApplied = null;
}
