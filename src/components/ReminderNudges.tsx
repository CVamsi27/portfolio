"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BellRing, X } from "lucide-react";
import { useAuth } from "@/lib/auth-store";
import { isOwnerEmail } from "@/lib/personal-access";
import { calendarZone } from "@/lib/day-plan";
import { useUserPrefs } from "@/lib/user-prefs";
import { useSyncedStorage } from "@/lib/use-synced-storage";
import { DEFAULT_REMINDERS, REMINDER_LABELS, type ReminderPreferences } from "@/lib/reminders";

function clockParts(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

/** In-app banner; background reminders use Web Push / Telegram. */
export default function ReminderNudges() {
  const { user } = useAuth();
  const isOwner = isOwnerEmail(user?.email);
  const { prefs } = useUserPrefs();
  const timeZone = calendarZone(prefs.timeZone);
  const { value } = useSyncedStorage<ReminderPreferences>("reminders", DEFAULT_REMINDERS);
  const reminders = value ?? DEFAULT_REMINDERS;
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [clock, setClock] = useState(() => clockParts(timeZone));

  useEffect(() => {
    const tick = () => setClock(clockParts(timeZone));
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [timeZone]);

  const slots = useMemo(() => [
    ...(["weighIn", "focus", "evening"] as const).map(key => ({ key, slot: reminders[key] })),
    ...(isOwner
      ? (["morning", "study", "roleResearch", "interview", "eveningReview", "windDown"] as const).map(key => {
          const slot = reminders.career?.[key] ?? DEFAULT_REMINDERS.career?.[key] ?? { enabled: false, time: "00:00" };
          return { key, slot };
        })
      : []),
  ], [reminders, isOwner]);
  const due = slots.find(({ key, slot }) => Boolean(slot?.enabled) && slot?.time === clock.time && dismissed !== `${clock.date}:${key}`);
  if (!due || !due.slot) return null;
  const href = ["weighIn", "focus", "evening"].includes(due.key) ? due.key === "weighIn" ? "/health" : due.key === "focus" ? "/motivation" : "/hub" : "/roadmap";
  return <div role="status" className="fixed inset-x-3 bottom-20 z-[80] mx-auto flex max-w-md items-center gap-3 border border-[#49e7ff]/35 bg-[#071014] p-3 text-sm text-white shadow-[6px_6px_0_rgba(200,255,61,.55)] sm:bottom-5"><BellRing className="h-4 w-4 shrink-0 text-[#c8ff3d]" /><span className="min-w-0 flex-1">{REMINDER_LABELS[due.key]}</span><Link href={href} className="text-xs font-bold uppercase tracking-wide text-[#c8ff3d]">Open</Link><button aria-label="Dismiss reminder" onClick={() => setDismissed(`${clock.date}:${due.key}`)}><X className="h-4 w-4" /></button></div>;
}
