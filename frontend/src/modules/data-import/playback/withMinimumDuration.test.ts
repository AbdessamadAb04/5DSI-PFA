import { afterEach, describe, expect, it, vi } from "vitest";
import { withMinimumDuration } from "./withMinimumDuration";

describe("withMinimumDuration", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a fast successful operation busy for the minimum duration", async () => {
    vi.useFakeTimers();
    const operation = vi.fn().mockResolvedValue("saved");
    const result = withMinimumDuration(() => operation(), 900);
    let settled = false;
    void result.then(() => {
      settled = true;
    });

    expect(operation).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(899);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toBe("saved");
  });

  it("waits the remaining duration and preserves the original error", async () => {
    vi.useFakeTimers();
    const failure = new Error("validation failed");
    const result = withMinimumDuration(
      () => Promise.reject(failure),
      900
    );
    let settled = false;
    void result.catch(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(899);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).rejects.toBe(failure);
  });

  it("does not delay an operation that already exceeds the minimum", async () => {
    vi.useFakeTimers();
    const operation = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return "complete";
    });
    const result = withMinimumDuration(() => operation(), 900);

    await vi.advanceTimersByTimeAsync(1000);
    await expect(result).resolves.toBe("complete");
  });
});
