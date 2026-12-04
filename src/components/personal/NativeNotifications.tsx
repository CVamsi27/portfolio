"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, Download, Send, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { COMPANION_PACKAGES } from "@/lib/companion-downloads";
import { getSupabase } from "@/lib/supabase/client";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

function detectIosAndStandalone(): { isIos: boolean; isStandalone: boolean } {
  if (typeof window === "undefined") {
    return { isIos: false, isStandalone: false };
  }
  const ua = navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    nav.standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  return { isIos, isStandalone };
}

async function authHeaders(): Promise<Record<string, string>> {
  const session = await getSupabase()?.auth.getSession();
  const token = session?.data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function NativeNotifications() {
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [{ isIos, isStandalone }, setPlatform] = useState({
    isIos: false,
    isStandalone: false,
  });
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [detailed, setDetailed] = useState(false);
  const [deviceCount, setDeviceCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [recent, setRecent] = useState<
    Array<{
      title: string | null;
      body: string | null;
      url: string | null;
      delivered_at: string | null;
    }>
  >([]);

  const refreshState = useCallback(async () => {
    if (typeof window === "undefined") return;
    const hasSupport =
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(hasSupport);
    if ("Notification" in window) {
      setPermission(Notification.permission);
    }
    setPlatform(detectIosAndStandalone());

    try {
      const cfgRes = await fetch("/api/push/config", { cache: "no-store" });
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as { publicKey?: string | null };
        setPublicKey(cfg.publicKey ?? null);
      }
    } catch {
      // Push config unavailable; handled below.
    } finally {
      setConfigLoaded(true);
    }

    const headers = await authHeaders();
    if (headers.Authorization) {
      try {
        const subRes = await fetch("/api/push/subscription", {
          headers,
          cache: "no-store",
        });
        if (subRes.ok) {
          const data = (await subRes.json()) as {
            subscriptions?: Array<{ endpoint: string; detailed?: boolean }>;
          };
          const list = data.subscriptions ?? [];
          setDeviceCount(list.length);
          if (hasSupport) {
            const reg = await navigator.serviceWorker.ready;
            const current = await reg.pushManager.getSubscription();
            if (current) {
              const matched = list.find((s) => s.endpoint === current.endpoint);
              setSubscribed(Boolean(matched));
              if (matched) setDetailed(Boolean(matched.detailed));
            } else {
              setSubscribed(false);
            }
          }
        }
      } catch {
        // Subscription state remains local if offline.
      }
    }

    // In-app history of dispatched OS notifications (RLS: own rows only).
    try {
      const supabase = getSupabase();
      if (supabase) {
        const { data } = await supabase
          .from("push_deliveries")
          .select("title,body,url,delivered_at")
          .eq("status", "sent")
          .order("delivered_at", { ascending: false })
          .limit(8);
        setRecent((data ?? []) as typeof recent);
      }
    } catch {
      // History is best-effort; the section simply stays empty.
    }
  }, []);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  async function enablePush() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!supported) {
        throw Error("Native Web Push is not supported in this browser.");
      }
      if (isIos && !isStandalone) {
        throw Error(
          "On iOS, install NOVA via Share → Add to Home Screen first (iOS 16.4+), then open it from your Home Screen.",
        );
      }
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        throw Error("Browser notification permission was denied or dismissed.");
      }

      if (!publicKey) {
        setNotice(
          "OS notification permission granted for live tab alerts. Background server Web Push awaits VAPID configuration.",
        );
        return;
      }

      const headers = await authHeaders();
      if (!headers.Authorization) {
        throw Error("Sign in to register this device for background Web Push.");
      }

      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      const subscription =
        existing ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        }));

      const res = await fetch("/api/push/subscription", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          detailed,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw Error(data.error ?? "Unable to save push subscription.");
      }
      setSubscribed(true);
      setNotice("Native Web Push enabled for this device.");
      await refreshState();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not enable notifications.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const reg = await navigator.serviceWorker.ready;
      const current = await reg.pushManager.getSubscription();
      if (current) {
        const endpoint = current.endpoint;
        await current.unsubscribe();
        const headers = await authHeaders();
        if (headers.Authorization) {
          await fetch("/api/push/subscription", {
            method: "DELETE",
            headers: {
              "Content-Type": "application/json",
              ...headers,
            },
            body: JSON.stringify({ endpoint }),
          });
        }
      }
      setSubscribed(false);
      setNotice("Push notifications disabled on this device.");
      await refreshState();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not disable notifications.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleDetailed(next: boolean) {
    setDetailed(next);
    if (!subscribed) return;
    setBusy(true);
    setError("");
    try {
      const reg = await navigator.serviceWorker.ready;
      const current = await reg.pushManager.getSubscription();
      const headers = await authHeaders();
      if (!current || !headers.Authorization) return;
      const res = await fetch("/api/push/subscription", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({
          subscription: current.toJSON(),
          detailed: next,
        }),
      });
      if (!res.ok) {
        throw Error("Unable to update notification detail preference.");
      }
      setNotice(
        next
          ? "Lock-screen notifications will include block titles and action links."
          : "Lock-screen notifications will stay minimal and private.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update preference.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendTestNotification() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const headers = await authHeaders();
      if (subscribed && publicKey && headers.Authorization) {
        const res = await fetch("/api/push/test", {
          method: "POST",
          headers,
        });
        const data = (await res.json().catch(() => ({}))) as {
          sent?: number;
          error?: string;
        };
        if (res.ok && (data.sent ?? 0) > 0) {
          setNotice(
            `Sent live Web Push test to ${data.sent} registered device(s).`,
          );
          return;
        }
        if (!res.ok && res.status !== 404 && res.status !== 503) {
          throw Error(data.error ?? "Test push failed.");
        }
      }

      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        const reg = await navigator.serviceWorker?.ready.catch(() => null);
        if (reg?.showNotification) {
          await reg.showNotification("NOVA Local Notification Test", {
            body: "Native OS alerts work in this browser. Timetable & routine reminders will appear here.",
            icon: "/icons/icon-192.png",
            tag: "nova-local-test",
            data: { url: "/hub" },
          });
        } else {
          new Notification("NOVA Local Notification Test", {
            body: "Native OS alerts work in this browser.",
            icon: "/icons/icon-192.png",
          });
        }
        setNotice("Delivered local OS test notification.");
      } else {
        throw Error(
          "Enable native notifications on this device first before sending a test.",
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send test notification.",
      );
    } finally {
      setBusy(false);
    }
  }

  const statusDotClass = subscribed
    ? "bg-emerald-500"
    : permission === "denied"
      ? "bg-destructive"
      : permission === "granted"
        ? "bg-emerald-400"
        : "bg-amber-400";
  const platformTag = isIos
    ? isStandalone
      ? "iOS PWA"
      : "iOS Safari"
    : "Android · Desktop";

  return (
    <div className="space-y-4 rounded-2xl border border-border/70 bg-card/90 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-semibold">
            <Bell className="h-4 w-4 text-primary" />
            Native OS &amp; Web Push Notifications
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Receive native lock-screen alerts on iOS (16.4+ Home Screen PWA),
            Android, and desktop for custom timetable blocks, routines, and
            scheduled reminders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md border border-border/70 bg-background/60 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {platformTag}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border/70 bg-background/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            <span
              aria-hidden
              className={`h-2 w-2 rounded-full ${statusDotClass}`}
            />
            {subscribed
              ? `Subscribed (${deviceCount} device${deviceCount === 1 ? "" : "s"})`
              : permission === "granted"
                ? "Tab Alerts Active"
                : permission === "denied"
                  ? "Permission Blocked"
                  : "Not Enabled"}
          </span>
        </div>
      </div>

      {isIos && !isStandalone && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-foreground">
          <p className="flex items-center gap-1.5 font-semibold text-primary">
            <Smartphone className="h-3.5 w-3.5" />
            iPhone / iPad setup (iOS 16.4+)
          </p>
          <p className="mt-1 text-muted-foreground">
            Apple enables Web Push only for installed Home Screen apps. Install
            using our{" "}
            <a
              href={COMPANION_PACKAGES.iphoneProfile.href}
              download={COMPANION_PACKAGES.iphoneProfile.filename}
              className="inline-flex items-center gap-1 font-semibold text-primary underline"
            >
              <Download className="h-3 w-3" />
              iPhone App Profile (.mobileconfig)
            </a>{" "}
            or tap <strong>Share → Add to Home Screen</strong> in Safari, reopen
            NOVA from your Home Screen icon, then tap{" "}
            <strong>Enable Native Push</strong> here.
          </p>
        </div>
      )}

      {configLoaded && !publicKey && (
        <p className="text-xs text-muted-foreground">
          Background Web Push keys (<code>VAPID_PUBLIC_KEY</code>) are not
          configured on the server yet; browser OS alerts still run while NOVA
          is open or on Android via the companion app.
        </p>
      )}

      <label className="flex items-center gap-2 text-xs text-foreground">
        <input
          type="checkbox"
          checked={detailed}
          disabled={busy}
          onChange={(e) => void toggleDetailed(e.target.checked)}
        />
        <span>
          Show block titles and deep links on lock screen (off keeps alerts
          generic for privacy)
        </span>
      </label>

      {recent.length > 0 && (
        <div className="rounded-xl border border-border/60 bg-background/40 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Recent app notifications
          </p>
          <ul className="mt-2 space-y-2">
            {recent.map((item, index) => (
              <li
                key={`${item.delivered_at ?? "pending"}-${index}`}
                className="text-xs"
              >
                <span className="font-medium text-foreground">
                  {item.title ?? "NOVA reminder"}
                </span>
                {item.body ? (
                  <span className="text-muted-foreground">
                    {" "}
                    — {item.body}
                  </span>
                ) : null}
                {item.delivered_at ? (
                  <span className="ml-1 text-[10px] text-muted-foreground/70">
                    {new Date(item.delivered_at).toLocaleString()}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!subscribed ? (
          <Button
            type="button"
            size="sm"
            className="min-h-10"
            disabled={busy || (isIos && !isStandalone)}
            onClick={() => void enablePush()}
          >
            <Bell className="mr-1.5 h-3.5 w-3.5" />
            Enable Native Push
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10"
            disabled={busy}
            onClick={() => void disablePush()}
          >
            <BellOff className="mr-1.5 h-3.5 w-3.5" />
            Disable on This Device
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="min-h-10"
          disabled={busy}
          onClick={() => void sendTestNotification()}
        >
          <Send className="mr-1.5 h-3.5 w-3.5" />
          Send Test Notification
        </Button>
      </div>

      {notice && <p className="text-xs text-emerald-500">{notice}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
