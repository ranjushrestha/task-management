import { z } from "zod";

const optionalDateSchema = z
  .string()
  .nullable()
  .optional()
  .refine(
    (value) => value == null || !Number.isNaN(Date.parse(value)),
    "Please enter a valid date",
  );

export const taskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(120, "Title cannot exceed 120 characters"),

    description: z.string().nullable().optional(),

    priority: z.enum(["low", "medium", "high", "critical"]),

    status: z.enum(["todo", "in_progress", "completed"]),

    category: z.enum(["personal", "work", "other"]),

    due_date: optionalDateSchema,

    reminder_at: optionalDateSchema,

    estimated_hours: z
      .number()
      .positive("Estimated hours must be greater than zero")
      .nullable()
      .optional(),

    subtasks: z
      .array(
        z
          .string()
          .trim()
          .min(1, "Subtask cannot be empty")
          .max(120, "Subtask cannot exceed 120 characters"),
      )
      .max(20, "You can add up to 20 subtasks")
      .default([]),
  })
  .refine(
    (data) => {
      if (!data.due_date || !data.reminder_at) {
        return true;
      }

      return (
        new Date(data.reminder_at).getTime() <=
        new Date(data.due_date).getTime()
      );
    },
    {
      message: "Reminder cannot be scheduled after the due date.",
      path: ["reminder_at"],
    },
  );

export type TaskFormData = z.infer<typeof taskSchema>;
