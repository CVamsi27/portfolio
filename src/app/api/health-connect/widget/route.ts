import { deviceCredential, validHealthDate } from "@/lib/health-connect";
import {
  healthAdmin,
  healthBody,
  healthDeviceOwner,
  healthFailure,
  healthResponse,
  healthThrottle,
  HealthApiError,
} from "@/lib/health-connect-server";
import { shiftDay } from "@/lib/day-plan";
import { zonedDate, type RoutineHistory } from "@/lib/routine-reminders";
import { decodeTrackerHistory } from "@/lib/tracker-history";
import type { CustomQuote, GoalState, Todo } from "@/lib/trackers";
import type { ImportedReading } from "@/lib/imported-health-progress";
import {
  validTimetableBlock,
  type TimetableTemplateBlock,
} from "@/lib/custom-timetable";
import { buildWidgetSnapshot } from "@/lib/widget-feed";

export const runtime = "nodejs";

const TRACKER_KEYS = [
  "prefs",
  "goal",
  "todos",
  "plan:blocks",
  "plan:days",
  "timetable:template",
  "routine:schedules",
  "routine:history",
  "motivation:custom",
  "motivation:favs",
  "nutrition:targets",
  "nutrition:programs",
  "timetable_100_days",
  "career_command_center",
  "career_workflow:research",
  "career_workflow:opportunities",
  "career_workflow:activities",
] as const;

function resolveTimeZone(raw: string | null): string {
  const candidate = raw?.trim() || "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: candidate });
    return candidate;
  } catch {
    throw new HealthApiError("Choose a valid timezone.", 400);
  }
}

export async function GET(request: Request) {
  try {
    const credential = deviceCredential(request.headers.get("authorization"));
    if (!credential)
      throw new HealthApiError("Health device credential is required.", 401);
    const owner = await healthDeviceOwner(credential);
    await healthThrottle(request, "widget", credential.deviceId);

    const now = Date.now();
    const params = new URL(request.url).searchParams;
    const timeZone = resolveTimeZone(params.get("tz"));
    const rawDate = params.get("date");
    const date = rawDate ?? zonedDate(now, timeZone);
    if (!validHealthDate(date))
      throw new HealthApiError("Choose a valid calendar date.", 400);

    const admin = healthAdmin();
    const from = shiftDay(date, -7);
    const [trackerRes, healthRes] = await Promise.all([
      admin
        .from("tracker_data")
        .select("key,value")
        .eq("user_id", owner.userId)
        .in("key", [...TRACKER_KEYS]),
      admin
        .from("health_connect_records")
        .select("snapshot")
        .eq("user_id", owner.userId)
        .eq("deleted", false)
        .gte("date", from)
        .lte("date", date)
        .limit(1000),
    ]);

    if (trackerRes.error)
      throw new HealthApiError("Tracker data is unavailable.", 503);
    if (healthRes.error)
      throw new HealthApiError("Health records are unavailable.", 503);

    const trackerRows: Record<string, unknown> = {};
    for (const row of trackerRes.data ?? []) {
      if (
        row.key === "career_command_center" ||
        row.key === "timetable_100_days"
      ) {
        try {
          trackerRows[row.key] = await decodeTrackerHistory(row.key, row.value);
        } catch {
          trackerRows[row.key] = row.value;
        }
      } else {
        trackerRows[row.key] = row.value;
      }
    }

    const healthRecords = (healthRes.data ?? []).map(
      (row) => row.snapshot as ImportedReading,
    );

    const snapshot = buildWidgetSnapshot({
      date,
      timeZone,
      email: owner.email,
      now,
      trackerRows,
      healthRecords,
    });
    return healthResponse(snapshot);
  } catch (error) {
    return healthFailure(error);
  }
}

async function readTrackerRow(
  userId: string,
  key: string,
): Promise<unknown | null> {
  const { data, error } = await healthAdmin()
    .from("tracker_data")
    .select("value")
    .eq("user_id", userId)
    .eq("key", key)
    .maybeSingle();
  if (error) throw new HealthApiError("Tracker data is unavailable.", 503);
  return data?.value ?? null;
}

