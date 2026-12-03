"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth-store";
import {
  COMPANION_PACKAGES,
  COMPANION_VERSION,
  formatPackageBytes,
} from "@/lib/companion-downloads";
import {
  parseHealthArchive,
  type HealthArchive,
} from "@/lib/health-connect-transfer";
import { getSupabase } from "@/lib/supabase/client";

type Device = {
  id: string;
  label: string;
  lastSyncAt: string | null;
  revokedAt?: string | null;
  pairedAt?: string;
};
type ImportedRecord = {
  id: string;
  deviceId?: string;
  type:
    | "weight"
    | "steps"
    | "sleep"
    | "exercise"
    | "active_calories"
    | "calories_consumed"
    | "hydration"
    | "resting_hr";
  date: string;
  value: number;
  unit: string;
  source: string;
  measuredAt: string;
  deleted?: boolean;
  measurementKind?: string;
  activityType?: string;
  title?: string;
};
async function request(path: string, body?: unknown, owner?: string) {
  const session = await getSupabase()?.auth.getSession();
  if (owner && session?.data.session?.user.id !== owner)
    throw Error("Sign in to manage your health imports.");
  const response = await fetch(`/api/health-connect/${path}`, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(owner && session?.data.session
        ? { Authorization: `Bearer ${session.data.session.access_token}` }
        : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(data.error ?? "Health connection unavailable. Try again.");
  return data;
}
export default function HealthConnections({ date }: { date: string }) {
  const { user, configured } = useAuth();
  return (
    <HealthConnectionWorkspace
      key={configured ? (user?.id ?? "signed-out") : "local"}
      date={date}
    />
  );
}
function HealthConnectionWorkspace({ date }: { date: string }) {
  const { user } = useAuth();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const ownerRequest = useCallback(
    (path: string, body?: unknown) => request(path, body, user?.id),
    [user?.id],
  );
  const [archive, setArchive] = useState<HealthArchive | null>(null);
  const [deletion, setDeletion] = useState<"date" | "all" | "source" | null>(
    null,
  );
  const [deleteSource, setDeleteSource] = useState("");
  const [devices, setDevices] = useState<Device[]>([]);
  const [records, setRecords] = useState<ImportedRecord[]>([]);
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [total, setTotal] = useState(0);
  const [loadedDate, setLoadedDate] = useState<string | null>(null);
  const [iosLabel, setIosLabel] = useState("iPhone (Apple Health)");
  const [iosToken, setIosToken] = useState<{
    deviceId: string;
    label: string;
    bearerToken: string;
    syncUrl: string;
    widgetUrl: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<
    "token" | "syncUrl" | "widgetUrl" | null
  >(null);
  const copyTimerRef = useRef<number | null>(null);
  const copyValue = (
    field: "token" | "syncUrl" | "widgetUrl",
    value: string,
    label: string,
  ) => {
    void navigator.clipboard?.writeText(value).then(() => {
      if (!alive.current) return;
      setCopiedField(field);
      setMessage(`Copied ${label} to clipboard.`);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        if (alive.current) setCopiedField(null);
      }, 2000);
    });
  };
  const downloadIosConfig = () => {
    if (!iosToken) return;
    const payload = {
      deviceId: iosToken.deviceId,
      label: iosToken.label,
      syncUrl: iosToken.syncUrl,
      widgetUrl: iosToken.widgetUrl,
      bearerToken: iosToken.bearerToken,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "nova-iphone-sync-config.json";
    link.click();
    URL.revokeObjectURL(url);
    setMessage("Downloaded iPhone sync configuration JSON.");
  };
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const token = ++generation.current;
    setLoading(true);
    try {
      const [deviceData, recordData] = await Promise.all([
        ownerRequest("devices"),
        ownerRequest(`records?from=${date}&to=${date}&limit=100`),
      ]);
      if (token !== generation.current) return;
      setLoadedDate(date);
      setDevices(deviceData.devices);
      setRecords(
        recordData.records.filter((record: ImportedRecord) => !record.deleted),
      );
      setTotal(recordData.total ?? recordData.records.length);
      setError("");
    } catch (cause) {
      if (token === generation.current)
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load health records.",
        );
    } finally {
      if (token === generation.current) setLoading(false);
    }
  }, [date, ownerRequest]);
  useEffect(() => {
    void refresh();
    return () => {
      // Numeric cancellation token, not a DOM ref.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      generation.current++;
    };
  }, [refresh]);
  async function claim() {
    if (!consent || !code.trim() || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await ownerRequest("claim", { code: code.trim() });
      if (!alive.current) return;
      setCode("");
      setConsent(false);
      setMessage(
        "Device connected. Open the companion on your phone and tap Sync now.",
      );
      await refresh();
    } catch (cause) {
      if (!alive.current) return;
      setError(
        cause instanceof Error ? cause.message : "Device was not connected.",
      );
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function revoke() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    try {
      await ownerRequest("revoke", { deviceId: pending });
      if (!alive.current) return;
      setPending(null);
      setMessage(
        "Device disconnected. Previously imported records are retained.",
      );
      await refresh();
    } catch (cause) {
      if (!alive.current) return;
      setError(
        cause instanceof Error ? cause.message : "Device was not disconnected.",
      );
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (e) {
      if (alive.current)
        setError(e instanceof Error ? e.message : "Health operation failed.");
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function exportImports() {
    await perform(async () => {
      const data = parseHealthArchive(await ownerRequest("export"));
      if (!alive.current) return;
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `nova-health-imports-${date}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setMessage(
        `Exported all ${data.records.length} stored source records, including deleted records. No device credentials included.`,
      );
    });
  }
  async function restoreImports() {
    if (!archive) return;
    await perform(async () => {
      const result = await ownerRequest("restore", archive);
      if (!alive.current) return;
      setArchive(null);
      setMessage(
        `Restored ${result.count} source records to your signed-in account. Devices were not connected.`,
      );
      await refresh();
    });
  }
  async function deleteImports() {
    if (!deletion) return;
    await perform(async () => {
      const result = await ownerRequest("delete", {
        confirm: "DELETE IMPORTS",
        ...(deletion === "date" ? { from: date, to: date } : {}),
        ...(deletion === "source" ? { source: deleteSource } : {}),
      });
      if (!alive.current) return;
      setDeletion(null);
      setMessage(
        `Deleted ${result.count} imported records. Phone replays of deleted records remain blocked. New records can still sync cleanly.`,
      );
      await refresh();
    });
  }
  async function generateIosToken() {
    await perform(async () => {
      const result = await ownerRequest("ios-token", {
        label: iosLabel.trim() || "iPhone (Apple Health)",
      });
      if (!alive.current) return;
      setIosToken({
        deviceId: result.deviceId,
        label: result.label,
        bearerToken: result.bearerToken,
        syncUrl: result.syncUrl,
        widgetUrl: result.widgetUrl,
      });
      setMessage(
        `iPhone connection "${result.label}" created. Copy your one-time bearer token below before leaving this page.`,
      );
      await refresh();
    });
  }
  async function loadMore() {
    await perform(async () => {
      const token = generation.current;
      const data = await ownerRequest(
        `records?from=${date}&to=${date}&limit=100&offset=${records.length}`,
      );
      if (!alive.current || token !== generation.current) return;
      setRecords((prev) => [...prev, ...data.records]);
      setTotal(data.total);
    });
  }
  return (
    <div className="space-y-5">
      <section className="workspace-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Android Health Connect</h2>
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
            <Smartphone className="h-3 w-3" />
            Android
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Connect the NOVA Android companion to automatically import daily
          steps, sleep (with Deep/REM/Light stages), exercise sessions, active
          calories, nutrition calories consumed, body weight, hydration, and
          resting heart rate read-only from Google Health Connect.
        </p>
        {COMPANION_PACKAGES.androidApk.available && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                NOVA Android Companion (v{COMPANION_VERSION})
              </p>
              <p className="text-xs text-muted-foreground">
                Android 9+ · Health Connect read-only sync, Home Screen Widgets
                &amp; meal reminders (
                {formatPackageBytes(COMPANION_PACKAGES.androidApk.bytes)})
              </p>
            </div>
            <a
              href={COMPANION_PACKAGES.androidApk.href}
              download={COMPANION_PACKAGES.androidApk.filename}
              className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" />
              Download Android APK (v{COMPANION_VERSION})
            </a>
          </div>
        )}
        <ol className="list-decimal pl-5 text-sm space-y-2">
          <li>
            Tap <strong>Download Android APK</strong> above on your phone, open
            the downloaded file to install NOVA, and grant read permissions.
          </li>
          <li>
            Create a pairing code on the phone, then enter it here while signed
            in.
          </li>
          <li>
            After connecting, tap Sync now on the phone. Sync runs automatically
            or on demand.
          </li>
        </ol>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void claim();
          }}
        >
          <label className="field-label">
            Pairing code
            <Input
              autoComplete="off"
              value={code}
              maxLength={16}
              placeholder="16-character code from your phone"
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input
              className="mt-1 h-4 w-4 shrink-0"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            Allow this device to import Google Health Connect metrics read-only
            (steps, sleep, weight, exercise, active calories, nutrition
            calories, hydration, heart rate)
          </label>
          <Button type="submit" disabled={busy || !consent || !code.trim()}>
            Connect device
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">
          Pairing codes expire after ten minutes. Disconnecting stops future
          imports while retaining historical synced records.
        </p>
      </section>
      <section className="workspace-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>iPhone &amp; Apple Health (iOS Shortcuts / Companion App)</h2>
          <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-600 dark:text-sky-300">
            <Smartphone className="h-3 w-3" />
            iPhone / iOS
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Install NOVA directly on iPhone without terminal commands and sync
          Apple Health (food calories, water, workouts, sleep, steps, and
          weight) automatically and read-only.
        </p>
        <div className="flex flex-wrap gap-2">
          {COMPANION_PACKAGES.iphoneProfile.available && (
            <a
              href={COMPANION_PACKAGES.iphoneProfile.href}
              download={COMPANION_PACKAGES.iphoneProfile.filename}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" />
              Install iPhone App Profile (.mobileconfig ·{" "}
              {formatPackageBytes(COMPANION_PACKAGES.iphoneProfile.bytes)})
            </a>
          )}
          {COMPANION_PACKAGES.iphoneShortcut.available &&
            COMPANION_PACKAGES.iphoneShortcut.signed && (
              <a
                href={COMPANION_PACKAGES.iphoneShortcut.href}
                download={COMPANION_PACKAGES.iphoneShortcut.filename}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/50"
              >
                <Download className="h-3.5 w-3.5" />
                Download Apple Health Shortcut (.shortcut ·{" "}
                {formatPackageBytes(COMPANION_PACKAGES.iphoneShortcut.bytes)})
              </a>
            )}
          {COMPANION_PACKAGES.iosCompanionZip.available && (
            <a
              href={COMPANION_PACKAGES.iosCompanionZip.href}
              download={COMPANION_PACKAGES.iosCompanionZip.filename}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/50"
            >
              <Download className="h-3.5 w-3.5" />
              Download iOS SwiftUI Companion (.zip ·{" "}
              {formatPackageBytes(COMPANION_PACKAGES.iosCompanionZip.bytes)})
            </a>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Safari cannot sideload raw <code>.ipa</code> binaries without App
          Store or TestFlight, so the iPhone profile installs the full-screen
          app + iOS 16.4+ Web Push directly while Apple Health syncs
          automatically via Shortcuts or the downloadable SwiftUI bundle.
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="field-label flex-1 min-w-52">
            iPhone Device Label
            <Input
              value={iosLabel}
              maxLength={80}
              placeholder="iPhone (Apple Health)"
              onChange={(event) => setIosLabel(event.target.value)}
            />
          </label>
          <Button
            type="button"
            disabled={busy || !user}
            onClick={() => void generateIosToken()}
          >
            Generate iPhone Sync Token
          </Button>
        </div>
        {iosToken && (
          <div className="space-y-3 rounded-xl border border-primary/40 bg-primary/5 p-3.5 text-xs">
            <p className="font-semibold text-primary">
              One-time iPhone credential for {iosToken.label} (save now — never
              shown again):
            </p>
            <div className="space-y-1 font-mono break-all">
              <p>
                <strong>Authorization Header:</strong> Bearer{" "}
                {iosToken.bearerToken}
              </p>
              <p>
                <strong>Health Sync POST URL:</strong> {iosToken.syncUrl}
              </p>
              <p>
                <strong>Widget &amp; Timetable URL:</strong> {iosToken.widgetUrl}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  copyValue(
                    "token",
                    iosToken.bearerToken,
                    "iPhone bearer token",
                  )
                }
              >
                {copiedField === "token" ? (
                  <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                )}
                {copiedField === "token" ? "Copied!" : "Copy Bearer Token"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  copyValue("syncUrl", iosToken.syncUrl, "iOS sync URL")
                }
              >
                {copiedField === "syncUrl" ? (
                  <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                )}
                {copiedField === "syncUrl" ? "Copied!" : "Copy Sync URL"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  copyValue(
                    "widgetUrl",
                    iosToken.widgetUrl,
                    "iOS widget & timetable URL",
                  )
                }
              >
                {copiedField === "widgetUrl" ? (
                  <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                )}
                {copiedField === "widgetUrl" ? "Copied!" : "Copy Widget URL"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={downloadIosConfig}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Download Sync Config (.json)
              </Button>
            </div>
            <details className="rounded-lg border border-border/60 bg-background/60 p-2.5 text-muted-foreground">
              <summary className="cursor-pointer font-medium text-foreground">
                View iOS Shortcuts JSON body &amp; automation steps
              </summary>
              <div className="mt-2 space-y-1.5">
                <p>
                  1. Open Apple <strong>Shortcuts</strong> → Automation →{" "}
                  <strong>Time of Day</strong> or <strong>Charger</strong>.
                </p>
                <p>
                  2. Query Apple Health samples (Steps, Dietary Energy, Active
                  Energy, Water, Sleep, Weight, Workouts) and POST JSON to{" "}
                  <code>{iosToken.syncUrl}</code> with header{" "}
                  <code>Authorization: Bearer &lt;token&gt;</code>:
                </p>
                <pre className="overflow-x-auto rounded bg-muted/60 p-2 text-[11px] text-foreground">
                  {`{ "records": [{ "id": "ios-steps-YYYY-MM-DD", "type": "steps", "date": "YYYY-MM-DD", "value": 8500, "unit": "count", "source": "Apple Health", "measuredAt": "YYYY-MM-DDTHH:MM:SSZ", "updatedAt": 1700000000000 }] }`}
                </pre>
                <p>
                  Supported types:{" "}
                  <code>
                    steps, calories_consumed, active_calories, hydration, sleep,
                    weight, exercise, resting_hr
                  </code>
                  .
                </p>
              </div>
            </details>
          </div>
        )}
      </section>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <section className="workspace-panel space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2>Devices</h2>
          <Button
            variant="outline"
            disabled={loading || busy}
            onClick={() => void refresh()}
          >
            Refresh connection
          </Button>
        </div>
        {loading ? (
          <p role="status">Loading connections…</p>
        ) : loadedDate &&
          devices.filter((device) => !device.revokedAt).length === 0 ? (
          <p>No device connected.</p>
        ) : (
          devices
            .filter((device) => !device.revokedAt)
            .map((device) => (
              <div
                key={device.id}
                className="border-t border-border pt-3 space-y-2"
              >
                <h3 className="font-medium">{device.label}</h3>
                <p className="text-sm text-muted-foreground">
                  {device.lastSyncAt
                    ? `Last sync: ${new Date(device.lastSyncAt).toLocaleString()}`
                    : "Waiting for the first sync from your phone."}
                </p>
                {pending === device.id ? (
                  <div className="space-y-2">
                    <p className="text-sm">
                      Stop this device from importing new records?
                    </p>
                    <div className="flex gap-2">
                      <Button disabled={busy} onClick={() => void revoke()}>
                        Confirm disconnect
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setPending(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => setPending(device.id)}
                    aria-label={`Disconnect ${device.label}`}
                  >
                    Disconnect
                  </Button>
                )}
              </div>
            ))
        )}
      </section>
      <section className="workspace-panel space-y-3">
        <h2>Imported records · {date}</h2>
        <p className="text-sm text-muted-foreground">
          Read-only source records imported directly from Health Connect or
          Apple Health.
        </p>
        {!loading && loadedDate === date && !records.length && (
          <p>No imported records for this date.</p>
        )}
        {(loadedDate === date ? records : []).map((record) => (
          <div
            key={`${record.deviceId ?? ""}:${record.id}`}
            className="border-t border-border pt-3 flex flex-wrap justify-between gap-2"
          >
            <div>
              <strong className="capitalize">{record.type}</strong>
              <p className="text-sm">
                {record.value} {record.unit}
              </p>
              <p className="text-xs text-muted-foreground">{record.source}</p>
              {record.measurementKind && (
                <p className="text-xs text-muted-foreground">
                  {record.measurementKind.replaceAll("-", " ")}
                </p>
              )}
            </div>
            <time
              className="text-xs text-muted-foreground"
              dateTime={record.measuredAt}
            >
              {new Date(record.measuredAt).toLocaleTimeString()}
            </time>
          </div>
        ))}
        {loadedDate === date && total > records.length && (
          <p className="text-sm">
            Showing {records.length} of {total} source records for this date.
            <Button
              variant="outline"
              disabled={busy || loading}
              onClick={() => void loadMore()}
            >
              Load more imported records
            </Button>
          </p>
        )}
      </section>
      <section className="workspace-panel space-y-3">
        <h2>Manage imported health data</h2>
        <p className="text-sm text-muted-foreground">
          Export includes every stored record and deletion marker. Archives
          support up to 5,000 records and 20 MB; larger exports report an error
          instead of saving an incomplete file. Restore keeps source labels and
          never reconnects devices. Conflicting source records must be reviewed
          before restore.
        </p>
        <Button
          variant="outline"
          disabled={busy || loading || !loadedDate}
          onClick={() => void exportImports()}
        >
          Export all health imports
        </Button>
        <label className="field-label">
          Restore health archive
          <input
            type="file"
            accept="application/json,.json"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              void perform(async () => {
                if (file.size > 20000000)
                  throw Error("Choose a health archive smaller than 20 MB.");
                const data = parseHealthArchive(JSON.parse(await file.text()));
                if (alive.current) setArchive(data);
              });
            }}
          />
        </label>
        {archive && (
          <div className="space-y-2">
            <p>
              Review restore: {archive.records.length} source records (
              {archive.records.filter((r) => r.deleted).length} deleted),
              exported {new Date(archive.exportedAt).toLocaleString()}. Restore
              to this signed-in account?
            </p>
            <Button disabled={busy} onClick={() => void restoreImports()}>
              Confirm restore health imports
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => setArchive(null)}
            >
              Cancel restore
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy || loading || !loadedDate}
            onClick={() => setDeletion("date")}
          >
            Delete imports for {date}
          </Button>
          <Button
            variant="outline"
            disabled={busy || loading || !loadedDate}
            onClick={() => setDeletion("all")}
          >
            Delete all health imports
          </Button>
          <Button
            variant="outline"
            disabled={busy || loading || !loadedDate}
            onClick={() => setDeletion("source")}
          >
            Delete imports by source
          </Button>
        </div>
        {deletion && (
          <div className="space-y-2">
            {deletion === "source" && (
              <label className="field-label">
                Exact source name
                <Input
                  value={deleteSource}
                  onChange={(e) => setDeleteSource(e.target.value)}
                />
              </label>
            )}
            <p>
              Delete{" "}
              {deletion === "all"
                ? "all imported health data"
                : deletion === "date"
                  ? `imports dated ${date}`
                  : `imports from ${deleteSource || "the selected source"}`}
              ? This blocks device replays of the deleted records. New records
              can still sync. You can explicitly restore an archive;
              disconnecting devices is a separate action.
            </p>
            <Button
              disabled={busy || (deletion === "source" && !deleteSource.trim())}
              onClick={() => void deleteImports()}
            >
              Confirm delete health imports
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => setDeletion(null)}
            >
              Cancel deletion
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
