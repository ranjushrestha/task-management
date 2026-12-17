import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";
import type { CreateTaskInput } from "../types/task.types";

const useTaskForm = (currentUserId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (task: CreateTaskInput) => {
      console.log("========== TASK SAVE START ==========");
      console.log("Complete task payload:", task);
      console.log("Current user ID:", currentUserId);

      const { subtasks, ...taskFields } = task;

      console.log("Subtasks received:", subtasks);
      console.log("Subtask count:", subtasks?.length);

      // 1. Insert main task
      const { data: createdTask, error: taskError } = await supabase
        .from("tasks")
        .insert({
          user_id: currentUserId,
          ...taskFields,
        })
        .select()
        .single();

      console.log("Created task:", createdTask);
      console.log("Task insert error:", taskError);

      if (taskError) {
        throw taskError;
      }

      // 2. Insert subtasks
      if (subtasks && subtasks.length > 0) {
        const subtaskRows = subtasks.map((title) => ({
          task_id: createdTask.id,
          title,
          is_completed: false,
        }));

        console.log("Rows being inserted:", subtaskRows);

        const { data: insertedSubtasks, error: subtaskError } = await supabase
          .from("subtasks")
          .insert(subtaskRows)
          .select();

        console.log("Inserted subtasks:", insertedSubtasks);
        console.log("Subtask insert error:", subtaskError);

        if (subtaskError) {
          throw subtaskError;
        }
      } else {
        console.log("NO SUBTASKS TO INSERT");
      }

      console.log("========== TASK SAVE COMPLETE ==========");

      return createdTask;
    },

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["tasks", "list", currentUserId],
      });
    },
  });
};

export default useTaskForm;
