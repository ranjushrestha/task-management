import { z } from "zod";

const optionalDateSchema = z
  .string()
  .nullable()
  .optional()
  .refine(
    (value) => value == null || !Number.isNaN(Date.parse(value)),
    "Please enter a valid date",
  );

export const taskSchema = z.object({
  // Required title
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(120, "Title cannot exceed 120 characters"),

  // Optional description
  description: z.string().nullable().optional(),

  // Priority
  priority: z.enum(["low", "medium", "high", "critical"]),

  // Status
  status: z.enum(["todo", "in_progress", "completed"]),

  // Category
  category: z.enum(["personal", "work", "other"]),

  // Optional dates
  due_date: optionalDateSchema,

  reminder_at: optionalDateSchema,

  // Optional estimated hours
  estimated_hours: z
    .number()
    .positive("Estimated hours must be greater than zero")
    .nullable()
    .optional(),
});

export type TaskFormData = z.infer<typeof taskSchema>;
