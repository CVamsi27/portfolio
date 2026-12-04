"use client";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useSyncedStorage } from "@/lib/use-synced-storage";
import { useAuth } from "@/lib/auth-store";
import { isOwnerEmail } from "@/lib/personal-access";
import Questionnaire from "@/components/Questionnaire";
import { displayGoalTitle, metricFor, useUserPrefs } from "@/lib/user-prefs";
import { useGoalState, useNow, useTodos } from "@/lib/tracker-store";
import { milestonesFor } from "@/lib/trackers";
import {
  expandTimetableForDate,
  validTimetableBlock,
  type ExpandedTimetableEntry,
  type TimetableTemplateBlock,
} from "@/lib/custom-timetable";
import { useCustomTimetable } from "@/lib/custom-timetable-store";
import TimetableEditor from "./TimetableEditor";
import { useDayPlan } from "@/lib/day-plan-store";
import {
  calendarZone,
  dayAgenda,
  timetableBlocks,
  validDay,
  validPlanBlock,
  conflicts,
  shiftDay,
  type PlanBlock,
  type AgendaItem,
} from "@/lib/day-plan";
import {
  routineOccurrences,
  zonedDate,
  type RoutineHistory,
} from "@/lib/routine-reminders";
import { roadmapForDate, type GermanyRoadmap } from "@/lib/germany-roadmap";
import { jobAssignments, jobEvidenceStatus } from "@/lib/job-plan";
import JobAssignmentDetail, {
  assignmentHref,
  JobAssignmentRow,
  JobProgressLabel,
} from "@/components/career/JobAssignmentDetail";
import RoadmapGuide from "@/components/career/RoadmapGuide";
import {
  datedAssignments,
  annotateGermanySchedule,
} from "@/lib/germany-execution";
import {
  EMPTY_CAREER_EXECUTION_STATE,
  type CareerExecutionState,
} from "@/lib/career-roadmap";
import {
  personalSchedule,
  personalDayFrame,
  isNewPersonalRoutine,
  isBalancedScheduleRevision,
  TIMETABLE_OWNER_EMAIL,
} from "@/lib/personal-timetable";
import { useRoutine } from "@/lib/routine-store";
import { usePersonalModules } from "@/lib/personal-modules";
import { useWorkSession } from "@/lib/work-session-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import DaySelector from "./DaySelector";
import WeekDateStrip from "./WeekDateStrip";
import TodayAgendaRow from "./TodayAgendaRow";
import TodaySetupCard from "./TodaySetupCard";
import { agendaPeriod, agendaStatus } from "@/lib/day-presentation";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Footprints,
  Moon,
  Plus,
  Scale,
  SlidersHorizontal,
  Target,
  Utensils,
} from "lucide-react";
import MetricSummary from "@/components/progress/MetricSummary";
import HabitChecklist from "@/components/personal/HabitChecklist";
import FocusSprint from "@/components/trackers/FocusSprint";
import { displayWeight } from "@/lib/health";
import Modal from "@/components/trackers/Modal";
import CareerNextActions from "@/components/career/CareerNextActions";
import { careerReview, careerWritesEnabled } from "@/lib/career-workflow";
import { useCareerWorkflow } from "@/lib/career-workflow-store";
import { useHealthConnectSummary } from "@/lib/use-health-connect-summary";
import ProgressBar from "@/components/charts/ProgressBar";
import {
  interviewReadySprint,
  sprintFocusForDate,
} from "@/data/interview-ready-sprint";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import {
  incomeFirstPersonalSchedule,
  INCOME_FIRST_SCHEDULE_REVISION,
  isIncomeFirstScheduleRevision,
} from "@/lib/personal-timetable";
import TimetableAgenda, { TimetableWeek } from "./TimetableAgenda";
const deviceZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
const subscribeHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export default function DailyWorkspace({
  planning = false,
}: {
  planning?: boolean;
}) {
  const ready = useSyncExternalStore(
    subscribeHydration,
    clientReady,
    serverReady,
  );
  // The server cannot know the device clock or timezone. Match its first paint,
  // then select the user's actual calendar in the mounted workspace.
  return ready ? (
    <ReadyDailyWorkspace planning={planning} />
  ) : (
    <p role="status">Loading your day…</p>
  );
}

