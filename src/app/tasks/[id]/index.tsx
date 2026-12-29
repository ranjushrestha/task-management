import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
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
import { subscribeSyncConflictChanged } from "../../../../features/tasks/sync/syncConflictEvents";

import type { ThemeColors } from "../../../../constant/themes";
import { useTheme } from "../../../../context/ThemeContext";
import { getTaskDatabase } from "../../../../features/tasks/database/taskDatabase";
import useTaskDelete from "../../../../features/tasks/hooks/useTaskDelete";
import useTaskDetails from "../../../../features/tasks/hooks/useTaskDetail";
import type { TaskStatus } from "../../../../features/tasks/types/task.types";
import useCurrentUserId from "../../../../hooks/useCurrentUserId";

// --------------------------------------------------
// Types
// --------------------------------------------------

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

interface SyncConflict {
  id: string;
  entity_type: string;
  entity_id: string;
  user_id: string;
  base_version: number;
  local_version: number;
  server_version: number;
  base_payload: string;
  local_payload: string;
  server_payload: string;
  conflicting_fields: string;
  status: string;
  resolution_payload: string | null;
  created_at: string;
}

interface ConflictPayload {
  [key: string]: unknown;
}

// --------------------------------------------------
// Helpers
// --------------------------------------------------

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

const parsePayload = (value: string): ConflictPayload => {
  try {
    const parsed: unknown = JSON.parse(value);

    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return parsed as ConflictPayload;
    }

    return {};
  } catch {
    return {};
  }
};

const parseConflictingFields = (value: string): string[] => {
  try {
    const parsed: unknown = JSON.parse(value);

    if (
      Array.isArray(parsed) &&
      parsed.every((field) => typeof field === "string")
    ) {
      return parsed;
    }

    return [];
  } catch {
    return [];
  }
};

