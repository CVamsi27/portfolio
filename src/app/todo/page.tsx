"use client";
import { useWorkspaceView } from "@/lib/use-workspace-view";

import { useMemo, useState } from "react";
import Link from "next/link";
import { planningCanEdit, validDay } from "@/lib/day-plan";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import Modal from "@/components/trackers/Modal";
import ActionMenu from "@/components/trackers/ActionMenu";
import PersonalShell from "@/components/trackers/PersonalShell";
import ChapterBreadcrumb from "@/components/trackers/ChapterBreadcrumb";
import MetricSummary from "@/components/progress/MetricSummary";
import ProgressBar from "@/components/charts/ProgressBar";
import WorkspaceViews from "@/components/daily/WorkspaceViews";
import Segmented from "@/components/trackers/Segmented";
import EmptyState from "@/components/trackers/EmptyState";
import RequireAuth from "@/components/auth/RequireAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SyncBadge } from "@/components/auth/AuthButton";
import {
  type Todo,
  type TodoPriority,
  type TodoTag,
  TAG_COLORS,
  TODO_PRIORITIES,
  TODO_TAGS,
  calculateStreak,
  dateKey,
} from "@/lib/trackers";
import { useLocalDayKey } from "@/lib/use-local-day";
import { useHydrated } from "@/lib/use-hydrated";
import {
  useMigrateTodos,
  useTodos,
  useGoalState,
  newTodo,
} from "@/lib/tracker-store";
import { cn } from "@/lib/utils";
import {
  CalendarDays,
  Check,
  ListChecks,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from "lucide-react";

type View = "today" | "tomorrow" | "upcoming" | "open" | "done";

const tomorrowKey = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return dateKey(d);
};

const PRIORITY_RANK: Record<TodoPriority, number> = {
  P1: 0,
  P2: 1,
  P3: 2,
};

/** P1 first, then overdue work, then the nearest due date. */
function sortTasks(list: Todo[], today: string): Todo[] {
  return [...list].sort((a, b) => {
    const aOverdue = a.date < today ? -1 : 0;
    const bOverdue = b.date < today ? -1 : 0;
    return (
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      aOverdue - bOverdue ||
      a.date.localeCompare(b.date)
    );
  });
}

