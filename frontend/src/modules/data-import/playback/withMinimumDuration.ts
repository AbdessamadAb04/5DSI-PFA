export async function withMinimumDuration<T>(
  operation: () => Promise<T>,
  minimumMs = 900
): Promise<T> {
  const startedAt = Date.now();
  try {
    return await operation();
  } finally {
    const remaining = minimumMs - (Date.now() - startedAt);
    if (remaining > 0) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, remaining));
    }
  }
}
