import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";
import type {
  Subtask,
  Task,
  TaskComment,
  TaskStatus,
} from "../types/task.types";

interface TaskActivity {
  id: string;
  task_id: string;
  user_id: string;
  action: string;
  description: Record<string, unknown> | null;
  created_at: string;
}

interface TaskDetails {
  task: Task;
  subtasks: Subtask[];
  comments: TaskComment[];
  activity: TaskActivity[];
}

const useTaskDetails = (taskId: string) => {
  const queryClient = useQueryClient();

  // Helper: record an activity
  const logActivity = async (
    action: string,
    description: Record<string, unknown> = {},
  ) => {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      console.error("ACTIVITY USER ERROR:", userError);
      return;
    }

    const { error } = await supabase.from("task_activity").insert({
      task_id: taskId,
      user_id: user.id,
      action,
      description,
    });

    if (error) {
      console.error("ACTIVITY LOG ERROR:", error);
    }
  };

  // Fetch task, subtasks, comments and activity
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

      const { data: activity, error: activityError } = await supabase
        .from("task_activity")
        .select("*")
        .eq("task_id", taskId)
        .order("created_at", { ascending: false });

      if (activityError) throw activityError;

      return {
        task: task as Task,
        subtasks: (subtasks ?? []) as Subtask[],
        comments: (comments ?? []) as TaskComment[],
        activity: (activity ?? []) as TaskActivity[],
      };
    },
  });

  // Update main task status
  const updateTaskStatus = useMutation({
    mutationFn: async (status: TaskStatus) => {
      const { data: currentTask, error: fetchError } = await supabase
        .from("tasks")
        .select("status")
        .eq("id", taskId)
        .single();

      if (fetchError) throw fetchError;

      const oldStatus = currentTask.status;

      if (oldStatus === status) {
        return null;
      }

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

      await logActivity("status_changed", {
        old_status: oldStatus,
        new_status: status,
      });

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

      await logActivity("subtask_added", {
        subtask_id: data.id,
        title: data.title,
      });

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

      await logActivity(
        isCompleted ? "subtask_completed" : "subtask_reopened",
        {
          subtask_id: subtaskId,
          title: data.title,
        },
      );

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
      const trimmedContent = content.trim();

      if (!trimmedContent) {
        throw new Error("Comment cannot be empty.");
      }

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
          content: trimmedContent,
        })
        .select()
        .single();

      if (error) {
        console.error("ADD COMMENT ERROR:", error);
        throw error;
      }

      await logActivity("comment_added", {
        comment_id: data.id,
      });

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
      const trimmedContent = content.trim();

      if (!trimmedContent) {
        throw new Error("Comment cannot be empty.");
      }

      const { data, error } = await supabase
        .from("task_comments")
        .update({
          content: trimmedContent,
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

      await logActivity("comment_edited", {
        comment_id: commentId,
      });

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

      await logActivity("comment_deleted", {
        comment_id: commentId,
      });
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
