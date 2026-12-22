import { useMutation, useQueryClient } from "@tanstack/react-query";

import { createTaskLocally } from "../repositories/taskLocalRepository";
import type { CreateTaskInput, Task } from "../types/task.types";

const useTaskForm = (userId?: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateTaskInput): Promise<Task> => {
      if (!userId) {
        throw new Error("User is not authenticated.");
      }

      const result = await createTaskLocally(userId, input);

      return result.task;
    },

    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["tasks", "list", userId],
      });
    },
  });
};

export default useTaskForm;