async function upsertTrackerRow(userId: string, key: string, value: unknown) {
  const { error } = await healthAdmin()
    .from("tracker_data")
    .upsert(
      {
        user_id: userId,
        key,
        value: value as object,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,key" },
    );
  if (error) throw new HealthApiError("Unable to save tracker update.", 503);
}

export async function POST(request: Request) {
  try {
    const credential = deviceCredential(request.headers.get("authorization"));
    if (!credential)
      throw new HealthApiError("Health device credential is required.", 401);
    const owner = await healthDeviceOwner(credential);
    await healthThrottle(request, "widget", credential.deviceId);

    const body = await healthBody(request, 16384);
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new HealthApiError("Invalid widget action.", 400);
    const payload = body as Record<string, unknown>;
    const action = payload.action;

    if (action === "increment_goal_metric") {
      const date = payload.date;
      const delta = payload.delta;
      if (
        !validHealthDate(date) ||
        typeof delta !== "number" ||
        !Number.isInteger(delta) ||
        delta < -10 ||
        delta > 50
      ) {
        throw new HealthApiError("Invalid goal metric update.", 400);
      }
      const raw = await readTrackerRow(owner.userId, "goal");
      const currentGoal: GoalState =
        raw && typeof raw === "object" && !Array.isArray(raw)
          ? {
              metricByDay: {},
              milestonesByCategory: {},
              ...(raw as Partial<GoalState>),
            }
          : { metricByDay: {}, milestonesByCategory: {} };
      const prev =
        typeof currentGoal.metricByDay?.[date] === "number"
          ? currentGoal.metricByDay[date]
          : 0;
      const nextValue = Math.max(0, prev + delta);
      const updatedGoal: GoalState = {
        ...currentGoal,
        metricByDay: {
          ...(currentGoal.metricByDay ?? {}),
          [date]: nextValue,
        },
      };
      await upsertTrackerRow(owner.userId, "goal", updatedGoal);
      return healthResponse({ ok: true, date, dailyMetricToday: nextValue });
    }

    if (action === "toggle_todo") {
      const todoId = payload.todoId;
      const done = payload.done;
      if (
        typeof todoId !== "string" ||
        todoId.trim().length < 1 ||
        todoId.length > 120 ||
        typeof done !== "boolean"
      ) {
        throw new HealthApiError("Invalid task update.", 400);
      }
      const raw = await readTrackerRow(owner.userId, "todos");
      if (!Array.isArray(raw))
        throw new HealthApiError("Task not found.", 404);
      let found = false;
      const now = Date.now();
      const updated = (raw as Todo[]).map((item) => {
        if (item && typeof item === "object" && item.id === todoId) {
          found = true;
          return {
            ...item,
            done,
            completedAt: done ? now : undefined,
          };
        }
        return item;
      });
      if (!found) throw new HealthApiError("Task not found.", 404);
      await upsertTrackerRow(owner.userId, "todos", updated);
      return healthResponse({ ok: true, todoId, done });
    }

    if (action === "complete_routine") {
      const occurrenceId = payload.occurrenceId;
      const reminderId = payload.reminderId;
      const label = payload.label;
      const date = payload.date;
      const scheduledAt = payload.scheduledAt;
      const type = payload.type;
      const meal = payload.meal;
      const status = payload.status;
      if (
        typeof occurrenceId !== "string" ||
        occurrenceId.trim().length < 1 ||
        occurrenceId.length > 160 ||
        typeof reminderId !== "string" ||
        reminderId.trim().length < 1 ||
        reminderId.length > 100 ||
        typeof label !== "string" ||
        label.trim().length < 1 ||
        label.length > 200 ||
        !validHealthDate(date) ||
        typeof scheduledAt !== "number" ||
        !Number.isFinite(scheduledAt) ||
        (type !== "meal" && type !== "supplement") ||
        (meal !== undefined &&
          (typeof meal !== "string" || meal.length > 100)) ||
        (status !== "done" &&
          status !== "taken" &&
          status !== "skipped" &&
          status !== "snoozed")
      ) {
        throw new HealthApiError("Invalid routine update.", 400);
      }
      const raw = await readTrackerRow(owner.userId, "routine:history");
      const currentMap =
        raw && typeof raw === "object" && !Array.isArray(raw)
          ? { ...(raw as Record<string, RoutineHistory>) }
          : {};
      const now = Date.now();
      const prev = currentMap[occurrenceId];
      currentMap[occurrenceId] = {
        id: occurrenceId,
        reminderId,
        label: label.trim(),
        date,
        scheduledAt,
        type,
        ...(meal ? { meal } : {}),
        status,
        snoozeUntil:
          status === "snoozed"
            ? Math.max(now, scheduledAt) + 30 * 60_000
            : undefined,
        completedAt: status === "snoozed" ? undefined : now,
        updatedAt: Math.max(now, (prev?.updatedAt ?? 0) + 1),
      };
      await upsertTrackerRow(owner.userId, "routine:history", currentMap);
      return healthResponse({ ok: true, occurrenceId, status });
    }

    if (action === "add_motivation") {
      const rawText = payload.text;
      if (
        typeof rawText !== "string" ||
        rawText.trim().length < 1 ||
        rawText.trim().length > 600
      ) {
        throw new HealthApiError("Enter a reminder up to 600 characters.", 400);
      }
      const raw = await readTrackerRow(owner.userId, "motivation:custom");
      const currentList = Array.isArray(raw) ? [...(raw as CustomQuote[])] : [];
      const now = Date.now();
      currentList.push({
        id: `q_${now.toString(36)}`,
        text: rawText.trim(),
        tag: "Mine",
        createdAt: now,
      });
      await upsertTrackerRow(owner.userId, "motivation:custom", currentList);
      return healthResponse({ ok: true, count: currentList.length });
    }

    if (action === "save_timetable_block") {
      const candidate = payload.block;
      if (!validTimetableBlock(candidate)) {
        throw new HealthApiError("Invalid timetable block.", 400);
      }
      const raw = await readTrackerRow(owner.userId, "timetable:template");
      const currentMap: Record<string, TimetableTemplateBlock> =
        raw && typeof raw === "object" && !Array.isArray(raw)
          ? { ...(raw as Record<string, TimetableTemplateBlock>) }
          : {};
      const now = Date.now();
      const updated: TimetableTemplateBlock = {
        ...candidate,
        title: candidate.title.trim(),
        subtitle: candidate.subtitle?.trim() || undefined,
        deleted: false,
        updatedAt: Math.max(now, (currentMap[candidate.id]?.updatedAt ?? 0) + 1),
      };
      currentMap[updated.id] = updated;
      await upsertTrackerRow(owner.userId, "timetable:template", currentMap);
      return healthResponse({ ok: true, block: updated });
    }

    if (action === "delete_timetable_block") {
      const blockId = payload.blockId;
      if (
        typeof blockId !== "string" ||
        !blockId.trim() ||
        blockId.length > 120
      ) {
        throw new HealthApiError("Invalid timetable block id.", 400);
      }
      const raw = await readTrackerRow(owner.userId, "timetable:template");
      const currentMap: Record<string, TimetableTemplateBlock> =
        raw && typeof raw === "object" && !Array.isArray(raw)
          ? { ...(raw as Record<string, TimetableTemplateBlock>) }
          : {};
      const prev = currentMap[blockId];
      if (!prev) throw new HealthApiError("Timetable block not found.", 404);
      currentMap[blockId] = {
        ...prev,
        deleted: true,
        updatedAt: Math.max(Date.now(), (prev.updatedAt ?? 0) + 1),
      };
      await upsertTrackerRow(owner.userId, "timetable:template", currentMap);
      return healthResponse({ ok: true, blockId });
    }

    throw new HealthApiError("Unsupported widget action.", 400);
  } catch (error) {
    return healthFailure(error);
  }
}
