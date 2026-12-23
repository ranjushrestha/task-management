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
  if (!value) {
    return {};
  }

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
    // A description may be ordinary text instead of JSON.
    return {
      title: value,
    };
  }
};

const TaskDetailsScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>();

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

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#E8362B" />
        <Text style={styles.loadingText}>Loading task...</Text>
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={40} color="#E8362B" />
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
        onSuccess: () => {
          handleCancelEdit();
        },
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
    if (!date) {
      return "Not set";
    }

    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) {
      return "Not set";
    }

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
          <Ionicons name="arrow-back" size={23} color="#222" />
        </Pressable>

        <Text style={styles.headerTitle}>Task details</Text>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push(`/tasks/${id}/edit`)}
            style={styles.editButton}
          >
            <Ionicons name="create-outline" size={19} color="#E8362B" />
            <Text style={styles.editButtonText}>Edit</Text>
          </Pressable>

          <Pressable
            onPress={handleDeleteTask}
            style={styles.deleteButton}
            disabled={deleteTask.isPending}
          >
            {deleteTask.isPending ? (
              <ActivityIndicator size="small" color="#E8362B" />
            ) : (
              <Ionicons name="trash-outline" size={19} color="#E8362B" />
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

                return (
                  <Pressable
                    key={option.value}
                    onPress={() => handleUpdateStatus(option.value)}
                    disabled={updateTaskStatus.isPending}
                    style={[
                      styles.statusOption,
                      isSelected && styles.selectedStatusOption,
                      updateTaskStatus.isPending && styles.disabledButton,
                      isSelected &&
                        option.value === "completed" && {
                          backgroundColor: "#e3f1eb",
                          borderColor: "#22A06B",
                        },
                    ]}
                  >
                    {isSelected && (
                      <Ionicons
                        name="checkmark-circle"
                        size={16}
                        color={
                          option.value === "completed" ? "#22A06B" : "#E8362B"
                        }
                      />
                    )}

                    <Text
                      style={[
                        styles.statusOptionText,
                        isSelected && styles.selectedStatusOptionText,
                        isSelected &&
                          option.value === "completed" && {
                            color: "#22A06B",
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

          <InfoRow icon="flag-outline" label="Priority" value={task.priority} />

          <InfoRow
            icon="folder-outline"
            label="Category"
            value={task.category}
          />

          <InfoRow
            icon="calendar-outline"
            label="Due date"
            value={formatDate(task.due_date)}
          />

          <InfoRow
            icon="create-outline"
            label="Created"
            value={formatDate(task.created_at)}
          />

          <InfoRow
            icon="refresh-outline"
            label="Last updated"
            value={formatDate(task.updated_at)}
          />

          <InfoRow
            icon="checkmark-done-outline"
            label="Completed at"
            value={formatDate(task.completed_at)}
            isLast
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
                  color={subtask.is_completed ? "#22A06B" : "#888"}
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

          {/* Add Subtask */}
          {/* <View style={styles.addSubtaskContainer}>
            <TextInput
              value={subtaskText}
              onChangeText={setSubtaskText}
              style={styles.subtaskInput}
              placeholder="Enter a subtask..."
              placeholderTextColor="#999"
              returnKeyType="done"
              onSubmitEditing={handleAddSubtask}
              maxLength={120}
            />

            <Pressable
              onPress={handleAddSubtask}
              disabled={addSubtask.isPending || !subtaskText.trim()}
              style={[
                styles.addSubtaskButton,
                (addSubtask.isPending || !subtaskText.trim()) &&
                  styles.disabledButton,
              ]}
            >
              {addSubtask.isPending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <Ionicons name="add" size={20} color="#fff" />
                  <Text style={styles.addSubtaskButtonText}>Add</Text>
                </>
              )}
            </Pressable>
          </View> */}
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
                        placeholderTextColor="#999"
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
                            <ActivityIndicator color="#fff" />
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
                              color="#555"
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
                              color="#E8362B"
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
              placeholderTextColor="#999"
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
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="send" size={17} color="#fff" />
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
              // description is stored as a JSON string in SQLite.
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
                      color="#E8362B"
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

interface InfoRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  isLast?: boolean;
}

const InfoRow = ({ icon, label, value, isLast }: InfoRowProps) => {
  return (
    <View style={[styles.infoRow, isLast && styles.lastInfoRow]}>
      <View style={styles.infoLeft}>
        <Ionicons name={icon} size={19} color="#777" />
        <Text style={styles.infoLabel}>{label}</Text>
      </View>

      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
};

export default TaskDetailsScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F7F7",
    paddingTop: 50,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F7F7F7",
    padding: 24,
  },

  loadingText: {
    marginTop: 12,
    color: "#777",
    fontSize: 14,
  },

  errorText: {
    marginTop: 12,
    color: "#333",
    fontSize: 16,
    fontWeight: "600",
  },

  backText: {
    color: "#E8362B",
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
    borderBottomColor: "#EEEEEE",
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
    color: "#222",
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
    backgroundColor: "#FFF0EE",
    minWidth: 65,
  },

  editButtonText: {
    color: "#E8362B",
    fontSize: 13,
    fontWeight: "700",
  },

  deleteButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
    backgroundColor: "#FFF0EE",
  },

  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: "#EEEEEE",
  },

  taskTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#888",
    letterSpacing: 1,
  },

  statusBadge: {
    backgroundColor: "#FFF2DF",
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
  },

  completedBadge: {
    backgroundColor: "#E5F6ED",
  },

  statusText: {
    color: "#B7791F",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "capitalize",
  },

  completedStatusText: {
    color: "#168451",
  },

  taskTitle: {
    fontSize: 23,
    fontWeight: "700",
    color: "#222",
    marginTop: 16,
  },

  completedTitle: {
    color: "#888",
    textDecorationLine: "line-through",
  },

  description: {
    fontSize: 14,
    color: "#666",
    lineHeight: 22,
    marginTop: 10,
  },

  mutedText: {
    color: "#999",
    fontSize: 14,
    marginTop: 10,
  },

  statusSection: {
    marginTop: 22,
  },

  statusSectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#333",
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
    borderColor: "#EAEAEA",
    backgroundColor: "#F8F8F8",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 4,
  },

  selectedStatusOption: {
    backgroundColor: "#FFF0EE",
    borderColor: "#E8362B",
  },

  statusOptionText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#777",
  },

  selectedStatusOptionText: {
    color: "#E8362B",
    fontWeight: "700",
  },

  disabledButton: {
    opacity: 0.55,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#222",
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },

  countText: {
    fontSize: 12,
    color: "#888",
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F1F1",
  },

  lastInfoRow: {
    borderBottomWidth: 0,
  },

  infoLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },

  infoLabel: {
    fontSize: 13,
    color: "#777",
  },

  infoValue: {
    fontSize: 13,
    color: "#333",
    fontWeight: "600",
    textTransform: "capitalize",
    flex: 1,
    textAlign: "right",
    marginLeft: 12,
  },

  emptyText: {
    fontSize: 13,
    color: "#999",
    paddingVertical: 12,
  },

  subtaskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F1F1",
  },

  subtaskTitle: {
    flex: 1,
    color: "#333",
    fontSize: 14,
  },

  strikethrough: {
    textDecorationLine: "line-through",
    color: "#999",
  },

  addSubtaskContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
  },

  subtaskInput: {
    flex: 1,
    backgroundColor: "#F7F7F7",
    borderWidth: 1,
    borderColor: "#EAEAEA",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: "#333",
  },

  addSubtaskButton: {
    backgroundColor: "#E8362B",
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minWidth: 75,
  },

  addSubtaskButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },

  commentContainer: {
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F1F1",
  },

  commentContent: {
    color: "#333",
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
    color: "#999",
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
    backgroundColor: "#F7F7F7",
    borderWidth: 1,
    borderColor: "#EAEAEA",
    borderRadius: 10,
    padding: 12,
    minHeight: 46,
    maxHeight: 120,
    fontSize: 14,
    color: "#333",
    textAlignVertical: "top",
  },

  cancelButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
  },

  cancelButtonText: {
    color: "#777",
    fontSize: 13,
    fontWeight: "600",
  },

  saveButton: {
    backgroundColor: "#E8362B",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    minWidth: 65,
    alignItems: "center",
  },

  saveButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },

  addCommentContainer: {
    marginTop: 18,
    gap: 10,
  },

  sendButton: {
    backgroundColor: "#E8362B",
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
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },

  activityRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F1F1",
  },

  lastActivityRow: {
    borderBottomWidth: 0,
  },

  activityIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#FFF0EE",
    alignItems: "center",
    justifyContent: "center",
  },

  activityContent: {
    flex: 1,
  },

  activityTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    textTransform: "capitalize",
  },

  activityDescription: {
    fontSize: 12,
    color: "#777",
    marginTop: 4,
    textTransform: "capitalize",
  },

  activityDate: {
    fontSize: 11,
    color: "#999",
    marginTop: 6,
  },
});
