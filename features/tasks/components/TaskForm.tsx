import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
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

import { taskSchema } from "../schema/taskSchema";
import type {
  CreateTaskInput,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from "../types/task.types";

type TaskFormProps = {
  onSave: (data: CreateTaskInput) => void | Promise<void>;
};

type PickerType = "dueDate" | "reminderDate" | "reminderTime" | null;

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

const getDefaultReminderDate = () => {
  const date = new Date();

  date.setMinutes(date.getMinutes() + 5);
  date.setSeconds(0, 0);
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5);

  return date;
};

const TaskForm = ({ onSave }: TaskFormProps) => {
  // Form fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  // Subtasks
  const [subtasks, setSubtasks] = useState<string[]>([]);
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

  // Picker defaults (not saved automatically)
  const [defaultDueDate] = useState(() => new Date());
  const [defaultReminder] = useState(() => getDefaultReminderDate());

  const displayedDueDate = dueDate ?? defaultDueDate;
  const displayedReminder = reminderAt ?? defaultReminder;

  const openPicker = (picker: PickerType) => {
    setActivePicker(picker);
  };

  // Clear individual field errors
  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Add subtask
  const addSubtask = () => {
    const trimmed = newSubtask.trim();

    if (!trimmed) return;

    if (subtasks.length >= 20) {
      Alert.alert("Limit reached", "You can add up to 20 subtasks.");
      return;
    }

    setSubtasks((prev) => [...prev, trimmed]);
    setNewSubtask("");
    clearFieldError("subtasks");
  };

  // Remove subtask
  const removeSubtask = (index: number) => {
    setSubtasks((prev) => prev.filter((_, i) => i !== index));
  };

  // Handle date and time picker changes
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

    // -------------------------
    // DUE DATE
    // -------------------------
    if (picker === "dueDate") {
      if (isPastDate(selectedDate)) {
        Alert.alert("Invalid due date", "Due date cannot be before today.");
        return;
      }

      setDueDate(selectedDate);
      clearFieldError("due_date");

      // Check whether the existing reminder is now after the due date
      if (reminderAt && reminderAt.getTime() > selectedDate.getTime()) {
        setReminderAt(null);
        clearFieldError("reminder_at");

        Alert.alert(
          "Reminder removed",
          "Your new due date is earlier than your existing reminder. Please set a new reminder.",
        );
      }

      return;
    }

    // -------------------------
    // REMINDER DATE
    // -------------------------
    if (picker === "reminderDate") {
      const updatedReminder = new Date(displayedReminder);

      updatedReminder.setFullYear(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate(),
      );

      if (isPastDate(updatedReminder)) {
        Alert.alert(
          "Invalid reminder",
          "Reminder date cannot be before today.",
        );
        return;
      }

      // If selected reminder date is after due date, reject
      if (
        dueDate &&
        new Date(
          updatedReminder.getFullYear(),
          updatedReminder.getMonth(),
          updatedReminder.getDate(),
        ).getTime() >
          new Date(
            dueDate.getFullYear(),
            dueDate.getMonth(),
            dueDate.getDate(),
          ).getTime()
      ) {
        Alert.alert(
          "Invalid reminder",
          "Reminder date cannot be after the due date.",
        );
        return;
      }

      // If the selected date makes the reminder time past,
      // suggest a future time.
      if (updatedReminder.getTime() <= Date.now()) {
        const newDefaultTime = getDefaultReminderDate();

        updatedReminder.setHours(
          newDefaultTime.getHours(),
          newDefaultTime.getMinutes(),
          0,
          0,
        );
      }

      // Check exact timestamp against due date
      if (dueDate && updatedReminder.getTime() > dueDate.getTime()) {
        Alert.alert(
          "Invalid reminder time",
          "Reminder must be scheduled on or before the due date and time.",
        );
        return;
      }

      setReminderAt(updatedReminder);
      clearFieldError("reminder_at");

      return;
    }

    // -------------------------
    // REMINDER TIME
    // -------------------------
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

      // Reminder cannot be later than due date
      if (dueDate && updatedReminder.getTime() > dueDate.getTime()) {
        Alert.alert(
          "Invalid reminder",
          "Reminder cannot be scheduled after the due date.",
        );
        return;
      }

      setReminderAt(updatedReminder);
      clearFieldError("reminder_at");
    }
  };

  // Clear optional due date
  const clearDueDate = () => {
    setDueDate(null);
    clearFieldError("due_date");
  };

  // Clear optional reminder
  const clearReminder = () => {
    setReminderAt(null);
    clearFieldError("reminder_at");
  };

  // Format date
  const formatDate = (date: Date) =>
    date.toLocaleDateString([], {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  // Format time
  const formatTime = (date: Date) =>
    date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

  // Save task
  const handleSave = async () => {
    setErrors({});

    if (reminderAt && reminderAt.getTime() <= Date.now()) {
      setErrors({
        reminder_at: "Reminder must be set to a future date and time.",
      });
      return;
    }

    if (dueDate && isPastDate(dueDate)) {
      setErrors({
        due_date: "Due date cannot be before today.",
      });
      return;
    }

    // Check reminder against due date
    if (dueDate && reminderAt && reminderAt.getTime() > dueDate.getTime()) {
      setErrors({
        reminder_at: "Reminder cannot be scheduled after the due date.",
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
      subtasks,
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

      console.log("Subtasks state when saving:", subtasks);
      console.log("Validated form data:", result.data);

      await onSave(result.data as CreateTaskInput);
    } catch (error) {
      console.log("Task form save error:", error);

      setErrors({
        form: "Unable to save task. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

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
            <View key={index} style={styles.subtaskItem}>
              <View style={styles.subtaskInfo}>
                <Ionicons name="ellipse-outline" size={18} color="#777777" />
                <Text style={styles.subtaskTitle}>{item}</Text>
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
            minimumDate={getStartOfToday()}
            onChange={handleDateChange}
          />
        )}

        {/* Reminder Date Picker */}
        {activePicker === "reminderDate" && (
          <DateTimePicker
            mode="date"
            value={reminderAt ?? new Date()}
            minimumDate={new Date()}
            maximumDate={dueDate ?? undefined}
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
            maximumDate={dueDate ?? undefined}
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
            <Text style={styles.saveButtonText}>Save Task</Text>
          )}
        </Pressable>
      </ScrollView>
    </View>
  );
};

export default TaskForm;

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
});
