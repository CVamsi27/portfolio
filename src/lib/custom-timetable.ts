import { minutesOf, validDay, type PlanBlock } from "./day-plan.ts";

export type TimetableBlockKind =
  | "focus"
  | "study"
  | "work"
  | "health"
  | "meal"
  | "event";

export interface TimetableLink {
  label: string;
  url: string;
}

export interface TimetableTemplateBlock {
  id: string;
  title: string;
  subtitle?: string;
  startLocal: string; // HH:MM
  durationMinutes: number; // 5..720
  days: number[]; // 0 (Sun) .. 6 (Sat)
  kind: TimetableBlockKind;
  links: TimetableLink[];
  enabled: boolean;
  updatedAt: number;
  deleted?: boolean;
}

export const TIMETABLE_KINDS: readonly {
  id: TimetableBlockKind;
  label: string;
}[] = [
  { id: "focus", label: "Deep Focus" },
  { id: "work", label: "Work" },
  { id: "study", label: "Learning" },
  { id: "health", label: "Movement & Health" },
  { id: "meal", label: "Meal Check" },
  { id: "event", label: "Personal Event" },
] as const;

export function validTimetableLink(value: unknown): value is TimetableLink {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as TimetableLink;
  if (
    typeof item.label !== "string" ||
    !item.label.trim() ||
    item.label.length > 100 ||
    /[\u0000-\u001f]/.test(item.label)
  ) {
    return false;
  }
  if (
    typeof item.url !== "string" ||
    !item.url.trim() ||
    item.url.length > 1000 ||
    /[\u0000-\u001f\s]/.test(item.url)
  ) {
    return false;
  }
  const url = item.url.trim();
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validTimetableBlock(
  value: unknown,
): value is TimetableTemplateBlock {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const b = value as TimetableTemplateBlock;
  return (
    typeof b.id === "string" &&
    b.id.trim().length > 0 &&
    b.id.length <= 120 &&
    typeof b.title === "string" &&
    b.title.trim().length > 0 &&
    b.title.length <= 200 &&
    (b.subtitle === undefined ||
      (typeof b.subtitle === "string" && b.subtitle.length <= 400)) &&
    typeof b.startLocal === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(b.startLocal) &&
    Number.isInteger(b.durationMinutes) &&
    b.durationMinutes >= 5 &&
    b.durationMinutes <= 720 &&
    minutesOf(b.startLocal) + b.durationMinutes <= 1440 &&
    Array.isArray(b.days) &&
    b.days.length > 0 &&
    b.days.length <= 7 &&
    b.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) &&
    ["focus", "study", "work", "health", "meal", "event"].includes(b.kind) &&
    Array.isArray(b.links) &&
    b.links.length <= 8 &&
    b.links.every(validTimetableLink) &&
    typeof b.enabled === "boolean" &&
    Number.isFinite(b.updatedAt) &&
    b.updatedAt >= 0 &&
    (b.deleted === undefined || typeof b.deleted === "boolean")
  );
}

export function starterTimetableBlocks(
  now = Date.now(),
): Record<string, TimetableTemplateBlock> {
  const weekdays = [1, 2, 3, 4, 5];
  const daily = [0, 1, 2, 3, 4, 5, 6];
  const entries: TimetableTemplateBlock[] = [
    {
      id: "starter-morning",
      title: "Morning Setup & Daily Priority",
      subtitle: "Review today's goals and top 3 actions",
      startLocal: "07:30",
      durationMinutes: 30,
      days: daily,
      kind: "event",
      links: [{ label: "Today", url: "/hub" }],
      enabled: true,
      updatedAt: now,
    },
    {
      id: "starter-focus-1",
      title: "Deep Focus Block 1",
      subtitle: "Protect uninterrupted time for your #1 priority",
      startLocal: "09:00",
      durationMinutes: 120,
      days: weekdays,
      kind: "focus",
      links: [{ label: "Start Focus Sprint", url: "/plan?view=focus" }],
      enabled: true,
      updatedAt: now,
    },
    {
      id: "starter-lunch",
      title: "Lunch · Check Food Sync",
      subtitle: "Verify nutrition synced via Health Connect / Apple Health",
      startLocal: "13:00",
      durationMinutes: 45,
      days: daily,
      kind: "meal",
      links: [{ label: "Health & Budget", url: "/health" }],
      enabled: true,
      updatedAt: now,
    },
    {
      id: "starter-focus-2",
      title: "Deep Focus Block 2",
      subtitle: "Afternoon execution, learning, or review",
      startLocal: "14:30",
      durationMinutes: 90,
      days: weekdays,
      kind: "work",
      links: [
        { label: "Tasks", url: "/todo" },
        { label: "Goals", url: "/goal" },
      ],
      enabled: true,
      updatedAt: now,
    },
    {
      id: "starter-movement",
      title: "Movement & Daily Steps",
      subtitle: "Activity syncs automatically from your phone or wearable",
      startLocal: "18:00",
      durationMinutes: 45,
      days: daily,
      kind: "health",
      links: [{ label: "Health Trends", url: "/health" }],
      enabled: true,
      updatedAt: now,
    },
    {
      id: "starter-wrapup",
      title: "Evening Wrap-up & Tomorrow's Plan",
      subtitle: "Close out open items and review progress",
      startLocal: "21:00",
      durationMinutes: 30,
      days: daily,
      kind: "event",
      links: [{ label: "Plan Timetable", url: "/plan" }],
      enabled: true,
      updatedAt: now,
    },
  ];
  return Object.fromEntries(entries.map((entry) => [entry.id, entry]));
}

export interface ExpandedTimetableEntry {
  block: PlanBlock;
  template: TimetableTemplateBlock;
}

function toPlanKind(kind: TimetableBlockKind): PlanBlock["kind"] {
  if (kind === "health") return "exercise";
  if (kind === "study" || kind === "focus" || kind === "work") return "study";
  return "event";
}

export function expandTimetableForDate(
  templates: Record<string, TimetableTemplateBlock>,
  date: string,
  timeZone: string,
): Record<string, ExpandedTimetableEntry> {
  if (!validDay(date)) return {};
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const out: Record<string, ExpandedTimetableEntry> = {};
  for (const item of Object.values(templates)) {
    if (!validTimetableBlock(item)) continue;
    if (item.deleted || !item.enabled) continue;
    if (!item.days.includes(weekday)) continue;
    const id = `custom:${date}:${item.id}`;
    out[id] = {
      template: item,
      block: {
        id,
        date,
        startLocal: item.startLocal,
        durationMinutes: item.durationMinutes,
        timeZone,
        kind: toPlanKind(item.kind),
        title: item.title,
        description: item.subtitle,
        updatedAt: item.updatedAt,
      },
    };
  }
  return out;
}
