import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";
import type {
    Subtask,
    Task,
    TaskComment,
    TaskStatus,
} from "../types/task.types";

interface TaskDetails {
  task: Task;
  subtasks: Subtask[];
  comments: TaskComment[];
}

const useTaskDetails = (taskId: string) => {
  const queryClient = useQueryClient();

  // Fetch task, subtasks and comments
  const taskQuery = useQuery({
    queryKey: ["tasks", "detail", taskId],
    enabled: !!taskId,

    queryFn: async (): Promise<TaskDetails> => {
      const { data: task, error: taskError } = await supabase
        .from("tasks")
        .select("*")
        .eq("id", taskId)
        .single();

      if (taskError) throw taskError;

      const { data: subtasks, error: subtaskError } = await supabase
        .from("subtasks")
        .select("*")
        .eq("task_id", taskId)
        .order("created_at", { ascending: true });

      if (subtaskError) throw subtaskError;

      const { data: comments, error: commentError } = await supabase
        .from("task_comments")
        .select("*")
        .eq("task_id", taskId)
        .order("created_at", { ascending: true });

      if (commentError) throw commentError;

      return {
        task: task as Task,
        subtasks: (subtasks ?? []) as Subtask[],
        comments: (comments ?? []) as TaskComment[],
      };
    },
  });

  // Update main task status
  const updateTaskStatus = useMutation({
    mutationFn: async (status: TaskStatus) => {
      const completedAt =
        status === "completed" ? new Date().toISOString() : null;

      const { data, error } = await supabase
        .from("tasks")
        .update({
          status,
          completed_at: completedAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", taskId)
        .select()
        .single();

      if (error) {
        console.error("TASK STATUS UPDATE ERROR:", error);
        throw error;
      }

      return data;
    },

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["tasks", "detail", taskId],
      });

      queryClient.invalidateQueries({
        queryKey: ["tasks", "list"],
      });
    },
  });

  // Add subtask
  const addSubtask = useMutation({
    mutationFn: async (title: string) => {
      const trimmedTitle = title.trim();

      if (!trimmedTitle) {
        throw new Error("Subtask title cannot be empty.");
      }

      const { data, error } = await supabase
        .from("subtasks")
        .insert({
          task_id: taskId,
          title: trimmedTitle,
          is_completed: false,
        })
        .select()
        .single();

      if (error) {
        console.error("ADD SUBTASK ERROR:", error);
        throw error;
      }

      return data;
    },

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["tasks", "detail", taskId],
      });
    },
  });

  // Toggle subtask completion
  const toggleSubtask = useMutation({
    mutationFn: async ({
      subtaskId,
      isCompleted,
    }: {
      subtaskId: string;
      isCompleted: boolean;
    }) => {
      const { data, error } = await supabase
        .from("subtasks")
        .update({
          is_completed: isCompleted,
        })
        .eq("id", subtaskId)
        .select()
        .single();

      if (error) {
        console.error("SUBTASK UPDATE ERROR:", error);
        throw error;
      }

      return data;
    },

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["tasks", "detail", taskId],
      });
    },
  });

  // Add comment
  const addComment = useMutation({
    mutationFn: async (content: string) => {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        throw new Error("You must be logged in to comment.");
      }

      const { data, error } = await supabase
        .from("task_comments")
        .insert({
          task_id: taskId,
          user_id: user.id,
          content: content.trim(),
        })
        .select()
        .single();

      if (error) {
        console.error("ADD COMMENT ERROR:", error);
        throw error;
      }

      return data;
    },

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["tasks", "detail", taskId],
      });
    },
  });

  // Edit comment
  const editComment = useMutation({
    mutationFn: async ({
      commentId,
      content,
    }: {
      commentId: string;
      content: string;
    }) => {
      const { data, error } = await supabase
        .from("task_comments")
        .update({
          content: content.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", commentId)
        .eq("task_id", taskId)
        .select()
        .single();

      if (error) {
        console.error("EDIT COMMENT ERROR:", error);
        throw error;
      }

      return data;
    },

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["tasks", "detail", taskId],
      });
    },
  });

  // Delete comment
  const deleteComment = useMutation({
    mutationFn: async (commentId: string) => {
      const { error } = await supabase
        .from("task_comments")
        .delete()
        .eq("id", commentId)
        .eq("task_id", taskId);

      if (error) {
        console.error("DELETE COMMENT ERROR:", error);
        throw error;
      }
    },

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["tasks", "detail", taskId],
      });
    },
  });

  return {
    ...taskQuery,
    updateTaskStatus,
    addSubtask,
    toggleSubtask,
    addComment,
    editComment,
    deleteComment,
  };
};

export default useTaskDetails;
