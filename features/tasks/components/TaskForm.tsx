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

import { taskSchema } from "../schema/taskSchema";
import type {
  CreateTaskInput,
  Subtask,
  Task,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from "../types/task.types";

// ----------------------------------
// FORM TYPES
// ----------------------------------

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

// ----------------------------------
// HELPER FUNCTIONS
// ----------------------------------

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

// ----------------------------------
// TASK FORM
// ----------------------------------

const TaskForm = ({
  onSave,
  initialTask,
  initialSubtasks = [],
}: TaskFormProps) => {
  const isEditing = Boolean(initialTask);

  // ----------------------------------
  // FORM FIELDS
  // ----------------------------------

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  // Subtasks
  const [subtasks, setSubtasks] = useState<FormSubtask[]>([]);
  const [newSubtask, setNewSubtask] = useState("");

  // Optional dates
  const [dueDate, setDueDate] = useState<Date | null>(null);
  const [reminderAt, setReminderAt] = useState<Date | null>(null);

  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [category, setCategory] = useState<TaskCategory>("personal");

  const [estimatedHours, setEstimatedHours] = useState("");

  // UI state
  const [activePicker, setActivePicker] = useState<PickerType>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Picker defaults
  const [defaultDueDate] = useState(() => new Date());
  const [defaultReminder] = useState(() => getDefaultReminderDate());

  const displayedDueDate = dueDate ?? defaultDueDate;
  const displayedReminder = reminderAt ?? defaultReminder;

  // ----------------------------------
  // LOAD EXISTING TASK FOR EDITING
  // ----------------------------------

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

  // ----------------------------------
  // PICKER
  // ----------------------------------

  const openPicker = (picker: PickerType) => {
    setActivePicker(picker);
  };

  // ----------------------------------
  // ERROR HANDLING
  // ----------------------------------

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      const next = { ...prev };

      delete next[field];

      return next;
    });
  };

  // ----------------------------------
  // ADD SUBTASK
  // ----------------------------------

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

  // ----------------------------------
  // REMOVE SUBTASK
  // ----------------------------------

  const removeSubtask = (index: number) => {
    setSubtasks((prev) => prev.filter((_, i) => i !== index));
  };

  // ----------------------------------
  // DATE AND TIME PICKER CHANGES
  // ----------------------------------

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

    // Due date
    if (picker === "dueDate") {
      setDueDate(selectedDate);
      clearFieldError("due_date");

      return;
    }

    // Reminder date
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

    // Reminder time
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

  // ----------------------------------
  // CLEAR DATES
  // ----------------------------------

  const clearDueDate = () => {
    setDueDate(null);
    clearFieldError("due_date");
  };

  const clearReminder = () => {
    setReminderAt(null);
    clearFieldError("reminder_at");
  };

  // ----------------------------------
  // FORMAT DATE AND TIME
  // ----------------------------------

  const formatDate = (date: Date) =>
    date.toLocaleDateString([], {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  const formatTime = (date: Date) =>
    date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

  // ----------------------------------
  // SAVE TASK
  // ----------------------------------

  const handleSave = async () => {
    setErrors({});

    // Validate reminder
    if (reminderAt && reminderAt.getTime() <= Date.now()) {
      setErrors({
        reminder_at: "Reminder must be set to a future date and time.",
      });

      return;
    }

    const estimatedValue =
      estimatedHours.trim() === "" ? null : Number(estimatedHours);

    // Schema expects subtasks as string[]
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

      // Send subtask objects to the save handler.
      // Existing IDs and completion states are preserved.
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

  // ----------------------------------
  // UI
  // ----------------------------------

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Task Name */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Task Name *</Text>

          <TextInput
            style={styles.input}
            placeholder="Design homepage mockups"
            placeholderTextColor="#9CA3AF"
            value={title}
            onChangeText={setTitle}
            maxLength={120}
            autoCapitalize="sentences"
          />

          {errors.title && <Text style={styles.errorText}>{errors.title}</Text>}

          <Text style={styles.helperText}>{title.length}/120 characters</Text>
        </View>

        {/* Description */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Description</Text>

          <TextInput
            style={[styles.input, styles.descriptionInput]}
            value={description}
            onChangeText={setDescription}
            placeholder="Add a detailed description..."
            placeholderTextColor="#9CA3AF"
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            maxLength={500}
            autoCapitalize="sentences"
          />
        </View>

        {/* Subtasks */}
        <View style={styles.inputGroup}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Subtasks</Text>

            <Text style={styles.optionalText}>{subtasks.length}/20</Text>
          </View>

          <View style={styles.subtaskInputRow}>
            <TextInput
              style={styles.subtaskInput}
              placeholder="Add a subtask..."
              placeholderTextColor="#9CA3AF"
              value={newSubtask}
              onChangeText={setNewSubtask}
              maxLength={120}
              autoCapitalize="sentences"
              returnKeyType="done"
              onSubmitEditing={addSubtask}
            />

            <Pressable
              style={[
                styles.addSubtaskButton,
                (!newSubtask.trim() || subtasks.length >= 20) &&
                  styles.disabledButton,
              ]}
              onPress={addSubtask}
              disabled={!newSubtask.trim() || subtasks.length >= 20}
            >
              <Ionicons name="add" size={24} color="#FFFFFF" />
            </Pressable>
          </View>

          {subtasks.map((item, index) => (
            <View key={item.id ?? `new-${index}`} style={styles.subtaskItem}>
              <View style={styles.subtaskInfo}>
                <Ionicons
                  name={
                    item.is_completed ? "checkmark-circle" : "ellipse-outline"
                  }
                  size={18}
                  color={item.is_completed ? "#16A34A" : "#777777"}
                />

                <Text style={styles.subtaskTitle}>{item.title}</Text>
              </View>

              <Pressable onPress={() => removeSubtask(index)} hitSlop={8}>
                <Ionicons
                  name="close-circle-outline"
                  size={21}
                  color="#999999"
                />
              </Pressable>
            </View>
          ))}

          {errors.subtasks && (
            <Text style={styles.errorText}>{errors.subtasks}</Text>
          )}

          {subtasks.length === 0 && (
            <Text style={styles.helperText}>
              Add smaller steps to break down this task.
            </Text>
          )}
        </View>

        {/* Due Date */}
        <View style={styles.inputGroup}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Due Date</Text>

            <Text style={styles.optionalText}>Optional</Text>
          </View>

          <View style={styles.dateRow}>
            <Pressable
              style={styles.dateButton}
              onPress={() => openPicker("dueDate")}
            >
              <Ionicons name="calendar-outline" size={20} color="#777777" />

              <Text
                style={[styles.dateText, !dueDate && styles.placeholderText]}
              >
                {dueDate ? formatDate(dueDate) : "Choose due date"}
              </Text>
            </Pressable>

            {dueDate && (
              <Pressable style={styles.clearButton} onPress={clearDueDate}>
                <Ionicons name="close-circle" size={21} color="#888888" />
              </Pressable>
            )}
          </View>

          {dueDate && isPastDate(dueDate) && (
            <View style={styles.warningContainer}>
              <Ionicons name="alert-circle-outline" size={16} color="#B7791F" />

              <Text style={styles.warningText}>
                This date is in the past—it will appear as overdue.
              </Text>
            </View>
          )}

          {errors.due_date && (
            <Text style={styles.errorText}>{errors.due_date}</Text>
          )}
        </View>

        {/* Reminder */}
        <View style={styles.inputGroup}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Reminder</Text>

            <Text style={styles.optionalText}>Optional</Text>
          </View>

          <View style={styles.dateRow}>
            <Pressable
              style={[styles.dateButton, styles.flexButton]}
              onPress={() => openPicker("reminderDate")}
            >
              <Ionicons name="calendar-outline" size={20} color="#777777" />

              <Text
                style={[styles.dateText, !reminderAt && styles.placeholderText]}
              >
                {reminderAt ? formatDate(reminderAt) : "Choose date"}
              </Text>
            </Pressable>

            <Pressable
              style={[styles.dateButton, styles.flexButton]}
              onPress={() => openPicker("reminderTime")}
            >
              <Ionicons name="time-outline" size={20} color="#777777" />

              <Text
                style={[styles.dateText, !reminderAt && styles.placeholderText]}
              >
                {reminderAt ? formatTime(reminderAt) : "Choose time"}
              </Text>
            </Pressable>
          </View>

          {reminderAt && (
            <Pressable
              style={styles.removeReminderButton}
              onPress={clearReminder}
            >
              <Ionicons name="close-circle-outline" size={16} color="#777777" />

              <Text style={styles.removeReminderText}>Remove reminder</Text>
            </Pressable>
          )}

          {errors.reminder_at && (
            <Text style={styles.errorText}>{errors.reminder_at}</Text>
          )}
        </View>

        {/* Due Date Picker */}
        {activePicker === "dueDate" && (
          <DateTimePicker
            key="due-date-picker"
            value={displayedDueDate}
            mode="date"
            display="default"
            onChange={handleDateChange}
          />
        )}

        {/* Reminder Date Picker */}
        {activePicker === "reminderDate" && (
          <DateTimePicker
            key="reminder-date-picker"
            mode="date"
            value={displayedReminder}
            minimumDate={new Date()}
            onChange={handleDateChange}
          />
        )}

        {/* Reminder Time Picker */}
        {activePicker === "reminderTime" && (
          <DateTimePicker
            key="reminder-time-picker"
            value={displayedReminder}
            mode="time"
            display="default"
            onChange={handleDateChange}
          />
        )}

        {/* Priority */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Priority</Text>

          <View style={styles.optionContainer}>
            {(["low", "medium", "high", "critical"] as TaskPriority[]).map(
              (item) => (
                <Pressable
                  key={item}
                  onPress={() => setPriority(item)}
                  style={[
                    styles.optionButton,
                    priority === item && styles.selectedOption,
                  ]}
                >
                  <Text
                    style={[
                      styles.optionText,
                      priority === item && styles.selectedOptionText,
                    ]}
                  >
                    {item.charAt(0).toUpperCase() + item.slice(1)}
                  </Text>
                </Pressable>
              ),
            )}
          </View>
        </View>

        {/* Status */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Status</Text>

          <View style={styles.optionContainer}>
            {(
              [
                { label: "To Do", value: "todo" },
                { label: "In Progress", value: "in_progress" },
                { label: "Completed", value: "completed" },
              ] as const
            ).map((item) => (
              <Pressable
                key={item.value}
                onPress={() => setStatus(item.value)}
                style={[
                  styles.optionButton,
                  status === item.value && styles.selectedOption,
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    status === item.value && styles.selectedOptionText,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Category */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Category</Text>

          <View style={styles.optionContainer}>
            {(
              [
                { label: "Personal", value: "personal" },
                { label: "Work", value: "work" },
                { label: "Other", value: "other" },
              ] as const
            ).map((item) => (
              <Pressable
                key={item.value}
                onPress={() => setCategory(item.value)}
                style={[
                  styles.optionButton,
                  category === item.value && styles.selectedOption,
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    category === item.value && styles.selectedOptionText,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Estimated Hours */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Estimated Hours</Text>

          <TextInput
            style={styles.input}
            placeholder="e.g. 2.5"
            placeholderTextColor="#9CA3AF"
            value={estimatedHours}
            onChangeText={setEstimatedHours}
            keyboardType="decimal-pad"
          />

          {errors.estimated_hours && (
            <Text style={styles.errorText}>{errors.estimated_hours}</Text>
          )}
        </View>

        {/* Form Error */}
        {errors.form && <Text style={styles.errorText}>{errors.form}</Text>}

        {/* Save Button */}
        <Pressable
          style={[styles.saveButton, saving && styles.disabledButton]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveButtonText}>
              {isEditing ? "Update Task" : "Save Task"}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </View>
  );
};

export default TaskForm;

// ----------------------------------
// STYLES
// ----------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  inputGroup: {
    marginBottom: 20,
  },

  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#34383B",
    marginBottom: 8,
  },

  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  optionalText: {
    fontSize: 12,
    color: "#9CA3AF",
    marginBottom: 8,
  },

  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: "#34383B",
  },

  descriptionInput: {
    height: 110,
  },

  subtaskInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  subtaskInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: "#34383B",
  },

  addSubtaskButton: {
    width: 46,
    height: 46,
    borderRadius: 8,
    backgroundColor: "#5B63B7",
    alignItems: "center",
    justifyContent: "center",
  },

  subtaskItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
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
    color: "#34383B",
  },

  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  dateButton: {
    minHeight: 48,
    flex: 1,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  flexButton: {
    flex: 1,
  },

  dateText: {
    flex: 1,
    fontSize: 13,
    color: "#34383B",
  },

  placeholderText: {
    color: "#9CA3AF",
  },

  clearButton: {
    padding: 4,
  },

  removeReminderButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    marginTop: 8,
  },

  removeReminderText: {
    fontSize: 12,
    color: "#777777",
  },

  optionContainer: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
  },

  optionButton: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },

  selectedOption: {
    backgroundColor: "#34383B",
    borderColor: "#34383B",
  },

  optionText: {
    fontSize: 13,
    color: "#34383B",
  },

  selectedOptionText: {
    color: "#FFFFFF",
    fontWeight: "600",
  },

  helperText: {
    fontSize: 12,
    color: "#9CA3AF",
    marginTop: 5,
  },

  errorText: {
    fontSize: 12,
    color: "#DC2626",
    marginTop: 5,
  },

  saveButton: {
    backgroundColor: "#5B63B7",
    borderRadius: 10,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
    marginBottom: 30,
  },

  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },

  disabledButton: {
    opacity: 0.6,
  },

  warningContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
    padding: 10,
    backgroundColor: "#FFFBEB",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#FDE68A",
  },

  warningText: {
    flex: 1,
    fontSize: 12,
    color: "#92400E",
  },
});
