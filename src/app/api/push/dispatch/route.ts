import { dueRoutineGroups, deliveryGroupKey } from "@/lib/routine-delivery";
import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import {
  pushAdmin,
  pushConfigured,
  sendWebPushNotification,
  validPushEndpoint,
  type StoredPushSubscription,
  type WebPushPayload,
} from "@/lib/push-server";
import {
  validSchedule,
  zonedDate,
  type RoutineHistory,
  type RoutineSchedule,
} from "@/lib/routine-reminders";
import { validTimetableBlock } from "@/lib/custom-timetable";
import {
  dueCustomTelegramMessages,
  dueTimetableTelegramAlerts,
  validCustomTelegramMessage,
  validTimeZone,
} from "@/lib/user-telegram";
import {
  careerTelegramMayBeDue,
  dueCareerNotifications,
  validCareerTelegramPreferences,
} from "@/lib/career-telegram";
import { HIRING_ENGINE_SCHEDULE_REVISION } from "@/lib/personal-timetable";
import type { JobPlan } from "@/lib/job-plan";

export const runtime = "nodejs";
export const maxDuration = 60;

interface DispatchItem {
  id: string;
  payload: WebPushPayload;
}

async function claimAndSendPush(
  admin: ReturnType<typeof pushAdmin>,
  userId: string,
  subscription: StoredPushSubscription,
  item: DispatchItem,
): Promise<"sent" | "failed" | "skipped"> {
  const claim = await admin.rpc("claim_routine_push", {
    p_user: userId,
    p_delivery: item.id,
  });
  if (claim.error) return "failed";
  if (!claim.data) return "skipped";

  try {
    await sendWebPushNotification(subscription, item.payload);
    await admin
      .from("push_deliveries")
      .update({
        status: "sent",
        delivered_at: new Date().toISOString(),
        title: item.payload.title,
        body: item.payload.body,
        url: item.payload.url,
      })
      .eq("user_id", userId)
      .eq("delivery_id", item.id);
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await admin
        .from("push_subscriptions")
        .delete()
        .eq("user_id", userId)
        .eq("endpoint", subscription.endpoint);
    }
    return "failed";
  }
}

