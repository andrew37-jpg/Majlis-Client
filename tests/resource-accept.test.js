import test from "node:test";
import assert from "node:assert/strict";
import { effectScope } from "vue";
import { useResource } from "../app/composables/useResource.ts";

for (const fail of [false, true])
  test(
    "confirmed update supersedes pending read: " + (fail ? "403" : "success"),
    async () => {
      const scope = effectScope(),
        reads = [];
      const r = scope.run(() =>
        useResource(
          () =>
            new Promise((resolve, reject) => reads.push({ resolve, reject })),
        ),
      );
      const initial = r.load();
      r.accept({ id: "A", revision: 2 });
      if (fail)
        reads[0].reject(Object.assign(new Error("Forbidden"), { status: 403 }));
      else reads[0].resolve({ id: "A", revision: 1 });
      await initial;
      assert.deepEqual(r.data.value, { id: "A", revision: 2 });
      assert.equal(r.status.value, "success");
      assert.equal(r.error.value, "");
      assert.equal(r.loading.value, false);
      const next = r.refresh();
      reads[1].resolve({ id: "A", revision: 3 });
      await next;
      assert.equal(r.data.value.revision, 3);
      const a = r.refresh(),
        b = r.load();
      reads[3].resolve({ id: "B", revision: 1 });
      await b;
      reads[2].resolve({ id: "A", revision: 4 });
      await a;
      assert.equal(r.data.value.id, "B");
      scope.stop();
      r.accept({ id: "A", revision: 5 });
      assert.equal(r.data.value.id, "B");
    },
  );
