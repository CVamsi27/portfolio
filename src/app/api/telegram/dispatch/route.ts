import { NextResponse } from "next/server.js";
import { createHash, timingSafeEqual } from "node:crypto";
import {
  dueRoutineGroups,
  deliveryGroupKey,
} from "../../../../lib/routine-delivery.ts";
import { pushAdmin } from "../../../../lib/push-server.ts";
import {
  validSchedule,
  zonedDate,
  type RoutineHistory,
  type RoutineSchedule,
} from "../../../../lib/routine-reminders.ts";
import {
  getPrivateTelegramChat,
  getPrivateTelegramChatFor,
  resolveTelegramOwner,
  routineMessage,
  sendTelegramMessageOutcomeFor,
  sharedBotToken,
  telegramConfigured,
} from "../../../../lib/telegram-server.ts";
import {
  dueCareerNotifications,
  careerTelegramMayBeDue,
  validCareerTelegramPreferences,
} from "../../../../lib/career-telegram.ts";
import { HIRING_ENGINE_SCHEDULE_REVISION } from "../../../../lib/personal-timetable.ts";
import {
  dispatchTelegramNotification,
  type TelegramDeliveryNotification,
} from "../../../../lib/telegram-delivery.ts";
import type { JobPlan } from "../../../../lib/job-plan.ts";
import {
  validTimetableBlock,
  type TimetableTemplateBlock,
} from "../../../../lib/custom-timetable.ts";
import {
  dueCustomTelegramMessages,
  dueTimetableTelegramAlerts,
  validCustomTelegramMessage,
  validTimeZone,
  type CustomTelegramMessage,
} from "../../../../lib/user-telegram.ts";
import { importedHealthProgress } from "../../../../lib/imported-health-progress.ts";
import type { ImportedReading } from "../../../../lib/imported-health-progress.ts";
import { shiftDay } from "../../../../lib/day-plan.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request: Request) {
  const expected = process.env.CRON_SECRET;
  const supplied =
    request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  return Boolean(
    expected &&
      Buffer.byteLength(expected) === Buffer.byteLength(supplied) &&
      timingSafeEqual(Buffer.from(expected), Buffer.from(supplied)),
  );
}

function storageConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY),
  );
}

