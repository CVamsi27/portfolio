"use client";
import { useSyncExternalStore } from "react";
import { dateKey } from "./trackers";

function subscribe(onDayChange: () => void) {
  // The local day can roll over while a page stays open overnight.
  window.addEventListener("focus", onDayChange);
  document.addEventListener("visibilitychange", onDayChange);
  return () => {
    window.removeEventListener("focus", onDayChange);
    document.removeEventListener("visibilitychange", onDayChange);
  };
}

const dayKeyOffset = (offsetDays: number) => {
  const shifted = new Date();
  shifted.setDate(shifted.getDate() + offsetDays);
  return dateKey(shifted);
};

/**
 * The device's local day key, hydration-safe.
 *
 * `dateKey()` reads the device clock, so a server render (server timezone)
 * and a browser hydration (device timezone) disagree whenever the two cross
 * midnight apart — e.g. 00:00–05:30 IST against a UTC server — producing
 * React #418 text mismatches on every date-derived label. The pre-hydration
 * snapshot is an empty string (render no date-derived text yet); the device
 * value settles in a post-hydration render. Pair with `useHydrated()` or a
 * page-level ready gate for the placeholder frames.
 */
export function useLocalDayKey(offsetDays = 0): string {
  return useSyncExternalStore(
    subscribe,
    () => dayKeyOffset(offsetDays),
    // Pre-hydration snapshot must be device-independent: an empty day key.
    () => "",
  );
}

/** Day key `offsetDays` from an explicit day key (pure, SSR-safe). */
export function shiftKey(from: string, offsetDays: number): string {
  const shifted = new Date(`${from}T12:00:00`);
  shifted.setDate(shifted.getDate() + offsetDays);
  return dateKey(shifted);
}
