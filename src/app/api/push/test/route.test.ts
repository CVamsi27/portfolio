import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
  authToken,
  startAuthFixture,
} from "../../../../../scripts/fixtures/personal-auth.ts";
import { POST } from "./route.ts";

let fixture: Awaited<ReturnType<typeof startAuthFixture>>;
const original = { ...process.env };

before(async () => {
  fixture = await startAuthFixture();
  process.env.NEXT_PUBLIC_SUPABASE_URL = fixture.url;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-publishable";
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_SUBJECT;
  delete process.env.CRON_SECRET;
});

after(async () => {
  process.env = original;
  await fixture.close();
});

test("POST /api/push/test fails closed for anonymous, unverified, and unconfigured push", async () => {
  const url = "https://personal.buildora.work/api/push/test";

  const anonRes = await POST(new Request(url, { method: "POST" }));
  assert.equal(anonRes.status, 401);

  const unverifiedRes = await POST(
    new Request(url, {
      method: "POST",
      headers: { authorization: `Bearer ${authToken("unverified")}` },
    }),
  );
  assert.equal(unverifiedRes.status, 403);

  const missingConfigRes = await POST(
    new Request(url, {
      method: "POST",
      headers: { authorization: `Bearer ${authToken("other")}` },
    }),
  );
  assert.equal(missingConfigRes.status, 503);
});
