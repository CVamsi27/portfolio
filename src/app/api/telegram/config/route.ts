import { NextResponse, type NextRequest } from "next/server.js";
import { isAllowedPersonalUser, isLocalHost } from "../../../../lib/personal-access.ts";
import { pushAdmin } from "../../../../lib/push-server.ts";
import { createRequestAuth } from "../../../../lib/supabase/request.ts";
import {
  getPrivateTelegramChatFor,
  sharedBotToken,
  validTelegramChatId,
} from "../../../../lib/telegram-server.ts";
import {
  validBotToken,
  validTimeZone,
  type UserTelegramSettingsPublic,
} from "../../../../lib/user-telegram.ts";

export const runtime = "nodejs";

function storageConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY),
  );
}

const DEFAULT_SETTINGS: UserTelegramSettingsPublic = {
  enabled: false,
  chatId: "",
  hasCustomBotToken: false,
  timezone: "UTC",
  includeRoutine: true,
  includeTimetable: false,
};

function isMissingRelation(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /does not exist|schema cache/i.test(error.message ?? "")
  );
}

export async function GET(request: NextRequest) {
  const auth = createRequestAuth(request);
  const respond = (body: unknown, status = 200) =>
    auth.finish(
      NextResponse.json(body, {
        status,
        headers: { "Cache-Control": "private, no-store" },
      }),
    );

  if (!auth.client)
    return respond({ error: "Authentication is not configured." }, 503);
  const user = await auth.getUser(true);
  if (!user) return respond({ error: "Authentication required." }, 401);
  if (
    !isLocalHost(request.headers.get("host") ?? "") &&
    !isAllowedPersonalUser(user)
  )
    return respond({ error: "Access denied." }, 403);

  const storage = storageConfigured();
  const sharedBot = Boolean(sharedBotToken());
  if (!storage) {
    return respond({
      configured: { sharedBot, storage: false, tableUnavailable: false },
      settings: DEFAULT_SETTINGS,
    });
  }

  try {
    const admin = pushAdmin();
    const { data, error } = await admin
      .from("user_telegram_settings")
      .select(
        "enabled, chat_id, bot_token, timezone, include_routine, include_timetable",
      )
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      if (isMissingRelation(error)) {
        return respond({
          configured: { sharedBot, storage: true, tableUnavailable: true },
          settings: DEFAULT_SETTINGS,
        });
      }
      return respond({ error: "Unable to load Telegram configuration." }, 503);
    }

    const row = data as {
      enabled?: boolean;
      chat_id?: string | null;
      bot_token?: string | null;
      timezone?: string;
      include_routine?: boolean;
      include_timetable?: boolean;
    } | null;

    return respond({
      configured: { sharedBot, storage: true, tableUnavailable: false },
      settings: row
        ? {
            enabled: Boolean(row.enabled),
            chatId: row.chat_id ?? "",
            hasCustomBotToken: Boolean(row.bot_token),
            timezone: row.timezone ?? "UTC",
            includeRoutine: row.include_routine !== false,
            includeTimetable: Boolean(row.include_timetable),
          }
        : DEFAULT_SETTINGS,
    });
  } catch {
    return respond({ error: "Unable to load Telegram configuration." }, 503);
  }
}

