"use client";

/**
 * Full-suite backup & restore. Every tracker key is covered — including the
 * v1 migration backups (`vk:backup:v1:*`) — so nothing is ever stranded.
 * Backups are plain JSON, versioned with a timestamp, and import validates
 * every payload before anything is written.
 */

import { validPlanBlock, validPlanDay } from "./day-plan";
import { validWorkState } from "./work-session";
import { currentAuthUserId } from "./auth-store";
import { isSupabaseConfigured } from "./supabase/client";
import { validEntry, validFood, validNutrients, NUTRIENTS } from "./nutrition";
import { validSchedule } from "./routine-reminders";
import { validProgram, validNutritionDay } from "./nutrition-program";
import { validMealTemplate, validPreparedBatch } from "./nutrition-reuse";
import { validPortion } from "./nutrition-catalog";
import { decodeTrackerHistory } from "./tracker-history";
import { validCareerCollection } from "./career-workflow";
import {
  validCareerTelegramPreferences,
  type CareerTelegramPreferences,
} from "./career-telegram";
import { validTimetableBlock } from "./custom-timetable";
import { validCustomTelegramMessage } from "./user-telegram-schema";
const SCOPED_KEYS = [
  "career:research",
  "career:opportunities",
  "career:activities",
  "plan:blocks",
  "plan:days",
  "nutrition:entries",
  "nutrition:foods",
  "nutrition:recipes",
  "nutrition:targets",
  "nutrition:programs",
  "nutrition:days",
  "nutrition:templates",
  "nutrition:batches",
  "routine:schedules",
  "routine:history",
  "recovery:entries",
  "habits:items",
  "habits:history",
  "personal:modules",
  "personal:guard-opt-in",
];
function storageKey(key: string, legacy = false) {
  return !legacy && isSupabaseConfigured()
    ? `vk:account:${currentAuthUserId() ?? "signed-out"}:${key}`
    : `vk:${key}`;
}
const KEYS = [
  "career:research",
  "career:opportunities",
  "career:activities",
  "prefs",
  "fasting",
  "fasting:history",
  "workouts",
  "workout:library",
  "todos",
  "goal",
  "journal",
  "motivation:favs",
  "motivation:custom",
  "motivation:visits",
  "motivation:media",
  "share",
  "share:links",
  "weight-loss",
  "archive:items",
  "reminders",
  "career:telegram-preferences",
  "career:resume-checkpoints",
  "fasting:water",
  "work:active",
  "focus:active",
  "focus:sessions",
  "lockdown:preferences",
  "bedtime:manual",
  "bedtime:dismissed-until",
  "timetable_100_days",
  "roadmap:progress",
  "study:active_session",
  "study:completed_chapters",
  "career_command_center",
  "career_execution_state",
  "night_curfew_config",
  "distraction_shield_state",
  "plan:blocks",
  "plan:days",
  "nutrition:entries",
  "nutrition:foods",
  "nutrition:recipes",
  "nutrition:targets",
  "nutrition:programs",
  "nutrition:days",
  "nutrition:templates",
  "nutrition:batches",
  "routine:schedules",
  "routine:history",
  "recovery:entries",
  "habits:items",
  "habits:history",
  "personal:modules",
  "personal:guard-opt-in",
  "timetable:template",
  "telegram:messages",
] as const;

export type BackupKey = (typeof KEYS)[number];

export const BACKUP_VERSION = 2;

export type BackupFile = {
  app: "vk-tracker-suite";
  version: number;
  exportedAt: string;
  data: Partial<Record<BackupKey, unknown>>;
  /** v1 migration snapshots taken before upgrades (included for safety). */
  v1Backups?: Record<string, unknown>;
};

export type KeyStat = {
  key: string;
  bytes: number;
  items: number | null; // array/map length where meaningful
  exists: boolean;
};

type ShareLinkBackup = {
  id: string;
  url: string;
  expiresAt: string | null;
  emails: string[];
  isPublic: boolean;
};

