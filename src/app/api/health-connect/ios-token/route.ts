import { randomBytes, randomUUID } from "node:crypto";
import { secretDigest } from "../../../../lib/health-connect.ts";
import {
  HealthApiError,
  digestText,
  healthFailure,
  healthOwner,
  healthResponse,
  healthRpc,
  healthThrottle,
  requestRateKey,
} from "../../../../lib/health-connect-server.ts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await healthOwner(request);
    await healthThrottle(request, "claim", user.id);

    const rawText = await request.text().catch(() => "");
    if (rawText.length > 2000) {
      throw new HealthApiError("Health request is too large.", 413);
    }

    let rawLabel = "";
    if (rawText.trim()) {
      let parsed: { label?: unknown };
      try {
        parsed = JSON.parse(rawText) as { label?: unknown };
      } catch {
        throw new HealthApiError("Invalid JSON request.", 400);
      }
      if (typeof parsed?.label === "string") {
        rawLabel = parsed.label.trim();
      }
    }
    const label = (rawLabel || "iPhone (Apple Health)").slice(0, 80);

    const deviceId = randomUUID();
    const secret = randomBytes(32).toString("base64url");
    const pairingCode = randomBytes(8).toString("hex").toUpperCase();
    const codeDigest = digestText(pairingCode);

    await healthRpc("health_connect_pair", {
      p_device_id: deviceId,
      p_label: label,
      p_secret_digest: secretDigest(secret),
      p_code_digest: codeDigest,
      p_rate_key: requestRateKey(request),
    });

    await healthRpc("health_connect_claim", {
      p_owner: user.id,
      p_code_digest: codeDigest,
    });

    const origin = new URL(request.url).origin;
    return healthResponse(
      {
        deviceId,
        label,
        bearerToken: `${deviceId}.${secret}`,
        syncUrl: `${origin}/api/health-connect/sync`,
        widgetUrl: `${origin}/api/health-connect/widget`,
      },
      201,
    );
  } catch (error) {
    return healthFailure(error);
  }
}
