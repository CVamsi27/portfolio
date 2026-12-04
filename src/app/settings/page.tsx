"use client";
import WorldClockStrip from "@/components/trackers/WorldClockStrip";
import HealthConnections from "@/components/health/HealthConnections";
import { dateKey } from "@/lib/trackers";
import { isOwnerEmail } from "@/lib/personal-access";
import NativeNotifications from "@/components/personal/NativeNotifications";
import TelegramStudio from "@/components/personal/TelegramStudio";
import ProtectionPreferences from "@/components/personal/ProtectionPreferences";
import FocusPreferences from "@/components/personal/FocusPreferences";
import ModulePreferences from "@/components/personal/ModulePreferences";

import { useEffect, useRef, useState } from "react";
import { useLocalDayKey } from "@/lib/use-local-day";
import Link from "next/link";
import { useTheme } from "next-themes";
import PersonalShell from "@/components/trackers/PersonalShell";
import RequireAuth from "@/components/auth/RequireAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SyncBadge } from "@/components/auth/AuthButton";
import AuthButton from "@/components/auth/AuthButton";
import { useToast } from "@/components/ui/use-toast";
import {
  applyBackupWithHistory,
  collectBackup,
  downloadBackup,
  fmtKB,
  totalBackupBytes,
  type ImportReport,
} from "@/lib/backup";
import { useSyncedStorage } from "@/lib/use-synced-storage";
import {
  DEFAULT_REMINDERS,
  REMINDER_LABELS,
  type ReminderKey,
  type ReminderPreferences,
  type ReminderSlot,
} from "@/lib/reminders";
import {
  formatLockEnd,
  nextBedtimeWindow,
  type LockdownPreferences,
} from "@/lib/lockdown";
import { useLockdownPreferences } from "@/lib/lockdown-store";
import {
  useUserPrefs,
  DEFAULT_USER_PREFS,
  type UserPrefs,
} from "@/lib/user-prefs";
import {
  useMigrateTodos,
  useMigrateGoal,
  useStorageStats,
  notifyStorageChanged,
} from "@/lib/tracker-store";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Sparkles,
  Upload,
  UserRound,
  BellRing,
  Moon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import DevicePreparation from "@/components/trackers/DevicePreparation";