function sanitizeShareLinks(value: unknown): Record<string, ShareLinkBackup> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, ShareLinkBackup> = {};
  for (const [dropId, candidate] of Object.entries(value)) {
    if (!candidate || typeof candidate !== "object") continue;
    const link = candidate as Record<string, unknown>;
    if (typeof link.id !== "string" || typeof link.url !== "string") continue;
    out[dropId] = {
      id: link.id,
      url: link.url,
      expiresAt: typeof link.expiresAt === "string" ? link.expiresAt : null,
      emails: Array.isArray(link.emails)
        ? link.emails.filter(
            (email): email is string => typeof email === "string",
          )
        : [],
      isPublic: link.isPublic === true,
    };
  }
  return out;
}

/** Byte size of one localStorage entry (UTF-16 → ×2). */
export function keyBytes(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return 0;
    return (key.length + raw.length) * 2;
  } catch {
    return 0;
  }
}

function itemCount(value: unknown): number | null {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === "object") {
    const entries = Object.entries(value);
    // Map-ish shapes: dateKey → number, dateKey → dayLog, etc.
    return entries.length;
  }
  return null;
}

/** Per-key stats for the settings dashboard (prefixed with the app's `vk:` namespace). */
export function collectKeyStats(): KeyStat[] {
  if (typeof window === "undefined") return [];
  const out: KeyStat[] = [];
  for (const key of KEYS) {
    const localKey = storageKey(key);
    let exists = false;
    let items: number | null = null;
    try {
      const raw = window.localStorage.getItem(localKey);
      exists = raw !== null;
      if (raw !== null) items = itemCount(JSON.parse(raw));
    } catch {
      // corrupt entry — still report bytes
    }
    out.push({ key, bytes: keyBytes(localKey), items, exists });
  }
  return out;
}

export function totalBackupBytes(stats: KeyStat[]): number {
  return stats.reduce((a, s) => a + s.bytes, 0);
}

