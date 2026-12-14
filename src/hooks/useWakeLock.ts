"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

export function useWakeLock(initialEnabled = true) {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [active, setActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  const release = useCallback(async () => {
    try {
      if (sentinelRef.current && !sentinelRef.current.released) {
        await sentinelRef.current.release();
      }
    } catch {
      // ignore release errors
    } finally {
      sentinelRef.current = null;
      setActive(false);
    }
  }, []);

  const request = useCallback(async () => {
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      setSupported(false);
      setActive(false);
      return;
    }

    try {
      const sentinel = (await (
        navigator as unknown as {
          wakeLock: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
        }
      ).wakeLock.request("screen")) as WakeLockSentinelLike;

      sentinelRef.current = sentinel;
      setSupported(true);
      setActive(true);
      sentinel.addEventListener?.("release", () => {
        setActive(false);
      });
    } catch {
      setSupported("wakeLock" in navigator);
      setActive(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      if (!enabled) {
        void release();
        return;
      }
      void request();
    });

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && enabled) {
        void request();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      void release();
    };
  }, [enabled, request, release]);

  const toggle = useCallback(() => {
    setEnabled((prev) => !prev);
  }, []);

  return {
    supported,
    enabled,
    active,
    toggle,
  };
}
