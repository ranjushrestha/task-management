import { supabase } from "../../../lib/supabase";

import type { TaskActivity } from "../types/activity.types";

export type RemoteActivityPayload = Pick<
  TaskActivity,
  "id" | "task_id" | "user_id" | "action" | "description" | "created_at"
>;

const ACTIVITY_TABLE = "task_activity";

export async function getRemoteActivitiesForTasks(
  taskIds: string[],
): Promise<RemoteActivityPayload[]> {
  const results: RemoteActivityPayload[] = [];
  const chunkSize = 100;
  const pageSize = 1000;

  for (let i = 0; i < taskIds.length; i += chunkSize) {
    const taskIdChunk = taskIds.slice(i, i + chunkSize);
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from(ACTIVITY_TABLE)
        .select("id,task_id,user_id,action,description,created_at")
        .in("task_id", taskIdChunk)
        .order("created_at", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) throw error;

      const page = (data ?? []) as RemoteActivityPayload[];
      results.push(...page);

      if (page.length < pageSize) break;

      from += pageSize;
    }
  }

  return results;
}
