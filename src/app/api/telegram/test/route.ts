import { NextResponse, type NextRequest } from "next/server.js";
import { isAllowedPersonalUser, isLocalHost } from "../../../../lib/personal-access.ts";
import { pushAdmin } from "../../../../lib/push-server.ts";
import { createRequestAuth } from "../../../../lib/supabase/request.ts";
import {
  getPrivateTelegramChatFor,
  sendTelegramMessageOutcomeFor,
  sharedBotToken,
  validTelegramChatId,
} from "../../../../lib/telegram-server.ts";
import { validBotToken } from "../../../../lib/user-telegram.ts";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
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

  try {
    const body = (await request.json().catch(() => ({}))) as {
      chatId?: unknown;
      botToken?: unknown;
      message?: unknown;
    };

    let savedChatId = "";
    let savedBotToken: string | null = null;
    if (
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)
    ) {
      const { data } = await pushAdmin()
        .from("user_telegram_settings")
        .select("chat_id, bot_token")
        .eq("user_id", user.id)
        .maybeSingle();
      const row = data as { chat_id?: string | null; bot_token?: string | null } | null;
      savedChatId = row?.chat_id ?? "";
      savedBotToken = row?.bot_token ?? null;
    }

    const suppliedChat =
      typeof body.chatId === "string" ? body.chatId.trim() : "";
    const suppliedToken =
      typeof body.botToken === "string" ? body.botToken.trim() : "";

    const chatId = suppliedChat || savedChatId;
    const botToken = suppliedToken
      ? validBotToken(suppliedToken)
        ? suppliedToken
        : ""
      : savedBotToken || sharedBotToken() || "";

    if (!validTelegramChatId(chatId)) {
      return respond(
        { error: "Enter a valid numeric Telegram Chat ID first." },
        400,
      );
    }
    if (!botToken) {
      return respond(
        { error: "Enter a Bot Token or configure the shared server bot." },
        400,
      );
    }

    await getPrivateTelegramChatFor({ botToken, chatId });
    const text =
      typeof body.message === "string" && body.message.trim()
        ? body.message.trim().slice(0, 1000)
        : "NOVA test · Telegram notifications are connected for your workspace.";
    const outcome = await sendTelegramMessageOutcomeFor(text, {
      botToken,
      chatId,
    });
    if (outcome.kind !== "accepted") {
      return respond(
        {
          error: `Telegram rejected the test (${outcome.code}). Open your bot in Telegram and send /start first.`,
        },
        502,
      );
    }
    return respond({ ok: true, messageId: outcome.messageId });
  } catch (error) {
    return respond(
      {
        error:
          error instanceof Error
            ? error.message
            : "Telegram private chat could not be verified.",
      },
      400,
    );
  }
}
