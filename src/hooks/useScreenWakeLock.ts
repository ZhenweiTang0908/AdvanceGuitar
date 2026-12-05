import { useEffect } from "react";

/**
 * Keeps the screen awake while a practice session is open. Without this a
 * 60-minute session is interrupted every time the phone dims, which also
 * suspends the audio context.
 */
export function useScreenWakeLock(): void {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let requesting = false;
    let disposed = false;

    const acquire = async () => {
      if (disposed || requesting || document.visibilityState !== "visible") return;
      if (sentinel && !sentinel.released) return;

      requesting = true;
      try {
        const lock = await navigator.wakeLock.request("screen");
        // The effect may have been disposed while the request was pending.
        if (disposed || document.visibilityState !== "visible") {
          void lock.release();
          return;
        }
        sentinel = lock;
      } catch {
        sentinel = null;
      } finally {
        requesting = false;
      }
    };

    // Browsers drop the lock when the page is hidden, so take it again on return.
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void acquire();
    };

    void acquire();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      const lock = sentinel;
      sentinel = null;
      if (lock) void lock.release();
    };
  }, []);
}