export default function TodoPage() {
  useMigrateTodos();
  const { value: todos, setValue: setTodos, status } = useTodos();
  const goal = useGoalState();
  const milestones = Object.values(
    goal.value.milestonesByCategory ?? {},
  ).flat();
  const safe = useMemo(() => todos ?? [], [todos]);

  const [text, setText] = useState("");
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureMessage, setCaptureMessage] = useState("");
  const [dueDate, setDueDate] = useState<string>();
  const [search, setSearch] = useState("");
  const [removedTasks, setRemovedTasks] = useState<Todo[]>([]);
  const [priority, setPriority] = useState<TodoPriority>("P2");
  const [tag, setTag] = useState<TodoTag>("Personal");
  const [view, setView] = useWorkspaceView<View>(
    ["today", "tomorrow", "upcoming", "open", "done"],
    "today",
  );
  const [tagFilter, setTagFilter] = useState<TodoTag | "all">("all");
  const [priorityFilter, setPriorityFilter] = useState<TodoPriority | "all">(
    "all",
  );
  const filtered = Boolean(
    search.trim() || tagFilter !== "all" || priorityFilter !== "all",
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");

  const hydrated = useHydrated();
  const today = useLocalDayKey();
  const tomorrow = useLocalDayKey(1);

  const overdueTasks = useMemo(
    () => safe.filter((t) => t.date < today && !t.done),
    [safe, today],
  );

  const visible = useMemo(() => {
    let list: Todo[];
    if (view === "today")
      list = safe.filter((t) => t.date === today && !t.done);
    else if (view === "tomorrow")
      list = safe.filter((t) => t.date === tomorrow && !t.done);
    else if (view === "upcoming")
      list = safe.filter((t) => t.date > tomorrow && !t.done);
    else if (view === "open") list = safe.filter((t) => !t.done);
    else list = safe.filter((t) => t.done);
    if (tagFilter !== "all") list = list.filter((t) => t.tag === tagFilter);
    if (priorityFilter !== "all")
      list = list.filter((t) => t.priority === priorityFilter);
    if (search.trim())
      list = list.filter((t) =>
        t.text.toLowerCase().includes(search.trim().toLowerCase()),
      );
    return sortTasks(list, today);
  }, [safe, view, tagFilter, priorityFilter, search, today, tomorrow]);

  const overdueVisible = useMemo(() => {
    let list = overdueTasks;
    if (tagFilter !== "all") list = list.filter((t) => t.tag === tagFilter);
    if (priorityFilter !== "all")
      list = list.filter((t) => t.priority === priorityFilter);
    if (search.trim())
      list = list.filter((t) =>
        t.text.toLowerCase().includes(search.trim().toLowerCase()),
      );
    return sortTasks(list, today);
  }, [overdueTasks, tagFilter, priorityFilter, search, today]);

  const legacyPlanTasks = useMemo(
    () => safe.filter((t) => t.id.startsWith("t_100day_") && !t.done),
    [safe],
  );

  const todayList = safe.filter((t) =>
    t.done
      ? Boolean(t.completedAt && dateKey(new Date(t.completedAt)) === today)
      : t.date <= today,
  );
  const doneToday = todayList.filter((t) => t.done).length;
  const openToday = todayList.filter((t) => !t.done).length;
  const pct = todayList.length
    ? Math.round((doneToday / todayList.length) * 100)
    : 0;
  const streak = calculateStreak(
    Object.entries(
      safe.reduce<Record<string, number>>((acc, t) => {
        if (t.done && t.completedAt) {
          const k = dateKey(new Date(t.completedAt));
          acc[k] = (acc[k] ?? 0) + 1;
        }
        return acc;
      }, {}),
    )
      .filter(([, n]) => n > 0)
      .map(([k]) => k),
  );

  const add = () => {
    const v = text.trim();
    if (!v) return;
    const date = dueDate || today;
    if (!validDay(date)) return;
    setTodos([...safe, newTodo(v, { date, priority, tag })]);
    setText(""); // keep focus for chained entry
    setCaptureMessage(`Added: ${v}`);
  };

  const toggle = (id: string) =>
    setTodos(
      safe.map((t) =>
        t.id === id
          ? {
              ...t,
              done: !t.done,
              completedAt: !t.done ? Date.now() : undefined,
            }
          : t,
      ),
    );

  const remove = (id: string) => {
    setRemovedTasks(safe.filter((t) => t.id === id));
    setTodos((previous) => previous.filter((t) => t.id !== id));
  };
  const undoRemoval = () => {
    setTodos((previous) => [
      ...previous,
      ...removedTasks.filter((t) => !previous.some((p) => p.id === t.id)),
    ]);
    setRemovedTasks([]);
  };

  const cyclePriority = (t: Todo) => {
    const order: TodoPriority[] = ["P1", "P2", "P3"];
    const next = order[(order.indexOf(t.priority) + 1) % 3];
    setTodos(safe.map((x) => (x.id === t.id ? { ...x, priority: next } : x)));
  };

  const saveEdit = (id: string) => {
    const v = editDraft.trim();
    if (v) setTodos(safe.map((t) => (t.id === id ? { ...t, text: v } : t)));
    setEditingId(null);
  };

  const clearDone = () => {
    setRemovedTasks(safe.filter((t) => t.done));
    setTodos((previous) => previous.filter((t) => !t.done));
  };

  // Push all overdue tasks to today
  const [reschedulePreview, setReschedulePreview] = useState(false);
  const rescheduleOverdue = () =>
    setTodos(
      safe.map((t) => (t.date < today && !t.done ? { ...t, date: today } : t)),
    );

  const [legacyCleanupOpen, setLegacyCleanupOpen] = useState(false);
  const removeLegacyPlanTasks = () => {
    const ids = new Set(legacyPlanTasks.map((t) => t.id));
    setRemovedTasks(legacyPlanTasks);
    setTodos((previous) => previous.filter((t) => !ids.has(t.id)));
    setLegacyCleanupOpen(false);
  };

  const renderTaskList = (list: Todo[]) => (
    <ul className="space-y-2">
      {list.map((t) => (
        <li
          key={t.id}
          className={cn(
            "task-row group flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors",
            t.done
              ? "border-emerald-500/30 bg-emerald-500/5"
              : t.date < today
                ? "border-rose-500/30 bg-rose-500/5 hover:border-rose-500/50"
                : "border-border/60 hover:border-primary/30",
          )}
        >
          <button
            onClick={() => toggle(t.id)}
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-md border text-xs transition-all active:scale-90",
              t.done
                ? "border-emerald-500 bg-emerald-500 text-white"
                : "border-muted-foreground/50",
            )}
            aria-pressed={t.done}
            aria-label={
              t.done
                ? `Mark "${t.text}" not done`
                : `Mark "${t.text}" done`
            }
          >
            {t.done ? <Check className="h-3 w-3" /> : ""}
          </button>

          {editingId === t.id ? (
            <div className="order-last grid w-full min-w-0 gap-2 sm:order-none sm:w-auto sm:flex-1 sm:grid-cols-2">
              <Input
                aria-label="Edit task name"
                className="min-h-11 flex-1"
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveEdit(t.id);
                  if (e.key === "Escape") setEditingId(null);
                }}
                autoFocus
              />
              <label className="field-label">
                Goal milestone
                <select
                  aria-label="Goal milestone"
                  value={t.milestoneId ?? ""}
                  onChange={(e) =>
                    setTodos((p) =>
                      p.map((item) =>
                        item.id === t.id
                          ? {
                              ...item,
                              milestoneId: e.target.value || undefined,
                            }
                          : item,
                      ),
                    )
                  }
                >
                  <option value="">No milestone</option>
                  {milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs">
                Due date
                <Input
                  type="date"
                  aria-label={`Due date for ${t.text}`}
                  value={t.date}
                  onChange={(e) => {
                    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) return;
                    setTodos((previous) =>
                      previous.map((item) =>
                        item.id === t.id
                          ? { ...item, date: e.target.value }
                          : item,
                      ),
                    );
                    setEditingId(null);
                  }}
                />
              </label>
            </div>
          ) : (
            <button
              onClick={() => {
                setEditingId(t.id);
                setEditDraft(t.text);
              }}
              className={cn(
                "task-name min-w-0 min-h-11 flex-1 break-words text-left",
                t.done && "line-through opacity-60",
              )}
              title="Click to edit"
            >
              {t.text}
            </button>
          )}

          {/* Overdue badge */}
          {!t.done && t.date < today && (
            <span className="shrink-0 rounded-full border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-xs font-semibold text-rose-500">
              Overdue
            </span>
          )}

          <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
            {t.date === today ? "" : t.date.slice(5)}
          </span>

          <ActionMenu label={`Actions for ${t.text}`}>
            {!t.done &&
              planningCanEdit(
                isSupabaseConfigured(),
                process.env.NEXT_PUBLIC_DAILY_PLAN_ENABLED,
              ) && (
                <Link
                  className="inline-action task-schedule order-last w-full sm:order-none sm:w-auto"
                  href={`/plan?schedule=${encodeURIComponent(t.id)}&date=${t.date < today ? today : t.date}`}
                >
                  Schedule
                </Link>
              )}

            <button
              onClick={() => cyclePriority(t)}
              aria-label="Cycle priority"
              className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-bold transition-colors hover:bg-accent"
              title="Click to cycle priority"
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  TODO_PRIORITIES.find((p) => p.id === t.priority)?.dot,
                )}
              />
              {t.priority}
            </button>

            {!t.done ? (
              <Link
                href={`/plan?task=${encodeURIComponent(t.id)}#focus-sprint`}
                title={`Focus on "${t.text}"`}
                aria-label={`Focus on "${t.text}"`}
                className="inline-flex h-11 w-11 items-center justify-center shrink-0 text-muted-foreground transition-colors hover:text-primary sm:opacity-0 sm:group-hover:opacity-100"
              >
                <Play className="h-3.5 w-3.5" />
              </Link>
            ) : null}

            <button
              onClick={() => remove(t.id)}
              aria-label="Delete task"
              className="inline-flex h-11 w-11 items-center justify-center shrink-0 text-muted-foreground transition-colors hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </ActionMenu>
        </li>
      ))}
    </ul>
  );

  // Date-derived labels need the device clock, which the server cannot know.
  // Mirror DailyWorkspace: first paint renders a status line, the workspace
  // mounts with the device day after hydration.
  if (!hydrated) {
    return (
      <RequireAuth>
        <PersonalShell
          icon="todo"
          title="Tasks"
          subtitle={null}
          breadcrumb={
            <ChapterBreadcrumb href="/plan" label="Plan" current="Tasks" />
          }
          badge={<SyncBadge status={status} />}
        >
          <p role="status">Loading your tasks…</p>
        </PersonalShell>
      </RequireAuth>
    );
  }

  return (
    <RequireAuth>
      <PersonalShell
        icon="todo"
        title="Tasks"
        subtitle={null}
        breadcrumb={
          <ChapterBreadcrumb href="/plan" label="Plan" current="Tasks" />
        }
        context={<MetricSummary metric="tasks" context="today" />}
        badge={<SyncBadge status={status} />}
        actions={{
          primary: (
            <Button
              onClick={() => {
                setCaptureOpen(true);
                setCaptureMessage("");
              }}
            >
              Add task
            </Button>
          ),
        }}
      >
        <section className="rounded-2xl border border-border/70 bg-card/90 p-4">
          <ProgressBar
            label={`Today's tasks (${today})`}
            value={safe.filter((t) => t.date === today && t.done).length}
            max={Math.max(1, safe.filter((t) => t.date === today).length)}
            unit="done"
            tone="emerald"
            hint={
              overdueTasks.length > 0
                ? `${overdueTasks.length} overdue task(s) need rescheduling or completion.`
                : "Zero overdue tasks."
            }
          />
        </section>
        {removedTasks.length > 0 && (
          <p
            role="status"
            className="flex flex-wrap items-center gap-3 text-sm"
          >
            {removedTasks.length} task(s) removed.
            <Button
              variant="outline"
              onClick={undoRemoval}
              aria-label="Undo task deletion"
            >
              Undo deletion
            </Button>
          </p>
        )}
        <Modal
          open={reschedulePreview}
          onClose={() => setReschedulePreview(false)}
          title="Move overdue tasks to today"
        >
          <p>
            {overdueTasks.length} pending tasks will move to {today}. Completed
            tasks stay unchanged.
          </p>
          <ul>
            {overdueTasks.map((t) => (
              <li key={t.id}>
                {t.text} · {t.date} → {today}
              </li>
            ))}
          </ul>
          <Button
            onClick={() => {
              rescheduleOverdue();
              setReschedulePreview(false);
            }}
          >
            Confirm reschedule
          </Button>
        </Modal>
        <Modal
          open={legacyCleanupOpen}
          onClose={() => setLegacyCleanupOpen(false)}
          title="Remove old 100-day plan tasks"
        >
          <p>
            This removes {legacyPlanTasks.length} unfinished task
            {legacyPlanTasks.length === 1 ? "" : "s"} left by the previous
            100-day planner. Your personal tasks and the current career plan
            stay in place.
          </p>
          <p className="text-sm text-muted-foreground">
            You can undo this immediately from the task list after removing.
          </p>
          <Button variant="destructive" onClick={removeLegacyPlanTasks}>
            Remove {legacyPlanTasks.length} old task
            {legacyPlanTasks.length === 1 ? "" : "s"}
          </Button>
        </Modal>
        {legacyPlanTasks.length > 0 && (
          <div
            data-testid="legacy-plan-cleanup"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/8 px-3 py-2.5"
          >
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              {legacyPlanTasks.length} unfinished task
              {legacyPlanTasks.length === 1 ? "" : "s"} from the old 100-day
              planner {legacyPlanTasks.length === 1 ? "is" : "are"} still in
              your task data.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLegacyCleanupOpen(true)}
            >
              Clean up old tasks
            </Button>
          </div>
        )}
        {/* ── Quick add ── */}
        <Modal
          title="Add task"
          open={captureOpen}
          onClose={() => {
            if (text.trim() && !window.confirm("Discard the unsaved task?"))
              return;
            setText("");
            setCaptureOpen(false);
          }}
        >
          <Card variant="dossier" id="todo-list">
            <CardContent className="space-y-3 p-5">
              <div className="flex gap-2">
                <Input
                  aria-label="New task"
                  placeholder="What needs to get done?"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && add()}
                />
                <Button onClick={add} disabled={!text.trim()}>
                  <Plus className="mr-1 h-4 w-4" /> Save task
                </Button>
              </div>
              <label className="field-label">
                Due date
                <Input
                  type="date"
                  value={dueDate || today}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </label>
              {captureMessage && <p role="status">{captureMessage}</p>}
              <details className="task-options">
                <summary>
                  Task options · {priority} · {tag}
                </summary>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Segmented
                    label="Priority"
                    variant="soft"
                    options={TODO_PRIORITIES.map((p) => ({
                      value: p.id,
                      label: p.id,
                    }))}
                    value={priority}
                    onChange={setPriority}
                  />
                  <Segmented
                    label="Tag"
                    variant="soft"
                    options={TODO_TAGS.map((t) => ({ value: t, label: t }))}
                    value={tag}
                    onChange={setTag}
                  />
                </div>
              </details>
            </CardContent>
          </Card>{" "}
        </Modal>

        {/* ── Views + tag filter ── */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <WorkspaceViews
            label="Task view"
            views={[
              { id: "today", label: "Today" },
              { id: "open", label: "Open" },
              { id: "done", label: "Completed" },
            ]}
            value={view}
            onChange={setView}
          />
        </div>
        {safe.length > 0 && (
          <details className="workspace-disclosure">
            <summary>Filters</summary>
            <label className="field-label">
              Task dates
              <select
                value={view}
                onChange={(event) => setView(event.target.value as View)}
              >
                <option value="today">Today</option>
                <option value="tomorrow">Tomorrow</option>
                <option value="upcoming">Upcoming</option>
                <option value="open">All open</option>
                <option value="done">Completed</option>
              </select>
            </label>
            <div className="task-filter-grid">
              <label>
                Search tasks
                <Input
                  aria-label="Search tasks"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search this view"
                />
              </label>
              <label>
                Priority
                <select
                  aria-label="Filter by priority"
                  value={priorityFilter}
                  onChange={(e) =>
                    setPriorityFilter(e.target.value as TodoPriority | "all")
                  }
                >
                  <option value="all">All priorities</option>
                  {TODO_PRIORITIES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tag
                <select
                  aria-label="Filter by tag"
                  value={tagFilter}
                  onChange={(e) =>
                    setTagFilter(e.target.value as TodoTag | "all")
                  }
                >
                  <option value="all">All tags</option>
                  {TODO_TAGS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              {filtered && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    setTagFilter("all");
                    setPriorityFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          </details>
        )}
        {/* ── Task list ── */}
        <Card variant="dossier">
          <CardContent className="p-5">
            {visible.length === 0 &&
            !(view === "today" && overdueVisible.length > 0) ? (
              <EmptyState
                icon={view === "done" ? Check : ListChecks}
                title={
                  filtered
                    ? "No matching tasks"
                    : view === "done"
                      ? "Completed tasks will show here"
                      : view === "today"
                        ? "You're all clear today"
                        : view === "tomorrow"
                          ? "Tomorrow is open"
                          : "Your schedule ahead is clear"
                }
                hint={
                  filtered
                    ? "Clear filters or change the search to see more tasks."
                    : view === "done"
                      ? "Finish a task from any view to add it to the record."
                      : "Use Add task to create one."
                }
              />
            ) : visible.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">
                Nothing due today.
              </p>
            ) : (
              renderTaskList(visible)
            )}
            {view === "today" && overdueVisible.length > 0 && (
              <details className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/5 px-3 py-2.5">
                <summary className="cursor-pointer text-sm font-semibold text-rose-500">
                  Overdue ({overdueVisible.length})
                </summary>
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                      Carried from previous days. They stay here until you
                      reschedule or finish them.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setReschedulePreview(true)}
                    >
                      Push all to today
                    </Button>
                  </div>
                  {renderTaskList(overdueVisible)}
                </div>
              </details>
            )}
            {view === "done" && safe.some((t) => t.done) && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={clearDone}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Clear completed
              </Button>
            )}
            {view === "today" && openToday === 0 && todayList.length > 0 && (
              <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-sm font-semibold text-emerald-500">
                <CalendarDays className="h-4 w-4" /> All done for today.
                Beautiful.
              </p>
            )}
          </CardContent>
        </Card>
      </PersonalShell>
    </RequireAuth>
  );
}
