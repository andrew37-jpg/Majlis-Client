#!/bin/sh
set -eu
image=${1:?Pass the built image}
container=$(docker run -d --env NUXT_PUBLIC_API_BASE_URL=https://client.example.invalid "$image")
trap 'docker rm -f "$container" >/dev/null' EXIT
attempt=0
until [ "$(docker inspect --format '{{.State.Health.Status}}' "$container")" = healthy ]; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 60 ]; then
        docker logs "$container"
        exit 1
    fi
    sleep 1
done
docker exec "$container" node --input-type=module -e '
import assert from "node:assert/strict";
const origin = "http://127.0.0.1:8080";
assert.deepEqual(await (await fetch(origin + "/health/ready")).json(), { status: "ready" });
const assets = new Set();
for (const path of ["/", "/orders", "/orders/example", "/profile"]) {
  const response = await fetch(origin + path);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.includes("/_nuxt/"));
  assert.ok(html.includes("https://client.example.invalid"), "Nuxt runtime config missing");
  for (const match of html.matchAll(/(?:src|href)="([^" ]*\/_nuxt\/[^" ]+\.(?:js|css))"/g)) {
    assets.add(match[1]);
  }
}
assert.ok(assets.size > 0, "No application assets found");
for (const path of assets) {
  const response = await fetch(new URL(path, origin));
  assert.equal(response.status, 200, "Application asset failed: " + path);
  assert.match(response.headers.get("content-type"), /javascript|css/);
}
console.log("PASS: production image, health, deep links, runtime API config, JS/CSS");
'
