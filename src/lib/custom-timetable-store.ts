"use client";
import { useSyncedStorage } from "./use-synced-storage";
import type { TimetableTemplateBlock } from "./custom-timetable";

export function useCustomTimetable() {
  return useSyncedStorage<Record<string, TimetableTemplateBlock>>(
    "timetable:template",
    {},
    { accountScoped: true },
  );
}
