export type NextActionKind = "fast" | "weigh-in" | "commitment" | "milestone" | "todo" | "workout" | "goal" | "reflection";

export type NextAction = {
  kind: NextActionKind;
  title: string;
  href: string;
};

export type NextActionInput = {
  fastRunning: boolean;
  fastLogged?: boolean;
  workoutDone: boolean;
  todoCount: number;
  doneTodos: number;
  goalPct: number;
  metricLabel: string;
  nextTask?: string;
  weightLossGoal?: boolean;
  weightLoggedToday?: boolean;
  weeklyCommitment?: { text: string; completed?: boolean };
  nextMilestone?: string;
  careerFocus?: boolean;
};

/** Derive the single action that best protects today's momentum. */
export function buildNextAction(input: NextActionInput): NextAction {
  if (input.fastRunning) return { kind: "fast", title: "Review Health Connect sync", href: "/health" };
  if (input.careerFocus) {
    if (input.todoCount > input.doneTodos) {
      const nextTask = input.nextTask?.trim();
      return { kind: "todo", title: nextTask || "Complete today's next task", href: "/todo" };
    }
    return { kind: "todo", title: "Open today's timetable", href: "/plan" };
  }
  if (!input.fastLogged) return { kind: "fast", title: "Check Health Connect meals", href: "/health" };
  if (input.weightLossGoal && !input.weightLoggedToday) return { kind: "weigh-in", title: "Check synced weight", href: "/health" };
  if (input.weeklyCommitment && !input.weeklyCommitment.completed) {
    return { kind: "commitment", title: `Advance: ${input.weeklyCommitment.text}`, href: "/goal#weekly-commitment" };
  }
  if (input.nextMilestone?.trim()) {
    return { kind: "milestone", title: `Advance: ${input.nextMilestone.trim()}`, href: "/goal#milestones" };
  }

  if (input.todoCount > input.doneTodos) {
    const nextTask = input.nextTask?.trim();
    return { kind: "todo", title: nextTask || "Complete the next move", href: "/todo" };
  }

  if (!input.workoutDone) return { kind: "workout", title: "Review synced activity", href: "/health" };

  const goalComplete = input.goalPct >= (input.goalPct <= 1 ? 1 : 100);
  if (!goalComplete) return { kind: "goal", title: `Log ${input.metricLabel}`, href: "/goal" };

  return { kind: "reflection", title: "Write today’s reflection", href: "/motivation" };
}

export function buildDailyChapter(input: {
  goalTitle: string;
  goalLabel: string;
  goalPct: number;
  ringPct: number;
  nextAction: string;
  today: string;
}): { eyebrow: string; title: string; summary: string; nextAction: string } {
  const title = input.goalTitle.trim() || input.goalLabel;
  return {
    eyebrow: `Daily Chapter // ${input.today}`,
    title,
    summary: `${input.goalLabel} arc at ${Math.round(input.goalPct)}% today. The command deck is tracking ${input.ringPct}% momentum across four anchors.`,
    nextAction: input.nextAction,
  };
}