const formatFieldLabel = (field: string): string => {
  return field
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const formatConflictValue = (value: unknown): string => {
  if (value === null || value === undefined || value === "") {
    return "Not set";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value).replace(/_/g, " ");
};

const formatStatus = (status: string): string => {
  return status.replace(/_/g, " ");
};

// --------------------------------------------------
// Main Screen
// --------------------------------------------------

const TaskDetailsScreen = () => {
  const { id } = useLocalSearchParams<{ id: string }>();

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

  // Sync conflict state
  const [conflict, setConflict] = useState<SyncConflict | null>(null);
  const [conflictLoading, setConflictLoading] = useState(false);

  // --------------------------------------------------
  // Load open task conflict from SQLite
  // --------------------------------------------------

  const loadTaskConflict = useCallback(async () => {
    if (!id || !currentUserId) {
      setConflict(null);
      setConflictLoading(false);
      return;
    }

    setConflictLoading(true);

    try {
      const db = await getTaskDatabase();

      const result = await db.getFirstAsync<SyncConflict>(
        `SELECT *
         FROM sync_conflicts
         WHERE entity_type = 'task'
           AND entity_id = ?
           AND user_id = ?
           AND status = 'OPEN'
         ORDER BY created_at DESC
         LIMIT 1`,
        id,
        currentUserId,
      );

      setConflict(result ?? null);
    } catch (error) {
      // console.error("LOAD TASK CONFLICT ERROR:", error);
    } finally {
      setConflictLoading(false);
    }
  }, [id, currentUserId]);

  useFocusEffect(
    useCallback(() => {
      void loadTaskConflict();
    }, [loadTaskConflict]),
  );

  useEffect(() => {
    const unsubscribe = subscribeSyncConflictChanged((event) => {
      if (
        event.entityType === "task" &&
        event.entityId === id &&
        event.userId === currentUserId
      ) {
        console.log("[TaskDetails] Conflict changed. Reloading...");
        void loadTaskConflict();
      }
    });

    return unsubscribe;
  }, [id, currentUserId, loadTaskConflict]);

  // --------------------------------------------------
  // Loading
  // --------------------------------------------------

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={styles.loadingText}>Loading task...</Text>
      </View>
    );
  }

  // --------------------------------------------------
  // Error
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Conflict values
  // --------------------------------------------------

  const localPayload = conflict ? parsePayload(conflict.local_payload) : {};

  const serverPayload = conflict ? parsePayload(conflict.server_payload) : {};

  const conflictingFields = conflict
    ? parseConflictingFields(conflict.conflicting_fields)
    : [];

  // --------------------------------------------------
  // Delete task
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Update task status
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Add subtask
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Toggle subtask
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Add comment
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Edit comment
  // --------------------------------------------------

  const handleStartEdit = (commentId: string, currentContent: string) => {
    setEditingCommentId(commentId);
    setEditingText(currentContent);
  };

  const handleCancelEdit = () => {
    setEditingCommentId(null);
    setEditingText("");
  };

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

  // --------------------------------------------------
  // Delete comment
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Format date
  // --------------------------------------------------

  const formatDate = (date: string | null | undefined) => {
    if (!date) return "Not set";

    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) return "Not set";

    return parsedDate.toLocaleString();
  };

  // --------------------------------------------------
  // Activity icon
  // --------------------------------------------------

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

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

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

        {/* Sync Conflict Card */}
        {conflictLoading ? (
          <View style={styles.conflictLoadingCard}>
            <ActivityIndicator size="small" color={theme.primary} />
            <Text style={styles.conflictLoadingText}>
              Checking synchronization status...
            </Text>
          </View>
        ) : conflict ? (
          <View style={styles.conflictCard}>
            <View style={styles.conflictHeader}>
              <View style={styles.conflictIconContainer}>
                <Ionicons name="alert-circle" size={22} color={theme.error} />
              </View>

              <View style={styles.conflictHeaderText}>
                <Text style={styles.conflictTitle}>Sync conflict detected</Text>

                <Text style={styles.conflictSubtitle}>
                  Your changes have not been synchronized.
                </Text>
              </View>

              <View style={styles.conflictBadge}>
                <Text style={styles.conflictBadgeText}>Open</Text>
              </View>
            </View>

            <View style={styles.conflictDivider} />

            <Text style={styles.conflictDescription}>
              This task was modified on another device or on the server. Review
              the conflicting values before choosing which version to keep.
            </Text>

            <Text style={styles.conflictSectionTitle}>Conflicting fields</Text>

            {conflictingFields.length === 0 ? (
              <Text style={styles.conflictMutedText}>
                Conflict details are unavailable.
              </Text>
            ) : (
              conflictingFields.map((field) => (
                <View key={field} style={styles.conflictField}>
                  <Text style={styles.conflictFieldLabel}>
                    {formatFieldLabel(field)}
                  </Text>

                  <View style={styles.conflictValues}>
                    <View style={styles.conflictValueBox}>
                      <Text style={styles.conflictValueCaption}>
                        YOUR DEVICE
                      </Text>

                      <Text style={styles.conflictLocalValue}>
                        {formatConflictValue(localPayload[field])}
                      </Text>
                    </View>

                    <View style={styles.conflictValueBox}>
                      <Text style={styles.conflictValueCaption}>SERVER</Text>

                      <Text style={styles.conflictServerValue}>
                        {formatConflictValue(serverPayload[field])}
                      </Text>
                    </View>
                  </View>
                </View>
              ))
            )}

            <View style={styles.conflictVersionRow}>
              <Text style={styles.conflictVersionText}>
                Local version: {conflict.local_version}
              </Text>

              <Text style={styles.conflictVersionText}>
                Server version: {conflict.server_version}
              </Text>
            </View>

            <Pressable
              onPress={() => router.replace("/(tabs)/profile")}
              style={styles.resolveConflictButton}
            >
              <Ionicons
                name="git-compare-outline"
                size={18}
                color={theme.textOnPrimary}
              />

              <Text style={styles.resolveConflictButtonText}>
                Open Sync Resolution
              </Text>

              <Ionicons
                name="arrow-forward"
                size={17}
                color={theme.textOnPrimary}
              />
            </Pressable>
          </View>
        ) : null}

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

          {/* Add Subtask */}
          <View style={styles.addCommentContainer}>
            <TextInput
              value={subtaskText}
              onChangeText={setSubtaskText}
              style={styles.commentInput}
              placeholder="Add a subtask..."
              placeholderTextColor={theme.placeholder}
            />

            <Pressable
              onPress={handleAddSubtask}
              disabled={addSubtask.isPending || !subtaskText.trim()}
              style={[
                styles.sendButton,
                (!subtaskText.trim() || addSubtask.isPending) &&
                  styles.disabledButton,
              ]}
            >
              {addSubtask.isPending ? (
                <ActivityIndicator color={theme.textOnPrimary} />
              ) : (
                <>
                  <Ionicons name="add" size={18} color={theme.textOnPrimary} />
                  <Text style={styles.sendButtonText}>Add subtask</Text>
                </>
              )}
            </Pressable>
          </View>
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

