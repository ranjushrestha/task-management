import type { RealtimeChannel } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { supabase } from "../../../lib/supabase";
import { withTaskTransaction } from "../database/taskDatabase";
import { pullRemoteData } from "./syncPull";

type RealtimeTable = "tasks" | "subtasks" | "task_comments" | "task_activity";

const DEBOUNCE_MS = 350;

const useSyncRealtimeListener = (userId: string | null) => {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;

    let isActive = true;
    let channel: RealtimeChannel | null = null;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    // Serializes remote pulls and DELETE operations.
    let databaseQueue: Promise<void> = Promise.resolve();

    /**
     * Apply a remote DELETE event to SQLite.
     *
     * Only synced records are marked as deleted.
     * Pending local changes are preserved.
     */
    const applyRemoteDelete = async (
      table: RealtimeTable,
      oldRecord: Record<string, unknown>,
    ): Promise<void> => {
      const id = typeof oldRecord.id === "string" ? oldRecord.id : null;

      if (!id) {
        console.warn(`[Realtime] ${table} DELETE has no valid ID.`);
        return;
      }

      await withTaskTransaction(async (db) => {
        if (table === "tasks") {
          await db.runAsync(
            `UPDATE tasks
             SET is_deleted = 1,
                 server_updated_at = ?
             WHERE id = ?
               AND sync_status = 'synced'`,
            new Date().toISOString(),
            id,
          );

          // Mark synced child records as deleted too.
          await db.runAsync(
            `UPDATE subtasks
             SET is_deleted = 1
             WHERE task_id = ?
               AND sync_status = 'synced'`,
            id,
          );

          await db.runAsync(
            `UPDATE task_comments
             SET is_deleted = 1
             WHERE task_id = ?
               AND sync_status = 'synced'`,
            id,
          );

          await db.runAsync(
            `UPDATE task_activity
             SET is_deleted = 1
             WHERE task_id = ?
               AND sync_status = 'synced'`,
            id,
          );

          return;
        }

        const localTable: Record<Exclude<RealtimeTable, "tasks">, string> = {
          subtasks: "subtasks",
          task_comments: "task_comments",
          task_activity: "task_activity",
        };

        await db.runAsync(
          `UPDATE ${localTable[table]}
           SET is_deleted = 1
           WHERE id = ?
             AND sync_status = 'synced'`,
          id,
        );
      });
    };

    /**
     * Add database operations to a single queue.
     * Prevents overlapping transactions from this listener.
     */
    const enqueueDatabaseOperation = (
      operation: () => Promise<void>,
      description: string,
    ) => {
      databaseQueue = databaseQueue
        .then(async () => {
          if (!isActive) return;

          await operation();
        })
        .catch((error) => {
          console.error(`[Realtime] ${description} failed:`, error);
        });
    };

    /**
     * Invalidate task-related queries after SQLite is updated.
     */
    const invalidateTaskQueries = async () => {
      if (!isActive) return;

      await queryClient.invalidateQueries({
        queryKey: ["tasks"],
      });

      console.log("[Realtime] Task queries invalidated.");
    };

    /**
     * Pull remote changes into SQLite.
     */
    const pullRemoteChanges = () => {
      enqueueDatabaseOperation(async () => {
        console.log("[Realtime] Pulling remote changes into SQLite.");

        const result = await pullRemoteData();

        console.log("[Realtime] Remote changes applied:", result);

        await invalidateTaskQueries();
      }, "Remote pull");
    };

    /**
     * Debounce INSERT and UPDATE events.
     */
    const scheduleRemotePull = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }

      debounceTimer = setTimeout(() => {
        debounceTimer = null;

        if (!isActive) return;

        pullRemoteChanges();
      }, DEBOUNCE_MS);
    };

    /**
     * Handle remote DELETE events.
     */
    const handleRemoteDelete = (
      table: RealtimeTable,
      oldRecord: Record<string, unknown>,
    ) => {
      enqueueDatabaseOperation(async () => {
        console.log(`[Realtime] Applying ${table} DELETE locally.`);

        await applyRemoteDelete(table, oldRecord);

        await invalidateTaskQueries();

        console.log(`[Realtime] ${table} DELETE applied locally.`);
      }, `${table} DELETE`);
    };

    /**
     * Subscribe to one Supabase table.
     */
    const subscribeToTable = (
      currentChannel: RealtimeChannel,
      table: RealtimeTable,
    ): RealtimeChannel => {
      const filter =
        table === "tasks" ||
        table === "task_comments" ||
        table === "task_activity"
          ? { filter: `user_id=eq.${userId}` }
          : {};

      return currentChannel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          ...filter,
        },
        (payload) => {
          if (!isActive) return;

          console.log(
            `[Realtime] ${table} ${payload.eventType}`,
            payload.eventType === "DELETE" ? payload.old : "",
          );

          if (payload.eventType === "DELETE") {
            console.log("handleRemoteDelete", payload.old);
            handleRemoteDelete(table, payload.old as Record<string, unknown>);

            return;
          }

          scheduleRemotePull();
        },
      );
    };

    // Create the Realtime channel.
    channel = supabase.channel(`taskflow-realtime-${userId}`);

    channel = subscribeToTable(channel, "tasks");
    channel = subscribeToTable(channel, "subtasks");
    channel = subscribeToTable(channel, "task_comments");
    channel = subscribeToTable(channel, "task_activity");

    channel.subscribe((status) => {
      if (!isActive) return;

      console.log("[Realtime] Subscription status:", status);

      if (status === "SUBSCRIBED") {
        // Reconcile changes that happened while disconnected.
        scheduleRemotePull();
      }
    });

    // Cleanup.
    return () => {
      isActive = false;

      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }

      if (channel) {
        console.log("[Realtime] Stopping listener.");

        void supabase.removeChannel(channel);
        channel = null;
      }
    };
  }, [userId, queryClient]);
};

export default useSyncRealtimeListener;
