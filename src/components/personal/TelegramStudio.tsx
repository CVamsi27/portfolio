"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth-store";
import { calendarZone } from "@/lib/day-plan";
import { isOwnerEmail } from "@/lib/personal-access";
import { useSyncedStorage } from "@/lib/use-synced-storage";
import { useUserPrefs } from "@/lib/user-prefs";
import {
  renderTelegramTemplate,
  validCustomTelegramMessage,
  type CustomTelegramMessage,
  type UserTelegramSettingsPublic,
} from "@/lib/user-telegram-schema";
import TelegramDelivery from "./TelegramDelivery";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const DAY_PRESETS: Array<{ label: string; days: number[] }> = [
  { label: "Every day", days: [0, 1, 2, 3, 4, 5, 6] },
  { label: "Weekdays", days: [1, 2, 3, 4, 5] },
  { label: "Weekend", days: [0, 6] },
];
const PLACEHOLDERS = [
  "{{date}}",
  "{{goal}}",
  "{{steps}}",
  "{{calories}}",
] as const;

export default function TelegramStudio() {
  const { user } = useAuth();
  const isOwner = isOwnerEmail(user?.email);
  const { prefs } = useUserPrefs();

  const [loading, setLoading] = useState(true);
  const [sharedBot, setSharedBot] = useState(false);
  const [tableUnavailable, setTableUnavailable] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [chatId, setChatId] = useState("");
  const [botToken, setBotToken] = useState("");
  const [hasCustomToken, setHasCustomToken] = useState(false);
  const [timezone, setTimezone] = useState(prefs.timeZone ?? "UTC");
  const [includeRoutine, setIncludeRoutine] = useState(true);
  const [includeTimetable, setIncludeTimetable] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const resolved = calendarZone(prefs.timeZone);
    setTimezone((prev) => (prev === "UTC" && resolved !== "UTC" ? resolved : prev));
  }, [prefs.timeZone]);

  useEffect(() => {
    let active = true;
    const defaultZone = calendarZone(prefs.timeZone);
    void fetch("/api/telegram/config", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as {
          configured?: { sharedBot?: boolean; tableUnavailable?: boolean };
          settings?: UserTelegramSettingsPublic;
        } | null;
        if (!active || !res.ok || !body?.settings) return;
        setSharedBot(Boolean(body.configured?.sharedBot));
        setTableUnavailable(Boolean(body.configured?.tableUnavailable));
        setEnabled(body.settings.enabled);
        setChatId(body.settings.chatId);
        setHasCustomToken(body.settings.hasCustomBotToken);
        setTimezone(
          body.settings.timezone === "UTC" && defaultZone !== "UTC"
            ? defaultZone
            : body.settings.timezone,
        );
        setIncludeRoutine(body.settings.includeRoutine);
        setIncludeTimetable(body.settings.includeTimetable);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [prefs.timeZone]);

  const messagesStore = useSyncedStorage<Record<string, CustomTelegramMessage>>(
    "telegram:messages",
    {},
    { accountScoped: true },
  );
  const customMessages = Object.values(messagesStore.value ?? {})
    .filter((m) => validCustomTelegramMessage(m) && !m.deleted)
    .sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));

  const [editing, setEditing] = useState<CustomTelegramMessage | null>(null);
  const [msgTitle, setMsgTitle] = useState("");
  const [msgText, setMsgText] = useState("");
  const [msgTime, setMsgTime] = useState("20:00");
  const [msgDays, setMsgDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [msgLinkLabel, setMsgLinkLabel] = useState("");
  const [msgLinkUrl, setMsgLinkUrl] = useState("");
  const [msgError, setMsgError] = useState("");

  const saveConfig = async (clearBotToken = false) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/telegram/config", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          chatId: chatId.trim(),
          botToken: botToken.trim() || undefined,
          clearBotToken,
          timezone: timezone.trim(),
          includeRoutine,
          includeTimetable,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
        settings?: UserTelegramSettingsPublic;
      } | null;
      if (!res.ok || !body?.settings) {
        setError(body?.error || "Could not save Telegram settings.");
        return;
      }
      setHasCustomToken(body.settings.hasCustomBotToken);
      setBotToken("");
      setNotice(
        body.settings.enabled
          ? "Telegram verified & saved."
          : "Telegram preferences saved.",
      );
    } catch {
      setError("Network error saving Telegram settings.");
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/telegram/test", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: chatId.trim() || undefined,
          botToken: botToken.trim() || undefined,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        setError(body?.error || "Test send failed.");
      } else {
        setNotice("Test message delivered to your Telegram chat.");
      }
    } catch {
      setError("Network error sending test message.");
    } finally {
      setBusy(false);
    }
  };

  const saveCustomMessage = () => {
    setMsgError("");
    const now = Date.now();
    const candidate: CustomTelegramMessage = {
      id: editing?.id ?? crypto.randomUUID(),
      title: msgTitle.trim(),
      message: msgText.trim(),
      time: msgTime,
      days: msgDays,
      linkLabel: msgLinkLabel.trim() || undefined,
      linkUrl: msgLinkUrl.trim() || undefined,
      enabled: editing?.enabled ?? true,
      deleted: false,
      updatedAt: Math.max(now, (editing?.updatedAt ?? 0) + 1),
    };
    if (!validCustomTelegramMessage(candidate)) {
      setMsgError(
        "Enter a title, message text, HH:MM time, at least one day, and a valid optional URL (https:// or /path).",
      );
      return;
    }
    messagesStore.setValue((prev) => ({
      ...prev,
      [candidate.id]: candidate,
    }));
    setEditing(null);
    setMsgTitle("");
    setMsgText("");
    setMsgLinkLabel("");
    setMsgLinkUrl("");
  };

  const startEdit = (item: CustomTelegramMessage) => {
    setEditing(item);
    setMsgTitle(item.title);
    setMsgText(item.message);
    setMsgTime(item.time);
    setMsgDays([...item.days]);
    setMsgLinkLabel(item.linkLabel ?? "");
    setMsgLinkUrl(item.linkUrl ?? "");
    setMsgError("");
  };

  return (
    <div className="space-y-5" data-testid="telegram-studio">
      <section className="rounded-2xl border border-border/70 bg-card/90 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold">
              Your Telegram connection
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Connect your own Telegram chat and customize every scheduled
              message and link yourself.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-background/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            <span
              aria-hidden
              className={`h-2 w-2 rounded-full ${
                enabled && chatId.trim()
                  ? "bg-emerald-500"
                  : chatId.trim()
                    ? "bg-amber-400"
                    : "bg-muted-foreground/50"
              }`}
            />
            {enabled && chatId.trim()
              ? "Connected"
              : chatId.trim()
                ? "Paused"
                : "Not Connected"}
          </span>
        </div>

        <ol className="list-decimal pl-5 text-xs text-muted-foreground space-y-1">
          <li>
            Get your numeric Chat ID from{" "}
            <span className="font-mono text-foreground">@userinfobot</span> on
            Telegram.
          </li>
          <li>
            {sharedBot
              ? "Send /start to your configured NOVA bot once, or paste your own bot token from @BotFather below."
              : "Create a bot with @BotFather, send /start to your bot, and paste the bot token below."}
          </li>
          <li>
            Add your custom scheduled messages below — NOVA dispatches them
            automatically in your timezone.
          </li>
        </ol>

        {tableUnavailable && (
          <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
            Database table <code>user_telegram_settings</code> is pending
            migration <code>0020_user_telegram.sql</code>; custom message
            templates below still save to your account.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium space-y-1">
            <span>Telegram Chat ID</span>
            <Input
              value={chatId}
              placeholder="e.g. 123456789"
              onChange={(e) => setChatId(e.target.value)}
            />
          </label>
          <label className="text-xs font-medium space-y-1">
            <span>
              Bot Token{" "}
              {hasCustomToken
                ? "(saved — leave blank to keep)"
                : sharedBot
                  ? "(optional — override server bot)"
                  : "(from @BotFather)"}
            </span>
            <Input
              type="password"
              autoComplete="off"
              value={botToken}
              placeholder={hasCustomToken ? "••••••••••••" : "123456:ABC..."}
              onChange={(e) => setBotToken(e.target.value)}
            />
          </label>
          <label className="text-xs font-medium space-y-1">
            <span>Timezone (IANA)</span>
            <Input
              value={timezone}
              placeholder="America/New_York"
              onChange={(e) => setTimezone(e.target.value)}
            />
          </label>
          <div className="flex flex-col justify-end gap-2 text-xs">
            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              Enable automated Telegram delivery
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeRoutine}
                onChange={(e) => setIncludeRoutine(e.target.checked)}
              />
              Include routine reminders
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeTimetable}
                onChange={(e) => setIncludeTimetable(e.target.checked)}
              />
              Notify at timetable block starts
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={busy || loading}
            onClick={() => void saveConfig(false)}
          >
            Save &amp; Verify
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || loading}
            onClick={() => void sendTest()}
          >
            <Send className="mr-1.5 h-3.5 w-3.5" />
            Send test message
          </Button>
          {hasCustomToken && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => void saveConfig(true)}
            >
              Clear bot token
            </Button>
          )}
        </div>

        {notice && (
          <p role="status" className="text-xs font-medium text-emerald-500">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-border/70 bg-card/90 p-5 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold">
            Custom scheduled messages &amp; push alerts
          </h3>
          <p className="text-xs text-muted-foreground mt-1">
            Write your own daily/weekly messages with dynamic variables. Sent via
            Telegram (if connected) and Web Push (if enabled).
          </p>
        </div>

        <div className="grid gap-3 rounded-xl border border-border/60 bg-background/50 p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium space-y-1">
              <span>Message title</span>
              <Input
                value={msgTitle}
                maxLength={120}
                placeholder="e.g. Evening Food & Steps Check"
                onChange={(e) => setMsgTitle(e.target.value)}
              />
            </label>
            <label className="text-xs font-medium space-y-1">
              <span>Time ({timezone})</span>
              <Input
                type="time"
                value={msgTime}
                onChange={(e) => setMsgTime(e.target.value)}
              />
            </label>
          </div>
          <label className="text-xs font-medium space-y-1">
            <span>Message text</span>
            <textarea
              rows={3}
              maxLength={1500}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
              placeholder="Today's goal: {{goal}} · Synced steps: {{steps}} · Food: {{calories}}"
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-muted-foreground">Insert variable:</span>
            {PLACEHOLDERS.map((token) => (
              <button
                key={token}
                type="button"
                className="rounded-md border border-border bg-card px-2 py-0.5 font-mono text-primary hover:border-primary/60"
                onClick={() => setMsgText((prev) => `${prev}${prev ? " " : ""}${token}`)}
              >
                {token}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Delivery days
              </span>
              <div className="flex flex-wrap gap-1">
                {DAY_PRESETS.map((preset) => {
                  const selected =
                    msgDays.length === preset.days.length &&
                    preset.days.every((d, i) => msgDays[i] === d);
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setMsgDays([...preset.days])}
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
                  aria-pressed={msgDays.includes(idx)}
                  onClick={() =>
                    setMsgDays((prev) =>
                      prev.includes(idx)
                        ? prev.filter((d) => d !== idx)
                        : [...prev, idx].sort((a, b) => a - b),
                    )
                  }
                  className={`min-h-10 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                    msgDays.includes(idx)
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              placeholder="Optional button label (e.g. Check Health)"
              value={msgLinkLabel}
              maxLength={80}
              onChange={(e) => setMsgLinkLabel(e.target.value)}
            />
            <Input
              placeholder="Optional URL (/health or https://...)"
              value={msgLinkUrl}
              maxLength={1000}
              onChange={(e) => setMsgLinkUrl(e.target.value)}
            />
          </div>
          {msgText.trim() && (
            <p className="rounded-lg bg-muted/40 p-2.5 text-xs text-muted-foreground">
              <strong className="text-foreground">Preview:</strong>{" "}
              {renderTelegramTemplate(msgText, {
                date: "Today",
                goal: prefs.goalTitle || "Daily momentum",
                steps: 6420,
                calories: 1480,
              })}
            </p>
          )}
          {msgError && (
            <p role="alert" className="text-xs text-destructive">
              {msgError}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={saveCustomMessage}>
              <Plus className="mr-1 h-3.5 w-3.5" />
              {editing ? "Update scheduled message" : "Add scheduled message"}
            </Button>
            {editing && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditing(null);
                  setMsgTitle("");
                  setMsgText("");
                }}
              >
                Cancel edit
              </Button>
            )}
          </div>
        </div>

        {customMessages.length > 0 && (
          <ul className="space-y-2">
            {customMessages.map((item) => (
              <li
                key={item.id}
                className={`flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border/60 p-3 text-xs ${
                  item.enabled ? "" : "opacity-60"
                }`}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="font-semibold text-sm text-foreground">
                    {item.time} · {item.title}
                  </p>
                  <p className="text-muted-foreground break-words">
                    {item.message}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {item.days.map((d) => DAY_LABELS[d]).join(" · ")}
                    {item.linkUrl ? ` · ${item.linkUrl}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      messagesStore.setValue((prev) => ({
                        ...prev,
                        [item.id]: {
                          ...item,
                          enabled: !item.enabled,
                          updatedAt: Math.max(Date.now(), item.updatedAt + 1),
                        },
                      }))
                    }
                  >
                    {item.enabled ? "On" : "Paused"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Edit ${item.title}`}
                    onClick={() => startEdit(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${item.title}`}
                    onClick={() =>
                      messagesStore.setValue((prev) => ({
                        ...prev,
                        [item.id]: {
                          ...item,
                          deleted: true,
                          updatedAt: Math.max(Date.now(), item.updatedAt + 1),
                        },
                      }))
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isOwner && (
        <details className="workspace-disclosure">
          <summary>Owner career sprint Telegram diagnostics</summary>
          <TelegramDelivery />
        </details>
      )}
    </div>
  );
}
