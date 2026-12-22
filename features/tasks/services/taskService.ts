import { createTaskLocally } from "../repositories/taskLocalRepository";
import type { CreateTaskInput, Task } from "../types/task.types";

export async function createTask(
  userId: string,
  input: CreateTaskInput,
): Promise<Task> {
  if (!userId) {
    throw new Error("User is not authenticated.");
  }

  const result = await createTaskLocally(userId, input);

  return result.task;
}
