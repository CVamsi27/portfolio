import {
  dayAgenda,
  minutesOf,
  shiftDay,
  timetableBlocks,
  validDay,
  type PlanBlock,
  type PlanDay,
} from "./day-plan.ts";
import {
  expandTimetableForDate,
  starterTimetableBlocks,
  validTimetableBlock,
  type TimetableTemplateBlock,
} from "./custom-timetable.ts";
import {
  incomeFirstPersonalSchedule,
  INCOME_FIRST_SCHEDULE_REVISION,
  isIncomeFirstScheduleRevision,
  personalDayFrame,
  personalSchedule,
} from "./personal-timetable.ts";
import {
  OWNER_PERSONAL_EMAIL,
  isOwnerEmail,
} from "./personal-access.ts";
import {
  routineDefaults,
  routineOccurrences,
  scheduledInstant,
  validSchedule,
  zonedDate,
  type RoutineHistory,
  type RoutineSchedule,
} from "./routine-reminders.ts";
import { roadmapForDate, type GermanyRoadmap } from "./germany-roadmap.ts";
import { annotateGermanySchedule } from "./germany-execution.ts";
import {
  interviewReadySprint,
  sprintFocusForDate,
} from "../data/interview-ready-sprint.ts";
import { goalEncouragement } from "./goal-motivation.ts";
import { milestonesFor, type CustomQuote, type GoalState, type Todo } from "./trackers.ts";
import {
  nutritionTargetsForDate,
  type NutritionProgram,
} from "./nutrition-program.ts";
import type { Target } from "./nutrition.ts";
import {
  importedHealthProgress,
  type ImportedReading,
} from "./imported-health-progress.ts";
import {
  careerReview,
  nextCareerActions,
  type CareerActivities,
  type CareerOpportunities,
  type CareerResearch,
} from "./career-workflow.ts";
import type { GoalCategory } from "./user-prefs.ts";

export interface WidgetLink {
  label: string;
  url: string;
}

export interface WidgetTimetableBlock {
  id: string;
  startLocal: string;
  endLocal: string;
  startAtMs: number;
  endAtMs: number;
  durationMinutes: number;
  title: string;
  subtitle: string;
  kind: string;
  done: boolean;
  url: string;
  links: WidgetLink[];
}

export interface WidgetTodoItem {
  id: string;
  text: string;
  priority: "P1" | "P2" | "P3";
  tag: string;
  date: string;
  url: string;
}

export interface WidgetMealReminder {
  id: string;
  occurrenceId: string;
  slot: "lunch" | "snack" | "dinner";
  label: string;
  time: string;
  scheduledAt: number;
  done: boolean;
  status: string;
}

export interface NovaWidgetSnapshot {
  version: 1;
  isOwner: boolean;
  date: string;
  timeZone: string;
  generatedAt: string;
  timetable: WidgetTimetableBlock[];
  templateBlocks: TimetableTemplateBlock[];
  sprintFocus: {
    date: string;
    phase: string;
    build: string;
    deliverable: string;
    weekdayRound: string | null;
    links: WidgetLink[];
  } | null;
  todos: WidgetTodoItem[];
  quickLinks: WidgetLink[];
  health: {
    stepGoal: number;
    calorieBudget: number;
    serverSteps: number | null;
    serverCaloriesConsumed: number | null;
    serverActiveCalories: number | null;
    serverSleepMinutes: number | null;
    serverWeightKg: number | null;
    serverHydrationMl: number | null;
  };
  mealReminders: WidgetMealReminder[];
  goal: {
    title: string;
    category: string;
    why: string;
    dailyMetricLabel: string;
    dailyMetricTarget: number;
    dailyMetricToday: number;
    streakDays: number;
    milestonesDone: number;
    milestonesTotal: number;
    nextMilestone: string | null;
    weeklyCareer: {
      applications: number;
      outreaches: number;
      interviews: number;
    };
  };
  motivation: {
    dailyQuote: string;
    deck: string[];
  };
}

