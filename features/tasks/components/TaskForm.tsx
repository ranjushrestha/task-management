import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useEffect, useState } from "react";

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

import { useTheme } from "../../../context/ThemeContext";
import { taskSchema } from "../schema/taskSchema";
import { Subtask } from "../types/subtask.types";
import type {
  CreateTaskInput,
  Task,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from "../types/task.types";

export type FormSubtask = {
  id?: string;
  title: string;
  is_completed: boolean;
};

export type TaskFormData = Omit<CreateTaskInput, "subtasks"> & {
  subtasks: FormSubtask[];
};

type TaskFormProps = {
  onSave: (data: TaskFormData) => void | Promise<void>;
  initialTask?: Task;
  initialSubtasks?: Subtask[];
};

type PickerType = "dueDate" | "reminderDate" | "reminderTime" | null;

const getDefaultReminderDate = () => {
  const date = new Date();

  date.setMinutes(date.getMinutes() + 5);
  date.setSeconds(0, 0);
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5);

  return date;
};

const getStartOfToday = () => {
  const today = new Date();

  return new Date(today.getFullYear(), today.getMonth(), today.getDate());
};

const isPastDate = (date: Date) => {
  const selectedDate = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );

  return selectedDate < getStartOfToday();
};

const TaskForm = ({
  onSave,
  initialTask,
  initialSubtasks = [],
}: TaskFormProps) => {
  const isEditing = Boolean(initialTask);

  const { mode } = useTheme();
  const isDark = mode === "dark";

  const colors = {
    background: isDark ? "#171821" : "#FFFFFF",
    surface: isDark ? "#222431" : "#F8F8FC",
    input: isDark ? "#222431" : "#FFFFFF",
    card: isDark ? "#252735" : "#FFFFFF",
    text: isDark ? "#F1F1F7" : "#34383B",
    secondary: isDark ? "#A2A5B5" : "#85899A",
    placeholder: isDark ? "#777B8D" : "#A5A8B5",
    border: isDark ? "#383B4C" : "#E9EAF2",
    primary: "#6269C5",
    primaryLight: isDark ? "#343653" : "#EEEFFF",
    success: "#22A06B",
    danger: "#E05252",
    warning: isDark ? "#3D3424" : "#FFFBEB",
    warningBorder: isDark ? "#69552D" : "#FDE68A",
    warningText: isDark ? "#F5CC79" : "#92400E",
  };

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [subtasks, setSubtasks] = useState<FormSubtask[]>([]);
  const [newSubtask, setNewSubtask] = useState("");

  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [reminderAt, setReminderAt] = useState<Date | null>(null);

  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [category, setCategory] = useState<TaskCategory>("personal");

  const [estimatedHours, setEstimatedHours] = useState("");

  const [activePicker, setActivePicker] = useState<PickerType>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [defaultDueDate] = useState(() => new Date());
  const [defaultReminder] = useState(() => getDefaultReminderDate());

  const displayedDueDate = dueDate ?? defaultDueDate;
  const displayedReminder = reminderAt ?? defaultReminder;

  useEffect(() => {
    if (!initialTask) return;

    setTitle(initialTask.title);
    setDescription(initialTask.description ?? "");

    setPriority(initialTask.priority);
    setStatus(initialTask.status);
    setCategory(initialTask.category);

    setDueDate(initialTask.due_date ? new Date(initialTask.due_date) : null);

    setReminderAt(
      initialTask.reminder_at ? new Date(initialTask.reminder_at) : null,
    );

    setEstimatedHours(initialTask.estimated_hours?.toString() ?? "");

    setSubtasks(
      initialSubtasks.map((item) => ({
        id: item.id,
        title: item.title,
        is_completed: item.is_completed,
      })),
    );
  }, [initialTask, initialSubtasks]);

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const addSubtask = () => {
    const trimmed = newSubtask.trim();

    if (!trimmed) return;

    if (subtasks.length >= 20) {
      Alert.alert("Limit reached", "You can add up to 20 subtasks.");
      return;
    }

    setSubtasks((prev) => [
      ...prev,
      {
        title: trimmed,
        is_completed: false,
      },
    ]);

    setNewSubtask("");
    clearFieldError("subtasks");
  };

  const removeSubtask = (index: number) => {
    setSubtasks((prev) => prev.filter((_, i) => i !== index));
  };

  const openPicker = (picker: PickerType) => {
    setActivePicker(picker);
  };

  const handleDateChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date,
  ) => {
    const picker = activePicker;

    if (event.type === "dismissed" || !selectedDate || !picker) {
      setActivePicker(null);
      return;
    }

    setActivePicker(null);

    if (picker === "dueDate") {
      setDueDate(selectedDate);
      clearFieldError("due_date");
      return;
    }

    if (picker === "reminderDate") {
      const updatedReminder = new Date(displayedReminder);

      updatedReminder.setFullYear(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate(),
      );

      if (updatedReminder.getTime() <= Date.now()) {
        const newDefaultTime = getDefaultReminderDate();

        updatedReminder.setHours(
          newDefaultTime.getHours(),
          newDefaultTime.getMinutes(),
          0,
          0,
        );
      }

      if (updatedReminder.getTime() <= Date.now()) {
        Alert.alert(
          "Invalid reminder",
          "Please choose a future reminder date.",
        );
        return;
      }

      setReminderAt(updatedReminder);
      clearFieldError("reminder_at");
      return;
    }

    if (picker === "reminderTime") {
      const updatedReminder = new Date(displayedReminder);

      updatedReminder.setHours(
        selectedDate.getHours(),
        selectedDate.getMinutes(),
        0,
        0,
      );

      if (updatedReminder.getTime() <= Date.now()) {
        Alert.alert("Invalid reminder", "Reminder time must be in the future.");
        return;
      }

      setReminderAt(updatedReminder);
      clearFieldError("reminder_at");
    }
  };

  const clearDueDate = () => {
    setDueDate(null);
    clearFieldError("due_date");
  };

  const formatDate = (date: Date) =>
    date.toLocaleDateString([], {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  const handleSave = async () => {
    setErrors({});

    if (reminderAt && reminderAt.getTime() <= Date.now()) {
      setErrors({
        reminder_at: "Reminder must be set to a future date and time.",
      });
      return;
    }

    const estimatedValue =
      estimatedHours.trim() === "" ? null : Number(estimatedHours);

    const taskData = {
      title: title.trim(),
      description: description.trim() || null,
      priority,
      status,
      category,
      due_date: dueDate?.toISOString() ?? null,
      reminder_at: reminderAt?.toISOString() ?? null,
      estimated_hours: estimatedValue,
      subtasks: subtasks.map((item) => item.title),
    };

    const result = taskSchema.safeParse(taskData);

    if (!result.success) {
      const fieldErrors: Record<string, string> = {};

      result.error.issues.forEach((issue) => {
        const field = issue.path[0];

        if (field) {
          fieldErrors[String(field)] = issue.message;
        }
      });

      setErrors(fieldErrors);
      return;
    }

    try {
      setSaving(true);

      const formData: TaskFormData = {
        ...result.data,
        subtasks,
      };

      await onSave(formData);
    } catch (error) {
      console.log("Task form save error:", error);

      setErrors({
        form: "Unable to save task. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  const priorityOptions: {
    label: string;
    value: TaskPriority;
    color: string;
    background: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    {
      label: "Low",
      value: "low",
      color: "#329B75",
      background: isDark ? "#233C35" : "#E8F6EF",
      icon: "arrow-down",
    },
    {
      label: "Medium",
      value: "medium",
      color: "#C18A37",
      background: isDark ? "#423724" : "#FFF4DF",
      icon: "remove",
    },
    {
      label: "High",
      value: "high",
      color: "#E17A42",
      background: isDark ? "#462F28" : "#FFF0E8",
      icon: "arrow-up",
    },
    {
      label: "Critical",
      value: "critical",
      color: "#D94F5C",
      background: isDark ? "#482A32" : "#FCEBED",
      icon: "alert-circle",
    },
  ];

  const statusOptions = [
    { label: "To Do", value: "todo" },
    { label: "In Progress", value: "in_progress" },
    { label: "Completed", value: "completed" },
  ] as const;

  const categoryOptions = [
    {
      label: "Personal",
      value: "personal",
      icon: "person-outline",
    },
    {
      label: "Work",
      value: "work",
      icon: "briefcase-outline",
    },
    {
      label: "Other",
      value: "other",
      icon: "grid-outline",
    },
  ] as const;

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },

    content: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 35,
    },

    heading: {
      marginBottom: 25,
    },

    headingTitle: {
      fontSize: 23,
      fontWeight: "700",
      color: colors.text,
      letterSpacing: -0.5,
    },

    headingSubtitle: {
      fontSize: 13,
      color: colors.secondary,
      marginTop: 5,
      lineHeight: 19,
    },

    section: {
      marginBottom: 25,
    },

    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 11,
    },

    sectionTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.text,
    },

    optional: {
      fontSize: 11,
      color: colors.secondary,
      fontWeight: "500",
    },

    inputWrapper: {
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 13,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },

    input: {
      fontSize: 14,
      color: colors.text,
      padding: 0,
      minHeight: 22,
    },

    titleInput: {
      fontSize: 15,
      fontWeight: "500",
    },

    descriptionInput: {
      height: 100,
      textAlignVertical: "top",
      lineHeight: 21,
    },

    helper: {
      fontSize: 11,
      color: colors.secondary,
      marginTop: 7,
    },

    error: {
      fontSize: 12,
      color: colors.danger,
      marginTop: 6,
    },

    subtaskInputRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
    },

    subtaskInputWrapper: {
      flex: 1,
      backgroundColor: colors.input,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 13,
      height: 48,
      justifyContent: "center",
    },

    addButton: {
      width: 48,
      height: 48,
      borderRadius: 13,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },

    subtaskItem: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderRadius: 11,
      padding: 13,
      marginTop: 8,
    },

    subtaskInfo: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    subtaskTitle: {
      flex: 1,
      fontSize: 13,
      color: colors.text,
    },

    deleteButton: {
      padding: 3,
    },

    emptySubtasks: {
      alignItems: "center",
      paddingVertical: 18,
      backgroundColor: colors.surface,
      borderRadius: 12,
      marginTop: 10,
    },

    emptySubtasksText: {
      fontSize: 12,
      color: colors.secondary,
      marginTop: 6,
    },

    dateButton: {
      minHeight: 54,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.input,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      gap: 12,
    },

    dateIcon: {
      width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: colors.primaryLight,
      alignItems: "center",
      justifyContent: "center",
    },

    dateInfo: {
      flex: 1,
    },

    dateLabel: {
      fontSize: 11,
      color: colors.secondary,
      marginBottom: 3,
    },

    dateValue: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
    },

    clearButton: {
      padding: 5,
    },

    warningContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 9,
      padding: 12,
      backgroundColor: colors.warning,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.warningBorder,
    },

    warningText: {
      flex: 1,
      fontSize: 11,
      lineHeight: 17,
      color: colors.warningText,
    },

    priorityGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 9,
    },

    priorityButton: {
      flex: 1,
      minWidth: "45%",
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: colors.border,
      padding: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
    },

    priorityIcon: {
      width: 31,
      height: 31,
      borderRadius: 9,
      alignItems: "center",
      justifyContent: "center",
    },

    priorityText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },

    statusContainer: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      padding: 4,
      borderRadius: 13,
      gap: 3,
    },

    statusButton: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 12,
      paddingHorizontal: 3,
      borderRadius: 10,
    },

    statusText: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.secondary,
      textAlign: "center",
    },

    categoryContainer: {
      flexDirection: "row",
      gap: 10,
    },

    categoryButton: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
      paddingVertical: 15,
      borderRadius: 13,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.input,
    },

    categoryIcon: {
      width: 36,
      height: 36,
      borderRadius: 11,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
    },

    categoryText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.secondary,
    },

    estimatedRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },

    estimatedIcon: {
      width: 45,
      height: 48,
      borderRadius: 12,
      backgroundColor: colors.primaryLight,
      alignItems: "center",
      justifyContent: "center",
    },

    estimatedInputWrapper: {
      flex: 1,
      height: 48,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 13,
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.input,
    },

    hoursSuffix: {
      color: colors.secondary,
      fontSize: 12,
    },

    saveButton: {
      height: 54,
      borderRadius: 15,
      backgroundColor: colors.primary,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 9,
      marginTop: 8,
      shadowColor: colors.primary,
      shadowOffset: { width: 0, height: 5 },
      shadowOpacity: isDark ? 0.1 : 0.2,
      shadowRadius: 10,
      elevation: 3,
    },

    saveButtonText: {
      color: "#FFFFFF",
      fontSize: 15,
      fontWeight: "700",
    },

    disabledButton: {
      opacity: 0.55,
    },

    formError: {
      backgroundColor: isDark ? "#42272D" : "#FEF2F2",
      borderRadius: 10,
      padding: 12,
      marginBottom: 10,
    },
  });

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {/* Header */}
        <View style={styles.heading}>
          <Text style={styles.headingTitle}>
            {isEditing ? "Edit Task" : "Create a Task"}
          </Text>

          <Text style={styles.headingSubtitle}>
            {isEditing
              ? "Update your task details and keep things organized."
              : "Add the details below to organize your next task."}
          </Text>
        </View>

        {/* Task Name */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Task Name</Text>
            <Text style={styles.optional}>Required *</Text>
          </View>

          <View style={styles.inputWrapper}>
            <TextInput
              style={[styles.input, styles.titleInput]}
              placeholder="What needs to be done?"
              placeholderTextColor={colors.placeholder}
              value={title}
              onChangeText={setTitle}
              maxLength={120}
              autoCapitalize="sentences"
            />
          </View>

          {errors.title && <Text style={styles.error}>{errors.title}</Text>}

          <Text style={styles.helper}>{title.length}/120 characters</Text>
        </View>

        {/* Description */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Description</Text>
            <Text style={styles.optional}>Optional</Text>
          </View>

          <View style={styles.inputWrapper}>
            <TextInput
              style={[styles.input, styles.descriptionInput]}
              value={description}
              onChangeText={setDescription}
              placeholder="Add more details about this task..."
              placeholderTextColor={colors.placeholder}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              maxLength={500}
              autoCapitalize="sentences"
            />
          </View>
        </View>

        {/* Subtasks */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Subtasks</Text>
            <Text style={styles.optional}>{subtasks.length}/20</Text>
          </View>

          <View style={styles.subtaskInputRow}>
            <View style={styles.subtaskInputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Add a smaller step..."
                placeholderTextColor={colors.placeholder}
                value={newSubtask}
                onChangeText={setNewSubtask}
                maxLength={120}
                autoCapitalize="sentences"
                returnKeyType="done"
                onSubmitEditing={addSubtask}
              />
            </View>

            <Pressable
              style={[
                styles.addButton,
                (!newSubtask.trim() || subtasks.length >= 20) &&
                  styles.disabledButton,
              ]}
              onPress={addSubtask}
              disabled={!newSubtask.trim() || subtasks.length >= 20}
            >
              <Ionicons name="add" size={25} color="#FFFFFF" />
            </Pressable>
          </View>

          {subtasks.map((item, index) => (
            <View key={item.id ?? `new-${index}`} style={styles.subtaskItem}>
              <View style={styles.subtaskInfo}>
                <Ionicons
                  name={
                    item.is_completed ? "checkmark-circle" : "ellipse-outline"
                  }
                  size={19}
                  color={item.is_completed ? colors.success : colors.secondary}
                />

                <Text style={styles.subtaskTitle}>{item.title}</Text>
              </View>

              <Pressable
                style={styles.deleteButton}
                onPress={() => removeSubtask(index)}
                hitSlop={8}
              >
                <Ionicons
                  name="close-circle-outline"
                  size={21}
                  color={colors.secondary}
                />
              </Pressable>
            </View>
          ))}

          {errors.subtasks && (
            <Text style={styles.error}>{errors.subtasks}</Text>
          )}

          {subtasks.length === 0 && (
            <View style={styles.emptySubtasks}>
              <Ionicons
                name="list-outline"
                size={22}
                color={colors.secondary}
              />
              <Text style={styles.emptySubtasksText}>
                Break this task into smaller steps.
              </Text>
            </View>
          )}
        </View>

        {/* Due Date */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Due Date</Text>
            <Text style={styles.optional}>Optional</Text>
          </View>

          <View style={styles.dateButton}>
            <View style={styles.dateIcon}>
              <Ionicons
                name="calendar-outline"
                size={19}
                color={colors.primary}
              />
            </View>

            <Pressable
              style={styles.dateInfo}
              onPress={() => openPicker("dueDate")}
            >
              <Text style={styles.dateLabel}>Deadline</Text>
              <Text style={styles.dateValue}>
                {dueDate ? formatDate(dueDate) : "Choose a due date"}
              </Text>
            </Pressable>

            {dueDate ? (
              <Pressable
                style={styles.clearButton}
                onPress={clearDueDate}
                hitSlop={8}
              >
                <Ionicons
                  name="close-circle"
                  size={21}
                  color={colors.secondary}
                />
              </Pressable>
            ) : (
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.secondary}
              />
            )}
          </View>

          {dueDate && isPastDate(dueDate) && (
            <View style={styles.warningContainer}>
              <Ionicons
                name="alert-circle-outline"
                size={17}
                color={colors.warningText}
              />

              <Text style={styles.warningText}>
                This date is in the past—it will appear as overdue.
              </Text>
            </View>
          )}

          {errors.due_date && (
            <Text style={styles.error}>{errors.due_date}</Text>
          )}
        </View>

        {activePicker === "dueDate" && (
          <DateTimePicker
            key="due-date-picker"
            value={displayedDueDate}
            mode="date"
            display="default"
            onChange={handleDateChange}
          />
        )}

        {/* Priority */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Priority</Text>
            <Text style={styles.optional}>How important?</Text>
          </View>

          <View style={styles.priorityGrid}>
            {priorityOptions.map((item) => {
              const selected = priority === item.value;

              return (
                <Pressable
                  key={item.value}
                  onPress={() => setPriority(item.value)}
                  style={[
                    styles.priorityButton,
                    selected && {
                      borderColor: item.color,
                      backgroundColor: item.background,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.priorityIcon,
                      { backgroundColor: item.background },
                    ]}
                  >
                    <Ionicons name={item.icon} size={17} color={item.color} />
                  </View>

                  <Text
                    style={[
                      styles.priorityText,
                      selected && { color: item.color },
                    ]}
                  >
                    {item.label}
                  </Text>

                  {selected && (
                    <View style={{ marginLeft: "auto" }}>
                      <Ionicons
                        name="checkmark-circle"
                        size={17}
                        color={item.color}
                      />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Status */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Status</Text>
          </View>

          <View style={styles.statusContainer}>
            {statusOptions.map((item) => {
              const selected = status === item.value;

              return (
                <Pressable
                  key={item.value}
                  onPress={() => setStatus(item.value)}
                  style={[
                    styles.statusButton,
                    selected && {
                      backgroundColor: colors.primary,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      selected && {
                        color: "#FFFFFF",
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Category */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Category</Text>
          </View>

          <View style={styles.categoryContainer}>
            {categoryOptions.map((item) => {
              const selected = category === item.value;

              return (
                <Pressable
                  key={item.value}
                  onPress={() => setCategory(item.value)}
                  style={[
                    styles.categoryButton,
                    selected && {
                      borderColor: colors.primary,
                      backgroundColor: colors.primaryLight,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.categoryIcon,
                      selected && {
                        backgroundColor: isDark ? "#42466E" : "#DADDFC",
                      },
                    ]}
                  >
                    <Ionicons
                      name={item.icon as keyof typeof Ionicons.glyphMap}
                      size={20}
                      color={selected ? colors.primary : colors.secondary}
                    />
                  </View>

                  <Text
                    style={[
                      styles.categoryText,
                      selected && {
                        color: colors.primary,
                        fontWeight: "700",
                      },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Estimated Hours */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Estimated Duration</Text>
            <Text style={styles.optional}>Optional</Text>
          </View>

          <View style={styles.estimatedRow}>
            <View style={styles.estimatedIcon}>
              <Ionicons name="time-outline" size={21} color={colors.primary} />
            </View>

            <View style={styles.estimatedInputWrapper}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="e.g. 2.5"
                placeholderTextColor={colors.placeholder}
                value={estimatedHours}
                onChangeText={setEstimatedHours}
                keyboardType="decimal-pad"
              />

              <Text style={styles.hoursSuffix}>Hours</Text>
            </View>
          </View>

          {errors.estimated_hours && (
            <Text style={styles.error}>{errors.estimated_hours}</Text>
          )}
        </View>

        {/* Form Error */}
        {errors.form && (
          <View style={styles.formError}>
            <Text style={styles.error}>{errors.form}</Text>
          </View>
        )}

        {/* Save */}
        <Pressable
          style={[styles.saveButton, saving && styles.disabledButton]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons
                name={
                  isEditing ? "checkmark-circle-outline" : "add-circle-outline"
                }
                size={20}
                color="#FFFFFF"
              />

              <Text style={styles.saveButtonText}>
                {isEditing ? "Update Task" : "Create Task"}
              </Text>
            </>
          )}
        </Pressable>
      </ScrollView>
    </View>
  );
};

export default TaskForm;
