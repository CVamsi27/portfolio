import ReturningWorkspace from "@/components/daily/ReturningWorkspace";
import Link from "next/link";
import EditorialFrame from "@/components/editorial/EditorialFrame";

export default async function TrackerLandingPage({
  searchParams,
}: {
  searchParams?: Promise<{ study?: string }>;
}) {
  const params = await searchParams;
  return (
    <EditorialFrame surface="archive">
      {params?.study !== "access-denied" && <ReturningWorkspace />}
      <div
        data-testid="tracker-public-landing"
        className="nova-welcome mx-auto w-full max-w-5xl"
      >
        <header>
          <p className="text-sm font-semibold text-primary">
            NOVA · Personal Execution &amp; Health OS
          </p>
          <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight sm:text-6xl">
            Execute your day. Own your momentum.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Your custom daily timetable with direct links, personal goals and
            motivation, Health Connect / Apple Health metrics, and Telegram +
            native push reminders — in one focused workspace.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link className="inline-action nova-welcome-primary" href="/hub">
              Open workspace →
            </Link>
            <Link className="inline-action" href="/login">
              Sign in
            </Link>
          </div>
        </header>
        <div className="nova-welcome-grid">
          {[
            [
              "Custom Timetable & Links",
              "Design your own weekday or weekend schedule, attach quick links to every block, run focus sprints, and sync directly to phone widgets.",
            ],
            [
              "Goals, Motivation & Reminders",
              "Set your personal goal targets and milestones, keep your why in view, and customize Telegram alerts or native push notifications.",
            ],
            [
              "Health Connect & Apple Health",
              "Review steps, calories consumed vs budget, sleep stages, workouts, and weight synced automatically from your phone — zero manual food or workout forms.",
            ],
          ].map(([title, body]) => (
            <section key={title}>
              <h2 className="font-semibold text-lg">{title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {body}
              </p>
            </section>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Every signed-in Google account gets its own isolated workspace and
          customizable schedule.
        </p>
      </div>
    </EditorialFrame>
  );
}
