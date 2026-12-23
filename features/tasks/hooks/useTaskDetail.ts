import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { TaskStatus } from "../types/task.types";

import {
  getTaskDetailsLocally,
  updateTaskStatusLocally,
} from "../repositories/taskLocalRepository";

import {
  addSubtaskLocally,
  deleteSubtaskLocally,
  toggleSubtaskLocally,
  updateSubtaskLocally,
} from "../repositories/subtaskLocalRepository";

import {
  addCommentLocally,
  deleteCommentLocally,
  editCommentLocally,
} from "../repositories/commentLocalRepository";

import useCurrentUserId from "../../../hooks/useCurrentUserId";

const useTaskDetails = (taskId: string) => {
  const queryClient = useQueryClient();
  const userId = useCurrentUserId();

  // Refresh task details and task list after local mutations.
  const invalidateTaskQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["tasks", "detail", taskId],
      }),
      queryClient.invalidateQueries({
        queryKey: ["tasks", "list", userId],
      }),
    ]);
  };

  // READ task, subtasks, comments and activity from SQLite.
  const taskQuery = useQuery({
    queryKey: ["tasks", "detail", taskId],
    enabled: !!taskId,
    queryFn: () => getTaskDetailsLocally(taskId),
  });

  // UPDATE task status locally and queue it for sync.
  // Activity creation should happen inside this repository transaction.
  const updateTaskStatus = useMutation({
    mutationFn: async (status: TaskStatus) => {
      if (!taskId) {
        throw new Error("Task ID is required.");
      }

      if (!userId) {
        throw new Error("User is not authenticated.");
      }

      return updateTaskStatusLocally(taskId, status, userId);
    },
    onSuccess: invalidateTaskQueries,
  });

  // ADD a subtask locally and queue CREATE.
  // Activity creation should happen inside this repository transaction.
  const addSubtask = useMutation({
    mutationFn: async (title: string) => {
      if (!taskId) {
        throw new Error("Task ID is required.");
      }

      if (!userId) {
        throw new Error("User is not authenticated.");
      }

      const trimmedTitle = title.trim();

      if (!trimmedTitle) {
        throw new Error("Subtask title cannot be empty.");
      }

      return addSubtaskLocally(taskId, trimmedTitle, userId);
    },
    onSuccess: invalidateTaskQueries,
  });

  // EDIT a subtask locally and queue UPDATE.
  const editSubtask = useMutation({
    mutationFn: async ({
      subtaskId,
      title,
    }: {
      subtaskId: string;
      title: string;
    }) => {
      if (!userId) {
        throw new Error("User is not authenticated.");
      }

      const trimmedTitle = title.trim();

      if (!trimmedTitle) {
        throw new Error("Subtask title cannot be empty.");
      }

      return updateSubtaskLocally(subtaskId, trimmedTitle, userId);
    },
    onSuccess: invalidateTaskQueries,
  });

  // TOGGLE subtask completion locally and queue UPDATE.
  const toggleSubtask = useMutation({
    mutationFn: async ({
      subtaskId,
      isCompleted,
    }: {
      subtaskId: string;
      isCompleted: boolean;
    }) => {
      if (!userId) {
        throw new Error("User is not authenticated.");
      }

      return toggleSubtaskLocally(subtaskId, isCompleted, userId);
    },
    onSuccess: invalidateTaskQueries,
  });

  // DELETE a subtask locally and queue DELETE.
  const deleteSubtask = useMutation({
    mutationFn: async (subtaskId: string) => {
      if (!userId) {
        throw new Error("User is not authenticated.");
      }

      return deleteSubtaskLocally(subtaskId, userId);
    },
    onSuccess: invalidateTaskQueries,
  });

  // ADD a comment locally and queue CREATE.
  const addComment = useMutation({
    mutationFn: async (content: string) => {
      if (!taskId) {
        throw new Error("Task ID is required.");
      }

      if (!userId) {
        throw new Error("You must be logged in to comment.");
      }

      const trimmedContent = content.trim();

      if (!trimmedContent) {
        throw new Error("Comment cannot be empty.");
      }

      return addCommentLocally(taskId, userId, trimmedContent);
    },
    onSuccess: invalidateTaskQueries,
  });

  // EDIT a comment locally and queue UPDATE.
  const editComment = useMutation({
    mutationFn: async ({
      commentId,
      content,
    }: {
      commentId: string;
      content: string;
    }) => {
      if (!taskId) {
        throw new Error("Task ID is required.");
      }

      if (!userId) {
        throw new Error("You must be logged in to edit comments.");
      }

      const trimmedContent = content.trim();

      if (!trimmedContent) {
        throw new Error("Comment cannot be empty.");
      }

      return editCommentLocally(commentId, taskId, userId, trimmedContent);
    },
    onSuccess: invalidateTaskQueries,
  });

  // DELETE a comment locally and queue DELETE.
  const deleteComment = useMutation({
    mutationFn: async (commentId: string) => {
      if (!taskId) {
        throw new Error("Task ID is required.");
      }

      if (!userId) {
        throw new Error("You must be logged in to delete comments.");
      }

      return deleteCommentLocally(commentId, taskId, userId);
    },
    onSuccess: invalidateTaskQueries,
  });

  return {
    ...taskQuery,

    updateTaskStatus,

    addSubtask,
    editSubtask,
    toggleSubtask,
    deleteSubtask,

    addComment,
    editComment,
    deleteComment,
  };
};

export default useTaskDetails;
