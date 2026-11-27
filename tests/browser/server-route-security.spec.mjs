import { test, expect } from "@playwright/test";
import http from "node:http";

// A raw request preserves dot segments that browser URL parsing would remove.
function rawRequest(path) {
  return new Promise((resolve, reject) => {
    const request = http.get(
      { hostname: "127.0.0.1", port: 5395, path },
      (response) => {
        response.resume();
        response.on("end", () =>
          resolve({ status: response.statusCode, headers: response.headers }),
        );
        response.on("error", reject);
      },
    );
    request.on("error", reject);
    request.setTimeout(5000, () =>
      request.destroy(new Error("Local request timed out")),
    );
  });
}

for (const path of ["/open-order", "/open-order/"]) {
  test(`public entry retains privacy headers: ${path}`, async () => {
    const response = await rawRequest(path + "?startapp=order_fixture");
    expect(response.status).toBe(200);
    expect(response.headers["referrer-policy"]).toBe("no-referrer");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["x-robots-tag"]).toBe("noindex, nofollow");
  });
}

for (const path of [
  "/./open-order",
  "/%2e/open-order",
  "/.%2e/open-order",
  "/x/%2e%2e/open-order",
  "/%2E/open-order/",
]) {
  test(`dot segments cannot bypass public entry rules: ${path}`, async () => {
    const response = await rawRequest(path + "?startapp=order_fixture");
    expect(response.status).toBe(404);
  });
}
