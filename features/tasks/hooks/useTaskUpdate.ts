import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { TaskFormData } from "../components/TaskForm";

import useCurrentUserId from "../../../hooks/useCurrentUserId";
import { updateTaskLocally } from "../repositories/taskLocalRepository";

type UpdateTaskVariables = {
  taskId: string;
  data: TaskFormData;
};

const useTaskUpdate = () => {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();

  return useMutation({
    mutationFn: async ({ taskId, data }: UpdateTaskVariables) => {
      if (!taskId) {
        throw new Error("Task ID is required.");
      }

      if (!userId) {
        throw new Error("User is not authenticated.");
      }

      return updateTaskLocally(taskId, data, userId);
    },

    onSuccess: async (_, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["tasks"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["tasks", "detail", variables.taskId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["task-edit", variables.taskId],
        }),
      ]);
    },
  });
};

export default useTaskUpdate;