export async function PUT(request: NextRequest) {
  const auth = createRequestAuth(request);
  const respond = (body: unknown, status = 200) =>
    auth.finish(
      NextResponse.json(body, {
        status,
        headers: { "Cache-Control": "private, no-store" },
      }),
    );

  if (!auth.client)
    return respond({ error: "Authentication is not configured." }, 503);
  const user = await auth.getUser(true);
  if (!user) return respond({ error: "Authentication required." }, 401);
  if (
    !isLocalHost(request.headers.get("host") ?? "") &&
    !isAllowedPersonalUser(user)
  )
    return respond({ error: "Access denied." }, 403);
  if (!storageConfigured())
    return respond({ error: "Server storage is not configured." }, 503);

  try {
    const raw = await request.text();
    if (raw.length > 4096)
      return respond({ error: "Request body too large." }, 400);
    const body = JSON.parse(raw) as Record<string, unknown>;

    const enabled = body.enabled === true;
    const chatId = typeof body.chatId === "string" ? body.chatId.trim() : "";
    const timezone =
      typeof body.timezone === "string" && body.timezone.trim()
        ? body.timezone.trim()
        : "UTC";
    const includeRoutine = body.includeRoutine !== false;
    const includeTimetable = body.includeTimetable === true;
    const clearBotToken = body.clearBotToken === true;
    const suppliedToken =
      typeof body.botToken === "string" ? body.botToken.trim() : "";

    if (!validTimeZone(timezone))
      return respond({ error: "Choose a valid IANA timezone." }, 400);
    if (chatId && !validTelegramChatId(chatId))
      return respond(
        { error: "Telegram Chat ID must be a numeric ID." },
        400,
      );
    if (suppliedToken && !validBotToken(suppliedToken))
      return respond(
        { error: "Custom Bot Token format looks invalid." },
        400,
      );
    if (enabled && !chatId)
      return respond(
        { error: "Enter your numeric Telegram Chat ID before enabling." },
        400,
      );

    const admin = pushAdmin();
    const { data: existing, error: readErr } = await admin
      .from("user_telegram_settings")
      .select("bot_token")
      .eq("user_id", user.id)
      .maybeSingle();

    if (readErr) {
      return respond(
        {
          error: isMissingRelation(readErr)
            ? "Run migration 0020_user_telegram.sql to enable multi-user Telegram setup."
            : "Unable to save Telegram settings.",
        },
        503,
      );
    }

    const existingToken =
      (existing as { bot_token?: string | null } | null)?.bot_token ?? null;
    const nextToken = clearBotToken
      ? null
      : suppliedToken
        ? suppliedToken
        : existingToken;

    const effectiveToken = nextToken || sharedBotToken();
    if (enabled) {
      if (!effectiveToken) {
        return respond(
          {
            error:
              "Enter a Telegram Bot Token from @BotFather (no shared server bot token is configured).",
          },
          400,
        );
      }
      await getPrivateTelegramChatFor({ botToken: effectiveToken, chatId });
    }

    const { error: writeErr } = await admin
      .from("user_telegram_settings")
      .upsert(
        {
          user_id: user.id,
          enabled,
          chat_id: chatId || null,
          bot_token: nextToken,
          timezone,
          include_routine: includeRoutine,
          include_timetable: includeTimetable,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );

    if (writeErr)
      return respond({ error: "Unable to save Telegram settings." }, 503);

    return respond({
      ok: true,
      settings: {
        enabled,
        chatId,
        hasCustomBotToken: Boolean(nextToken),
        timezone,
        includeRoutine,
        includeTimetable,
      },
    });
  } catch (error) {
    return respond(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to verify and save Telegram settings.",
      },
      400,
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = createRequestAuth(request);
  const respond = (body: unknown, status = 200) =>
    auth.finish(
      NextResponse.json(body, {
        status,
        headers: { "Cache-Control": "private, no-store" },
      }),
    );

  if (!auth.client)
    return respond({ error: "Authentication is not configured." }, 503);
  const user = await auth.getUser(true);
  if (!user) return respond({ error: "Authentication required." }, 401);
  if (
    !isLocalHost(request.headers.get("host") ?? "") &&
    !isAllowedPersonalUser(user)
  )
    return respond({ error: "Access denied." }, 403);
  if (!storageConfigured())
    return respond({ error: "Server storage is not configured." }, 503);

  try {
    const admin = pushAdmin();
    await admin.from("user_telegram_settings").delete().eq("user_id", user.id);
    return respond({ ok: true, settings: DEFAULT_SETTINGS });
  } catch {
    return respond({ error: "Unable to remove Telegram settings." }, 503);
  }
}