export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET;
  const supplied =
    request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (
    !expected ||
    Buffer.byteLength(expected) !== Buffer.byteLength(supplied) ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))
  ) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!pushConfigured()) {
    return NextResponse.json(
      { error: "Push is not configured." },
      { status: 503 },
    );
  }

  const admin = pushAdmin();
  const now = Date.now();
  let sent = 0;
  let failed = 0;

  try {
    let offset = 0;
    while (Date.now() - now < 45_000) {
      const { data: subscriptions, error } = await admin
        .from("push_subscriptions")
        .select("*")
        .range(offset, offset + 99);
      if (error) throw error;
      if (!subscriptions?.length) break;

      for (const subscription of subscriptions) {
        if (Date.now() - now > 45_000) break;
        if (!validPushEndpoint(subscription.endpoint)) continue;

        const { data: rows, error: readError } = await admin
          .from("tracker_data")
          .select("key,value")
          .eq("user_id", subscription.user_id)
          .in("key", [
            "routine:schedules",
            "routine:history",
            "timetable:template",
            "telegram:messages",
            "career:telegram-preferences",
            "prefs",
            "goal",
          ]);
        if (readError) {
          failed++;
          continue;
        }

        const valueOf = (key: string) =>
          rows?.find((row) => row.key === key)?.value;

        const schedules = Object.values(
          valueOf("routine:schedules") ?? {},
        ).filter(validSchedule) as RoutineSchedule[];
        const history = (valueOf("routine:history") ?? {}) as Record<
          string,
          RoutineHistory
        >;
        const timetableBlocks = Object.values(
          valueOf("timetable:template") ?? {},
        ).filter(validTimetableBlock);
        const customMessages = Object.values(
          valueOf("telegram:messages") ?? {},
        ).filter(validCustomTelegramMessage);
        const rawPrefs = valueOf("prefs") as
          | { timeZone?: unknown }
          | undefined;
        const timeZone = validTimeZone(rawPrefs?.timeZone)
          ? rawPrefs.timeZone.trim()
          : "UTC";
        const rawGoal = valueOf("goal") as { title?: unknown } | undefined;
        const goalTitle =
          typeof rawGoal?.title === "string" ? rawGoal.title : undefined;

        const itemsToSend: DispatchItem[] = [];

        for (const [at, items] of dueRoutineGroups(schedules, history, now)) {
          const id = createHash("sha256")
            .update(deliveryGroupKey(subscription.endpoint, at))
            .digest("hex");
          itemsToSend.push({
            id,
            payload: {
              title: subscription.detailed
                ? items.map((item) => item.label).join(" + ")
                : "NOVA routine reminder",
              body: subscription.detailed
                ? "Your scheduled routine is due. Open NOVA to view it."
                : "A reminder is due. Open NOVA to view it.",
              url: "/routine",
              tag: id,
            },
          });
        }

        for (const alert of dueTimetableTelegramAlerts({
          blocks: timetableBlocks,
          timeZone,
          now,
          recipientScope: subscription.endpoint,
        })) {
          itemsToSend.push({
            id: alert.id,
            payload: {
              title: subscription.detailed
                ? alert.title
                : "NOVA timetable block",
              body: subscription.detailed
                ? alert.text
                : "A scheduled timetable block is starting. Open NOVA to view it.",
              url: subscription.detailed && alert.url ? alert.url : "/plan",
              tag: alert.id,
            },
          });
        }

        for (const msg of dueCustomTelegramMessages({
          rules: customMessages,
          timeZone,
          now,
          recipientScope: subscription.endpoint,
          vars: { goal: goalTitle },
        })) {
          itemsToSend.push({
            id: msg.id,
            payload: {
              title: subscription.detailed ? msg.title : "NOVA reminder",
              body: subscription.detailed
                ? msg.text
                : "A scheduled reminder is due. Open NOVA to view it.",
              url: subscription.detailed && msg.url ? msg.url : "/hub",
              tag: msg.id,
            },
          });
        }

        // Career sprint digests — the native (Web Push) mirror of the legacy
        // Telegram career channel; fires only for opted-in accounts.
        const careerPrefs = valueOf("career:telegram-preferences");
        if (
          validCareerTelegramPreferences(careerPrefs) &&
          careerTelegramMayBeDue(careerPrefs, now)
        ) {
          const sprintBypass =
            careerPrefs.planMode === "hiring-sprint" &&
            zonedDate(now, careerPrefs.timezone) >=
              HIRING_ENGINE_SCHEDULE_REVISION.effectiveOn;
          let careerPlan: JobPlan | undefined;
          let executionValue: unknown = {};
          if (!sprintBypass) {
            const [career, execution] = await Promise.all([
              admin
                .from("tracker_data")
                .select("plan:value->germanyRoadmap->execution->jobPlan")
                .eq("user_id", subscription.user_id)
                .eq("key", "career_command_center")
                .maybeSingle(),
              admin
                .from("tracker_data")
                .select("value")
                .eq("user_id", subscription.user_id)
                .eq("key", "career_execution_state")
                .maybeSingle(),
            ]);
            if (!career.error && !execution.error) {
              careerPlan = career.data?.plan as JobPlan | undefined;
              executionValue = execution.data?.value;
            }
          }
          const careerTitle: Record<string, string> = {
            "career-digest": "Career digest",
            "career-study": "Learning block due",
            "career-project": "Project block due",
          };
          for (const notification of dueCareerNotifications(
            careerPlan,
            executionValue,
            careerPrefs,
            now,
          )) {
            itemsToSend.push({
              id: createHash("sha256")
                .update(`push-career:${subscription.endpoint}:${notification.id}`)
                .digest("hex"),
              payload: {
                title: careerTitle[notification.kind] ?? "NOVA career sprint",
                body: notification.text,
                url: "/roadmap",
                tag: notification.id,
              },
            });
          }
        }

        for (const dispatchItem of itemsToSend) {
          if (Date.now() - now > 45_000) break;
          const outcome = await claimAndSendPush(
            admin,
            subscription.user_id,
            subscription,
            dispatchItem,
          );
          if (outcome === "sent") sent++;
          else if (outcome === "failed") failed++;
        }
      }

      if (subscriptions.length < 100) break;
      offset += 100;
    }

    return NextResponse.json(
      { sent, failed },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Reminder dispatch unavailable." },
      { status: 503 },
    );
  }
}
