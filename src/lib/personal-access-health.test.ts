import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { deviceCredential } from "./health-connect.ts";
import {
  healthDeviceOwner,
  healthOwner,
  healthRpc,
} from "./health-connect-server.ts";
import { POST as iosTokenPost } from "../app/api/health-connect/ios-token/route.ts";
import {
  authToken,
  startAuthFixture,
} from "../../scripts/fixtures/personal-auth.ts";

let fixture: Awaited<ReturnType<typeof startAuthFixture>>;
const original = { ...process.env };
before(async () => {
  fixture = await startAuthFixture();
  process.env.NEXT_PUBLIC_SUPABASE_URL = fixture.url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-service-role";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "fixture-publishable";
});
after(async () => {
  process.env = original;
  await fixture.close();
});
const device = {
  p_device_id: "ac5a22c5-a9c0-4c67-a72e-bebbe9d4ef9f",
  p_secret_digest: "a".repeat(64),
};

test("verified Google users can claim or manage their own health connections while unverified fail closed", async () => {
  for (const kind of ["allowed", "member", "other"]) {
    const user = await healthOwner(
      new Request("https://personal.buildora.work/api/health-connect/claim", {
        headers: { authorization: `Bearer ${authToken(kind)}` },
      }),
    );
    assert.ok(user.id);
  }
  await assert.rejects(
    healthOwner(
      new Request("https://personal.buildora.work/api/health-connect/claim", {
        headers: { authorization: `Bearer ${authToken("unverified")}` },
      }),
    ),
    /Access denied/,
  );
});

test("paired device RPCs require an approved owner before accessing records", async () => {
  fixture.controls.deviceOwner = "allowed";
  assert.deepEqual(
    await healthRpc("health_connect_sync", { ...device, p_records: [] }),
    { paired: true, accepted: 1 },
  );
  fixture.controls.deviceOwner = "denied";
  const count = fixture.requests.filter((url) => url.includes("/rpc/")).length;
  for (const name of ["health_connect_sync", "health_connect_status"])
    await assert.rejects(healthRpc(name, device), /Access denied/);
  assert.equal(
    fixture.requests.filter((url) => url.includes("/rpc/")).length,
    count,
  );
});

test("pending Android pairing can check status but cannot upload records", async () => {
  fixture.controls.deviceOwner = "unpaired";
  assert.deepEqual(await healthRpc("health_connect_status", device), {
    paired: false,
    accepted: 1,
  });
  await assert.rejects(
    healthRpc("health_connect_sync", device),
    /not authorized/,
  );
  fixture.controls.deviceOwner = "missing";
  await assert.rejects(
    healthRpc("health_connect_status", device),
    /not authorized/,
  );
});

test("healthDeviceOwner requires paired non-revoked allowlisted owner", async () => {
  const credential = {
    deviceId: device.p_device_id,
    digest: device.p_secret_digest,
  };
  fixture.controls.deviceOwner = "allowed";
  const owner = await healthDeviceOwner(credential);
  assert.equal(owner.email, "cvamsik99@gmail.com");

  fixture.controls.deviceOwner = "denied";
  await assert.rejects(healthDeviceOwner(credential), /Access denied/);

  fixture.controls.deviceOwner = "unpaired";
  await assert.rejects(healthDeviceOwner(credential), /not authorized/);

  fixture.controls.deviceOwner = "missing";
  await assert.rejects(healthDeviceOwner(credential), /not authorized/);
});

test("POST /api/health-connect/ios-token validates callers, rejects bad payloads, and pairs+claims a valid token", async () => {
  const endpoint = "https://personal.buildora.work/api/health-connect/ios-token";

  const anonRes = await iosTokenPost(new Request(endpoint, { method: "POST" }));
  assert.equal(anonRes.status, 401);

  const unverifiedRes = await iosTokenPost(
    new Request(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${authToken("unverified")}` },
    }),
  );
  assert.equal(unverifiedRes.status, 403);

  const badJsonRes = await iosTokenPost(
    new Request(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${authToken("other")}`,
        "content-type": "application/json",
      },
      body: "{bad-json",
    }),
  );
  assert.equal(badJsonRes.status, 400);

  const tooLargeRes = await iosTokenPost(
    new Request(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${authToken("other")}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ label: "x".repeat(2100) }),
    }),
  );
  assert.equal(tooLargeRes.status, 413);

  const prevRpcCount = fixture.rpcCalls.length;
  const okRes = await iosTokenPost(
    new Request(endpoint, {
      method: "POST",
      headers: {
        authorization: `Bearer ${authToken("other")}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ label: "iPhone 16 Pro" }),
    }),
  );
  assert.equal(okRes.status, 201);
  const data = (await okRes.json()) as {
    deviceId: string;
    label: string;
    bearerToken: string;
    syncUrl: string;
    widgetUrl: string;
  };
  assert.equal(data.label, "iPhone 16 Pro");
  assert.equal(data.syncUrl, "https://personal.buildora.work/api/health-connect/sync");
  assert.equal(data.widgetUrl, "https://personal.buildora.work/api/health-connect/widget");

  const parsedCred = deviceCredential(`Bearer ${data.bearerToken}`);
  assert.ok(parsedCred);
  assert.equal(parsedCred.deviceId, data.deviceId);

  const recentRpcs = fixture.rpcCalls.slice(prevRpcCount);
  const pairRpc = recentRpcs.find((c) => c.url.endsWith("/health_connect_pair"));
  const claimRpc = recentRpcs.find((c) => c.url.endsWith("/health_connect_claim"));
  assert.ok(pairRpc?.body);
  assert.ok(claimRpc?.body);
  assert.equal(pairRpc.body.p_device_id, data.deviceId);
  assert.equal(pairRpc.body.p_secret_digest, parsedCred.digest);
  assert.equal(claimRpc.body.p_code_digest, pairRpc.body.p_code_digest);
});