function ReadyDailyWorkspace({ planning }: { planning: boolean }) {
  const params = useSearchParams(),
    router = useRouter();
  const { user } = useAuth();
  const isOwner = isOwnerEmail(user?.email);
  const { prefs } = useUserPrefs();
  const timeZone = calendarZone(prefs.timeZone);
  const now = useNow(30000),
    today = zonedDate(now, timeZone);
  const date = validDay(params.get("date")) ? params.get("date")! : today;
  const view =
    params.get("view") ??
    (params.get("task") ||
    params.get("label") ||
    (typeof window !== "undefined" && window.location.hash === "#focus-sprint")
      ? "focus"
      : "day");
  const todos = useTodos(),
    plan = useDayPlan(),
    routine = useRoutine(),
    modules = usePersonalModules(),
    work = useWorkSession(),
    customTimetable = useCustomTimetable(),
    goalStore = useGoalState();
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const workflow = useCareerWorkflow();
  const careerStats = careerReview(workflow.activities.value, date);
  const healthSummary = useHealthConnectSummary(7, date);
  const sprintDay = isOwner
    ? sprintFocusForDate(date) ?? interviewReadySprint.days[0]
    : null;
  const hasCareerRecords =
    Object.values(workflow.research.value).some((r) => !r.deleted) ||
    Object.values(workflow.activities.value).some((a) => !a.deleted);
  const [editing, setEditing] = useState<PlanBlock | null>(null),
    [editor, setEditor] = useState(Boolean(params.get("schedule"))),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [removed, setRemoved] = useState<PlanBlock | null>(null),
    [confirmOverlap, setConfirmOverlap] = useState(false);
  const [title, setTitle] = useState(""),
    [kind, setKind] = useState<PlanBlock["kind"]>("task"),
    [taskId, setTaskId] = useState(params.get("schedule") ?? ""),
    [start, setStart] = useState("09:00"),
    [duration, setDuration] = useState("60");
  const setDate = (day: string) => {
    const q = new URLSearchParams(params.toString());
    q.set("date", day);
    router.replace(`${planning ? "/plan" : "/hub"}?${q}`);
  };
  const timetable = useSyncedStorage<{
    timezone?: string;
    days: Array<{
      day?: number;
      date: string;
      title?: string;
      schedule?: Record<
        string,
        | string
        | { label: string; minutes?: number; work?: boolean; output?: string }
      >;
    }>;
  } | null>("timetable_100_days", null);
  const storedDay = timetable.value?.days.find((day) => day.date === date);
  const career = useSyncedStorage<{
    germanyRoadmap?: GermanyRoadmap;
    roadmapHistory?: GermanyRoadmap[];
  } | null>("career_command_center", null);
  const execution = useSyncedStorage<CareerExecutionState>(
    "career_execution_state",
    EMPTY_CAREER_EXECUTION_STATE,
  );
  const germany = isOwner ? roadmapForDate(career.value, date) : null;
  const careerWorkflowEnabled = careerWritesEnabled(
    isSupabaseConfigured(),
    process.env.NEXT_PUBLIC_CAREER_WORKFLOW_ENABLED,
  );
  const incomeScheduleActive =
    isOwner &&
    (germany?.execution?.jobPlan?.version === 4 ||
      (!germany &&
        careerWorkflowEnabled &&
        Boolean(incomeFirstPersonalSchedule(date))));
  const germanyAssignments = germany?.execution
    ? datedAssignments(germany.execution, date)
    : {};
  const weekStart = shiftDay(
    date,
    -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7),
  );
  const jobDays = isOwner
    ? (planning && view === "week"
        ? Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i))
        : [date]
      )
        .map((d) => ({
          date: d,
          assignments:
            modules.value.study ||
            roadmapForDate(career.value, d)?.execution?.jobPlan?.version === 4
              ? jobAssignments(
                  roadmapForDate(career.value, d)?.execution?.jobPlan,
                  d,
                )
              : [],
        }))
        .filter((d) => d.assignments.length > 0)
    : [];
  const planningWeek = planning && view === "week";
  const weekDays = planningWeek
    ? Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i))
    : [];
  // Keep a day either side so a block near midnight is still placed on the
  // correct calendar day after timezone conversion. The Plan week view needs
  // the same buffer around its seven visible days.
  const sourceDays = planningWeek
    ? [shiftDay(weekStart, -1), ...weekDays, shiftDay(weekStart, 7)]
    : [shiftDay(date, -1), date, shiftDay(date, 1)];
  const fixedBlocks = (sourceDate: string) => {
    if (!isOwner) return {};
    const datedPlan = roadmapForDate(career.value, sourceDate);
    const revision = datedPlan?.execution?.jobPlan?.scheduleRevision;
    const incomeFallback =
      !datedPlan && careerWorkflowEnabled
        ? incomeFirstPersonalSchedule(sourceDate)
        : undefined;
    const showIncomeSchedule =
      datedPlan?.execution?.jobPlan?.version === 4 || Boolean(incomeFallback);
    const prescribed = showIncomeSchedule
      ? (personalSchedule(user?.email, sourceDate, revision) ??
        incomeFirstPersonalSchedule(sourceDate))
      : modules.value.study
        ? personalSchedule(user?.email, sourceDate, revision)
        : undefined;
    const storedDay = timetable.value?.days?.find((d) => d.date === sourceDate);
    return modules.value.study || showIncomeSchedule
      ? timetableBlocks(
          sourceDate,
          datedPlan?.execution
            ? annotateGermanySchedule(
                datedPlan.execution,
                sourceDate,
                prescribed ?? storedDay?.schedule ?? {},
              )
            : (prescribed ?? storedDay?.schedule ?? {}),
          prescribed ? "Asia/Kolkata" : (timetable.value?.timezone ?? timeZone),
          prescribed ? "owner" : "timetable",
        )
      : {};
  };
  const ownerBlocks = Object.assign(
    {},
    ...sourceDays.map(fixedBlocks),
  ) as Record<string, PlanBlock>;
  const savedTemplates = Object.fromEntries(
    Object.entries(customTimetable.value ?? {}).filter(([, item]) =>
      validTimetableBlock(item),
    ),
  );
  const hasSavedTemplates = Object.values(savedTemplates).some(
    (item) => !item.deleted,
  );
  const templateSource: Record<string, TimetableTemplateBlock> =
    hasSavedTemplates ? savedTemplates : {};
  const showTemplates = hasSavedTemplates;
  const expandedTemplateEntries: Record<string, ExpandedTimetableEntry> =
    showTemplates
      ? Object.assign(
          {} as Record<string, ExpandedTimetableEntry>,
          ...sourceDays.map((d) =>
            expandTimetableForDate(templateSource, d, timeZone),
          ),
        )
      : {};
  const customTemplateBlocks: Record<string, PlanBlock> = Object.fromEntries(
    Object.entries(expandedTemplateEntries).map(([id, entry]) => [
      id,
      entry.block,
    ]),
  );
  const allBlocks = {
    ...ownerBlocks,
    ...customTemplateBlocks,
    ...plan.blocks.value,
  };
  const routines =
    !planning && modules.value.routine
      ? sourceDays.flatMap((day) => routineOccurrences(routine.items, day))
      : [];
  const rowsForDay = (day: string) =>
    dayAgenda({
      date: day,
      calendarTimeZone: timeZone,
      blocks: allBlocks,
      tasks: todos.value,
      routines,
      history: routine.history.value,
    });
  const rows = rowsForDay(date);
  const weekRows = weekDays.map((day) => ({
    date: day,
    rows: rowsForDay(day),
  }));
  const frameForDay = (day: string) => {
    if (!isOwner) return [];
    const datedPlan = roadmapForDate(career.value, day);
    const revision = datedPlan?.execution?.jobPlan?.scheduleRevision;
    const incomeFallback =
      !datedPlan &&
      careerWorkflowEnabled &&
      Boolean(incomeFirstPersonalSchedule(day));
    if (incomeFallback || isIncomeFirstScheduleRevision(revision))
      return personalDayFrame(day, revision ?? INCOME_FIRST_SCHEDULE_REVISION);
    return modules.value.study &&
      isNewPersonalRoutine(day) &&
      (user?.email?.trim().toLowerCase() === TIMETABLE_OWNER_EMAIL ||
        isBalancedScheduleRevision(revision))
      ? personalDayFrame(day, revision)
      : [];
  };
  const frame = frameForDay(date);
  const weekFrames = Object.fromEntries(
    weekDays.map((day) => [day, frameForDay(day)]),
  );
  const hasAgenda = planningWeek
    ? weekRows.some((day) => day.rows.length > 0)
    : rows.length > 0;
  const completed = rows.filter((row) => row.done);
  const incomplete = rows.filter((row) => !row.done);
  const current = incomplete.find(
    (row) => row.at <= now && row.at + (row.durationMinutes ?? 0) * 60000 > now,
  );
  const next = current ?? incomplete.find((row) => row.at >= now);
  const scheduledTasks = new Set(
    rows.map((row) => row.block?.sourceId).filter(Boolean),
  );
  const priorities = plan.days.value[date]?.deleted
    ? []
    : (plan.days.value[date]?.priorityTaskIds ?? []);
  const pending = todos.value
    .filter((t) => !t.done && t.date <= date && !scheduledTasks.has(t.id))
    .sort(
      (a, b) =>
        Number(priorities.includes(b.id)) - Number(priorities.includes(a.id)) ||
        a.priority.localeCompare(b.priority) ||
        a.createdAt - b.createdAt,
    );
  const selectedTask = todos.value.find((t) => t.id === params.get("task"));
  const begin = (block?: PlanBlock) => {
    setEditing(block ?? null);
    setTitle(block?.title ?? "");
    setKind(block?.kind ?? "task");
    setTaskId(block?.sourceId ?? "");
    setStart(block?.startLocal ?? "09:00");
    setDuration(String(block?.durationMinutes ?? 60));
    setEditor(true);
    setError("");
    setConfirmOverlap(false);
  };
  const save = () => {
    if (!plan.enabled) {
      setError(
        "Activity editing is currently unavailable. Your draft is retained.",
      );
      return;
    }
    const task = todos.value.find((t) => t.id === taskId);
    const b: PlanBlock = {
      ...editing,
      deleted: false,
      id: editing?.id ?? crypto.randomUUID(),
      date: editing?.date ?? date,
      startLocal: start,
      durationMinutes: Number(duration),
      timeZone: editing?.timeZone ?? timeZone,
      kind,
      title: kind === "task" && task ? task.text : title.trim(),
      sourceId: kind === "task" && task ? task.id : undefined,
      updatedAt: Math.max(now, (editing?.updatedAt ?? 0) + 1),
    };
    if (!validPlanBlock(b)) {
      setError(
        "Choose a title, valid start time and whole-minute duration ending before midnight.",
      );
      return;
    }
    if (kind === "task" && !task) {
      setError("Choose an existing task or select Personal event.");
      return;
    }
    const conflictBlocks: Record<string, PlanBlock> = {
      ...Object.assign(
        {},
        ...[-1, 0, 1].map((delta) => fixedBlocks(shiftDay(b.date, delta))),
      ),
      ...plan.blocks.value,
    };
    const overlapping = Object.values(conflictBlocks).filter(
      (x) => validPlanBlock(x) && conflicts(b, x),
    );
    if (overlapping.length && !confirmOverlap) {
      setError(
        `Overlaps ${overlapping.map((x) => x.title).join(", ")}. Save again to keep both, or change the time.`,
      );
      setConfirmOverlap(true);
      return;
    }
    try {
      plan.blocks.setValue((p) => ({ ...p, [b.id]: b }));
      setEditor(false);
      setMessage("Activity saved on this device.");
    } catch {
      setError("Unable to save. Your draft is retained.");
    }
  };
  const remove = (b: PlanBlock) => {
    plan.blocks.setValue((p) => ({
      ...p,
      [b.id]: {
        ...p[b.id],
        deleted: true,
        updatedAt: Math.max(now, p[b.id].updatedAt + 1),
      },
    }));
    setRemoved(b);
    setMessage("Activity removed. Its task and activity records are retained.");
  };
  const act = (row: AgendaItem, status: RoutineHistory["status"]) => {
    if (!row.occurrence) return;
    const occurrence = row.occurrence;
    routine.history.setValue((p) => ({
      ...p,
      [occurrence.id]: {
        ...occurrence,
        status,
        snoozeUntil:
          status === "snoozed"
            ? Math.max(now, occurrence.scheduledAt) + 15 * 60000
            : undefined,
        completedAt: status === "snoozed" ? undefined : now,
        updatedAt: Math.max(now, (p[occurrence.id]?.updatedAt ?? 0) + 1),
      },
    }));
    setMessage(
      status === "snoozed"
        ? "Reminder moved 15 minutes later."
        : "Routine updated.",
    );
  };
  const undoRoutine = (row: AgendaItem) => {
    routine.history.setValue((p) => ({
      ...p,
      [row.id]: {
        ...p[row.id],
        deleted: true,
        updatedAt: Math.max(now, (p[row.id]?.updatedAt ?? 0) + 1),
      },
    }));
    setMessage("Routine action undone.");
  };
  const assignmentForRow = (row?: AgendaItem) =>
    row && (row.id.startsWith("owner:") || row.id.startsWith("timetable:"))
      ? jobAssignments(
          roadmapForDate(career.value, row.block?.date ?? date)?.execution
            ?.jobPlan,
          row.block?.date ?? date,
        ).find((a) => row.id.endsWith(":" + a.range))
      : undefined;
  const templateLinksForRow = (rowId: string) =>
    expandedTemplateEntries[rowId]?.template.links ?? [];
  const rowHref = (row: AgendaItem) => {
    const assignment = assignmentForRow(row);
    const tplLinks = templateLinksForRow(row.id);
    if (assignment) return assignmentHref(assignment);
    if (tplLinks[0]?.url) return tplLinks[0].url;
    return date !== today && ["task", "event", "study"].includes(row.kind)
      ? `/plan?date=${row.block?.date ?? date}`
      : row.href;
  };
  const renderRow = (row: AgendaItem) => {
    const assignment = assignmentForRow(row);
    const tplLinks = templateLinksForRow(row.id);
    const fixedSchedule =
      row.id.startsWith("owner:") ||
      row.id.startsWith("timetable:") ||
      row.id.startsWith("custom:");
    if (planning && assignment)
      return (
        <li key={row.id} className="min-w-0">
          <JobAssignmentRow
            assignment={assignment}
            evidence={execution.value?.evidenceByItemId?.[assignment.id]}
            recordLink
          />
        </li>
      );
    const content = (
      <>
        {assignment ? (
          <JobAssignmentDetail assignment={assignment} recordLink />
        ) : (
          row.block?.description &&
          (germany?.execution && fixedSchedule ? (
            <RoadmapGuide
              content={row.block.description}
              context={{
                date,
                task:
                  germany?.version === 2
                    ? `fullstack:2026-10-26:day:${date}`
                    : `germany:2026:day:${date}`,
              }}
            />
          ) : (
            <p>{row.block.description}</p>
          ))
        )}
        {tplLinks.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {tplLinks.map((item) => (
              <a
                key={`${item.label}:${item.url}`}
                href={item.url}
                target={item.url.startsWith("https://") ? "_blank" : undefined}
                rel={
                  item.url.startsWith("https://")
                    ? "noopener noreferrer"
                    : undefined
                }
                className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-background px-2.5 py-1 text-[11px] font-medium text-primary hover:border-primary/50"
              >
                {item.label}
                <ArrowUpRight className="h-3 w-3 opacity-70" />
              </a>
            ))}
          </div>
        )}
        {planning && (
          <small>
            {agendaStatus(row, date, today, now)}
            {row.block?.id.startsWith("owner:")
              ? incomeScheduleActive
                ? " · Career plan (IST)"
                : " · Bible timetable (IST)"
              : ""}
          </small>
        )}
        <div className="agenda-actions">
          {!row.done &&
            !row.unavailable &&
            !(
              row.kind === "event" &&
              (row.id.startsWith("owner:") || row.id.startsWith("timetable:"))
            ) &&
            (row.kind === "event" ? (
              <Button
                size="sm"
                variant={planning ? "default" : "outline"}
                disabled={
                  !plan.enabled ||
                  row.id.startsWith("timetable:") ||
                  row.id.startsWith("owner:")
                }
                onClick={() =>
                  plan.blocks.setValue((p) => ({
                    ...p,
                    [row.id]: {
                      ...p[row.id],
                      completedAt: Date.now(),
                      updatedAt: Date.now(),
                    },
                  }))
                }
              >
                Mark done
              </Button>
            ) : row.occurrence?.type === "supplement" ? (
              <Button
                size="sm"
                variant={planning ? "default" : "outline"}
                onClick={() => act(row, "taken")}
              >
                Taken
              </Button>
            ) : (
              <Link className="inline-action" href={rowHref(row)}>
                {row.kind === "meal"
                  ? "Check Health"
                  : date === today
                    ? "Start"
                    : "Open"}
              </Link>
            ))}
          {row.occurrence && !row.done && (
            <details>
              <summary>Routine actions</summary>
              <div className="flex flex-wrap gap-2">
                {row.kind === "meal" && (
                  <Button size="sm" onClick={() => act(row, "done")}>
                    Mark done
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => act(row, "snoozed")}
                >
                  Later · 15 min
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => act(row, "skipped")}
                >
                  Skip
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Food and supplement records are separate.
              </p>
            </details>
          )}
          {row.done && row.occurrence && (
            <Button size="sm" variant="ghost" onClick={() => undoRoutine(row)}>
              Undo
            </Button>
          )}
          {planning &&
            row.block &&
            !row.block.id.startsWith("owner:") &&
            !row.block.id.startsWith("timetable:") &&
            !row.block.id.startsWith("custom:") &&
            plan.enabled && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => begin(row.block)}
                >
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(row.block!)}
                >
                  Remove
                </Button>
              </>
            )}
          {row.unavailable && <Link href="/todo?view=open">Find a task</Link>}
        </div>
      </>
    );
    if (!planning)
      return (
        <TodayAgendaRow
          key={row.id}
          row={row}
          timeZone={
            fixedSchedule ? (row.block?.timeZone ?? "Asia/Kolkata") : timeZone
          }
          outcome={assignment?.outcome}
          evidenceStatus={
            assignment
              ? jobEvidenceStatus(
                  execution.value?.evidenceByItemId?.[assignment.id],
                )
              : undefined
          }
          status={agendaStatus(row, date, today, now)}
          live={date === today && row.id === current?.id}
        >
          {content}
        </TodayAgendaRow>
      );
    return (
      <li key={row.id} className="agenda-row">
        <div className="agenda-time">
          <time>
            {new Intl.DateTimeFormat("en", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
              timeZone: fixedSchedule
                ? (row.block?.timeZone ?? "Asia/Kolkata")
                : timeZone,
            }).format(row.at)}
          </time>
          <small>
            {row.durationMinutes ? `${row.durationMinutes} min` : row.kind}
          </small>
        </div>
        <div className="agenda-body">
          <strong>{row.title}</strong>
          {content}
        </div>
      </li>
    );
  };
  const addUrl = (type: string) =>
    `/log?type=${type}&date=${date}&returnTo=${encodeURIComponent(`${planning ? "/plan" : "/hub"}?date=${date}`)}`;
  if (params.get("setup") === "1")
    return <Questionnaire onComplete={() => router.replace("/hub")} />;
  if (planning && view === "focus")
    return (
      <section className="workspace-panel">
        <h1 className="font-display text-3xl font-semibold">Focus</h1>
        <div className="workspace-heading">
          <h2>
            {work.focus?.label ??
              selectedTask?.text ??
              params.get("label") ??
              "Focused work"}
          </h2>
          <Link href={`/plan?date=${date}`}>Back to plan</Link>
        </div>
        {params.get("task") && !selectedTask ? (
          <p role="alert">
            This task is unavailable. Choose another task in Plan.
          </p>
        ) : (
          <>
            <FocusSprint
              taskId={selectedTask?.id}
              returnTo={`/plan?date=${date}`}
              label={
                selectedTask?.text ?? params.get("label") ?? "Focused work"
              }
            />
            {selectedTask && !selectedTask.done && !work.focus && (
              <Button
                variant="outline"
                onClick={() =>
                  todos.setValue((p) =>
                    p.map((t) =>
                      t.id === selectedTask.id
                        ? { ...t, done: true, completedAt: now }
                        : t,
                    ),
                  )
                }
              >
                Mark task complete
              </Button>
            )}
          </>
        )}
      </section>
    );
  if (isOwner && user && !germany && career.status === "syncing")
    return (
      <p role="status" className="py-8 text-muted-foreground">
        Loading your saved plan…
      </p>
    );
  if (isOwner && user && !germany && career.status === "error")
    return (
      <section className="workspace-panel">
        <h1>Your plan couldn’t load</h1>
        <p>
          Your saved records are still in your account. Try loading them again.
        </p>
        <Button onClick={() => window.location.reload()}>Retry</Button>
      </section>
    );
  const activeSession = Boolean(work.focus || work.study);
  const actionableNext = date === today ? next : undefined;
  const primaryHref = activeSession
    ? work.study && isOwner
      ? "/roadmap"
      : "/plan?view=focus"
    : ((actionableNext ? rowHref(actionableNext) : undefined) ??
      (date === today && pending[0]
        ? `/plan?view=focus&task=${encodeURIComponent(pending[0].id)}`
        : `/plan?date=${date === today && rows.length > 0 && !incomplete.some((row) => row.at + (row.durationMinutes ?? 0) * 60000 > now) ? shiftDay(date, 1) : date}`));
  const primaryLabel = activeSession
    ? "Resume session"
    : actionableNext
      ? actionableNext.kind === "meal"
        ? "Check Health"
        : actionableNext.kind === "supplement"
          ? "Open routine"
          : "Open commitment"
      : date === today && pending[0]
        ? "Start focused work"
        : date === today &&
            rows.length > 0 &&
            !incomplete.some((row) => row.at >= now)
          ? "Plan tomorrow"
          : "Plan this day";
  const formatClock = (at: number) =>
    new Intl.DateTimeFormat("en", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone,
    }).format(at);
  const timelineSession =
    !planning && date === today && activeSession
      ? {
          title:
            work.focus?.label ?? work.study?.chapterTitle ?? "Focused work",
          startedAt: work.focus?.startedAt ?? work.study?.startedAt ?? now,
          href: work.study ? "/roadmap" : "/plan?view=focus",
        }
      : null;
  const nextCard = (() => {
    if (timelineSession) {
      const minutesIn = Math.max(
        0,
        Math.round((now - timelineSession.startedAt) / 60000),
      );
      return {
        kicker: "In session",
        title: timelineSession.title,
        meta: `Started ${formatClock(timelineSession.startedAt)} · ${minutesIn} min`,
        href: timelineSession.href,
        cta: "Resume",
      };
    }
    const row = actionableNext ?? (date !== today ? incomplete[0] : undefined);
    if (row)
      return {
        kicker: current && date === today ? "Now" : "Next",
        title: row.title,
        meta: `${formatClock(row.at)}${
          row.durationMinutes
            ? `–${formatClock(row.at + row.durationMinutes * 60000)}`
            : ""
        } · ${agendaStatus(row, date, today, now)}`,
        href: rowHref(row),
        cta:
          row.kind === "meal"
            ? "Check Health"
            : row.kind === "supplement"
              ? "Open routine"
              : "Open",
      };
    if (date === today && pending[0])
      return {
        kicker: "Next",
        title: pending[0].text,
        meta: `Unscheduled · ${pending[0].priority} · ${pending[0].tag}`,
        href: `/plan?view=focus&task=${encodeURIComponent(pending[0].id)}`,
        cta: "Start focus sprint",
      };
    return {
      kicker: "Today",
      title: "An open day",
      meta: "Schedule a commitment or start a focus sprint.",
      href: `/plan?date=${date}`,
      cta: "Plan this day",
    };
  })();
  const nextActionDuplicatesHeader = primaryHref === nextCard.href;
  return (
    <div className={`daily-workspace${planning ? "" : " nova-today"}`}>
      {planning ? (
        <header className="nova-today-header">
          <div>
            <h1>Plan</h1>
            <DaySelector date={date} today={today} onChange={setDate} />
          </div>
          {plan.enabled && view !== "timetable" && (
            <Button className="nova-primary-action" onClick={() => begin()}>
              Add activity
            </Button>
          )}
        </header>
      ) : (
        <>
          <header className="nova-today-header" data-testid="today-header">
            <div>
              <h1>Today</h1>
              <p>
                <button
                  type="button"
                  className="nova-date-context"
                  aria-label="Choose date"
                  onClick={() => setDatePickerOpen(true)}
                >
                  {new Intl.DateTimeFormat("en-GB", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC",
                  }).format(new Date(date + "T12:00:00Z"))}
                </button>
                <span>
                  {" "}
                  · {timeZone === "Asia/Calcutta" ? "Asia/Kolkata" : timeZone}
                  {date !== today ? " · Selected day" : ""}
                </span>
              </p>
            </div>
            <Link className="nova-primary-action" href={primaryHref}>
              {primaryLabel}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </header>
        </>
      )}
      {!planning && date === today && <TodaySetupCard />}
      {planning && incomeScheduleActive && (
        <section
          className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-1"
          aria-label="Income-first plan"
        >
          <h2 className="font-semibold">
            Income-first plan · 32 hours per full week
          </h2>
          <p className="text-sm text-muted-foreground">
            Six hours Monday–Friday, two hours Saturday, Sunday off. Interviews
            and paid work replace preparation. Earlier dates retain their
            recorded schedule.
          </p>
        </section>
      )}
      {!planning && (
        <div
          className={
            isOwner || hasCareerRecords
              ? "grid gap-4 lg:grid-cols-[1.15fr_1fr] items-start"
              : "grid gap-4 lg:grid-cols-2 items-start"
          }
        >
          <div className="space-y-4 min-w-0">
            <section
              className="nova-next-card"
              data-testid="today-next-action"
              aria-label="Now and next"
            >
              <div className="nova-next-body">
                <p className="nova-next-kicker">{nextCard.kicker}</p>
                <strong>{nextCard.title}</strong>
                <small>{nextCard.meta}</small>
              </div>
              {!nextActionDuplicatesHeader && (
                <Link className="nova-next-cta" href={nextCard.href}>
                  {nextCard.cta}
                </Link>
              )}
            </section>

            <section
              aria-label="Daily and weekly progress"
              className="rounded-2xl border border-border/70 bg-card/90 p-4 space-y-3.5"
            >
              <ProgressBar
                label="Today's execution progress"
                value={completed.length}
                max={Math.max(1, completed.length + incomplete.length)}
                unit="blocks"
                tone="primary"
              />
              {(isOwner || hasCareerRecords) && (
                <div className="grid grid-cols-2 gap-3 pt-0.5">
                  <ProgressBar
                    label="Applications (wk)"
                    value={careerStats.applications}
                    max={15}
                    tone="primary"
                    compact
                  />
                  <ProgressBar
                    label="Warm outreach (wk)"
                    value={careerStats.outreaches}
                    max={10}
                    tone="sky"
                    compact
                  />
                  <ProgressBar
                    label="Contracts (wk)"
                    value={careerStats.proposals}
                    max={5}
                    tone="amber"
                    compact
                  />
                  <ProgressBar
                    label="Interviews (wk)"
                    value={careerStats.interviews}
                    max={2}
                    tone="emerald"
                    compact
                  />
                </div>
              )}
              {sprintDay && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold text-primary">
                      {sprintDay.date} Focus:
                    </span>{" "}
                    <span className="text-foreground font-medium">
                      {sprintDay.build}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {sprintDay.links.slice(0, 2).map((linkItem) => (
                      <a
                        key={linkItem.url}
                        href={linkItem.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-background px-2.5 py-1 text-[11px] font-medium hover:border-primary/50 hover:text-primary"
                      >
                        <BookOpen className="h-3 w-3 text-primary" />
                        {linkItem.label}
                        <ArrowUpRight className="h-3 w-3 opacity-60" />
                      </a>
                    ))}
                    <Link
                      href="/roadmap?view=interview"
                      className="inline-flex items-center gap-1 rounded-lg border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/15"
                    >
                      Full roadmap
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              )}
            </section>
          </div>

          <div className="min-w-0">
            {isOwner || hasCareerRecords ? (
              <CareerNextActions date={date} />
            ) : (
              (() => {
                const metric = metricFor(prefs);
                const todayVal = goalStore.value.metricByDay?.[date] ?? 0;
                const milestones = milestonesFor(
                  goalStore.value,
                  prefs.goalCategory,
                );
                const milestonesDone = milestones.filter((m) => m.done).length;
                const nextMilestone = milestones.find((m) => !m.done)?.title;
                return (
                  <section
                    aria-label="Personal goal focus"
                    className="rounded-2xl border border-border/70 bg-card/90 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                          <Target className="h-3.5 w-3.5" /> Personal Goal
                        </p>
                        <h2 className="font-display text-base font-semibold truncate mt-0.5">
                          {displayGoalTitle(prefs)}
                        </h2>
                      </div>
                      <Link
                        href="/plan?view=timetable"
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-border/70 bg-background px-2.5 text-xs font-medium text-foreground hover:border-primary/50"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Edit timetable
                      </Link>
                    </div>
                    <ProgressBar
                      label={metric.label}
                      value={todayVal}
                      max={metric.target}
                      tone="emerald"
                    />
                    {nextMilestone && (
                      <p className="text-xs text-muted-foreground">
                        Next milestone ({milestonesDone}/{milestones.length}):{" "}
                        <span className="text-foreground font-medium">
                          {nextMilestone}
                        </span>
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          goalStore.setValue((prev) => ({
                            ...prev,
                            metricByDay: {
                              ...(prev.metricByDay ?? {}),
                              [date]: (prev.metricByDay?.[date] ?? 0) + 1,
                            },
                          }))
                        }
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" /> +1 {metric.label}
                      </Button>
                      <Link
                        href="/goal"
                        className="inline-flex min-h-9 items-center rounded-lg border border-border/70 bg-background px-3 text-xs font-medium text-foreground hover:border-primary/40"
                      >
                        Goals &amp; milestones
                      </Link>
                      <Link
                        href="/motivation"
                        className="inline-flex min-h-9 items-center rounded-lg border border-border/70 bg-background px-3 text-xs font-medium text-foreground hover:border-primary/40"
                      >
                        Motivation
                      </Link>
                    </div>
                  </section>
                );
              })()
            )}
          </div>
        </div>
      )}
      <MetricSummary
        metric="focus"
        endDate={date}
        context={date === today ? "today" : date}
        className="mt-4 mb-1.5"
      />
      {!planning && (
        <WeekDateStrip date={date} today={today} onChange={setDate} />
      )}

      {planning && (
        <nav className="workspace-views" aria-label="Planning views">
          {[
            ["day", "Activities"],
            ["week", "Week"],
            ["timetable", "Custom Timetable"],
          ].map(([id, label]) => (
            <Link
              key={id}
              aria-current={view === id ? "page" : undefined}
              href={
                id === "tasks"
                  ? "/todo"
                  : id === "goal"
                    ? "/goal"
                    : `/plan?view=${id}&date=${date}`
              }
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
      {planning && view === "timetable" && <TimetableEditor />}
      {planning && !plan.enabled && (
        <p className="workspace-notice">
          Activity editing is currently unavailable. You can view your agenda in
          Today.
        </p>
      )}
      {planning && (
        <div className="workspace-child-links">
          <Link href="/todo">Tasks</Link>
          <Link href="/goal">Goals</Link>
          <Link href={`/plan?view=focus&date=${date}`}>Focus</Link>
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {(plan.blocks.status === "error" || plan.days.status === "error") && (
        <p role="alert">
          Planning changes are stored on this device; cloud sync needs
          attention. Export a backup in Settings.
        </p>
      )}
      {removed && (
        <Button
          variant="outline"
          onClick={() => {
            plan.blocks.setValue((p) =>
              p[removed.id]?.deleted
                ? {
                    ...p,
                    [removed.id]: {
                      ...removed,
                      deleted: false,
                      updatedAt: Math.max(now, p[removed.id].updatedAt + 1),
                    },
                  }
                : p,
            );
            setRemoved(null);
            setMessage("Activity restored.");
          }}
        >
          Undo removed activity
        </Button>
      )}
      {view !== "timetable" && (
      <div className={`daily-agenda-layout${planning ? " is-planning" : ""}`}>
        {planningWeek ? (
          <section
            className="workspace-panel"
            data-testid="plan-week-agenda"
            aria-label={jobDays.length ? "Job timetable" : "Weekly timetable"}
          >
            <h2>Weekly timetable</h2>
            <p
              className="mb-4 text-sm text-muted-foreground"
              aria-label="Timetable dates"
            >
              {weekStart} – {shiftDay(weekStart, 6)} ·{" "}
              {timeZone === "Asia/Kolkata" ? "IST" : timeZone}
            </p>
            {jobDays.length || frame.length ? (
              <TimetableWeek
                days={weekRows.filter(
                  (day) => day.rows.length || weekFrames[day.date]?.length,
                )}
                selectedDate={date}
                frames={weekFrames}
                renderRow={renderRow}
                renderProgress={(day) => (
                  <JobProgressLabel
                    assignments={jobAssignments(
                      roadmapForDate(career.value, day)?.execution?.jobPlan,
                      day,
                    )}
                    entries={execution.value?.evidenceByItemId}
                  />
                )}
              />
            ) : hasAgenda ? (
              <div className="plan-week-days">
                {weekRows.map(({ date: day, rows: dayRows }) =>
                  dayRows.length ? (
                    <section key={day} aria-label={`Activities for ${day}`}>
                      <h3 className="font-display text-lg font-semibold">
                        {new Intl.DateTimeFormat("en-GB", {
                          weekday: "long",
                          day: "numeric",
                          month: "short",
                          timeZone: "UTC",
                        }).format(new Date(day + "T12:00:00Z"))}
                      </h3>
                      <ol className="agenda-list">{dayRows.map(renderRow)}</ol>
                    </section>
                  ) : null,
                )}
              </div>
            ) : (
              <p className="workspace-empty">
                No activities in this week. Add an activity to begin.
              </p>
            )}
          </section>
        ) : (
          <section
            className="workspace-panel"
            data-testid="day-agenda"
            aria-label={
              planning && jobDays.length ? "Job timetable" : undefined
            }
          >
            <div className={planning ? "workspace-heading" : "sr-only"}>
              {planning && (
                <div>
                  <h2>Daily timetable</h2>
                  <p>
                    {frame.length
                      ? frame.some((block) => block.kind === "study")
                        ? incomeScheduleActive
                          ? "07:00 start · Career work blocks · IST"
                          : "07:00 start · Two study windows · IST"
                        : "Sunday off · Personal routine · IST"
                      : "Your commitments, in time order"}
                  </p>
                </div>
              )}
            </div>
            {timelineSession && (
              <ol className="agenda-list nova-timeline-session">
                <li
                  className="nova-agenda-row"
                  data-testid="today-session-block"
                >
                  <div className="nova-agenda-time">
                    <time
                      dateTime={new Date(
                        timelineSession.startedAt,
                      ).toISOString()}
                    >
                      {formatClock(timelineSession.startedAt)}
                    </time>
                    <small>
                      {Math.max(
                        0,
                        Math.round((now - timelineSession.startedAt) / 60000),
                      )}{" "}
                      min
                    </small>
                  </div>
                  <div className="nova-agenda-body">
                    <strong>{timelineSession.title}</strong>
                    <small>
                      In session · started{" "}
                      {formatClock(timelineSession.startedAt)}
                    </small>
                    <div className="agenda-actions">
                      <Link
                        className="inline-action"
                        href={timelineSession.href}
                      >
                        Resume
                      </Link>
                    </div>
                  </div>
                </li>
              </ol>
            )}
            {incomplete.length || frame.length ? (
              planning || frame.length ? (
                <TimetableAgenda
                  date={date}
                  rows={incomplete}
                  frame={frame}
                  renderRow={renderRow}
                />
              ) : (
                <div className="nova-agenda-groups">
                  {(["Morning", "Afternoon", "Evening"] as const).map(
                    (period) => {
                      const items = incomplete.filter(
                        (row) => agendaPeriod(row.at, timeZone) === period,
                      );
                      return items.length ? (
                        <section
                          className="nova-agenda-group"
                          key={period}
                          aria-label={period}
                        >
                          <h3>{period}</h3>
                          <ol className="agenda-list">
                            {items.map(renderRow)}
                          </ol>
                        </section>
                      ) : null;
                    },
                  )}
                </div>
              )
            ) : (
              <p className="workspace-empty">
                {planning
                  ? "No activities for this date. Add an activity to begin."
                  : "No timed commitments for this day. Schedule an activity in Plan."}
              </p>
            )}
            {completed.length > 0 && (
              <details>
                <summary>{completed.length} completed or skipped</summary>
                <ol className="agenda-list">{completed.map(renderRow)}</ol>
              </details>
            )}
          </section>
        )}
      </div>
      )}
      {!planning && pending.length > 0 && (
        <section className="nova-open-tasks" data-testid="today-open-tasks">
          <h2>Open tasks</h2>
          <ul>
            {pending.slice(0, 3).map((task) => (
              <li key={task.id}>
                <Link
                  href={`/plan?view=focus&task=${encodeURIComponent(task.id)}`}
                >
                  {task.text}
                </Link>
                <small>
                  {task.priority} · {task.tag}
                </small>
              </li>
            ))}
          </ul>
          {pending.length > 3 && (
            <Link className="inline-action" href="/todo?view=open">
              {pending.length - 3} more in Tasks
            </Link>
          )}
        </section>
      )}
      {!planning && (
        <>
          <section
            aria-label="Google Health Connect snapshot"
            className="mt-6 rounded-2xl border border-border/70 bg-card/90 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-500" />
                <h2 className="font-display text-sm font-semibold">
                  Google Health · {date}
                </h2>
              </div>
              <Link
                href={
                  healthSummary.connectedDevice
                    ? `/health?date=${date}`
                    : `/health?view=connections&date=${date}`
                }
                className="text-xs font-medium text-primary hover:underline"
              >
                {healthSummary.connectedDevice
                  ? "Open Health graphs →"
                  : "Connect Google Health →"}
              </Link>
            </div>
            {healthSummary.summary.todaySteps !== null ||
            healthSummary.summary.todayCaloriesConsumed !== null ||
            healthSummary.summary.todaySleepMinutes !== null ||
            healthSummary.summary.todayExerciseMinutes !== null ||
            healthSummary.summary.latestWeight?.value != null ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-1">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Footprints className="h-3.5 w-3.5 text-emerald-500" /> Steps
                  </span>
                  <p className="font-display text-base font-bold tabular-nums">
                    {healthSummary.summary.todaySteps !== null
                      ? `${healthSummary.summary.todaySteps.toLocaleString()} / ${(prefs.stepGoal ?? 8000).toLocaleString()}`
                      : `— / ${(prefs.stepGoal ?? 8000).toLocaleString()}`}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-1">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Utensils className="h-3.5 w-3.5 text-amber-500" /> Food kcal
                  </span>
                  <p className="font-display text-base font-bold tabular-nums">
                    {healthSummary.summary.todayCaloriesConsumed !== null
                      ? `${Math.round(healthSummary.summary.todayCaloriesConsumed)} / ${prefs.calorieBudget ?? 2000}`
                      : `— / ${prefs.calorieBudget ?? 2000}`}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-1">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Moon className="h-3.5 w-3.5 text-violet-500" /> Sleep
                  </span>
                  <p className="font-display text-base font-bold tabular-nums">
                    {healthSummary.summary.todaySleepMinutes !== null
                      ? `${(healthSummary.summary.todaySleepMinutes / 60).toFixed(1)}h`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-1">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Activity className="h-3.5 w-3.5 text-amber-500" /> Exercise
                  </span>
                  <p className="font-display text-base font-bold tabular-nums">
                    {healthSummary.summary.todayExerciseMinutes !== null
                      ? `${healthSummary.summary.todayExerciseMinutes}m`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-1">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Scale className="h-3.5 w-3.5 text-sky-500" /> Weight
                  </span>
                  <p className="font-display text-base font-bold tabular-nums">
                    {healthSummary.summary.latestWeight?.value != null
                      ? displayWeight(
                          healthSummary.summary.latestWeight.value,
                          prefs.weightUnit,
                        )
                      : "—"}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-muted-foreground">
                No synced vitals recorded for {date}. Pair Google Health Connect
                on your phone to sync steps, sleep, workouts, and weight
                automatically.
              </p>
            )}
          </section>

          <section className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              className="inline-flex min-h-10 items-center rounded-xl border border-border/70 bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-accent/50"
              href={addUrl("task")}
            >
              + Add task
            </Link>
              <Link
                className="inline-flex min-h-10 items-center rounded-xl border border-border/70 bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-accent/50"
                href={addUrl("note")}
              >
                + Reflection note
              </Link>
            <Link
              className="inline-flex min-h-10 items-center rounded-xl border border-border/70 bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-accent/50"
              href={`/log?view=journal&date=${date}`}
            >
              Daily reflection →
            </Link>
            <Link
              className="inline-flex min-h-10 items-center rounded-xl border border-border/70 bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-accent/50"
              href={`/review?date=${date}`}
            >
              Weekly review →
            </Link>
          </section>

          {modules.value.habits && date === today && (
            <details className="daily-utilities">
              <summary>Habits</summary>
              <HabitChecklist />
            </details>
          )}
        </>
      )}
      <Modal
        open={datePickerOpen}
        onClose={() => setDatePickerOpen(false)}
        title="Choose date"
      >
        <DaySelector
          date={date}
          today={today}
          onChange={(day) => {
            setDate(day);
            setDatePickerOpen(false);
          }}
        />
      </Modal>
      <Modal
        open={editor && plan.enabled}
        onClose={() => {
          const changed =
            title !== (editing?.title ?? "") ||
            taskId !== (editing?.sourceId ?? "") ||
            start !== (editing?.startLocal ?? "09:00") ||
            duration !== String(editing?.durationMinutes ?? 60) ||
            kind !== (editing?.kind ?? "task");
          if (changed && !window.confirm("Discard the unsaved activity?"))
            return;
          setEditor(false);
        }}
        title={editing ? "Edit activity" : "Add activity"}
      >
        <form
          className="capture-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label className="field-label">
            Activity
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as PlanBlock["kind"]);
                setConfirmOverlap(false);
              }}
            >
              {[
                ["task", "Task"],
                ["study", "Focus / Study"],
                ["exercise", "Movement / Health"],
                ["event", "Personal event"],
              ].map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {kind === "task" ? (
            <label className="field-label">
              Link task
              <select
                aria-label="Link task"
                value={taskId}
                onChange={(e) => {
                  setTaskId(e.target.value);
                  setConfirmOverlap(false);
                }}
              >
                <option value="">Choose a task</option>
                {todos.value
                  .filter((t) => !t.done)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.text}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <label className="field-label">
              Title
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={500}
              />
            </label>
          )}
          <p>
            {editing?.date ?? date} · {editing?.timeZone ?? timeZone}
          </p>
          <label className="field-label">
            Start time
            <Input
              aria-label="Start time"
              type="time"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setConfirmOverlap(false);
              }}
            />
          </label>
          <label className="field-label">
            Duration (minutes)
            <Input
              type="number"
              aria-label="Duration (minutes)"
              min="1"
              max="1440"
              value={duration}
              onChange={(e) => {
                setDuration(e.target.value);
                setConfirmOverlap(false);
              }}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <Button type="submit">
            {confirmOverlap ? "Save activity with overlap" : "Save activity"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
