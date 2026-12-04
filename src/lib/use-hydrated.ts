"use client";
import { useSyncExternalStore } from "react";

const NOOP = () => () => {};

/**
 * True once the component has mounted on the client. Server render and the
 * client's first paint both agree on `false`, so date/zone-derived output can
 * be gated on it without React #418 hydration mismatches — the server cannot
 * know the device clock or timezone.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    NOOP,
    () => true,
    () => false,
  );
}
