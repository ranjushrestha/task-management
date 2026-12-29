import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import type { ThemeColors } from "../../../../constant/themes";
import { useTheme } from "../../../../context/ThemeContext";
import useTaskDelete from "../../../../features/tasks/hooks/useTaskDelete";
import useTaskDetails from "../../../../features/tasks/hooks/useTaskDetail";
import type { TaskStatus } from "../../../../features/tasks/types/task.types";
import useCurrentUserId from "../../../../hooks/useCurrentUserId";

const STATUS_OPTIONS: {
  label: string;
  value: TaskStatus;
}[] = [
  { label: "To do", value: "todo" },
  { label: "In progress", value: "in_progress" },
  { label: "Completed", value: "completed" },
];

const ACTION_LABELS: Record<string, string> = {
  task_created: "Created task",
  status_changed: "Changed task status",
  subtask_added: "Added a subtask",
  subtask_completed: "Completed a subtask",
  subtask_reopened: "Reopened a subtask",
  comment_added: "Added a comment",
  comment_edited: "Edited a comment",
  comment_deleted: "Deleted a comment",
};

interface ActivityDescription {
  old_status?: string;
  new_status?: string;
  title?: string;
}

const parseActivityDescription = (
  value: string | null | undefined,
): ActivityDescription => {
  if (!value) return {};

  try {
    const parsed: unknown = JSON.parse(value);

    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return parsed as ActivityDescription;
    }

    return {};
  } catch {
    return { title: value };
  }
};

const TaskDetailsScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>();

  // Theme
  const { theme } = useTheme();
  const styles = createStyles(theme);

  const deleteTask = useTaskDelete();
  const currentUserId = useCurrentUserId();

  const {
    data,
    isLoading,
    error,
    updateTaskStatus,
    addSubtask,
    toggleSubtask,
    addComment,
    editComment,
    deleteComment,
  } = useTaskDetails(id);

  const [subtaskText, setSubtaskText] = useState("");
  const [commentText, setCommentText] = useState("");
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  // Loading
  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={styles.loadingText}>Loading task...</Text>
      </View>
    );
  }

  // Error
  if (error || !data) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={40} color={theme.error} />

        <Text style={styles.errorText}>Could not load task.</Text>

        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const { task, subtasks, comments, activity } = data;

  // Delete task
  const handleDeleteTask = () => {
    Alert.alert(
      "Delete task",
      `Are you sure you want to delete "${task.title}"? This action cannot be undone.`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              if (!currentUserId) {
                throw new Error("User is not authenticated.");
              }

              await deleteTask.mutateAsync({
                taskId: id,
                userId: currentUserId,
              });

              router.replace("/(tabs)/task");
            } catch (error) {
              console.error("DELETE TASK ERROR:", error);

              Alert.alert(
                "Error",
                "Could not delete the task. Please try again.",
              );
            }
          },
        },
      ],
    );
  };

  // Update task status
  const handleUpdateStatus = (status: TaskStatus) => {
    if (status === task.status || updateTaskStatus.isPending) {
      return;
    }

    updateTaskStatus.mutate(status, {
      onError: (error) => {
        console.error("TASK STATUS UPDATE ERROR:", error);

        Alert.alert("Error", "Could not update task status. Please try again.");
      },
    });
  };

  // Add subtask
  const handleAddSubtask = () => {
    const trimmedTitle = subtaskText.trim();

    if (!trimmedTitle) {
      Alert.alert("Empty subtask", "Please enter a subtask title.");
      return;
    }

    addSubtask.mutate(trimmedTitle, {
      onSuccess: () => {
        setSubtaskText("");
      },
      onError: (error) => {
        console.error("ADD SUBTASK ERROR:", error);

        Alert.alert("Error", "Could not add subtask. Please try again.");
      },
    });
  };

  // Toggle subtask
  const handleToggleSubtask = (subtaskId: string, currentValue: boolean) => {
    toggleSubtask.mutate(
      {
        subtaskId,
        isCompleted: !currentValue,
      },
      {
        onError: (error) => {
          console.error("SUBTASK UPDATE ERROR:", error);

          Alert.alert("Error", "Could not update subtask.");
        },
      },
    );
  };

  // Add comment
  const handleAddComment = () => {
    const trimmedComment = commentText.trim();

    if (!trimmedComment) {
      Alert.alert("Empty comment", "Please write something first.");
      return;
    }

    addComment.mutate(trimmedComment, {
      onSuccess: () => {
        setCommentText("");
      },
      onError: (error) => {
        console.error("ADD COMMENT ERROR:", error);

        Alert.alert("Error", "Could not add comment.");
      },
    });
  };

  // Start editing comment
  const handleStartEdit = (commentId: string, currentContent: string) => {
    setEditingCommentId(commentId);
    setEditingText(currentContent);
  };

  // Cancel editing comment
  const handleCancelEdit = () => {
    setEditingCommentId(null);
    setEditingText("");
  };

  // Save edited comment
  const handleSaveEdit = (commentId: string) => {
    const trimmedContent = editingText.trim();

    if (!trimmedContent) {
      Alert.alert("Empty comment", "Comment cannot be empty.");
      return;
    }

    editComment.mutate(
      {
        commentId,
        content: trimmedContent,
      },
      {
        onSuccess: handleCancelEdit,
        onError: (error) => {
          console.error("EDIT COMMENT ERROR:", error);

          Alert.alert("Error", "Could not edit comment.");
        },
      },
    );
  };

  // Delete comment
  const handleDeleteComment = (commentId: string) => {
    Alert.alert(
      "Delete comment",
      "Are you sure you want to delete this comment?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            deleteComment.mutate(commentId, {
              onError: (error) => {
                console.error("DELETE COMMENT ERROR:", error);

                Alert.alert("Error", "Could not delete comment.");
              },
            });
          },
        },
      ],
    );
  };

  // Format date
  const formatDate = (date: string | null | undefined) => {
    if (!date) return "Not set";

    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) return "Not set";

    return parsedDate.toLocaleString();
  };

  // Format status
  const formatStatus = (status: string) => {
    return status.replace(/_/g, " ");
  };

  // Activity icon
  const getActivityIcon = (action: string): keyof typeof Ionicons.glyphMap => {
    if (action === "status_changed") {
      return "sync-outline";
    }

    if (action.startsWith("subtask")) {
      return "checkbox-outline";
    }

    if (action.startsWith("comment")) {
      return "chatbubble-outline";
    }

    return "time-outline";
  };

  const completedSubtasks = subtasks.filter(
    (subtask) => subtask.is_completed,
  ).length;

  const isTaskCompleted = task.status === "completed";

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={23} color={theme.text} />
        </Pressable>

        <Text style={styles.headerTitle}>Task details</Text>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push(`/tasks/${id}/edit`)}
            style={styles.editButton}
          >
            <Ionicons name="create-outline" size={19} color={theme.primary} />

            <Text style={styles.editButtonText}>Edit</Text>
          </Pressable>

          <Pressable
            onPress={handleDeleteTask}
            style={styles.deleteButton}
            disabled={deleteTask.isPending}
          >
            {deleteTask.isPending ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Ionicons name="trash-outline" size={19} color={theme.primary} />
            )}
          </Pressable>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Main Task */}
        <View style={styles.card}>
          <View style={styles.taskTopRow}>
            <Text style={styles.sectionLabel}>TASK</Text>

            <View
              style={[
                styles.statusBadge,
                isTaskCompleted && styles.completedBadge,
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  isTaskCompleted && styles.completedStatusText,
                ]}
              >
                {formatStatus(task.status)}
              </Text>
            </View>
          </View>

          <Text
            style={[styles.taskTitle, isTaskCompleted && styles.completedTitle]}
          >
            {task.title}
          </Text>

          {task.description ? (
            <Text style={styles.description}>{task.description}</Text>
          ) : (
            <Text style={styles.mutedText}>No description provided.</Text>
          )}

          {/* Change Task Status */}
          <View style={styles.statusSection}>
            <Text style={styles.statusSectionTitle}>Update status</Text>

            <View style={styles.statusOptions}>
              {STATUS_OPTIONS.map((option) => {
                const isSelected = task.status === option.value;
                const isCompleted = option.value === "completed";

                return (
                  <Pressable
                    key={option.value}
                    onPress={() => handleUpdateStatus(option.value)}
                    disabled={updateTaskStatus.isPending}
                    style={[
                      styles.statusOption,
                      isSelected && styles.selectedStatusOption,
                      isSelected &&
                        isCompleted && {
                          backgroundColor: theme.successBackground,
                          borderColor: theme.success,
                        },
                      updateTaskStatus.isPending && styles.disabledButton,
                    ]}
                  >
                    {isSelected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={16}
                        color={isCompleted ? theme.success : theme.primary}
                      />
                    )}

                    <Text
                      style={[
                        styles.statusOptionText,
                        isSelected && styles.selectedStatusOptionText,
                        isSelected &&
                          isCompleted && {
                            color: theme.success,
                          },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* Task Information */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Task information</Text>

          <InfoRow
            icon="flag-outline"
            label="Priority"
            value={task.priority}
            theme={theme}
          />

          <InfoRow
            icon="folder-outline"
            label="Category"
            value={task.category}
            theme={theme}
          />

          <InfoRow
            icon="calendar-outline"
            label="Due date"
            value={formatDate(task.due_date)}
            theme={theme}
          />

          <InfoRow
            icon="create-outline"
            label="Created"
            value={formatDate(task.created_at)}
            theme={theme}
          />

          <InfoRow
            icon="refresh-outline"
            label="Last updated"
            value={formatDate(task.updated_at)}
            theme={theme}
          />

          <InfoRow
            icon="checkmark-done-outline"
            label="Completed at"
            value={formatDate(task.completed_at)}
            isLast
            theme={theme}
          />
        </View>

        {/* Subtasks */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Subtasks</Text>

            <Text style={styles.countText}>
              {completedSubtasks}/{subtasks.length} completed
            </Text>
          </View>

          {subtasks.length === 0 ? (
            <Text style={styles.emptyText}>
              No subtasks added to this task.
            </Text>
          ) : (
            subtasks.map((subtask) => (
              <Pressable
                key={subtask.id}
                style={styles.subtaskRow}
                onPress={() =>
                  handleToggleSubtask(subtask.id, subtask.is_completed)
                }
                disabled={toggleSubtask.isPending}
              >
                <Ionicons
                  name={subtask.is_completed ? "checkbox" : "square-outline"}
                  size={23}
                  color={subtask.is_completed ? theme.success : theme.iconMuted}
                />

                <Text
                  style={[
                    styles.subtaskTitle,
                    subtask.is_completed && styles.strikethrough,
                  ]}
                >
                  {subtask.title}
                </Text>
              </Pressable>
            ))
          )}
        </View>

        {/* Comments */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Comments</Text>

            <Text style={styles.countText}>
              {comments.length} {comments.length === 1 ? "comment" : "comments"}
            </Text>
          </View>

          {comments.length === 0 ? (
            <Text style={styles.emptyText}>
              No comments yet. Start the conversation.
            </Text>
          ) : (
            comments.map((comment) => {
              const isEditing = editingCommentId === comment.id;

              return (
                <View key={comment.id} style={styles.commentContainer}>
                  {isEditing ? (
                    <View>
                      <TextInput
                        value={editingText}
                        onChangeText={setEditingText}
                        style={styles.commentInput}
                        multiline
                        placeholder="Edit your comment..."
                        placeholderTextColor={theme.placeholder}
                      />

                      <View style={styles.commentActions}>
                        <Pressable
                          onPress={handleCancelEdit}
                          style={styles.cancelButton}
                        >
                          <Text style={styles.cancelButtonText}>Cancel</Text>
                        </Pressable>

                        <Pressable
                          onPress={() => handleSaveEdit(comment.id)}
                          disabled={editComment.isPending}
                          style={styles.saveButton}
                        >
                          {editComment.isPending ? (
                            <ActivityIndicator color={theme.textOnPrimary} />
                          ) : (
                            <Text style={styles.saveButtonText}>Save</Text>
                          )}
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <>
                      <Text style={styles.commentContent}>
                        {comment.content}
                      </Text>

                      <View style={styles.commentFooter}>
                        <Text style={styles.commentDate}>
                          {formatDate(comment.created_at)}
                          {comment.updated_at !== comment.created_at
                            ? " · Edited"
                            : ""}
                        </Text>

                        <View style={styles.commentActions}>
                          <Pressable
                            onPress={() =>
                              handleStartEdit(comment.id, comment.content)
                            }
                            style={styles.iconButton}
                          >
                            <Ionicons
                              name="create-outline"
                              size={19}
                              color={theme.icon}
                            />
                          </Pressable>

                          <Pressable
                            onPress={() => handleDeleteComment(comment.id)}
                            disabled={deleteComment.isPending}
                            style={styles.iconButton}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={19}
                              color={theme.error}
                            />
                          </Pressable>
                        </View>
                      </View>
                    </>
                  )}
                </View>
              );
            })
          )}

          {/* Add Comment */}
          <View style={styles.addCommentContainer}>
            <TextInput
              value={commentText}
              onChangeText={setCommentText}
              style={styles.commentInput}
              placeholder="Write a comment..."
              placeholderTextColor={theme.placeholder}
              multiline
            />

            <Pressable
              onPress={handleAddComment}
              disabled={addComment.isPending || !commentText.trim()}
              style={[
                styles.sendButton,
                (!commentText.trim() || addComment.isPending) &&
                  styles.disabledButton,
              ]}
            >
              {addComment.isPending ? (
                <ActivityIndicator color={theme.textOnPrimary} />
              ) : (
                <>
                  <Ionicons name="send" size={17} color={theme.textOnPrimary} />

                  <Text style={styles.sendButtonText}>Send</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>

        {/* Activity History */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Activity history</Text>

            <Text style={styles.countText}>
              {activity.length}{" "}
              {activity.length === 1 ? "activity" : "activities"}
            </Text>
          </View>

          {activity.length === 0 ? (
            <Text style={styles.emptyText}>No activity recorded yet.</Text>
          ) : (
            activity.map((item, index) => {
              const description = parseActivityDescription(item.description);

              const actionText =
                ACTION_LABELS[item.action] ?? item.action.replace(/_/g, " ");

              return (
                <View
                  key={item.id}
                  style={[
                    styles.activityRow,
                    index === activity.length - 1 && styles.lastActivityRow,
                  ]}
                >
                  <View style={styles.activityIcon}>
                    <Ionicons
                      name={getActivityIcon(item.action)}
                      size={17}
                      color={theme.primary}
                    />
                  </View>

                  <View style={styles.activityContent}>
                    <Text style={styles.activityTitle}>{actionText}</Text>

                    {item.action === "status_changed" && (
                      <Text style={styles.activityDescription}>
                        {formatStatus(description.old_status ?? "unknown")}
                        {" → "}
                        {formatStatus(description.new_status ?? "unknown")}
                      </Text>
                    )}

                    {!!description.title && (
                      <Text style={styles.activityDescription}>
                        {description.title}
                      </Text>
                    )}

                    <Text style={styles.activityDate}>
                      {formatDate(item.created_at)}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
};

// Info Row
interface InfoRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  isLast?: boolean;
  theme: ThemeColors;
}

const InfoRow = ({ icon, label, value, isLast, theme }: InfoRowProps) => {
  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingVertical: 13,
          borderBottomWidth: 1,
          borderBottomColor: theme.divider,
        },
        isLast && { borderBottomWidth: 0 },
      ]}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          flex: 1,
        }}
      >
        <Ionicons name={icon} size={19} color={theme.icon} />

        <Text
          style={{
            fontSize: 13,
            color: theme.textMuted,
          }}
        >
          {label}
        </Text>
      </View>

      <Text
        style={{
          fontSize: 13,
          color: theme.text,
          fontWeight: "600",
          textTransform: "capitalize",
          flex: 1,
          textAlign: "right",
          marginLeft: 12,
        }}
      >
        {value}
      </Text>
    </View>
  );
};

export default TaskDetailsScreen;

// Theme-aware styles
const createStyles = (theme: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
      paddingTop: 50,
    },

    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.background,
      padding: 24,
    },

    loadingText: {
      marginTop: 12,
      color: theme.textMuted,
      fontSize: 14,
    },

    errorText: {
      marginTop: 12,
      color: theme.text,
      fontSize: 16,
      fontWeight: "600",
    },

    backText: {
      color: theme.primary,
      marginTop: 16,
      fontWeight: "600",
    },

    header: {
      height: 56,
      paddingHorizontal: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },

    backButton: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
    },

    headerTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: theme.text,
    },

    headerActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },

    editButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: theme.primaryLight,
      minWidth: 65,
    },

    editButtonText: {
      color: theme.primary,
      fontSize: 13,
      fontWeight: "700",
    },

    deleteButton: {
      width: 38,
      height: 38,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 9,
      backgroundColor: theme.primaryLight,
    },

    scrollContent: {
      padding: 16,
      paddingBottom: 40,
      gap: 16,
    },

    card: {
      backgroundColor: theme.card,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: theme.border,
    },

    taskTopRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },

    sectionLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: theme.textMuted,
      letterSpacing: 1,
    },

    statusBadge: {
      backgroundColor: theme.pendingBackground,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 20,
    },

    completedBadge: {
      backgroundColor: theme.successBackground,
    },

    statusText: {
      color: theme.pendingText,
      fontSize: 12,
      fontWeight: "700",
      textTransform: "capitalize",
    },

    completedStatusText: {
      color: theme.success,
    },

    taskTitle: {
      fontSize: 23,
      fontWeight: "700",
      color: theme.text,
      marginTop: 16,
    },

    completedTitle: {
      color: theme.textMuted,
      textDecorationLine: "line-through",
    },

    description: {
      fontSize: 14,
      color: theme.textSecondary,
      lineHeight: 22,
      marginTop: 10,
    },

    mutedText: {
      color: theme.textMuted,
      fontSize: 14,
      marginTop: 10,
    },

    statusSection: {
      marginTop: 22,
    },

    statusSectionTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: theme.text,
      marginBottom: 11,
    },

    statusOptions: {
      flexDirection: "row",
      gap: 8,
    },

    statusOption: {
      flex: 1,
      minHeight: 43,
      paddingHorizontal: 5,
      paddingVertical: 10,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.secondaryBackground,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 4,
    },

    selectedStatusOption: {
      backgroundColor: theme.primaryLight,
      borderColor: theme.primary,
    },

    statusOptionText: {
      fontSize: 11,
      fontWeight: "600",
      color: theme.textMuted,
    },

    selectedStatusOptionText: {
      color: theme.primary,
      fontWeight: "700",
    },

    disabledButton: {
      opacity: 0.55,
    },

    sectionTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: theme.text,
    },

    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },

    countText: {
      fontSize: 12,
      color: theme.textMuted,
    },

    emptyText: {
      fontSize: 13,
      color: theme.textMuted,
      paddingVertical: 12,
    },

    subtaskRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.divider,
    },

    subtaskTitle: {
      flex: 1,
      color: theme.text,
      fontSize: 14,
    },

    strikethrough: {
      textDecorationLine: "line-through",
      color: theme.textMuted,
    },

    commentContainer: {
      paddingVertical: 13,
      borderBottomWidth: 1,
      borderBottomColor: theme.divider,
    },

    commentContent: {
      color: theme.text,
      fontSize: 14,
      lineHeight: 21,
    },

    commentFooter: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 10,
    },

    commentDate: {
      fontSize: 11,
      color: theme.textMuted,
      flex: 1,
    },

    commentActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    iconButton: {
      padding: 5,
    },

    commentInput: {
      backgroundColor: theme.inputBackground,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 10,
      padding: 12,
      minHeight: 46,
      maxHeight: 120,
      fontSize: 14,
      color: theme.text,
      textAlignVertical: "top",
    },

    cancelButton: {
      paddingHorizontal: 12,
      paddingVertical: 9,
    },

    cancelButtonText: {
      color: theme.textMuted,
      fontSize: 13,
      fontWeight: "600",
    },

    saveButton: {
      backgroundColor: theme.primary,
      paddingHorizontal: 16,
      paddingVertical: 9,
      borderRadius: 8,
      minWidth: 65,
      alignItems: "center",
    },

    saveButtonText: {
      color: theme.textOnPrimary,
      fontSize: 13,
      fontWeight: "700",
    },

    addCommentContainer: {
      marginTop: 18,
      gap: 10,
    },

    sendButton: {
      backgroundColor: theme.primary,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 9,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      alignSelf: "flex-end",
      minWidth: 90,
    },

    sendButtonText: {
      color: theme.textOnPrimary,
      fontSize: 13,
      fontWeight: "700",
    },

    activityRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: theme.activityLine,
    },

    lastActivityRow: {
      borderBottomWidth: 0,
    },

    activityIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.primaryLight,
      alignItems: "center",
      justifyContent: "center",
    },

    activityContent: {
      flex: 1,
    },

    activityTitle: {
      fontSize: 14,
      fontWeight: "600",
      color: theme.text,
      textTransform: "capitalize",
    },

    activityDescription: {
      fontSize: 12,
      color: theme.textMuted,
      marginTop: 4,
      textTransform: "capitalize",
    },

    activityDate: {
      fontSize: 11,
      color: theme.textMuted,
      marginTop: 6,
    },
  });
