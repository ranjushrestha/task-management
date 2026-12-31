let transactionQueue: Promise<void> = Promise.resolve();

export function runInTransactionQueue<T>(
  operation: () => Promise<T>,
): Promise<T> {
  const result = transactionQueue.then(operation);

  // Keep the queue alive even if an operation fails.
  transactionQueue = result.then(
    () => undefined,
    () => undefined,
  );

  return result;
}
