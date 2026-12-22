import { useQuery } from "@tanstack/react-query";

import { getTasksLocally } from "../repositories/taskLocalRepository";
import type { Task } from "../types/task.types";

const useTasks = (currentUserId: string) => {
  return useQuery({
    queryKey: ["tasks", "list", currentUserId],

    queryFn: async (): Promise<Task[]> => {
      return getTasksLocally(currentUserId);
    },

    enabled: !!currentUserId,
  });
};

export default useTasks;