const NOVA_ORIGIN = "https://personal.buildora.work";
const DEFAULT_STEP_GOAL = 8000;
const DEFAULT_CALORIE_BUDGET = 2000;

const GOAL_LABELS: Record<GoalCategory, string> = {
  general: "General momentum",
  relocation: "Relocation",
  fitness: "Fitness",
  weightloss: "Weight Loss",
  career: "Career Growth",
  learning: "Learning",
  financial: "Financial",
  custom: "Custom",
};

const GOAL_METRICS: Record<GoalCategory, { label: string; target: number }> = {
  general: { label: "Useful moves", target: 1 },
  relocation: { label: "Applications & Outreach", target: 3 },
  career: { label: "Target Applications", target: 5 },
  fitness: { label: "Active Workout", target: 45 },
  weightloss: { label: "Daily weigh-in", target: 1 },
  learning: { label: "Deep Study", target: 60 },
  financial: { label: "Savings & Investments", target: 20 },
  custom: { label: "Daily Focus Metric", target: 3 },
};

const VALID_CATEGORIES = new Set<GoalCategory>([
  "general",
  "relocation",
  "fitness",
  "weightloss",
  "career",
  "learning",
  "financial",
  "custom",
]);

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function formatClock(atMs: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).format(atMs);
}

function addClockMinutes(startLocal: string, durationMinutes: number): string {
  const total = Math.min(1439, Math.max(0, minutesOf(startLocal) + durationMinutes));
  const h = String(Math.floor(total / 60)).padStart(2, "0");
  const m = String(total % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function resolveNovaUrl(pathOrUrl: string): string {
  if (/^https:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const clean = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${NOVA_ORIGIN}${clean}`;
}

function dedupeLinks(links: WidgetLink[]): WidgetLink[] {
  const seen = new Set<string>();
  const out: WidgetLink[] = [];
  for (const item of links) {
    if (!item.label.trim() || !/^https:\/\//i.test(item.url)) continue;
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    out.push({ label: item.label.trim(), url: item.url });
  }
  return out;
}

function resolveStreakDays(
  metricByDay: Record<string, number>,
  target: number,
  date: string,
): number {
  if (!validDay(date) || target <= 0) return 0;
  let cursor = (metricByDay[date] ?? 0) >= target ? date : shiftDay(date, -1);
  if ((metricByDay[cursor] ?? 0) < target) return 0;
  let streak = 0;
  for (let i = 0; i < 3650; i++) {
    if ((metricByDay[cursor] ?? 0) >= target) {
      streak++;
      cursor = shiftDay(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

function linksForScheduleBlock(
  id: string,
  title: string,
  kind: string,
  date: string,
  isOwner: boolean,
  sprintLinks: WidgetLink[],
  customLinks?: WidgetLink[],
): WidgetLink[] {
  if (customLinks && customLinks.length > 0) {
    return dedupeLinks(
      customLinks.map((item) => ({
        label: item.label,
        url: resolveNovaUrl(item.url),
      })),
    );
  }
  const lower = `${id} ${title}`.toLowerCase();
  if (isOwner) {
    if (lower.includes("application") || lower.includes("outreach") || lower.includes("startup")) {
      return dedupeLinks([
        {
          label: "Career queue",
          url: `${NOVA_ORIGIN}/roadmap?view=opportunities&date=${date}`,
        },
        ...interviewReadySprint.hiringChannels
          .slice(0, 3)
          .map((c) => ({ label: c.label, url: c.url })),
      ]);
    }
    if (lower.includes("referral") || lower.includes("loom") || lower.includes("network")) {
      return dedupeLinks([
        {
          label: "Career queue",
          url: `${NOVA_ORIGIN}/roadmap?view=opportunities&date=${date}`,
        },
        { label: "Docita Case Study", url: "https://buildora.work/work/docita" },
        { label: "LinkedIn", url: interviewReadySprint.hiringChannels[4].url },
      ]);
    }
    if (lower.includes("oss") || lower.includes("proof") || lower.includes("project")) {
      return dedupeLinks([
        ...sprintLinks,
        { label: "RLS Rehearsal", url: "https://github.com/CVamsi27/rls-rehearsal" },
        { label: "Langfuse Fork", url: "https://github.com/CVamsi27/langfuse" },
      ]);
    }
    if (lower.includes("interview") || lower.includes("drill") || lower.includes("study") || lower.includes("coding")) {
      return dedupeLinks([
        { label: "Study Bible Roadmap", url: "https://study.buildora.work/ROADMAP" },
        {
          label: "Topic Brush-Up",
          url: "https://study.buildora.work/80-lanes-abroad-full-stack/80.29-topic-brushup-roadmap",
        },
        ...sprintLinks,
      ]);
    }
    if (lower.includes("follow-up") || lower.includes("funnel") || lower.includes("review")) {
      return dedupeLinks([
        { label: "Interview Sprint", url: `${NOVA_ORIGIN}/roadmap?view=interview` },
        { label: "Weekly Review", url: `${NOVA_ORIGIN}/review?date=${date}` },
      ]);
    }
  }
  if (kind === "exercise" || lower.includes("exercise") || lower.includes("movement") || lower.includes("steps")) {
    return [{ label: "Health & Activity", url: `${NOVA_ORIGIN}/health?date=${date}` }];
  }
  if (kind === "meal" || lower.includes("lunch") || lower.includes("snack") || lower.includes("dinner")) {
    return [{ label: "Health & Calorie Budget", url: `${NOVA_ORIGIN}/health?date=${date}` }];
  }
  if (kind === "supplement") {
    return [{ label: "Routine", url: `${NOVA_ORIGIN}/routine` }];
  }
  if (kind === "study" || lower.includes("focus")) {
    return [{ label: "Start Focus Sprint", url: `${NOVA_ORIGIN}/plan?view=focus&date=${date}` }];
  }
  return [{ label: "Today in NOVA", url: `${NOVA_ORIGIN}/hub?date=${date}` }];
}

export function buildWidgetSnapshot(input: {
  date?: string;
  timeZone?: string;
  email?: string | null;
  now?: number;
  trackerRows: Record<string, unknown>;
  healthRecords: ImportedReading[];
}): NovaWidgetSnapshot {
  const now = Number.isFinite(input.now) ? (input.now as number) : Date.now();
  const isOwner = isOwnerEmail(input.email);
  const prefsRaw = asRecord(input.trackerRows["prefs"]);
  const preferredZone = asString(prefsRaw.timeZone).trim();
  const timeZone = input.timeZone || preferredZone || "Asia/Kolkata";
  const date = validDay(input.date) ? input.date : zonedDate(now, timeZone);
  const rows = input.trackerRows;

  // 1. Preferences & Goal State
  const rawCategory = asString(
    prefsRaw.goalCategory,
    isOwner ? "career" : "general",
  ) as GoalCategory;
  const goalCategory: GoalCategory = VALID_CATEGORIES.has(rawCategory)
    ? rawCategory
    : "general";
  const goalTitleInput = asString(prefsRaw.goalTitle).trim();
  const goalCountry = asString(prefsRaw.goalCountry).trim() || undefined;
  const goalTitle =
    goalTitleInput ||
    (goalCategory === "relocation" && goalCountry
      ? `Relocate to ${goalCountry}`
      : GOAL_LABELS[goalCategory]);

  const defaultMetric = GOAL_METRICS[goalCategory] ?? GOAL_METRICS.custom;
  const dailyMetricLabel =
    asString(prefsRaw.dailyMetricLabel).trim() || defaultMetric.label;
  const dailyMetricTarget =
    typeof prefsRaw.dailyMetricTarget === "number" &&
    prefsRaw.dailyMetricTarget > 0
      ? prefsRaw.dailyMetricTarget
      : defaultMetric.target;

  const goalRaw = asRecord(rows["goal"]);
  const metricByDayRaw = asRecord(goalRaw.metricByDay);
  const metricByDay: Record<string, number> = {};
  for (const [k, v] of Object.entries(metricByDayRaw)) {
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) metricByDay[k] = v;
  }
  const goalState: GoalState = {
    metricByDay,
    milestonesByCategory: asRecord(
      goalRaw.milestonesByCategory,
    ) as GoalState["milestonesByCategory"],
  };
  const milestones = milestonesFor(goalState, goalCategory);
  const milestonesDone = milestones.filter((m) => m.done).length;
  const nextMilestone = milestones.find((m) => !m.done)?.title ?? null;
  const encouragement = goalEncouragement(goalCategory, goalCountry);

  // 2. Owner Career Sprint & User Career Workflow
  const sprint = isOwner ? sprintFocusForDate(date) : null;
  const sprintLinks: WidgetLink[] = sprint
    ? dedupeLinks(sprint.links.map((l) => ({ label: l.label, url: l.url })))
    : [];

  const research = asRecord(rows["career_workflow:research"]) as CareerResearch;
  const opportunities = asRecord(
    rows["career_workflow:opportunities"],
  ) as CareerOpportunities;
  const activities = asRecord(
    rows["career_workflow:activities"],
  ) as CareerActivities;
  const careerStats = careerReview(activities, date);
  const nextActions = nextCareerActions(research, opportunities, activities, date);

  // 3. Routine Schedules & History (defaults apply strictly to owner)
  const scheduleMap = asRecord(rows["routine:schedules"]);
  const customSchedules = Object.values(scheduleMap).filter(validSchedule);
  const effectiveSchedules: RoutineSchedule[] = customSchedules.length
    ? customSchedules
    : isOwner
      ? routineDefaults(OWNER_PERSONAL_EMAIL)
      : [];
  const routineHistory = asRecord(rows["routine:history"]) as Record<
    string,
    RoutineHistory
  >;
  const routineItems = [shiftDay(date, -1), date, shiftDay(date, 1)].flatMap(
    (d) => routineOccurrences(effectiveSchedules, d),
  );

  // 4. Timetable / Frame / Custom Templates / Plan Blocks
  let framePlanBlocks: Record<string, PlanBlock> = {};
  let ownerBlocks: Record<string, PlanBlock> = {};
  if (isOwner) {
    const careerCenter = asRecord(rows["career_command_center"]) as {
      germanyRoadmap?: GermanyRoadmap;
      roadmapHistory?: GermanyRoadmap[];
    };
    const datedRoadmap = roadmapForDate(careerCenter, date);
    const timetableDoc = asRecord(rows["timetable_100_days"]) as {
      timezone?: string;
      days?: Array<{
        date: string;
        schedule?: Record<
          string,
          | string
          | { label: string; minutes?: number; work?: boolean; output?: string }
        >;
      }>;
    };
    const storedDay = Array.isArray(timetableDoc.days)
      ? timetableDoc.days.find((d) => d.date === date)
      : undefined;
    const revision = datedRoadmap?.execution?.jobPlan?.scheduleRevision;
    const incomeFallback = !datedRoadmap
      ? incomeFirstPersonalSchedule(date)
      : undefined;
    const showIncomeSchedule =
      datedRoadmap?.execution?.jobPlan?.version === 4 || Boolean(incomeFallback);
    const prescribed = showIncomeSchedule
      ? (incomeFirstPersonalSchedule(date) ??
        personalSchedule(OWNER_PERSONAL_EMAIL, date, revision))
      : personalSchedule(OWNER_PERSONAL_EMAIL, date, revision);
    const scheduleEntries = datedRoadmap?.execution
      ? annotateGermanySchedule(
          datedRoadmap.execution,
          date,
          prescribed ?? storedDay?.schedule ?? {},
        )
      : (prescribed ?? storedDay?.schedule ?? {});
    ownerBlocks = timetableBlocks(
      date,
      scheduleEntries,
      prescribed ? "Asia/Kolkata" : (timetableDoc.timezone ?? timeZone),
      prescribed ? "owner" : "timetable",
    );
    const frameBlocks = personalDayFrame(
      date,
      showIncomeSchedule
        ? (revision ?? INCOME_FIRST_SCHEDULE_REVISION)
        : isIncomeFirstScheduleRevision(revision)
          ? revision
          : undefined,
    );

    const nextFrame: Record<string, PlanBlock> = {};
    for (const fb of frameBlocks) {
      if (fb.kind === "study") continue;
      const id = `frame:${date}:${fb.id}`;
      nextFrame[id] = {
        id,
        date,
        startLocal: fb.startLocal,
        durationMinutes: fb.durationMinutes,
        timeZone: "Asia/Kolkata",
        kind: fb.kind,
        title: fb.label,
        updatedAt: 0,
      };
    }
    framePlanBlocks = nextFrame;
  }

  const rawTemplates = asRecord(rows["timetable:template"]);
  const validTemplates: Record<string, TimetableTemplateBlock> = {};
  for (const [k, v] of Object.entries(rawTemplates)) {
    if (validTimetableBlock(v)) validTemplates[k] = v;
  }
  const hasSavedTemplates = Object.values(validTemplates).some((t) => !t.deleted);
  const templateSource = hasSavedTemplates
    ? validTemplates
    : isOwner
      ? {}
      : starterTimetableBlocks(0);
  const expandedTemplates = {
    ...expandTimetableForDate(templateSource, shiftDay(date, -1), timeZone),
    ...expandTimetableForDate(templateSource, date, timeZone),
    ...expandTimetableForDate(templateSource, shiftDay(date, 1), timeZone),
  };
  const templatePlanBlocks = Object.fromEntries(
    Object.entries(expandedTemplates).map(([id, entry]) => [id, entry.block]),
  );
  const templateLinksByBlockId = new Map<string, WidgetLink[]>(
    Object.entries(expandedTemplates).map(([id, entry]) => [
      id,
      entry.template.links,
    ]),
  );

  const userPlanBlocks = asRecord(rows["plan:blocks"]) as Record<
    string,
    PlanBlock
  >;
  const todosRaw = Array.isArray(rows["todos"]) ? (rows["todos"] as Todo[]) : [];
  const mergedBlocks = {
    ...framePlanBlocks,
    ...ownerBlocks,
    ...templatePlanBlocks,
    ...userPlanBlocks,
  };
  const agenda = dayAgenda({
    date,
    calendarTimeZone: timeZone,
    blocks: mergedBlocks,
    tasks: todosRaw,
    routines: routineItems,
    history: routineHistory,
  });

  // Deduplicate generic frame lunch if routine meal lunch exists at same minute.
  const routineMealStarts = new Set(
    agenda
      .filter((r) => r.occurrence?.type === "meal")
      .map((r) => formatClock(r.at, timeZone)),
  );
  const filteredAgenda = agenda.filter(
    (row) =>
      !(
        row.id.startsWith(`frame:${date}:lunch`) &&
        routineMealStarts.has(formatClock(row.at, timeZone))
      ),
  );

  const timetable: WidgetTimetableBlock[] = filteredAgenda.map((row) => {
    const startLocal = formatClock(row.at, timeZone);
    const dur =
      row.durationMinutes ??
      (row.kind === "meal" ? 45 : row.kind === "supplement" ? 10 : 30);
    const endLocal = addClockMinutes(startLocal, dur);
    const links = linksForScheduleBlock(
      row.id,
      row.title,
      row.kind,
      date,
      isOwner,
      sprintLinks,
      templateLinksByBlockId.get(row.id),
    );
    const primaryUrl =
      row.kind === "task" && row.href
        ? resolveNovaUrl(row.href)
        : (links[0]?.url ?? resolveNovaUrl(row.href));
    const subtitle =
      row.block?.description?.slice(0, 120) ||
      (row.kind === "meal"
        ? "Check food synced via Health Connect"
        : row.kind === "supplement"
          ? "Daily routine check"
          : row.kind === "exercise"
            ? "Synced with Google Health Connect"
            : isOwner
              ? sprint?.build ?? "Scheduled block"
              : "Scheduled block");
    return {
      id: row.id,
      startLocal,
      endLocal,
      startAtMs: row.at,
      endAtMs: row.at + dur * 60_000,
      durationMinutes: dur,
      title: row.title,
      subtitle,
      kind: row.kind,
      done: row.done,
      url: primaryUrl,
      links,
    };
  });

  // 5. Open Todos
  const planDays = asRecord(rows["plan:days"]) as Record<string, PlanDay>;
  const priorityIds = planDays[date]?.deleted
    ? []
    : (planDays[date]?.priorityTaskIds ?? []);
  const scheduledTaskIds = new Set(
    filteredAgenda.map((r) => r.block?.sourceId).filter(Boolean),
  );
  const openTodos: WidgetTodoItem[] = todosRaw
    .filter(
      (t) =>
        t &&
        typeof t === "object" &&
        !t.done &&
        typeof t.text === "string" &&
        (!t.date || t.date <= date) &&
        !scheduledTaskIds.has(t.id),
    )
    .sort(
      (a, b) =>
        Number(priorityIds.includes(b.id)) - Number(priorityIds.includes(a.id)) ||
        String(a.priority ?? "P2").localeCompare(String(b.priority ?? "P2")) ||
        (a.createdAt ?? 0) - (b.createdAt ?? 0),
    )
    .slice(0, 12)
    .map((t) => ({
      id: t.id,
      text: t.text,
      priority: t.priority ?? "P2",
      tag: t.tag ?? "Personal",
      date: t.date ?? date,
      url: `${NOVA_ORIGIN}/plan?view=focus&task=${encodeURIComponent(t.id)}`,
    }));

  // 6. Meal Checkpoints (14:00 Lunch, 18:00 Snacks, 21:00 Dinner)
  const mealSpecs: Array<{
    slot: "lunch" | "snack" | "dinner";
    defaultLabel: string;
    defaultTime: string;
  }> = [
    { slot: "lunch", defaultLabel: "Lunch", defaultTime: "14:00" },
    { slot: "snack", defaultLabel: "Snacks", defaultTime: "18:00" },
    { slot: "dinner", defaultLabel: "Dinner", defaultTime: "21:00" },
  ];
  const mealReminders: WidgetMealReminder[] = mealSpecs.map((spec) => {
    const sched = effectiveSchedules.find(
      (s) => s.id === spec.slot && !s.deleted && s.enabled,
    );
    const time = sched?.time ?? spec.defaultTime;
    const tz = sched?.timezone ?? timeZone;
    const label = sched?.label ?? spec.defaultLabel;
    const scheduledAt = scheduledInstant(date, time, tz);
    const occId = `${spec.slot}:${scheduledAt}`;
    const hist = routineHistory[occId];
    const activeHist = hist && !hist.deleted ? hist : undefined;
    const done = Boolean(
      activeHist && ["done", "taken", "skipped"].includes(activeHist.status),
    );
    return {
      id: spec.slot,
      occurrenceId: occId,
      slot: spec.slot,
      label,
      time,
      scheduledAt,
      done,
      status: activeHist?.status ?? "pending",
    };
  });

  // 7. Health Targets & Synced Progress
  const stepGoal =
    typeof prefsRaw.stepGoal === "number" &&
    Number.isFinite(prefsRaw.stepGoal) &&
    prefsRaw.stepGoal > 0
      ? Math.round(prefsRaw.stepGoal)
      : DEFAULT_STEP_GOAL;
  const nutritionPrograms = asRecord(rows["nutrition:programs"]) as Record<
    string,
    NutritionProgram
  >;
  const nutritionTargets = asRecord(rows["nutrition:targets"]) as Record<
    string,
    Target
  >;
  const legacyBudget =
    nutritionTargetsForDate(nutritionPrograms, date, nutritionTargets).targets
      .energy?.amount;
  const resolvedBudget =
    typeof prefsRaw.calorieBudget === "number" &&
    Number.isFinite(prefsRaw.calorieBudget) &&
    prefsRaw.calorieBudget > 0
      ? prefsRaw.calorieBudget
      : legacyBudget ?? DEFAULT_CALORIE_BUDGET;
  const calorieBudget = Math.round(resolvedBudget);

  const progress = importedHealthProgress(
    input.healthRecords,
    shiftDay(date, -7),
    date,
  );
  const valOnDate = (pts: Array<{ date: string; value: number | null }>) =>
    pts.find((p) => p.date === date)?.value ?? null;
  const latestWeight =
    [...progress.weight].reverse().find((p) => p.value !== null)?.value ?? null;

  // 8. Motivation Deck
  const customQuotesRaw = Array.isArray(rows["motivation:custom"])
    ? (rows["motivation:custom"] as CustomQuote[])
    : [];
  const favQuotesRaw = Array.isArray(rows["motivation:favs"])
    ? (rows["motivation:favs"] as string[])
    : [];
  const deckSet = new Set<string>();
  for (const item of customQuotesRaw) {
    if (item && typeof item.text === "string" && item.text.trim()) {
      deckSet.add(item.text.trim());
    }
  }
  for (const text of favQuotesRaw) {
    if (typeof text === "string" && text.trim()) deckSet.add(text.trim());
  }
  for (const text of encouragement.reminders) {
    if (text.trim()) deckSet.add(text.trim());
  }
  const deck = [...deckSet];
  const seed = Array.from(date).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const dailyQuote = deck.length
    ? deck[seed % deck.length]
    : encouragement.why;

  // 9. Quick Links (no owner URLs for non-owners)
  const templateLinks = Object.values(templateSource)
    .filter((t) => !t.deleted && t.enabled)
    .flatMap((t) => t.links ?? [])
    .map((l) => ({ label: l.label, url: resolveNovaUrl(l.url) }));
  const quickLinks = dedupeLinks([
    ...sprintLinks,
    ...templateLinks,
    ...nextActions.map((a) => ({
      label: `${a.company}: ${a.title}`,
      url: resolveNovaUrl(a.href),
    })),
    { label: "Today in NOVA", url: `${NOVA_ORIGIN}/hub?date=${date}` },
    ...(isOwner
      ? [{ label: "Interview Sprint", url: `${NOVA_ORIGIN}/roadmap?view=interview` }]
      : [{ label: "Plan & Timetable", url: `${NOVA_ORIGIN}/plan?date=${date}` }]),
    { label: "Health & Calorie Budget", url: `${NOVA_ORIGIN}/health?date=${date}` },
    { label: "Goal & Milestones", url: `${NOVA_ORIGIN}/goal` },
    { label: "Motivation", url: `${NOVA_ORIGIN}/motivation` },
  ]).slice(0, 12);

  return {
    version: 1,
    isOwner,
    date,
    timeZone,
    generatedAt: new Date(now).toISOString(),
    timetable,
    templateBlocks: Object.values(templateSource).filter((b) => !b.deleted),
    sprintFocus: sprint
      ? {
          date: sprint.date,
          phase: sprint.phase,
          build: sprint.build,
          deliverable: sprint.deliverable,
          weekdayRound: sprint.weekdayRound ?? null,
          links: sprintLinks,
        }
      : null,
    todos: openTodos,
    quickLinks,
    health: {
      stepGoal,
      calorieBudget,
      serverSteps: valOnDate(progress.steps),
      serverCaloriesConsumed: valOnDate(progress.calories_consumed),
      serverActiveCalories: valOnDate(progress.active_calories),
      serverSleepMinutes: valOnDate(progress.sleep),
      serverWeightKg: latestWeight,
      serverHydrationMl: valOnDate(progress.hydration),
    },
    mealReminders,
    goal: {
      title: goalTitle,
      category: goalCategory,
      why: encouragement.why,
      dailyMetricLabel,
      dailyMetricTarget,
      dailyMetricToday: metricByDay[date] ?? 0,
      streakDays: resolveStreakDays(metricByDay, dailyMetricTarget, date),
      milestonesDone,
      milestonesTotal: milestones.length,
      nextMilestone,
      weeklyCareer: {
        applications: careerStats.applications,
        outreaches: careerStats.outreaches,
        interviews: careerStats.interviews,
      },
    },
    motivation: {
      dailyQuote,
      deck,
    },
  };
}
