"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Registers the service worker after load and surfaces an in-app update
 * prompt: when a freshly installed worker takes over while a controller
 * already existed (a real version upgrade, not first install), a bottom
 * banner offers "Refresh" to load the new build.
 * Registration failures are silent (app works unchanged).
 */
export default function PWARegister() {
  const [updateReady, setUpdateReady] = useState(false);
  const hadController = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return; // avoid dev cache confusion

    hadController.current = Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      // Only a real upgrade replaces an existing controller.
      if (hadController.current) setUpdateReady(true);
    };
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );

    const register = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((registration) => {
          // A worker already waiting from an earlier visit also counts.
          if (registration.waiting && navigator.serviceWorker.controller) {
            setUpdateReady(true);
          }
          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            installing?.addEventListener("statechange", () => {
              if (
                installing.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                setUpdateReady(true);
              }
            });
          });
        })
        .catch(() => undefined);
    };

    if (document.readyState === "complete") {
      register();
      return () =>
        navigator.serviceWorker.removeEventListener(
          "controllerchange",
          onControllerChange,
        );
    }
    window.addEventListener("load", register, { once: true });
    return () =>
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
  }, []);

  if (!updateReady) return null;

  const refresh = () => {
    navigator.serviceWorker.controller?.postMessage("SKIP_WAITING");
    window.location.reload();
  };

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-3 z-[80] mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-lg"
    >
      <p className="text-sm text-foreground">
        <span className="font-semibold">NOVA is up to date.</span>{" "}
        <span className="text-muted-foreground">
          Refresh to load the new version.
        </span>
      </p>
      <button
        type="button"
        onClick={refresh}
        className="min-h-10 shrink-0 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-transform active:scale-95"
      >
        Refresh
      </button>
    </div>
  );
}
