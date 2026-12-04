import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(new URL("../public/sw.js", import.meta.url), "utf8");
function worker(host, offline = false, extras = {}) {
  const handlers = new Map();
  const deleted = [];
  const notifications = [];
  const openedWindows = [];
  const navigatedWindows = [];
  let opened = 0;
  let network = 0;
  const caches = {
    keys: async () => ["nova-os-v4", "unrelated-cache"],
    delete: async (key) => { deleted.push(key); return true; },
    open: async () => {
      opened++;
      return { add: async () => {}, put: async () => {}, match: async () => new Response("cached private workspace") };
    },
  };
  vm.runInNewContext(source, {
    self: {
      location: new URL(`https://${host}`),
      addEventListener: (name, handler) => handlers.set(name, handler),
      skipWaiting: async () => {},
      registration: {
        showNotification: async (title, options) => {
          notifications.push({ title, options });
        },
      },
      clients: {
        claim: async () => {},
        matchAll: async () => extras.clients ?? [],
        openWindow: async (url) => {
          openedWindows.push(url);
          return null;
        },
      },
    },
    caches, URL, Response,
    Request: class extends Request {
      constructor(input, init) { super(new URL(input, `https://${host}`), init); }
    },
    fetch: async () => { network++; if (offline) throw new Error("offline"); return new Response("network login"); },
  });
  return {
    handlers,
    deleted,
    notifications,
    openedWindows,
    navigatedWindows,
    stats: () => ({ opened, network }),
  };
}
async function runLifetime(handler) {
  const waits = [];
  handler({ waitUntil: (promise) => waits.push(promise) });
  await Promise.all(waits);
}
async function navigation(instance, host) {
  let result;
  instance.handlers.get("fetch")({
    request: { method: "GET", mode: "navigate", url: `https://${host}/hub`, headers: new Headers() },
    respondWith: (promise) => { result = promise; },
  });
  return result ? await result : null; // null means the browser uses the network.
}

test("personal worker never precaches private HTML and purges old caches", async () => {
  const instance = worker("personal.buildora.work");
  await runLifetime(instance.handlers.get("install"));
  assert.equal(instance.stats().opened, 0);
  await runLifetime(instance.handlers.get("activate"));
  assert.deepEqual(instance.deleted, ["nova-os-v4", "unrelated-cache"]);
});

test("personal navigations never replay an authenticated cached page online or offline", async () => {
  for (const offline of [false, true]) {
    const instance = worker("personal.buildora.work", offline);
    const response = await navigation(instance, "personal.buildora.work");
    assert.equal(response, null);
    assert.equal(instance.stats().opened, 0);
  }
});

test("localhost retains its offline workspace fallback", async () => {
  const instance = worker("localhost", true);
  const response = await navigation(instance, "localhost");
  assert.equal(await response.text(), "cached private workspace");
});

test("push payloads sanitize notification URLs and reject external redirects", async () => {
  const instance = worker("personal.buildora.work");
  const waits = [];
  instance.handlers.get("push")({
    data: { json: () => ({ title: "Meal check", body: "Synced?", url: "/health", tag: "t1" }) },
    waitUntil: (p) => waits.push(p),
  });
  instance.handlers.get("push")({
    data: { json: () => ({ title: "Evil", body: "x", url: "https://evil.test/phish" }) },
    waitUntil: (p) => waits.push(p),
  });
  instance.handlers.get("push")({
    data: { json: () => ({ title: "Evil2", body: "x", url: "//evil.test" }) },
    waitUntil: (p) => waits.push(p),
  });
  await Promise.all(waits);
  assert.equal(instance.notifications.length, 3);
  assert.equal(instance.notifications[0].options.data.url, "/health");
  assert.equal(instance.notifications[1].options.data.url, "/hub");
  assert.equal(instance.notifications[2].options.data.url, "/hub");
});

test("notificationclick opens safe same-origin route and ignores unsafe targets", async () => {
  const instance = worker("personal.buildora.work");
  const waits = [];
  instance.handlers.get("notificationclick")({
    notification: { close: () => {}, data: { url: "/plan" } },
    waitUntil: (p) => waits.push(p),
  });
  instance.handlers.get("notificationclick")({
    notification: { close: () => {}, data: { url: "https://evil.test" } },
    waitUntil: (p) => waits.push(p),
  });
  await Promise.all(waits);
  assert.deepEqual(instance.openedWindows, [
    "https://personal.buildora.work/plan",
    "https://personal.buildora.work/hub",
  ]);
});

test("service worker passes cross-origin companion package downloads straight to the network", async () => {
  for (const host of ["localhost", "personal.buildora.work"]) {
    const instance = worker(host);
    let result;
    instance.handlers.get("fetch")({
      request: {
        method: "GET",
        mode: "no-cors",
        url: "https://github.com/CVamsi27/portfolio/releases/download/companion-v0.2.0/nova-companion-android.apk",
        headers: new Headers(),
      },
      respondWith: (promise) => {
        result = promise;
      },
    });
    assert.equal(result, undefined);
    assert.equal(instance.stats().opened, 0);
  }
});
