"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Clock,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  TIMETABLE_KINDS,
  starterTimetableBlocks,
  validTimetableBlock,
  validTimetableLink,
  type TimetableBlockKind,
  type TimetableLink,
  type TimetableTemplateBlock,
} from "@/lib/custom-timetable";
import { minutesOf } from "@/lib/day-plan";
import { useCustomTimetable } from "@/lib/custom-timetable-store";
import Modal from "@/components/trackers/Modal";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const DAY_PRESETS: Array<{ label: string; days: number[] }> = [
  { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
  { label: "Weekdays", days: [1, 2, 3, 4, 5] },
  { label: "Weekend", days: [0, 6] },
];

const KIND_BADGE_STYLES: Record<TimetableBlockKind, string> = {
  focus: "border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-300",
  work: "border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300",
  study: "border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300",
  health: "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  meal: "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300",
  event: "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300",
};

function endClock(startLocal: string, durationMinutes: number): string {
  const total = Math.min(1439, minutesOf(startLocal) + durationMinutes);
  const h = String(Math.floor(total / 60)).padStart(2, "0");
  const m = String(total % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export default function TimetableEditor() {
  const store = useCustomTimetable();
  const activeBlocks = Object.values(store.value)
    .filter((b) => validTimetableBlock(b) && !b.deleted)
    .sort(
      (a, b) =>
        a.startLocal.localeCompare(b.startLocal) ||
        a.title.localeCompare(b.title),
    );

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableTemplateBlock | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [kind, setKind] = useState<TimetableBlockKind>("focus");
  const [startLocal, setStartLocal] = useState("09:00");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [links, setLinks] = useState<TimetableLink[]>([
    { label: "", url: "" },
  ]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const startCreate = () => {
    setEditing(null);
    setTitle("");
    setSubtitle("");
    setKind("focus");
    setStartLocal("09:00");
    setDurationMinutes("60");
    setDays([1, 2, 3, 4, 5]);
    setLinks([{ label: "", url: "" }]);
    setError("");
    setOpen(true);
  };

  const startEdit = (block: TimetableTemplateBlock) => {
    setEditing(block);
    setTitle(block.title);
    setSubtitle(block.subtitle ?? "");
    setKind(block.kind);
    setStartLocal(block.startLocal);
    setDurationMinutes(String(block.durationMinutes));
    setDays([...block.days]);
    setLinks(block.links.length ? [...block.links] : [{ label: "", url: "" }]);
    setError("");
    setOpen(true);
  };

  const toggleDay = (day: number) => {
    setDays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort((a, b) => a - b),
    );
  };

  const saveBlock = () => {
    const cleanLinks = links
      .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
      .filter((l) => l.label || l.url);

    for (const l of cleanLinks) {
      if (!validTimetableLink(l)) {
        setError(
          "Links need a label and a valid https:// URL or relative path starting with /.",
        );
        return;
      }
    }

    const dur = Number(durationMinutes);
    const now = Date.now();
    const candidate: TimetableTemplateBlock = {
      id: editing?.id ?? crypto.randomUUID(),
      title: title.trim(),
      subtitle: subtitle.trim() || undefined,
      startLocal,
      durationMinutes: dur,
      days,
      kind,
      links: cleanLinks,
      enabled: editing?.enabled ?? true,
      deleted: false,
      updatedAt: Math.max(now, (editing?.updatedAt ?? 0) + 1),
    };

    if (!validTimetableBlock(candidate)) {
      setError(
        "Enter a title, start time, duration (5–720 min ending by 24:00), and at least one day.",
      );
      return;
    }

    store.setValue((prev) => ({
      ...prev,
      [candidate.id]: candidate,
    }));
    setOpen(false);
    setNotice(editing ? "Timetable block updated." : "Timetable block added.");
  };

  const toggleEnabled = (block: TimetableTemplateBlock) => {
    store.setValue((prev) => ({
      ...prev,
      [block.id]: {
        ...block,
        enabled: !block.enabled,
        updatedAt: Math.max(Date.now(), block.updatedAt + 1),
      },
    }));
  };

  const removeBlock = (block: TimetableTemplateBlock) => {
    store.setValue((prev) => ({
      ...prev,
      [block.id]: {
        ...block,
        deleted: true,
        updatedAt: Math.max(Date.now(), block.updatedAt + 1),
      },
    }));
    setNotice(`Removed "${block.title}".`);
  };

  const loadStarter = () => {
    const starter = starterTimetableBlocks(Date.now());
    store.setValue((prev) => ({ ...starter, ...prev }));
    setNotice("Starter timetable added. Customize any time slot or link.");
  };

  return (
    <section
      className="workspace-panel space-y-4"
      aria-label="Custom recurring timetable"
      data-testid="custom-timetable-editor"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">
            Your custom timetable
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Build recurring time blocks with quick action links. Everything
            syncs to Today, Plan, notifications, and your phone widgets.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {activeBlocks.length === 0 && (
            <Button type="button" variant="outline" onClick={loadStarter}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              Load starter timetable
            </Button>
          )}
          <Button type="button" onClick={startCreate}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add timetable block
          </Button>
        </div>
      </div>

      {notice && (
        <p role="status" className="text-xs font-medium text-emerald-500">
          {notice}
        </p>
      )}

      {activeBlocks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/70 p-6 text-center space-y-2">
          <p className="text-sm font-medium">No recurring timetable blocks yet</p>
          <p className="text-xs text-muted-foreground">
            Create your own blocks with links, or load the starter schedule to
            customize.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {activeBlocks.map((block) => (
            <li
              key={block.id}
              className={`rounded-xl border border-border/70 bg-background/60 p-3.5 space-y-2 ${
                block.enabled ? "" : "opacity-60"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-primary">
                      <Clock className="h-3.5 w-3.5" />
                      {block.startLocal}–{endClock(block.startLocal, block.durationMinutes)}
                    </span>
                    <span>({block.durationMinutes} min)</span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${KIND_BADGE_STYLES[block.kind]}`}
                    >
                      {TIMETABLE_KINDS.find((k) => k.id === block.kind)?.label ??
                        block.kind}
                    </span>
                  </div>
                  <p className="font-semibold text-sm text-foreground">
                    {block.title}
                  </p>
                  {block.subtitle && (
                    <p className="text-xs text-muted-foreground">
                      {block.subtitle}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => toggleEnabled(block)}
                  >
                    {block.enabled ? "Active" : "Paused"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Edit ${block.title}`}
                    onClick={() => startEdit(block)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${block.title}`}
                    onClick={() => removeBlock(block)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="text-muted-foreground">
                  {block.days.length === 7
                    ? "Every day"
                    : block.days.map((d) => DAY_LABELS[d]).join(" · ")}
                </span>
                {block.links.map((link) => (
                  <a
                    key={`${link.label}:${link.url}`}
                    href={link.url}
                    target={link.url.startsWith("https://") ? "_blank" : undefined}
                    rel={
                      link.url.startsWith("https://")
                        ? "noopener noreferrer"
                        : undefined
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-card px-2 py-0.5 text-[11px] font-medium text-primary hover:border-primary/60"
                  >
                    {link.label}
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit timetable block" : "Add timetable block"}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            saveBlock();
          }}
        >
          <label className="field-label">
            Title
            <Input
              value={title}
              maxLength={200}
              placeholder="e.g. Deep Focus Session"
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="field-label">
              Category
              <select
                className="min-h-10 rounded-xl border border-border bg-background px-3 text-sm"
                value={kind}
                onChange={(e) => setKind(e.target.value as TimetableBlockKind)}
              >
                {TIMETABLE_KINDS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              Start time
              <Input
                type="time"
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
              />
            </label>
          </div>
          <label className="field-label">
            Duration (minutes)
            <Input
              type="number"
              min={5}
              max={720}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
            />
          </label>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">Repeat days</span>
              <div className="flex flex-wrap gap-1">
                {DAY_PRESETS.map((preset) => {
                  const selected =
                    days.length === preset.days.length &&
                    preset.days.every((d, i) => days[i] === d);
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setDays([...preset.days])}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        selected
                          ? "border-primary/60 bg-primary/15 text-primary"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DAY_LABELS.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={days.includes(idx)}
                  onClick={() => toggleDay(idx)}
                  className={`min-h-10 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    days.includes(idx)
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <label className="field-label">
            Note / Deliverable (optional)
            <Input
              value={subtitle}
              maxLength={400}
              placeholder="What does completion look like?"
              onChange={(e) => setSubtitle(e.target.value)}
            />
          </label>

          <div className="space-y-2 border-t border-border/60 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Action links (optional)</span>
              {links.length < 8 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setLinks((prev) => [...prev, { label: "", url: "" }])
                  }
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add link
                </Button>
              )}
            </div>
            {links.map((link, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1.4fr_auto] gap-2 items-center">
                <Input
                  placeholder="Label (e.g. Docs)"
                  value={link.label}
                  maxLength={100}
                  onChange={(e) =>
                    setLinks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item,
                      ),
                    )
                  }
                />
                <Input
                  placeholder="https://... or /plan"
                  value={link.url}
                  maxLength={1000}
                  onChange={(e) =>
                    setLinks((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, url: e.target.value } : item,
                      ),
                    )
                  }
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label="Remove link"
                  onClick={() =>
                    setLinks((prev) =>
                      prev.length === 1
                        ? [{ label: "", url: "" }]
                        : prev.filter((_, i) => i !== idx),
                    )
                  }
                >
                  ×
                </Button>
              </div>
            ))}
          </div>

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save block</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
