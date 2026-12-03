"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Segmented from "@/components/trackers/Segmented";
import {
  useUserPrefs,
  GOAL_CATEGORIES,
  displayGoalTitle,
  DEFAULT_GOAL_METRICS,
  RELOCATION_COUNTRIES,
  type GoalCategory,
} from "@/lib/user-prefs";
import { ChevronRight, ChevronLeft } from "lucide-react";
import { TRACKER_BRAND } from "@/lib/brand";
import { TrackerIcon } from "@/components/trackers/icons";
import NovaMark from "@/components/brand/NovaMark";

const STEPS = ["Welcome", "Goal", "Health Targets", "Ready"] as const;

export default function Questionnaire({ onComplete }: { onComplete: () => void }) {
  const { prefs, setPrefs } = useUserPrefs();
  const [step, setStep] = useState(0);
  const [local, setLocal] = useState({
    name: prefs.name,
    goalCategory: prefs.goalCategory as GoalCategory,
    goalTitle: prefs.goalTitle,
    goalCountry: prefs.goalCountry,
    dailyMetricLabel: prefs.dailyMetricLabel,
    dailyMetricTarget: prefs.dailyMetricTarget,
    weightUnit: prefs.weightUnit,
    stepGoal: prefs.stepGoal ?? 8000,
    calorieBudget: prefs.calorieBudget ?? 2000,
  });

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));
  const prev = () => setStep((s) => Math.max(s - 1, 0));

  const finish = () => {
    setPrefs({ ...prefs, ...local, questionnaireDone: true });
    onComplete();
  };

  const progress = ((step + 1) / STEPS.length) * 100;

  return (
    <div data-surface="archive" className="fixed inset-0 z-[100] flex items-center justify-center bg-[#071014]/95 px-4 backdrop-blur-sm">
      <Card className="mx-4 max-h-[calc(100svh-2rem)] w-full max-w-lg overflow-y-auto border-[#49E7FF]/30 bg-[#071014] text-white shadow-[10px_10px_0_rgba(255,85,77,0.35)]">
        {/* progress bar */}
        <div className="h-1 w-full bg-muted">
          <div
            className="h-full bg-[var(--color-dossier-lime)] transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
        <CardContent className="p-6 sm:p-8">
          {/* step 0: Welcome */}
          {step === 0 && (
            <div className="space-y-4 text-center">
              <p className="dossier-kicker">{TRACKER_BRAND.name}{" // Onboarding chapter"}</p>
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--color-dossier-lime)] text-[#071014] shadow-lg shadow-[rgba(200,255,61,0.2)]">
                <NovaMark variant="mark" simple label={TRACKER_BRAND.name} className="[&>svg]:h-12 [&>svg]:w-12" />
              </span>
              <h1 className="font-display text-2xl font-bold">Welcome to {TRACKER_BRAND.name}</h1>
              <p className="text-sm text-muted-foreground">
                Let&apos;s personalize your experience. This takes 30 seconds.
              </p>
              <div>
                <label className="text-sm font-medium">What should we call you?</label>
                <Input
                  className="mt-2 text-center"
                  placeholder="Your name"
                  value={local.name}
                  onChange={(e) => setLocal({ ...local, name: e.target.value })}
                  autoFocus
                />
              </div>
            </div>
          )}

          {/* step 1: Goal */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="text-center">
                <h2 className="font-display text-xl font-bold">What do you want to move forward?</h2>
                <p className="mt-1 text-sm text-muted-foreground">Choose a direction, then keep the next move small.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {GOAL_CATEGORIES.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => setLocal({ ...local, goalCategory: g.id })}
                    className={`rounded-xl border p-3 text-left text-sm transition-all ${
                      local.goalCategory === g.id
                        ? "border-primary bg-primary/10 font-semibold shadow-sm"
                        : "border-border/60 hover:bg-accent"
                    }`}
                  >
                    <TrackerIcon name={g.iconName} className="h-5 w-5 text-primary" />
                    <p className="mt-1 font-medium">{g.label}</p>
                    <p className="text-xs text-muted-foreground">{g.desc}</p>
                  </button>
                ))}
              </div>
              {local.goalCategory === "relocation" ? (
                <div>
                  <label htmlFor="destination-country" className="text-sm font-medium">Destination country</label>
                  <select
                    id="destination-country"
                    className="mt-1 flex h-10 w-full rounded-xl border border-border/60 bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    value={local.goalCountry ?? ""}
                    onChange={(e) => setLocal({ ...local, goalCountry: e.target.value || undefined })}
                  >
                    <option value="">Choose a destination</option>
                    {RELOCATION_COUNTRIES.map((country) => <option key={country} value={country}>{country}</option>)}
                  </select>
                </div>
              ) : null}
              <div>
                <label className="text-sm font-medium">Goal title (optional)</label>
                <Input
                  className="mt-1"
                  placeholder={
                    local.goalCategory === "relocation"
                      ? "Name the outcome you want"
                      : local.goalCategory === "general"
                        ? "e.g. Build a steady weekly rhythm"
                      : local.goalCategory === "fitness"
                        ? "e.g. Run a half marathon"
                        : local.goalCategory === "career"
                          ? "e.g. Grow into a new role"
                          : "e.g. Make meaningful progress"
                  }
                  value={local.goalTitle}
                  onChange={(e) => setLocal({ ...local, goalTitle: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">Daily metric</label>
                  <Input
                    className="mt-1"
                    placeholder={DEFAULT_GOAL_METRICS[local.goalCategory]?.label}
                    value={local.dailyMetricLabel ?? ""}
                    onChange={(e) => setLocal({ ...local, dailyMetricLabel: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Daily target</label>
                  <Input
                    className="mt-1 tabular-nums"
                    type="number"
                    min={1}
                    placeholder={String(DEFAULT_GOAL_METRICS[local.goalCategory]?.target ?? 3)}
                    value={local.dailyMetricTarget ?? ""}
                    onChange={(e) =>
                      setLocal({ ...local, dailyMetricTarget: e.target.value === "" ? undefined : Number(e.target.value) })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {/* step 2: Health Targets */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="text-center">
                <h2 className="font-display text-xl font-bold">
                  Health Connect &amp; Apple Health targets
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Steps, food calories, water, sleep, and workouts sync
                  automatically from your phone — choose your daily targets.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="onboard-steps" className="text-sm font-medium">
                    Daily step goal
                  </label>
                  <Input
                    id="onboard-steps"
                    className="mt-1 tabular-nums"
                    type="number"
                    min={1000}
                    max={50000}
                    value={local.stepGoal}
                    onChange={(e) =>
                      setLocal({
                        ...local,
                        stepGoal: Math.max(1000, Number(e.target.value) || 8000),
                      })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="onboard-kcal" className="text-sm font-medium">
                    Calorie budget (kcal)
                  </label>
                  <Input
                    id="onboard-kcal"
                    className="mt-1 tabular-nums"
                    type="number"
                    min={800}
                    max={6000}
                    value={local.calorieBudget}
                    onChange={(e) =>
                      setLocal({
                        ...local,
                        calorieBudget: Math.max(800, Number(e.target.value) || 2000),
                      })
                    }
                  />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Weight unit</label>
                <div className="mt-2">
                  <Segmented
                    label="Weight unit"
                    options={[
                      { value: "kg", label: "Kilograms (kg)" },
                      { value: "lbs", label: "Pounds (lbs)" },
                    ]}
                    value={local.weightUnit}
                    onChange={(v) => setLocal({ ...local, weightUnit: v as "kg" | "lbs" })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* step 3: Ready */}
          {step === 3 && (
            <div className="space-y-4 text-center">
              <h2 className="font-display text-xl font-bold">Your goal is the starting point</h2>
              <p className="text-lg font-semibold">{displayGoalTitle(local)}</p>
              <p className="text-sm text-muted-foreground">Your motivation page keeps this goal and your next step in view. Next, customize your timetable, notifications, and Health Connect / Apple Health sync anytime.</p>
            </div>
          )}

          {/* navigation */}
          <div className="mt-6 flex items-center justify-between">
            {step > 0 ? (
              <Button variant="ghost" size="sm" onClick={prev}>
                <ChevronLeft className="mr-1 h-4 w-4" /> Back
              </Button>
            ) : (
              <div />
            )}
            {step < STEPS.length - 1 ? (
              <Button size="sm" onClick={next}>
                Next <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <Button size="sm" onClick={finish}>
                <NovaMark variant="mark" simple className="mr-1.5 [&>svg]:h-4 [&>svg]:w-4" /> Get started
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
