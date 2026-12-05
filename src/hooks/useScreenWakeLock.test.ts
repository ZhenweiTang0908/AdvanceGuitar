import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useScreenWakeLock } from "./useScreenWakeLock";

interface FakeLock {
  released: boolean;
  release: ReturnType<typeof vi.fn>;
}

interface Harness {
  request: ReturnType<typeof vi.fn>;
  lock: FakeLock;
  resolveRequest: () => void;
}

function installWakeLock(): Harness {
  const lock: FakeLock = {
    released: false,
    release: vi.fn(async () => {
      lock.released = true;
    }),
  };
  let resolveRequest: (() => void) | undefined;
  const request = vi.fn(() => new Promise<WakeLockSentinel>((resolve) => {
    resolveRequest = () => resolve(lock as unknown as WakeLockSentinel);
  }));

  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: { request },
  });

  return { request, lock, resolveRequest: () => resolveRequest?.() };
}

afterEach(() => {
  delete (navigator as { wakeLock?: unknown }).wakeLock;
  delete (document as { visibilityState?: unknown }).visibilityState;
  vi.restoreAllMocks();
});

describe("useScreenWakeLock", () => {
  it("releases the lock when the practice page unmounts", async () => {
    const harness = installWakeLock();
    const { unmount } = renderHook(() => useScreenWakeLock());

    await waitFor(() => expect(harness.request).toHaveBeenCalledTimes(1));
    harness.resolveRequest();
    await new Promise((resolve) => setTimeout(resolve, 0));

    unmount();
    await waitFor(() => expect(harness.lock.release).toHaveBeenCalledTimes(1));
  });

  it("releases a lock that arrives after the page unmounted", async () => {
    const harness = installWakeLock();
    const { unmount } = renderHook(() => useScreenWakeLock());

    await waitFor(() => expect(harness.request).toHaveBeenCalledTimes(1));
    unmount();
    expect(harness.lock.release).not.toHaveBeenCalled();

    harness.resolveRequest();
    await waitFor(() => expect(harness.lock.release).toHaveBeenCalledTimes(1));
  });
});
