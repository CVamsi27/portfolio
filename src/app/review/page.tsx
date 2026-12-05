"use client";
import { Suspense } from "react";
import RequireAuth from "@/components/auth/RequireAuth";
import PersonalShell from "@/components/trackers/PersonalShell";
import WeeklyReview from "@/components/review/WeeklyReview";
import { useHydrated } from "@/lib/use-hydrated";

export default function ReviewPage() {
  // Week-of labels derive from the device day, which the server cannot know —
  // first paint renders a status line (DailyWorkspace pattern).
  const hydrated = useHydrated();
  return (
    <RequireAuth>
      <PersonalShell
        icon="log"
        title="Weekly review"
        eyebrow="Progress"
        subtitle={null}
      >
        {hydrated ? (
          <Suspense fallback={<p>Loading review…</p>}>
            <WeeklyReview />
          </Suspense>
        ) : (
          <p role="status">Loading your review…</p>
        )}
      </PersonalShell>
    </RequireAuth>
  );
}
