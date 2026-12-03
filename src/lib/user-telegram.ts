import { createHash } from "node:crypto";
import { scheduledInstant, zonedDate } from "./routine-reminders.ts";
import type { TimetableTemplateBlock } from "./custom-timetable.ts";
import {
  renderTelegramTemplate,
  validCustomTelegramMessage,
  validTimeZone,
  type CustomTelegramMessage,
  type UserTelegramNotification,
} from "./user-telegram-schema.ts";

export * from "./user-telegram-schema.ts";

function resolveAbsoluteUrl(linkUrl: string | undefined): string | undefined {
  if (!linkUrl || !linkUrl.trim()) return undefined;
  const clean = linkUrl.trim();
  if (clean.startsWith("https://")) return clean;
  if (clean.startsWith("/") && !clean.startsWith("//"))
    return `https://personal.buildora.work${clean}`;
  return undefined;
}

export function dueCustomTelegramMessages(input: {
  rules: CustomTelegramMessage[];
  timeZone: string;
  now: number;
  recipientScope: string;
  catchUpMinutes?: number;
  vars: {
    goal?: string;
    nextBlock?: string;
    steps?: number | null;
    calories?: number | null;
  };
}): UserTelegramNotification[] {
  const catchUp = input.catchUpMinutes ?? 15;
  if (!validTimeZone(input.timeZone) || !Number.isFinite(input.now)) return [];
  const today = zonedDate(input.now, input.timeZone);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const out: UserTelegramNotification[] = [];
  for (const rule of input.rules) {
    if (!validCustomTelegramMessage(rule)) continue;
    if (rule.deleted || !rule.enabled) continue;
    if (!rule.days.includes(weekday)) continue;
    const at = scheduledInstant(today, rule.time, input.timeZone);
    if (at > input.now || input.now - at > catchUp * 60_000) continue;
    const rendered = renderTelegramTemplate(rule.message, {
      date: today,
      ...input.vars,
    }).trim();
    if (!rendered) continue;
    const url = resolveAbsoluteUrl(rule.linkUrl);
    const linkLine = url
      ? `\n${rule.linkLabel?.trim() || "Open"}: ${url}`
      : "";
    out.push({
      id: createHash("sha256")
        .update(`custom:${input.recipientScope}:${rule.id}:${at}`)
        .digest("hex"),
      kind: "custom",
      scheduledAt: at,
      title: rule.title,
      url: rule.linkUrl?.trim() || "/hub",
      text: `${rule.title} · ${rule.time}\n${rendered}${linkLine}`,
    });
  }
  return out;
}

export function dueTimetableTelegramAlerts(input: {
  blocks: TimetableTemplateBlock[];
  timeZone: string;
  now: number;
  recipientScope: string;
  catchUpMinutes?: number;
}): UserTelegramNotification[] {
  const catchUp = input.catchUpMinutes ?? 10;
  if (!validTimeZone(input.timeZone) || !Number.isFinite(input.now)) return [];
  const today = zonedDate(input.now, input.timeZone);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const out: UserTelegramNotification[] = [];
  for (const block of input.blocks) {
    if (block.deleted || !block.enabled || !block.days.includes(weekday))
      continue;
    const at = scheduledInstant(today, block.startLocal, input.timeZone);
    if (at > input.now || input.now - at > catchUp * 60_000) continue;
    const firstLink = block.links?.[0];
    const url = resolveAbsoluteUrl(firstLink?.url ?? "/hub");
    out.push({
      id: createHash("sha256")
        .update(`timetable:${input.recipientScope}:${block.id}:${at}`)
        .digest("hex"),
      kind: "timetable",
      scheduledAt: at,
      title: block.title,
      url: firstLink?.url ?? "/hub",
      text: `NOVA timetable · ${block.startLocal}\n${block.title}${block.subtitle ? `\n${block.subtitle}` : ""}${url ? `\n${firstLink?.label || "Open"}: ${url}` : ""}`,
    });
  }
  return out;
}
