import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, {
    DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useState } from "react";

import {
    ActivityIndicator,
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

const TaskForm = ({ onSave }: TaskFormProps) => {
  // Form fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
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

  const handleDateChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date,
  ) => {
    const picker = activePicker;
    setActivePicker(null);

    if (event.type === "dismissed" || !selectedDate) return;

    if (picker === "dueDate") {
      setDueDate(selectedDate);
    }

    if (picker === "reminderDate") {
      const updatedReminder = new Date(reminderAt ?? selectedDate);

      updatedReminder.setFullYear(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate(),
      );

      setReminderAt(updatedReminder);
    }

    if (picker === "reminderTime") {
      const updatedReminder = new Date(reminderAt ?? new Date());

      updatedReminder.setHours(
        selectedDate.getHours(),
        selectedDate.getMinutes(),
        0,
        0,
      );

      setReminderAt(updatedReminder);
    }
  };

  const handleSave = async () => {
    setErrors({});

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
    };

    // Validate form using Zod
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
      await onSave(result.data as CreateTaskInput);
    } catch (error) {
      setErrors({
        form: "Unable to save task. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (date: Date | null) => {
    return date ? date.toLocaleDateString() : "Select date";
  };

  const formatTime = (date: Date | null) => {
    return date
      ? date.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "Select time";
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

        {/* Due Date */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Due Date</Text>

          <View style={styles.dateRow}>
            <Pressable
              style={[styles.dateButton, styles.flexButton]}
              onPress={() => setActivePicker("dueDate")}
            >
              <Text style={styles.dateText}>{formatDate(dueDate)}</Text>

              <Ionicons name="calendar-outline" size={20} color="gray" />
            </Pressable>

            {dueDate && (
              <Pressable
                style={styles.clearButton}
                onPress={() => setDueDate(null)}
              >
                <Ionicons name="close-circle" size={22} color="gray" />
              </Pressable>
            )}
          </View>
        </View>

        {/* Reminder */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Reminder</Text>

          <View style={styles.dateRow}>
            <Pressable
              style={[styles.dateButton, styles.flexButton]}
              onPress={() => setActivePicker("reminderDate")}
            >
              <Text style={styles.dateText}>
                {reminderAt
                  ? reminderAt.toLocaleDateString()
                  : "Select reminder date"}
              </Text>

              <Ionicons name="calendar-outline" size={20} color="gray" />
            </Pressable>
          </View>

          {reminderAt && (
            <View style={styles.dateRow}>
              <Pressable
                style={[styles.dateButton, styles.flexButton]}
                onPress={() => setActivePicker("reminderTime")}
              >
                <Text style={styles.dateText}>{formatTime(reminderAt)}</Text>

                <Ionicons name="time-outline" size={20} color="gray" />
              </Pressable>

              <Pressable
                style={styles.clearButton}
                onPress={() => setReminderAt(null)}
              >
                <Ionicons name="close-circle" size={22} color="gray" />
              </Pressable>
            </View>
          )}

          <Text style={styles.helperText}>
            Optional. Choose a date and time.
          </Text>
        </View>

        {/* Date and Time Pickers */}
        {activePicker !== null && (
          <DateTimePicker
            value={
              activePicker === "dueDate"
                ? (dueDate ?? new Date())
                : activePicker === "reminderDate"
                  ? (reminderAt ?? new Date())
                  : (reminderAt ?? new Date())
            }
            mode={activePicker === "reminderTime" ? "time" : "date"}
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

  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },

  dateButton: {
    height: 48,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  flexButton: {
    flex: 1,
  },

  dateText: {
    fontSize: 14,
    color: "#34383B",
  },

  clearButton: {
    padding: 8,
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
