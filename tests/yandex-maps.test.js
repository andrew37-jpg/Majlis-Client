import test from "node:test";
import assert from "node:assert/strict";
import { createYandexMapsLoader } from "../app/services/yandex-maps.js";

function deferred() {
  let resolve, reject;
  const promise = new Promise((success, failure) => {
    resolve = success;
    reject = failure;
  });
  return { promise, resolve, reject };
}

function loadedSdk(ready = Promise.resolve()) {
  return {
    ready,
    YMap: class {},
    YMapDefaultSchemeLayer: class {},
    YMapDefaultFeaturesLayer: class {},
  };
}

// Replace the browser script/network boundary, keeping the real loader.
function browser() {
  const scripts = [];
  const window = {};
  const document = {
    getElementById: (id) => scripts.find((script) => script.id === id),
    createElement() {
      const script = new EventTarget();
      script.remove = () => {
        const index = scripts.indexOf(script);
        if (index >= 0) scripts.splice(index, 1);
      };
      return script;
    },
    head: { appendChild: (script) => scripts.push(script) },
  };
  return { window, document, scripts };
}

test("an existing SDK namespace must become ready before a map can be created", async () => {
  const environment = browser();
  const ready = deferred();
  const sdk = { ready: ready.promise };
  environment.window.ymaps3 = sdk;
  const load = createYandexMapsLoader(environment);
  let layer;
  const result = load("test-only").then((maps) => {
    layer = new maps.YMapDefaultSchemeLayer();
  });
  await Promise.resolve();
  assert.equal(layer, undefined);
  Object.assign(sdk, loadedSdk(ready.promise));
  ready.resolve();
  await result;
  assert.ok(layer instanceof sdk.YMapDefaultSchemeLayer);
  assert.equal(environment.scripts.length, 0);
});

test("concurrent callers and reopening share one SDK load and wait for ready after script load", async () => {
  const environment = browser();
  const load = createYandexMapsLoader(environment);
  const first = load("test-only");
  const second = load("test-only");
  assert.equal(environment.scripts.length, 1);
  const ready = deferred();
  environment.window.ymaps3 = loadedSdk(ready.promise);
  environment.scripts[0].dispatchEvent(new Event("load"));
  let resolved = false;
  first.then(() => {
    resolved = true;
  });
  await Promise.resolve();
  assert.equal(resolved, false);
  ready.resolve();
  const results = await Promise.all([first, second, load("test-only")]);
  assert.ok(results.every((sdk) => sdk === environment.window.ymaps3));
  assert.equal(environment.scripts.length, 1);
});

test("a failed script can be retried and a successful retry is reused", async () => {
  const environment = browser();
  const load = createYandexMapsLoader(environment);
  const failed = load("test-only");
  const rejection = assert.rejects(failed);
  environment.scripts[0].dispatchEvent(new Event("error"));
  await rejection;
  const retried = load("test-only");
  environment.window.ymaps3 = loadedSdk();
  environment.scripts[0].dispatchEvent(new Event("load"));
  const sdk = await retried;
  assert.equal(await load("test-only"), sdk);
  assert.equal(environment.scripts.length, 1);
});

test("an SDK script already loading is reused until its SDK is ready", async () => {
  const environment = browser();
  const script = environment.document.createElement("script");
  script.id = "vue-yandex-maps";
  environment.document.head.appendChild(script);
  const load = createYandexMapsLoader(environment);
  const result = load("test-only");
  assert.equal(environment.scripts.length, 1);
  environment.window.ymaps3 = loadedSdk();
  script.dispatchEvent(new Event("load"));
  assert.equal(await result, environment.window.ymaps3);
});

test("rejected SDK readiness does not leave a broken namespace for a retry", async () => {
  const environment = browser();
  const load = createYandexMapsLoader(environment);
  const first = load("test-only");
  const rejection = assert.rejects(first);
  const ready = deferred();
  environment.window.ymaps3 = { ready: ready.promise };
  environment.scripts[0].dispatchEvent(new Event("load"));
  ready.reject(new Error("provider failure"));
  await rejection;
  assert.equal(environment.window.ymaps3, undefined);
  const retried = load("test-only");
  environment.window.ymaps3 = loadedSdk();
  environment.scripts[0].dispatchEvent(new Event("load"));
  assert.equal(await retried, environment.window.ymaps3);
});

test("SDK readiness without required map layers is rejected before widget construction", async () => {
  const environment = browser();
  environment.window.ymaps3 = { ready: Promise.resolve(), YMap: class {} };
  const load = createYandexMapsLoader(environment);
  let constructed = false;
  await assert.rejects(
    load("test-only").then(() => {
      constructed = true;
    }),
  );
  assert.equal(constructed, false);
});

test("a stuck SDK times out, ignores late readiness, and permits a new load", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const environment = browser();
  const load = createYandexMapsLoader({ ...environment, timeoutMs: 1000 });
  const ready = deferred();
  const first = load("test-only");
  const rejection = assert.rejects(first);
  environment.window.ymaps3 = loadedSdk(ready.promise);
  environment.scripts[0].dispatchEvent(new Event("load"));
  t.mock.timers.tick(1000);
  await rejection;
  ready.resolve();
  const retried = load("test-only");
  const sdk = loadedSdk();
  environment.window.ymaps3 = sdk;
  environment.scripts[0].dispatchEvent(new Event("load"));
  assert.equal(await retried, sdk);
});