/** "12.3 KB" */
export function fmtKB(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/** Build the backup object from current localStorage state. */
export function collectBackup(options?: { legacy?: boolean }): BackupFile {
  const data: Partial<Record<BackupKey, unknown>> = {};
  const v1Backups: Record<string, unknown> = {};
  if (typeof window !== "undefined") {
    for (const key of KEYS) {
      try {
        const raw = window.localStorage.getItem(
          storageKey(key, options?.legacy),
        );
        if (raw !== null) {
          const value = JSON.parse(raw);
          data[key] = key === "share:links" ? sanitizeShareLinks(value) : value;
        }
      } catch {
        // skip corrupt entries
      }
      try {
        const raw = window.localStorage.getItem(
          storageKey(`backup:v1:${key}`, options?.legacy),
        );
        if (raw !== null) v1Backups[key] = JSON.parse(raw);
      } catch {
        // skip
      }
    }
  }
  return {
    app: "vk-tracker-suite",
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data,
    v1Backups: Object.keys(v1Backups).length ? v1Backups : undefined,
  };
}

/** Trigger a JSON download of the full backup. */
export function downloadBackup(backup: BackupFile): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `vk-tracker-backup-${dateStamp()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
}

export type ImportReport = {
  ok: boolean;
  error?: string;
  keysRestored: string[];
  keysSkipped: string[];
  exportedAt?: string;
};

const HISTORY_KEYS = {
  career_command_center: { roadmapHistory: "array", germanyRoadmap: "object" },
  timetable_100_days: { scheduleHistory: "array", days: "array" },
} as const;

function backupHistoryValues(
  backup: unknown,
): Array<[string, Record<string, unknown>, string, "array" | "object"]> {
  if (!backup || typeof backup !== "object") return [];
  const data = (backup as { data?: unknown }).data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  return Object.entries(HISTORY_KEYS).flatMap(([key, fields]) => {
    const value = (data as Record<string, unknown>)[key];
    if (!value || typeof value !== "object" || Array.isArray(value)) return [];
    return Object.entries(fields)
      .filter(([field]) => field in value)
      .map(
        ([field, shape]) =>
          [key, value as Record<string, unknown>, field, shape] as [
            string,
            Record<string, unknown>,
            string,
            "array" | "object",
          ],
      );
  });
}

/** Legacy synchronous restores accept arrays; compressed histories require integrity checks. */
export function applyBackup(backup: unknown): ImportReport {
  for (const [key, value, field, shape] of backupHistoryValues(backup)) {
    const candidate = value[field];
    const rawObject =
      candidate !== null &&
      typeof candidate === "object" &&
      !Array.isArray(candidate) &&
      !("__novaHistory" in candidate) &&
      !("codec" in candidate);
    if (shape === "array" ? !Array.isArray(candidate) : !rawObject)
      return {
        ok: false,
        error: `Compressed or invalid ${key} history requires validated import. Nothing imported.`,
        keysRestored: [],
        keysSkipped: [],
      };
  }
  return applyValidatedBackup(backup);
}

/** Validate every compressed history before taking a snapshot or writing any key. */
export async function applyBackupWithHistory(
  backup: unknown,
): Promise<ImportReport> {
  try {
    const documents = new Map(
      backupHistoryValues(backup).map(([key, value]) => [key, value]),
    );
    for (const [key, value] of documents)
      await decodeTrackerHistory(key, value, { local: true });
  } catch {
    return {
      ok: false,
      error: "Invalid or unsupported backup history. Nothing imported.",
      keysRestored: [],
      keysSkipped: [],
    };
  }
  // Keep the validated wire envelope so restore does not expand history into device storage.
  return applyValidatedBackup(backup);
}

function looksLikeShape(value: unknown): boolean {
  return (
    value === null ||
    typeof value === "object" ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  );
}

function validBackupPortions(value: { portions?: unknown }) {
  return (
    value.portions === undefined ||
    (Array.isArray(value.portions) &&
      value.portions.length <= 50 &&
      value.portions.every(validPortion))
  );
}

/** Preserve optional preparation metadata, rejecting bad values before any writes. */
function validBackupRecipe(value: unknown): boolean {
  if (!validFood(value) || !validBackupPortions(value)) return false;
  const recipe = value as unknown as Record<string, unknown>;
  return (
    Array.isArray(recipe.ingredients) &&
    recipe.ingredients.every(
      (ingredient) =>
        ingredient &&
        typeof ingredient === "object" &&
        !Array.isArray(ingredient) &&
        validNutrients(ingredient.nutrients) &&
        typeof ingredient.quantity === "number" &&
        Number.isFinite(ingredient.quantity) &&
        ingredient.quantity > 0,
    ) &&
    ["servings", "cookedWeightGrams"].every(
      (key) =>
        recipe[key] === undefined ||
        (typeof recipe[key] === "number" &&
          Number.isFinite(recipe[key]) &&
          recipe[key] > 0),
    ) &&
    (recipe.notes === undefined ||
      (typeof recipe.notes === "string" && recipe.notes.length <= 2000))
  );
}

/**
 * Validate + apply a backup file. Writes only after full validation;
 * the pre-import state is snapshotted to `vk:backup:v1:<key>` semantics
 * (a dedicated pre-import snapshot) so restore is itself reversible.
 */
function applyValidatedBackup(backup: unknown): ImportReport {
  if (typeof window === "undefined")
    return {
      ok: false,
      error: "Client only",
      keysRestored: [],
      keysSkipped: [],
    };
  if (!backup || typeof backup !== "object") {
    return {
      ok: false,
      error: "Not a JSON object",
      keysRestored: [],
      keysSkipped: [],
    };
  }
  const b = backup as Record<string, unknown>;
  if (b.app !== "vk-tracker-suite") {
    return {
      ok: false,
      error: "This file wasn't exported from the tracker suite.",
      keysRestored: [],
      keysSkipped: [],
    };
  }
  const version = typeof b.version === "number" ? b.version : 0;
  if (version > BACKUP_VERSION) {
    return {
      ok: false,
      error: `Backup from a newer version (v${version}); this app is v${BACKUP_VERSION}.`,
      keysRestored: [],
      keysSkipped: [],
    };
  }
  if (!b.data || typeof b.data !== "object" || Array.isArray(b.data)) {
    return {
      ok: false,
      error: "Backup has no data section.",
      keysRestored: [],
      keysSkipped: [],
    };
  }

  const data = b.data as Record<string, unknown>;
  const arrayKeys = [
    "todos",
    "fasting:history",
    "focus:sessions",
    "motivation:favs",
    "motivation:custom",
    "share",
    "archive:items",
    "study:completed_chapters",
  ];
  for (const key of KEYS) {
    if (!(key in data) || SCOPED_KEYS.includes(key)) continue;
    const value = data[key];
    const valid =
      key === "career:telegram-preferences"
        ? validCareerTelegramPreferences(value)
        : key === "timetable:template"
          ? value !== null &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            Object.values(value as Record<string, unknown>).every(
              validTimetableBlock,
            )
          : key === "telegram:messages"
            ? value !== null &&
              typeof value === "object" &&
              !Array.isArray(value) &&
              Object.values(value as Record<string, unknown>).every(
                validCustomTelegramMessage,
              )
            : key === "career:resume-checkpoints"
          ? value !== null &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            Object.values(value as Record<string, unknown>).every(
              (item) => typeof item === "boolean",
            )
          : key === "work:active"
          ? validWorkState(value)
          : key === "bedtime:manual"
            ? typeof value === "boolean"
            : key === "bedtime:dismissed-until"
              ? typeof value === "number" && Number.isFinite(value)
              : arrayKeys.includes(key)
                ? Array.isArray(value)
                : [
                      "work:active",
                      "focus:active",
                      "study:active_session",
                      "timetable_100_days",
                    ].includes(key)
                  ? value === null ||
                    (typeof value === "object" && !Array.isArray(value))
                  : value !== null &&
                    typeof value === "object" &&
                    !Array.isArray(value);
    if (!valid)
      return {
        ok: false,
        error: `Invalid ${key} data. Nothing imported.`,
        keysRestored: [],
        keysSkipped: [],
      };
  }
  // Validate all private record collections before any writes or snapshots.
  for (const key of SCOPED_KEYS) {
    if (!(key in data)) continue;
    const value = data[key];
    if (key.startsWith("career:")) {
      if (!validCareerCollection(key, value))
        return {
          ok: false,
          error: `Invalid ${key} collection. Nothing imported.`,
          keysRestored: [],
          keysSkipped: [],
        };
      continue;
    }
    if (key === "personal:guard-opt-in") {
      if (typeof value !== "boolean")
        return {
          ok: false,
          error: "Invalid guard setting.",
          keysRestored: [],
          keysSkipped: [],
        };
      continue;
    }
    if (!value || typeof value !== "object" || Array.isArray(value))
      return {
        ok: false,
        error: `Invalid ${key} collection. Nothing imported.`,
        keysRestored: [],
        keysSkipped: [],
      };
    for (const [recordKey, record] of Object.entries(value)) {
      if (key === "personal:modules") {
        if (typeof record !== "boolean")
          return {
            ok: false,
            error: "Invalid module preferences.",
            keysRestored: [],
            keysSkipped: [],
          };
        continue;
      }
      if (
        !record ||
        typeof record !== "object" ||
        !Number.isFinite((record as { updatedAt?: number }).updatedAt)
      )
        return {
          ok: false,
          error: `Invalid ${key} record. Nothing imported.`,
          keysRestored: [],
          keysSkipped: [],
        };
      const r = record as Record<string, unknown>;
      const valid =
        (!key.startsWith("nutrition:") || r.id === recordKey) &&
        (key === "plan:blocks"
          ? validPlanBlock(record) && r.id === recordKey
          : key === "plan:days"
            ? validPlanDay(record) && r.date === recordKey
            : key === "nutrition:entries"
              ? validEntry(record)
              : key === "nutrition:foods"
                ? validFood(record) && validBackupPortions(record)
                : key === "nutrition:recipes"
                  ? validBackupRecipe(record)
                  : key === "nutrition:templates"
                    ? validMealTemplate(record) && r.id === recordKey
                    : key === "nutrition:batches"
                      ? validPreparedBatch(record) && r.id === recordKey
                      : key === "nutrition:programs"
                        ? validProgram(record) && r.id === recordKey
                        : key === "nutrition:days"
                          ? validNutritionDay(record) && r.id === recordKey
                          : key === "nutrition:targets"
                            ? typeof r.id === "string" &&
                              Object.hasOwn(NUTRIENTS, r.id) &&
                              typeof r.amount === "number" &&
                              Number.isFinite(r.amount) &&
                              r.amount >= 0 &&
                              ["reference", "limit"].includes(String(r.kind))
                            : key === "routine:schedules"
                              ? validSchedule(record)
                              : key === "routine:history"
                                ? typeof r.id === "string" &&
                                  typeof r.date === "string" &&
                                  [
                                    "done",
                                    "taken",
                                    "skipped",
                                    "snoozed",
                                  ].includes(String(r.status))
                                : key === "recovery:entries"
                                  ? typeof r.date === "string" &&
                                    (r.sleepHours === null ||
                                      (typeof r.sleepHours === "number" &&
                                        r.sleepHours >= 0 &&
                                        r.sleepHours <= 24))
                                  : key === "habits:items"
                                    ? typeof r.name === "string"
                                    : typeof r.done === "boolean" &&
                                      typeof r.date === "string");
      if (!valid)
        return {
          ok: false,
          error: `Invalid ${key} record. Nothing imported.`,
          keysRestored: [],
          keysSkipped: [],
        };
    }
  }
  const restored: string[] = [];
  const skipped: string[] = [];
  const configured = isSupabaseConfigured();
  const importedAt = String(Date.now());

  // Keep exact bytes for rollback, including timestamps and pending flags.
  const original = new Map<string, string | null>();
  const changes = new Map<string, string | null>();
  const snapshot: Record<string, unknown> = {};
  for (const key of KEYS) {
    if (!(key in data)) continue;
    // A backup restores configuration, never live consent for a server channel.
    const value =
      key === "career:telegram-preferences"
        ? {
            ...(data[key] as CareerTelegramPreferences),
            enabled: false,
            enabledAt: null,
          }
        : data[key];
    if (!looksLikeShape(value)) {
      skipped.push(key);
      continue;
    }
    const local = storageKey(key);
    const raw = window.localStorage.getItem(local);
    try {
      snapshot[key] = raw === null ? null : JSON.parse(raw);
    } catch {
      snapshot[key] = { unparsedOriginal: raw };
    }
    changes.set(local, JSON.stringify(value));
    // A restore is authoritative on this device. Without a fresh meta
    // timestamp the mount-time cloud pull can overwrite it with older data.
    changes.set(
      configured ? `${local}:meta` : `vk:meta:${key}`,
      configured ? importedAt : null,
    );
    // Imported data must upload on the next sync wakeup, not just for
    // record-shaped keys. Todos and other whole-value keys need this too.
    // Keep the existing local-mode pending marker for record-shaped keys.
    if (configured || SCOPED_KEYS.includes(key))
      changes.set(`${local}:pending`, "true");
  }
  const snapshotKey = storageKey("pre-import");
  if (Object.keys(snapshot).length)
    changes.set(snapshotKey, JSON.stringify(snapshot));
  try {
    for (const key of changes.keys())
      original.set(key, window.localStorage.getItem(key));
    // Save the rollback copy before touching any current data.
    if (changes.has(snapshotKey))
      window.localStorage.setItem(snapshotKey, changes.get(snapshotKey)!);
    for (const [key, value] of changes) {
      if (key === snapshotKey) continue;
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    }
    restored.push(
      ...KEYS.filter((key) => key in data && looksLikeShape(data[key])),
    );
  } catch {
    let recovered = true;
    for (const [key, raw] of original) {
      try {
        if (raw === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, raw);
      } catch {
        recovered = false;
      }
    }
    return {
      ok: false,
      error: recovered
        ? "Restore stopped: device storage is full or unavailable. Existing data was restored."
        : "Restore stopped: device storage is unavailable. Keep your backup and check device storage before retrying.",
      keysRestored: [],
      keysSkipped: skipped,
    };
  }

  // Restore v1 snapshots under their backup keys (data preservation only).
  if (b.v1Backups && typeof b.v1Backups === "object") {
    for (const [key, value] of Object.entries(
      b.v1Backups as Record<string, unknown>,
    )) {
      if (!KEYS.includes(key as BackupKey)) continue;
      try {
        window.localStorage.setItem(
          storageKey(`backup:v1:${key}`),
          JSON.stringify(value),
        );
      } catch {
        // best effort
      }
    }
  }

  return {
    ok: true,
    keysRestored: restored,
    keysSkipped: skipped,
    exportedAt: typeof b.exportedAt === "string" ? b.exportedAt : undefined,
  };
}
