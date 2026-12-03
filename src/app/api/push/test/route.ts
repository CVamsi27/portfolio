import { NextResponse } from "next/server.js";
import { authenticatedRequest } from "../../../../lib/supabase/auth-request.ts";
import { isAllowedPersonalUser, isLocalHost } from "../../../../lib/personal-access.ts";
import {
  pushAdmin,
  pushConfigured,
  sendWebPushNotification,
  validPushEndpoint,
} from "../../../../lib/push-server.ts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await authenticatedRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }
  if (
    !isLocalHost(new URL(request.url).host) &&
    !isAllowedPersonalUser(user)
  ) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }
  if (!pushConfigured()) {
    return NextResponse.json(
      { error: "Web Push is not configured on this server." },
      { status: 503 },
    );
  }

  try {
    const admin = pushAdmin();
    const { data: subscriptions, error } = await admin
      .from("push_subscriptions")
      .select("endpoint,p256dh,auth,detailed")
      .eq("user_id", user.id);
    if (error) throw error;
    if (!subscriptions?.length) {
      return NextResponse.json(
        { error: "No subscribed devices found for your account." },
        { status: 404 },
      );
    }

    let sent = 0;
    let failed = 0;
    for (const subscription of subscriptions) {
      if (!validPushEndpoint(subscription.endpoint)) continue;
      try {
        await sendWebPushNotification(subscription, {
          title: "NOVA Push Test",
          body: subscription.detailed
            ? "Native Web Push notifications are active on this device."
            : "Test reminder delivered from NOVA.",
          url: "/hub",
          tag: `nova-push-test-${Date.now()}`,
        });
        sent++;
      } catch (err) {
        failed++;
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await admin
            .from("push_subscriptions")
            .delete()
            .eq("user_id", user.id)
            .eq("endpoint", subscription.endpoint);
        }
      }
    }

    return NextResponse.json(
      { ok: sent > 0, sent, failed },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to send test notification." },
      { status: 503 },
    );
  }
}
