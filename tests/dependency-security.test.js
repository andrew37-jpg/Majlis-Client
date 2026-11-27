import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import vm from "node:vm";
import { createRequire } from "node:module";

const { http: redirects } = createRequire(import.meta.url)("follow-redirects");

async function server(handler) {
  const instance = http.createServer(handler);
  await new Promise((resolve, reject) => {
    instance.once("error", reject);
    instance.listen(0, "127.0.0.1", resolve);
  });
  return instance;
}

function read(url, sensitiveHeaders) {
  return new Promise((resolve, reject) => {
    const request = redirects.get(
      url,
      {
        headers: { "x-majlis-probe": "fixture-only" },
        sensitiveHeaders,
        timeout: 3000,
      },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () => resolve(JSON.parse(body)));
        response.on("error", reject);
      },
    );
    request.on("error", reject);
    request.on("timeout", () =>
      request.destroy(new Error("Local redirect timed out")),
    );
  });
}

for (const crossRealm of [false, true]) {
  test(`cross-origin redirect strips custom headers, cross-realm=${crossRealm}`, async (t) => {
    const destination = await server((request, response) => {
      response.end(
        JSON.stringify({ value: request.headers["x-majlis-probe"] ?? null }),
      );
    });
    t.after(() => new Promise((resolve) => destination.close(resolve)));
    const origin = await server((_request, response) => {
      response.writeHead(302, {
        location: `http://127.0.0.1:${destination.address().port}/`,
      });
      response.end();
    });
    t.after(() => new Promise((resolve) => origin.close(resolve)));
    const headers = crossRealm
      ? vm.runInNewContext('["x-majlis-probe"]')
      : ["x-majlis-probe"];
    const result = await read(
      `http://127.0.0.1:${origin.address().port}/`,
      headers,
    );
    assert.equal(result.value, null);
  });
}

test("same-origin redirect preserves a legitimate custom header", async (t) => {
  const origin = await server((request, response) => {
    if (request.url === "/start") {
      response.writeHead(302, { location: "/finish" });
      response.end();
    } else {
      response.end(
        JSON.stringify({ value: request.headers["x-majlis-probe"] }),
      );
    }
  });
  t.after(() => new Promise((resolve) => origin.close(resolve)));
  const result = await read(
    `http://127.0.0.1:${origin.address().port}/start`,
    vm.runInNewContext('["x-majlis-probe"]'),
  );
  assert.equal(result.value, "fixture-only");
});