export async function GET(request: Request) {
  if (!authorized(request))
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const envConfigured = telegramConfigured();
  if (!envConfigured && !storageConfigured())
    return NextResponse.json(
      { error: "Telegram is not configured." },
      { status: 503 },
    );

  const now = Date.now();
  const counts = {
    due: 0,
    sent: 0,
    failed: 0,
    unknown: 0,
    skipped: 0,
  };

  try {
    const admin = pushAdmin();
    let ownerSentKey: string | null = null;

    // 1. Legacy/owner env-var dispatch (career sprint + owner routines)
    if (envConfigured) {
      const owner = await resolveTelegramOwner(admin);
      const sweep = await admin.rpc("expire_telegram_deliveries", {
        p_user: owner,
      });
      if (sweep.error) throw sweep.error;
      const { data: rows, error } = await admin
        .from("tracker_data")
        .select("key,value")
        .eq("user_id", owner)
        .in("key", [
          "routine:schedules",
          "routine:history",
          "career:telegram-preferences",
        ]);
      if (error) throw error;

      const schedules = Object.values(
        rows?.find((row) => row.key === "routine:schedules")?.value ?? {},
      ).filter(validSchedule) as RoutineSchedule[];
      const history = (rows?.find((row) => row.key === "routine:history")
        ?.value ?? {}) as Record<string, RoutineHistory>;
      const groups = dueRoutineGroups(schedules, history, now);
      const chatId = process.env.TELEGRAM_CHAT_ID!.trim();
      const notifications: TelegramDeliveryNotification[] = [...groups].map(
        ([at, items]) => ({
          id: createHash("sha256")
            .update(deliveryGroupKey(`telegram:${chatId}`, at))
            .digest("hex"),
          kind: "routine",
          scheduledAt: at,
          expiresAt: at + 15 * 60_000,
          text: routineMessage(items),
        }),
      );
      const prefs = rows?.find(
        (row) => row.key === "career:telegram-preferences",
      )?.value;
      if (
        validCareerTelegramPreferences(prefs) &&
        careerTelegramMayBeDue(prefs, now)
      ) {
        const sprintBypass =
          prefs.planMode === "hiring-sprint" &&
          zonedDate(now, prefs.timezone) >=
            HIRING_ENGINE_SCHEDULE_REVISION.effectiveOn;
        let careerPlan: JobPlan | undefined;
        let executionValue: unknown = {};
        if (!sprintBypass) {
          const [career, execution] = await Promise.all([
            admin
              .from("tracker_data")
              .select("plan:value->germanyRoadmap->execution->jobPlan")
              .eq("user_id", owner)
              .eq("key", "career_command_center")
              .maybeSingle(),
            admin
              .from("tracker_data")
              .select("value")
              .eq("user_id", owner)
              .eq("key", "career_execution_state")
              .maybeSingle(),
          ]);
          if (career.error) throw career.error;
          if (execution.error) throw execution.error;
          careerPlan = career.data?.plan as JobPlan | undefined;
          executionValue = execution.data?.value;
        }
        for (const notification of dueCareerNotifications(
          careerPlan,
          executionValue,
          prefs,
          now,
        )) {
          notifications.push({
            ...notification,
            id: notification.id,
            expiresAt: notification.scheduledAt + prefs.catchUpMinutes * 60_000,
          });
        }
      }
      counts.due += notifications.length;
      if (notifications.length) {
        const destination = await getPrivateTelegramChat();
        for (const notification of notifications) {
          const result = await dispatchTelegramNotification({
            admin,
            owner,
            notification:
              notification.kind === "routine"
                ? notification
                : {
                    ...notification,
                    id: createHash("sha256")
                      .update(`${destination.fingerprint}:${notification.id}`)
                      .digest("hex"),
                  },
            recipientFingerprint: destination.fingerprint,
            now,
          });
          counts[result]++;
        }
        ownerSentKey = `${owner}:${destination.fingerprint}`;
      }
    }

    // 2. Multi-user customizable Telegram notifications (graceful if migration 0020 is pending or mocked)
    const fallbackBot = sharedBotToken();
    const { data: userSettings, error: userSettingsErr } = await admin
      .from("user_telegram_settings")
      .select(
        "user_id, enabled, chat_id, bot_token, timezone, include_routine, include_timetable",
      )
      .eq("enabled", true);

    if (!userSettingsErr && Array.isArray(userSettings)) {
      for (const setting of userSettings as Array<{
        user_id: string;
        chat_id: string | null;
        bot_token: string | null;
        timezone: string;
        include_routine: boolean;
        include_timetable: boolean;
      }>) {
        if (Date.now() - now > 45_000) break;
        const botToken = setting.bot_token?.trim() || fallbackBot;
        const chatId = setting.chat_id?.trim() || "";
        const timeZone = validTimeZone(setting.timezone)
          ? setting.timezone
          : "UTC";
        if (!botToken || !chatId) continue;

        let destination: { fingerprint: string };
        try {
          destination = await getPrivateTelegramChatFor({ botToken, chatId });
        } catch {
          counts.failed++;
          continue;
        }

        const sweep = await admin.rpc("expire_telegram_deliveries", {
          p_user: setting.user_id,
        });
        if (sweep.error) continue;

        const { data: userRows, error: userReadErr } = await admin
          .from("tracker_data")
          .select("key,value")
          .eq("user_id", setting.user_id)
          .in("key", [
            "routine:schedules",
            "routine:history",
            "timetable:template",
            "telegram:messages",
            "prefs",
          ]);
        if (userReadErr) continue;

        const byKey = new Map(
          (userRows ?? []).map((r) => [r.key, r.value as unknown]),
        );
        const userNotifications: TelegramDeliveryNotification[] = [];

        if (
          setting.include_routine &&
          ownerSentKey !== `${setting.user_id}:${destination.fingerprint}`
        ) {
          const schedules = Object.values(
            (byKey.get("routine:schedules") as Record<string, unknown>) ?? {},
          ).filter(validSchedule) as RoutineSchedule[];
          const history = (byKey.get("routine:history") ?? {}) as Record<
            string,
            RoutineHistory
          >;
          for (const [at, items] of dueRoutineGroups(schedules, history, now)) {
            userNotifications.push({
              id: createHash("sha256")
                .update(deliveryGroupKey(`telegram:${chatId}`, at))
                .digest("hex"),
              kind: "routine",
              scheduledAt: at,
              expiresAt: at + 15 * 60_000,
              text: routineMessage(items, timeZone),
            });
          }
        }

        const templates = Object.values(
          (byKey.get("timetable:template") as Record<string, unknown>) ?? {},
        ).filter(validTimetableBlock) as TimetableTemplateBlock[];

        if (setting.include_timetable && templates.length > 0) {
          for (const alert of dueTimetableTelegramAlerts({
            blocks: templates,
            timeZone,
            now,
            recipientScope: `${setting.user_id}:${destination.fingerprint}`,
          })) {
            userNotifications.push({
              id: alert.id,
              kind: "timetable",
              scheduledAt: alert.scheduledAt,
              expiresAt: alert.scheduledAt + 10 * 60_000,
              text: alert.text,
            });
          }
        }

        const customRules = Object.values(
          (byKey.get("telegram:messages") as Record<string, unknown>) ?? {},
        ).filter(validCustomTelegramMessage) as CustomTelegramMessage[];

        if (customRules.length > 0) {
          const today = zonedDate(now, timeZone);
          const { data: healthRows } = await admin
            .from("health_connect_records")
            .select("snapshot")
            .eq("user_id", setting.user_id)
            .eq("deleted", false)
            .gte("date", shiftDay(today, -1))
            .lte("date", today)
            .limit(250);
          const healthProgress = importedHealthProgress(
            (healthRows ?? []).map((r) => r.snapshot as ImportedReading),
            today,
            today,
          );
          const prefsObj = (byKey.get("prefs") ?? {}) as {
            goalTitle?: string;
            goalCategory?: string;
          };
          for (const msg of dueCustomTelegramMessages({
            rules: customRules,
            timeZone,
            now,
            recipientScope: `${setting.user_id}:${destination.fingerprint}`,
            vars: {
              goal: prefsObj.goalTitle || prefsObj.goalCategory || undefined,
              steps: healthProgress.steps.find((p) => p.date === today)?.value,
              calories: healthProgress.calories_consumed.find(
                (p) => p.date === today,
              )?.value,
            },
          })) {
            userNotifications.push({
              id: msg.id,
              kind: "custom",
              scheduledAt: msg.scheduledAt,
              expiresAt: msg.scheduledAt + 15 * 60_000,
              text: msg.text,
            });
          }
        }

        counts.due += userNotifications.length;
        for (const notification of userNotifications) {
          const result = await dispatchTelegramNotification({
            admin,
            owner: setting.user_id,
            notification,
            recipientFingerprint: destination.fingerprint,
            now,
            send: (txt) =>
              sendTelegramMessageOutcomeFor(txt, { botToken, chatId }),
          });
          counts[result]++;
        }
      }
    }

    return NextResponse.json(counts, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Telegram reminder dispatch unavailable." },
      { status: 503 },
    );
  }
}
