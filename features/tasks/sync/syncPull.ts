import { supabase } from "../../../lib/supabase";

import { getTaskDatabase, withTaskTransaction } from "../database/taskDatabase";

import { getRemoteCommentsForTasks } from "../repositories/commentRemoteRepository";
import { getRemoteSubtasksForTasks } from "../repositories/subtaskRemoteRepository";
import { getRemoteTasksForUser } from "../repositories/taskRemoteRepository";

import { getRemoteActivitiesForTasks } from "../repositories/activityRemoteRepository";
import { savePulledDataLocally } from "./syncPullRepository";

export interface PullResult {
  tasks: number;
  subtasks: number;
  comments: number;
  activities: number;
}

export async function pullRemoteData(): Promise<PullResult> {
  const { data: authData, error: authError } = await supabase.auth.getUser();

  if (authError) throw authError;

  const user = authData.user;

  if (!user) {
    throw new Error("Cannot pull data: no authenticated user.");
  }

  const tasks = await getRemoteTasksForUser(user.id);

  // Child records can only be fetched after we know the remote task IDs.
  const taskIds = tasks.map((task) => task.id);

  const [subtasks, comments, activities] =
    taskIds.length > 0
      ? await Promise.all([
          getRemoteSubtasksForTasks(taskIds),
          getRemoteCommentsForTasks(taskIds),
          getRemoteActivitiesForTasks(taskIds),
        ])
      : [[], [], []];

  const result: PullResult = {
    tasks: tasks.length,
    subtasks: subtasks.length,
    comments: comments.length,
    activities: activities.length,
  };

  const db = await getTaskDatabase();

  await withTaskTransaction(async (transactionDb) => {
    await savePulledDataLocally(transactionDb, {
      tasks,
      subtasks,
      comments,
      activities,
    });

    await transactionDb.runAsync(
      `INSERT INTO sync_metadata (key, value, updated_at)
       VALUES ('last_pull_at', ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = excluded.updated_at`,
      new Date().toISOString(),
      new Date().toISOString(),
    );
  });

  return result;
}