// --------------------------------------------------
// Info Row
// --------------------------------------------------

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

// --------------------------------------------------
// Theme-aware styles
// --------------------------------------------------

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

    // Sync conflict styles

    conflictLoadingCard: {
      backgroundColor: theme.card,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: theme.border,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },

    conflictLoadingText: {
      color: theme.textMuted,
      fontSize: 13,
    },

    conflictCard: {
      backgroundColor: theme.card,
      borderRadius: 16,
      padding: 18,
      borderWidth: 1,
      borderColor: theme.error,
      gap: 13,
    },

    conflictHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    conflictIconContainer: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: theme.pendingBackground,
      alignItems: "center",
      justifyContent: "center",
    },

    conflictHeaderText: {
      flex: 1,
    },

    conflictTitle: {
      color: theme.text,
      fontSize: 15,
      fontWeight: "700",
    },

    conflictSubtitle: {
      color: theme.textMuted,
      fontSize: 11,
      marginTop: 3,
    },

    conflictBadge: {
      backgroundColor: theme.pendingBackground,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 20,
    },

    conflictBadgeText: {
      color: theme.pendingText,
      fontSize: 11,
      fontWeight: "700",
    },

    conflictDivider: {
      height: 1,
      backgroundColor: theme.divider,
    },

    conflictDescription: {
      color: theme.textSecondary,
      fontSize: 13,
      lineHeight: 20,
    },

    conflictSectionTitle: {
      color: theme.text,
      fontSize: 13,
      fontWeight: "700",
      marginTop: 2,
    },

    conflictMutedText: {
      color: theme.textMuted,
      fontSize: 12,
    },

    conflictField: {
      gap: 8,
    },

    conflictFieldLabel: {
      color: theme.text,
      fontSize: 13,
      fontWeight: "700",
    },

    conflictValues: {
      flexDirection: "row",
      gap: 9,
    },

    conflictValueBox: {
      flex: 1,
      minWidth: 0,
      backgroundColor: theme.secondaryBackground,
      borderRadius: 10,
      padding: 11,
      borderWidth: 1,
      borderColor: theme.border,
    },

    conflictValueCaption: {
      color: theme.textMuted,
      fontSize: 10,
      fontWeight: "700",
      letterSpacing: 0.5,
      marginBottom: 6,
    },

    conflictLocalValue: {
      color: theme.primary,
      fontSize: 13,
      fontWeight: "700",
      textTransform: "capitalize",
    },

    conflictServerValue: {
      color: theme.text,
      fontSize: 13,
      fontWeight: "700",
      textTransform: "capitalize",
    },

    conflictVersionRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 2,
    },

    conflictVersionText: {
      color: theme.textMuted,
      fontSize: 10,
    },

    resolveConflictButton: {
      minHeight: 46,
      backgroundColor: theme.primary,
      borderRadius: 10,
      paddingHorizontal: 13,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
      marginTop: 3,
    },

    resolveConflictButtonText: {
      color: theme.textOnPrimary,
      fontSize: 13,
      fontWeight: "700",
      flex: 1,
      textAlign: "center",
    },
  });

export default TaskDetailsScreen;
