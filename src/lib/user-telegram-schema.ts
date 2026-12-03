export interface CustomTelegramMessage {
  id: string;
  title: string;
  message: string;
  time: string; // HH:MM
  days: number[]; // 0..6
  linkLabel?: string;
  linkUrl?: string;
  enabled: boolean;
  updatedAt: number;
  deleted?: boolean;
}

export interface UserTelegramSettingsPublic {
  enabled: boolean;
  chatId: string;
  hasCustomBotToken: boolean;
  timezone: string;
  includeRoutine: boolean;
  includeTimetable: boolean;
}

export interface UserTelegramNotification {
  id: string;
  kind: "custom" | "timetable";
  scheduledAt: number;
  text: string;
  title: string;
  url?: string;
}

export function validTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim() || value.length > 80)
    return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value.trim() });
    return true;
  } catch {
    return false;
  }
}

export function validBotToken(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return (
    trimmed.length >= 20 &&
    trimmed.length <= 200 &&
    /^\d{5,15}:[A-Za-z0-9_-]{20,}$/.test(trimmed)
  );
}

function validOptionalHttpsUrl(value: unknown): boolean {
  if (value === undefined || value === "") return true;
  if (
    typeof value !== "string" ||
    value.length > 1000 ||
    /[\u0000-\u001f\s]/.test(value)
  )
    return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export function validCustomTelegramMessage(
  value: unknown,
): value is CustomTelegramMessage {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const m = value as CustomTelegramMessage;
  return (
    typeof m.id === "string" &&
    m.id.trim().length > 0 &&
    m.id.length <= 120 &&
    typeof m.title === "string" &&
    m.title.trim().length > 0 &&
    m.title.length <= 120 &&
    typeof m.message === "string" &&
    m.message.trim().length > 0 &&
    m.message.length <= 1500 &&
    typeof m.time === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(m.time) &&
    Array.isArray(m.days) &&
    m.days.length > 0 &&
    m.days.length <= 7 &&
    m.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) &&
    validOptionalHttpsUrl(m.linkUrl) &&
    (m.linkLabel === undefined ||
      (typeof m.linkLabel === "string" && m.linkLabel.length <= 80)) &&
    typeof m.enabled === "boolean" &&
    Number.isFinite(m.updatedAt) &&
    m.updatedAt >= 0 &&
    (m.deleted === undefined || typeof m.deleted === "boolean")
  );
}

export function renderTelegramTemplate(
  template: string,
  vars: {
    date: string;
    goal?: string;
    nextBlock?: string;
    steps?: number | null;
    calories?: number | null;
  },
): string {
  return template
    .replaceAll("{{date}}", vars.date)
    .replaceAll("{{goal}}", vars.goal?.trim() || "Stay consistent today")
    .replaceAll(
      "{{next_block}}",
      vars.nextBlock?.trim() || "Open timetable for next block",
    )
    .replaceAll(
      "{{steps}}",
      vars.steps !== null && vars.steps !== undefined
        ? vars.steps.toLocaleString()
        : "—",
    )
    .replaceAll(
      "{{calories}}",
      vars.calories !== null && vars.calories !== undefined
        ? `${Math.round(vars.calories)} kcal`
        : "—",
    );
}