export default function SettingsPage() {
  useMigrateTodos();
  useMigrateGoal();
  const { prefs, setPrefs, isSetup } = useUserPrefs();
  const { theme, setTheme } = useTheme();
  const localDayKey = useLocalDayKey();
  const [settingsView, setSettingsView] = useState("profile");
  const telegramDetailsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const sync = () => {
      const hash = window.location.hash;
      const query = new URLSearchParams(window.location.search).get("view");
      setSettingsView(
        /backup|data|meal-window-retention/.test(hash)
          ? "data"
          : /modules|appearance/.test(hash)
            ? "modules"
            : /reminder|notifications|telegram/.test(hash)
              ? "notifications"
              : /bedtime|preferences|work|focus/.test(hash)
                ? "work"
                : [
                      "profile",
                      "modules",
                      "notifications",
                      "work",
                      "data",
                    ].includes(query ?? "")
                  ? query!
                  : "profile",
      );
      if (/telegram/.test(hash) && telegramDetailsRef.current) {
        telegramDetailsRef.current.open = true;
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);
  const [profileName, setProfileName] = useState<string>();
  const [profileZone, setProfileZone] = useState<string>();
  const [profileMessage, setProfileMessage] = useState("");
  const { status, user } = useSyncedStorage<UserPrefs>(
    "prefs",
    DEFAULT_USER_PREFS,
  );
  const isOwner = isOwnerEmail(user?.email);
  const { toast } = useToast();
  const { value: reminderValue, setValue: setReminders } =
    useSyncedStorage<ReminderPreferences>("reminders", DEFAULT_REMINDERS);
  const reminders = reminderValue ?? DEFAULT_REMINDERS;
  const {
    value: lockdown,
    setValue: setLockdown,
    status: lockdownStatus,
  } = useLockdownPreferences();
  const { setValue: setManualBedtime } = useSyncedStorage<boolean>(
    "bedtime:manual",
    false,
  );

  const stats = useStorageStats();
  const [report, setReport] = useState<ImportReport | null>(null);
  const [confirmWipe, setConfirmWipe] = useState("");
  const [bedtimeSaved, setBedtimeSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const doExport = () => {
    const backup = collectBackup();
    downloadBackup(backup);
    toast({
      title: "Backup downloaded",
      description: `${Object.keys(backup.data).length} tracker keys included.`,
    });
  };

  const exportLegacy = () => downloadBackup(collectBackup({ legacy: true }));

  const doImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const result = await applyBackupWithHistory(parsed);
      setReport(result);
      notifyStorageChanged();
      if (result.ok) {
        toast({
          title: "Import complete",
          description: `${result.keysRestored.length} keys restored. Reload to see the data everywhere.`,
        });
      } else {
        toast({ title: "Import failed", description: result.error });
      }
    } catch {
      toast({
        title: "Could not read file",
        description: "Is it a valid tracker-suite JSON backup?",
      });
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const wipeLocal = () => {
    try {
      const doomed: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (
          k &&
          k.startsWith("vk:") &&
          (user
            ? k.startsWith(`vk:account:${user.id}:`)
            : !k.startsWith("vk:account:"))
        )
          doomed.push(k);
      }
      doomed.forEach((k) => window.localStorage.removeItem(k));
      toast({
        title: "Local data cleared",
        description: "Sign in + reload to re-pull your cloud copy.",
      });
      notifyStorageChanged();
    } catch {
      toast({ title: "Could not clear storage" });
    }
    setConfirmWipe("");
  };

  const backupKb = stats ? (totalBackupBytes(stats) / 1024).toFixed(1) : "—";
  const activeKeys = stats ? stats.filter((s) => s.exists).length : 0;
  const updateReminder = (key: ReminderKey, patch: Partial<ReminderSlot>) => {
    if (["weighIn", "focus", "evening"].includes(key))
      setReminders({
        ...reminders,
        [key]: {
          ...reminders[key as "weighIn" | "focus" | "evening"],
          ...patch,
        },
      });
    else
      setReminders({
        ...reminders,
        career: {
          ...DEFAULT_REMINDERS.career,
          ...reminders.career,
          [key]: {
            ...reminders.career?.[key as keyof ReminderPreferences["career"]],
            ...patch,
          },
        },
      });
  };
  const saveReminders = () =>
    toast({
      title: "Reminders saved",
      description:
        "In-app alerts, Web Push, and Telegram schedules stay synced to your account.",
    });
  const bedtimeTimesValid =
    /^\d{2}:\d{2}$/.test(lockdown.bedtimeStart) &&
    /^\d{2}:\d{2}$/.test(lockdown.bedtimeEnd);
  const bedtimeCanEnable = bedtimeTimesValid && lockdown.bedtimeDays.length > 0;
  const updateLockdown = (patch: Partial<LockdownPreferences>) => {
    setLockdown({ ...lockdown, ...patch });
    setBedtimeSaved(false);
  };
  const bedtimeWindow = nextBedtimeWindow(lockdown, new Date());
  const saveBedtime = () => {
    setBedtimeSaved(true);
    toast({
      title: "Bedtime schedule saved",
      description: lockdown.bedtimeEnabled
        ? "The Personal app will protect the selected window."
        : "Bedtime protection remains disabled until you enable it.",
    });
  };

  return (
    <RequireAuth>
      <PersonalShell
        icon="settings"
        title="Settings"
        subtitle={null}
        badge={<SyncBadge status={status} />}
      >
        <nav className="workspace-views" aria-label="Settings sections">
          {[
            ["profile", "Account"],
            ["modules", "Appearance"],
            ["notifications", "Notifications"],
            ["work", "Focus"],
            ["data", "Data"],
          ].map(([id, label]) => (
            <button
              className="inline-action"
              key={id}
              aria-pressed={settingsView === id}
              onClick={() => {
                setSettingsView(id);
                window.history.replaceState(null, "", `/settings#${id}`);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <div hidden={settingsView !== "modules"}>
          <section className="workspace-panel space-y-3">
            <h2>Appearance</h2>
            <label className="field-label">
              Theme
              <select
                value={theme || "system"}
                onChange={(event) => setTheme(event.target.value)}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
          </section>
          <ModulePreferences />
        </div>
        <div hidden={settingsView !== "work"}>
          <FocusPreferences />
          <details className="workspace-disclosure">
            <summary>Distraction protection</summary>
            <ProtectionPreferences />
          </details>
        </div>
        <div hidden={settingsView !== "profile"} className="workspace-panel">
          <h2>Profile and calendar</h2>
          <Link className="inline-action" href="/hub?setup=1">
            Personalize workspace
          </Link>
          <label className="field-label">
            Name
            <Input
              value={profileName ?? prefs.name}
              onChange={(e) => setProfileName(e.target.value)}
            />
          </label>
          <label className="field-label">
            Timezone
            <Input
              value={
                profileZone ??
                prefs.timeZone ??
                Intl.DateTimeFormat().resolvedOptions().timeZone
              }
              onChange={(e) => setProfileZone(e.target.value)}
            />
          </label>
          <p className="text-sm text-muted-foreground">
            {isOwner
              ? "Your day uses this timezone. Your prescribed Bible timetable and supplement reminders retain their explicit IST schedule."
              : "Your day, custom timetable, and scheduled reminders use this timezone."}
          </p>
          <Button
            onClick={() => {
              const zone =
                profileZone ??
                prefs.timeZone ??
                Intl.DateTimeFormat().resolvedOptions().timeZone;
              try {
                new Intl.DateTimeFormat("en", { timeZone: zone });
                setPrefs({
                  ...prefs,
                  name: profileName ?? prefs.name,
                  timeZone: zone,
                });
                setProfileMessage("Profile saved on this device.");
              } catch {
                setProfileMessage(
                  "Choose a valid IANA timezone, such as Asia/Kolkata.",
                );
              }
            }}
          >
            Save profile
          </Button>
          {profileMessage && <p role="status">{profileMessage}</p>}
        </div>
        {/* ── Account ── */}
        <div hidden={settingsView !== "profile"} className="space-y-5">
          <Card variant="dossier" id="account-sync">
            <CardContent className="flex items-center justify-between gap-3 p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <UserRound className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Account & sync</p>
                  <p className="text-xs text-muted-foreground">
                    {user ? user.email : "Records are stored on this device."}
                  </p>
                </div>
              </div>
              {user && <AuthButton showEmail />}
            </CardContent>
          </Card>
        </div>
        <div hidden={settingsView !== "notifications"} className="space-y-5">
          <NativeNotifications />
          <details
            ref={telegramDetailsRef}
            className="workspace-disclosure"
            open={false}
          >
            <summary>
              Telegram — optional legacy channel (kept while native
              notifications are being validated)
            </summary>
            <p className="mt-2 text-xs text-muted-foreground">
              Native push above is the primary notification channel. Telegram
              only fires if you explicitly connect it here, and it will be
              removed in a future release once native delivery is proven.
            </p>
            <div className="mt-3">
              <TelegramStudio />
            </div>
          </details>
          <Link className="inline-action" href="/plan?view=timetable">
            Customize timetable &amp; links
          </Link>
          <Card variant="dossier" id="reminders">
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center gap-2">
                <BellRing className="h-5 w-5 text-primary" />
                <h2 id="reminder-settings" className="font-display font-bold">
                  Reminders
                </h2>
              </div>
              <p className="text-sm text-muted-foreground">
                Configure in-app and Web Push reminder windows in your local
                timezone. Customize scheduled Telegram messages above or routine
                schedules on the Routine page.
              </p>
              <div className="space-y-3">
                {(isOwner
                  ? ([
                      "weighIn",
                      "focus",
                      "evening",
                      "morning",
                      "study",
                      "roleResearch",
                      "interview",
                      "eveningReview",
                      "windDown",
                    ] as const)
                  : (["weighIn", "focus", "evening"] as const)
                ).map((key) => {
                  const slot = (
                    ["weighIn", "focus", "evening"] as const
                  ).includes(key as "weighIn" | "focus" | "evening")
                    ? reminders[key as "weighIn" | "focus" | "evening"]
                    : (reminders.career?.[
                        key as keyof ReminderPreferences["career"]
                      ] ??
                      DEFAULT_REMINDERS.career[
                        key as keyof ReminderPreferences["career"]
                      ] ?? { enabled: false, time: "00:00" });
                  const safeSlot = slot ?? { enabled: false, time: "00:00" };
                  const timeLabel =
                    key === "weighIn"
                      ? "Weigh-in time"
                      : `${REMINDER_LABELS[key]} time`;
                  return (
                    <div
                      key={key}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 p-3"
                    >
                      <label className="flex items-center gap-2 text-sm font-medium">
                        <input
                          aria-label={REMINDER_LABELS[key]}
                          type="checkbox"
                          checked={Boolean(safeSlot.enabled)}
                          onChange={(event) =>
                            updateReminder(key, {
                              enabled: event.target.checked,
                            })
                          }
                        />
                        {REMINDER_LABELS[key]}
                      </label>
                      <Input
                        aria-label={timeLabel}
                        className="h-11 w-40 max-w-full tabular-nums"
                        type="time"
                        value={safeSlot.time}
                        onChange={(event) =>
                          updateReminder(key, { time: event.target.value })
                        }
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={saveReminders}>Save reminders</Button>
              </div>
            </CardContent>
          </Card>
        </div>
        <div hidden={settingsView !== "work"} className="space-y-5">
          <details className="workspace-disclosure">
            <summary>Bedtime protection</summary>
            <Card variant="dossier" id="bedtime">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="dossier-kicker">Bedtime boundary</p>
                    <h2 className="mt-1 font-display font-bold">
                      Protect the hours you chose.
                    </h2>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {lockdownStatus === "synced" ? "synced" : "local"}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  There is no active default. Choose a local-time window and
                  days before enabling the in-app lock.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-medium">
                    Bedtime start
                    <Input
                      aria-label="Bedtime start"
                      className="mt-1.5 h-10"
                      type="time"
                      value={lockdown.bedtimeStart}
                      onChange={(event) =>
                        updateLockdown({ bedtimeStart: event.target.value })
                      }
                    />
                  </label>
                  <label className="text-sm font-medium">
                    Bedtime end
                    <Input
                      aria-label="Bedtime end"
                      className="mt-1.5 h-10"
                      type="time"
                      value={lockdown.bedtimeEnd}
                      onChange={(event) =>
                        updateLockdown({ bedtimeEnd: event.target.value })
                      }
                    />
                  </label>
                </div>
                <div>
                  <p className="text-sm font-medium">Active days</p>
                  <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-7">
                    {[
                      "Sunday",
                      "Monday",
                      "Tuesday",
                      "Wednesday",
                      "Thursday",
                      "Friday",
                      "Saturday",
                    ].map((day, index) => (
                      <label
                        key={day}
                        className="flex min-h-11 items-center justify-center gap-1.5 border border-border/60 px-2 text-xs font-semibold"
                      >
                        <input
                          aria-label={`Bedtime ${day}`}
                          type="checkbox"
                          checked={lockdown.bedtimeDays.includes(index)}
                          onChange={() =>
                            updateLockdown({
                              bedtimeDays: lockdown.bedtimeDays.includes(index)
                                ? lockdown.bedtimeDays.filter(
                                    (value) => value !== index,
                                  )
                                : [...lockdown.bedtimeDays, index].sort(
                                    (a, b) => a - b,
                                  ),
                            })
                          }
                        />
                        {day.slice(0, 3)}
                      </label>
                    ))}
                  </div>
                </div>
                <label className="flex min-h-11 items-center gap-3 border border-primary/30 bg-primary/5 px-3 text-sm font-semibold">
                  <input
                    aria-label="Enable bedtime lock"
                    type="checkbox"
                    checked={lockdown.bedtimeEnabled}
                    disabled={!bedtimeCanEnable && !lockdown.bedtimeEnabled}
                    onChange={(event) =>
                      updateLockdown({ bedtimeEnabled: event.target.checked })
                    }
                  />
                  Enable bedtime lock inside NOVA
                </label>
                <p className="text-xs text-muted-foreground">
                  {bedtimeWindow
                    ? `Next protected window ends at ${formatLockEnd(bedtimeWindow.end)} local time.`
                    : "Choose a valid time and at least one day to preview the next window."}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={saveBedtime}>Save bedtime schedule</Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setManualBedtime(true)}
                    className="border-indigo-500/40 text-indigo-400 hover:bg-indigo-500/10"
                  >
                    <Moon className="mr-1.5 h-3.5 w-3.5" />
                    Start bedtime mode
                  </Button>
                  {bedtimeSaved ? (
                    <span
                      role="status"
                      className="text-xs font-semibold text-emerald-500"
                    >
                      Bedtime schedule saved
                    </span>
                  ) : null}
                </div>
                <DevicePreparation compact />
              </CardContent>
            </Card>
          </details>
        </div>
        <div hidden={settingsView !== "data"} className="space-y-5">
          <details className="workspace-disclosure">
            <summary>World clocks</summary>
            <WorldClockStrip />
          </details>
          <details className="workspace-disclosure" open>
            <summary>Google Health Connect devices and imports</summary>
            {localDayKey ? (
              <HealthConnections date={localDayKey} />
            ) : (
              <p role="status">Loading health imports…</p>
            )}
          </details>
          {user && (
            <section className="rounded-xl border border-border p-4 text-sm">
              <p>
                Older unassigned local records stay on this device. They are not
                automatically attached to your account. Export them separately
                if they belong to you, then import into the correct account.
              </p>
              <Button variant="outline" onClick={exportLegacy} className="mt-2">
                Export older local data
              </Button>
            </section>
          )}

          {/* ── Backup / restore ── */}
          <Card variant="dossier" id="backup-restore">
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center gap-2">
                <Database className="h-5 w-5 text-primary" />
                <h2 className="font-display font-bold">Backup & restore</h2>
              </div>
              <p className="text-sm text-muted-foreground">
                One JSON file covers every tracker — synced health records,
                timetable blocks, custom Telegram messages, goal roadmaps,
                todos, journal, affirmations, and share drops. Import validates
                everything before writing and snapshots the current state first.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={doExport}>
                  <Download className="mr-1.5 h-4 w-4" /> Export full backup
                </Button>
                <Button
                  variant="outline"
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload className="mr-1.5 h-4 w-4" /> Import backup
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => doImport(e.target.files?.[0])}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Tracker data: ~{backupKb} KB across {activeKeys} active{" "}
                {activeKeys === 1 ? "key" : "keys"}.
              </p>

              {report && (
                <div
                  className={cn(
                    "rounded-xl border p-3 text-sm",
                    report.ok
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : "border-red-500/40 bg-red-500/5",
                  )}
                >
                  {report.ok ? (
                    <>
                      <p className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" /> Restored{" "}
                        {report.keysRestored.length} keys
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {report.keysRestored.join(", ")}
                        {report.keysSkipped.length
                          ? ` · skipped: ${report.keysSkipped.join(", ")}`
                          : ""}
                        {report.exportedAt
                          ? ` · exported ${report.exportedAt.slice(0, 10)}`
                          : ""}
                      </p>
                    </>
                  ) : (
                    <p className="flex items-center gap-1.5 font-semibold text-red-500">
                      <AlertTriangle className="h-4 w-4" /> {report.error}
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* ── Storage breakdown ── */}
          <details className="workspace-disclosure">
            <summary>Storage details</summary>{" "}
            <Card variant="dossier">
              <CardContent className="p-5">
                <h2 className="font-display font-bold">Storage details</h2>
                {stats === null ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Measuring…
                  </p>
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {stats
                      .filter((s) => s.exists && s.bytes > 0 && s.items !== 0)
                      .map((s) => (
                        <li
                          key={s.key}
                          className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm"
                        >
                          <span>
                            {(
                              {
                                prefs: "Preferences",
                                todos: "Tasks",
                                goal: "Goals",
                                timetable: "Custom timetable",
                                telegram: "Custom Telegram messages",
                                fasting: "Legacy fasting archive",
                                workouts: "Legacy workout archive",
                                workout: "Legacy workout plans",
                                journal: "Reflections",
                                motivation: "Motivation",
                                archive: "Library",
                                share: "Sharing",
                                nutrition: "Legacy nutrition archive",
                                backup: "Backups",
                                "weight-loss": "Body measurements",
                                reminders: "Reminders",
                                work: "Work sessions",
                                focus: "Focus",
                                lockdown: "Focus protection",
                                bedtime: "Bedtime",
                                timetable_100_days: "Timetable",
                                roadmap: "Study progress",
                                study: "Study sessions",
                                career: "Career & sprint",
                                career_command_center: "Career plan",
                                career_execution_state: "Career records",
                                night_curfew_config: "Night schedule",
                                distraction_shield_state: "Focus protection",
                                plan: "Day plans",
                                routine: "Routines",
                                recovery: "Sleep and recovery",
                                habits: "Habits",
                                personal: "Workspace preferences",
                              } as Record<string, string>
                            )[s.key.split(":")[0]] ?? "Other workspace records"}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {!s.exists
                              ? "empty"
                              : `${s.items !== null ? `${s.items} items · ` : ""}${fmtKB(s.bytes)}`}
                          </span>
                        </li>
                      ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </details>
        </div>
        <div hidden={settingsView !== "modules"} className="space-y-5">
          {/* ── Preferences ── */}
          <details className="workspace-disclosure" open>
            <summary>Health targets</summary>
            <Card variant="dossier">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-primary" />
                    <h2 id="preferences" className="font-display font-bold">
                      Health targets
                    </h2>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {isSetup ? "setup complete" : "setup pending"}
                  </span>
                </div>

                <p className="text-xs text-muted-foreground">
                  Food calories, water, workouts, sleep, steps, and weight come
                  read-only from Health Connect (Android) or Apple Health (iOS).
                  Adjust your personal daily targets here.
                </p>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="field-label">
                    Daily Step Goal
                    <Input
                      type="number"
                      min={1000}
                      max={50000}
                      step={500}
                      value={prefs.stepGoal ?? 8000}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n) && n >= 1000) {
                          setPrefs({ ...prefs, stepGoal: Math.round(n) });
                        }
                      }}
                    />
                  </label>
                  <label className="field-label">
                    Daily Calorie Budget (kcal)
                    <Input
                      type="number"
                      min={800}
                      max={8000}
                      step={50}
                      value={prefs.calorieBudget ?? 2000}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (Number.isFinite(n) && n >= 800) {
                          setPrefs({ ...prefs, calorieBudget: Math.round(n) });
                        }
                      }}
                    />
                  </label>
                  <label className="field-label">
                    Weight Unit
                    <select
                      className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm"
                      value={prefs.weightUnit}
                      onChange={(e) =>
                        setPrefs({
                          ...prefs,
                          weightUnit: e.target.value === "lbs" ? "lbs" : "kg",
                        })
                      }
                    >
                      <option value="kg">Kilograms (kg)</option>
                      <option value="lbs">Pounds (lbs)</option>
                    </select>
                  </label>
                </div>
              </CardContent>
            </Card>
          </details>
        </div>
        <div hidden={settingsView !== "data"} className="space-y-5">
          {/* ── Danger zone ── */}
          <Card variant="dossier" className="border-red-500/30">
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-red-500" />
                <h2 id="data-management" className="font-display font-bold">
                  Data management
                </h2>
              </div>
              <p className="text-sm text-muted-foreground">
                Clearing local data removes everything stored in this browser
                under the tracker namespace (data, backups, sync markers). If
                you&apos;re signed in, cloud copies remain and re-pull on reload
                — otherwise this is permanent. Type{" "}
                <span className="font-mono font-semibold">CLEAR</span> to
                confirm.
              </p>
              <div className="flex gap-2">
                <Input
                  className="w-40 font-mono"
                  placeholder="CLEAR"
                  value={confirmWipe}
                  onChange={(e) => setConfirmWipe(e.target.value)}
                />
                <Button
                  variant="destructive"
                  onClick={wipeLocal}
                  disabled={confirmWipe !== "CLEAR"}
                >
                  Clear local data
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </PersonalShell>
    </RequireAuth>
  );
}
