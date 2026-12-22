import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteTaskLocally } from "../repositories/taskLocalRepository";

type DeleteVariables = {
  taskId: string;
  userId: string;
};

const useTaskDelete = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ taskId, userId }: DeleteVariables) => {
      if (!taskId) {
        throw new Error("Task ID is required.");
      }

      if (!userId) {
        throw new Error("User is not authenticated.");
      }

      return deleteTaskLocally(taskId, userId);
    },

    onSuccess: async (_, variables) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["tasks"],
        }),

        queryClient.removeQueries({
          queryKey: ["tasks", "detail", variables.taskId],
        }),

        queryClient.removeQueries({
          queryKey: ["task-edit", variables.taskId],
        }),
      ]);
    },
  });
};

export default useTaskDelete;
