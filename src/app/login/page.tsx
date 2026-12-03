"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import PersonalShell from "@/components/trackers/PersonalShell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth-store";
import { KeyRound, Loader2, UserCheck, Wrench } from "lucide-react";
import {
  isAllowedPersonalUser,
  isPersonalHost,
  safePersonalReturn,
} from "@/lib/personal-access";
import { useToast } from "@/components/ui/use-toast";

const subscribeHost = () => () => {};
const personalBrowser = () => isPersonalHost(window.location.host);

function StatusIcon({
  children,
  variant,
}: {
  children: React.ReactNode;
  variant: "primary" | "success" | "warn";
}) {
  return (
    <span
      className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-lg ${
        variant === "success"
          ? "bg-gradient-to-br from-emerald-500 to-emerald-600 shadow-emerald-500/25"
          : variant === "warn"
            ? "bg-gradient-to-br from-amber-500 to-orange-600 shadow-amber-500/25"
            : "bg-[var(--color-dossier-lime)] text-[#071014] shadow-[rgba(200,255,61,0.2)]"
      }`}
    >
      {children}
    </span>
  );
}

export default function LoginPage() {
  const [destination, setDestination] = useState("/hub");
  const [loginError, setLoginError] = useState<string | null>(null);
  const personal = useSyncExternalStore(
    subscribeHost,
    personalBrowser,
    () => false,
  );
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setDestination(safePersonalReturn(params.get("next")));
    setLoginError(params.get("error"));
  }, []);
  const { user, loading, configured } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const { toast } = useToast();

  const signIn = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setSigningIn(true);
    try {
      if (user && personal && !isAllowedPersonalUser(user)) {
        await sb.auth.signOut({ scope: "local" });
      }
      const { error } = await sb.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        toast({
          title: "Sign in failed",
          description: error.message || "Could not connect to Google sign in.",
        });
      }
    } catch {
      toast({
        title: "Sign in error",
        description: "An unexpected error occurred. Please try again.",
      });
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <PersonalShell
      icon="login"
      showDock={false}
      title="Sign in"
      subtitle="Use your Google account to access your saved workspace."
    >
      <Card
        variant="dossier"
        className="overflow-hidden border-[color-mix(in_srgb,var(--color-dossier-lime)_30%,transparent)] bg-card shadow-xl shadow-[rgba(200,255,61,0.05)]"
      >
        <CardContent className="flex flex-col items-center p-8 text-center">
          {loginError === "sign-in-failed" && (
            <p role="alert" className="mb-4 text-sm text-muted-foreground">
              Sign-in could not be completed. Please try again.
            </p>
          )}
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-6">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">
                Checking authentication…
              </p>
            </div>
          ) : !configured ? (
            <>
              <StatusIcon variant="warn">
                <Wrench className="h-7 w-7 text-white" />
              </StatusIcon>
              <h2 className="font-display mt-4 text-xl font-bold">
                {personal
                  ? "Sign-in is unavailable"
                  : "Your workspace is ready"}
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                {personal
                  ? "This private workspace requires Google sign-in. Access is unavailable until sign-in is configured."
                  : "Cloud sync is unavailable. Your trackers and saved items work on this device."}
              </p>
              {!personal && (
                <Link
                  href={destination}
                  className="mt-4 inline-block text-sm text-primary hover:underline"
                >
                  Continue to workspace
                </Link>
              )}
            </>
          ) : personal &&
            ((user && !isAllowedPersonalUser(user)) ||
              loginError === "access-denied") ? (
            <>
              <StatusIcon variant="warn">
                <KeyRound className="h-7 w-7 text-white" />
              </StatusIcon>
              <h2 className="font-display mt-4 text-xl font-bold">
                Access denied
              </h2>
              <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                Sign in with a verified Google account to open your private
                NOVA workspace.
              </p>
              <Button
                className="mt-5 w-full"
                onClick={signIn}
                disabled={signingIn}
              >
                Sign in with another Google account
              </Button>
            </>
          ) : user ? (
            <>
              <StatusIcon variant="success">
                <UserCheck className="h-7 w-7 text-white" />
              </StatusIcon>
              <h2 className="font-display mt-4 text-xl font-bold">
                You&apos;re signed in
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">{user.email}</p>
              <Button asChild className="mt-5 w-full">
                <Link href={destination}>Continue to workspace</Link>
              </Button>
              <Button
                variant="ghost"
                className="mt-2 w-full"
                onClick={() => getSupabase()?.auth.signOut()}
              >
                Sign out
              </Button>
            </>
          ) : (
            <>
              <StatusIcon variant="primary">
                <KeyRound className="h-7 w-7 text-white" />
              </StatusIcon>
              <h2 className="font-display mt-4 text-xl font-bold">
                Sign in with Google
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                {personal
                  ? "Sign in with a verified Google account to open your own personalized NOVA workspace."
                  : "Your timetable, goals, Health Connect insights, reminders, and motivation sync across devices."}
              </p>
              <Button
                className="mt-5 w-full min-h-11"
                onClick={signIn}
                disabled={signingIn}
              >
                {signingIn ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Signing in…
                  </>
                ) : (
                  "Continue with Google"
                )}
              </Button>
              <ul className="mt-5 w-full space-y-1.5 border-t border-border/60 pt-4 text-left text-xs text-muted-foreground">
                <li>• Account-isolated workspace personalized to your Google sign-in</li>
                <li>• Custom recurring timetable, quick links &amp; Telegram alerts</li>
                <li>• Read-only Google Health Connect &amp; Apple Health metrics</li>
              </ul>
              {!personal && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Public pages stay open:{" "}
                  <Link href="/" className="hover:underline">
                    home
                  </Link>{" "}
                  ·{" "}
                  <Link href="/share" className="hover:underline">
                    Sharing
                  </Link>
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </PersonalShell>
  );
}
