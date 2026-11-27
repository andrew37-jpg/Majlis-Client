import test from "node:test";
import assert from "node:assert/strict";
import { effectScope, reactive, ref, computed, nextTick } from "vue";
import { useCatalog } from "../app/composables/useCatalog.ts";
const dto = (id, name = "Product") => ({
  id,
  name,
  unitPrice: "100",
  currency: "RUB",
  images: [],
  options: { memory: [], color: [] },
});
const page = (items) => ({ items, hasMore: false, totalCount: items.length });
const settle = () => new Promise((r) => setImmediate(r));
function setup(remoteSource, initial = {}, routeQuery = {}) {
  const scope = effectScope(),
    route = reactive({ query: { ...routeQuery } }),
    query = ref(""),
    filter = ref("Все"),
    sort = ref("new");
  const mode = computed(() => (route.query.product ? "product" : "list"));
  const props = reactive({
    remoteSource,
    items: [],
    accessories: [],
    ...initial,
  });
  const catalog = scope.run(() =>
    useCatalog(props, route, { query, filter, sort, mode }),
  );
  return { scope, route, query, filter, sort, catalog };
}
test("catalog keeps local filtering and sorting without API", () => {
  const f = setup(null, {
    items: [
      { id: "a", name: "Phone", family: "Apple", price: 2 },
      { id: "b", name: "Phone Pro", family: "Apple", price: 3 },
    ],
  });
  try {
    f.sort.value = "high";
    assert.deepEqual(
      f.catalog.rows.value.map((x) => x.id),
      ["b", "a"],
    );
    f.query.value = "pro";
    assert.equal(f.catalog.rows.value.length, 1);
  } finally {
    f.scope.stop();
  }
});
test("remote list forwards filters, search, sorting and append offset", async () => {
  const calls = [];
  const f = setup({
    categories: async () => page([{ id: "apple", name: "Apple" }]),
    products: async (p) => {
      calls.push(p);
      return page([dto(p.offset ? "b" : "a")]);
    },
  });
  try {
    await settle();
    await f.catalog.loadRemote(true);
    assert.deepEqual(
      f.catalog.rows.value.map((x) => x.id),
      ["a", "b"],
    );
    assert.equal(calls.at(-1).offset, 1);
    f.query.value = " Phone ";
    f.filter.value = "apple";
    f.sort.value = "low";
    await settle();
    assert.equal(calls.at(-1).q, "Phone");
    assert.equal(calls.at(-1).categoryId, "apple");
    assert.equal(calls.at(-1).sort, "price_asc");
    assert.equal(f.catalog.filterLabel("apple"), "Apple");
  } finally {
    f.scope.stop();
  }
});
test("superseded list request and disposed request cannot replace current rows", async () => {
  const pending = [];
  const f = setup({
    categories: async () => page([]),
    products: (_, signal) =>
      new Promise((resolve) => pending.push({ resolve, signal })),
  });
  const next = f.catalog.loadRemote();
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve(page([dto("new")]));
  await next;
  pending[0].resolve(page([dto("old")]));
  await settle();
  assert.equal(f.catalog.rows.value[0].id, "new");
  const last = f.catalog.loadRemote();
  f.scope.stop();
  assert.equal(pending[2].signal.aborted, true);
  pending[2].resolve(page([dto("late")]));
  await last;
  assert.deepEqual(f.catalog.rows.value.map(row => row.id), ["new"], "A late refresh cannot replace the last successful result");
});
test("product detail loads sibling models and accessories, retries detail errors", async () => {
  let fail = true;
  const f = setup({
    categories: async () => page([{ id: "extras", name: "Аксессуары" }]),
    products: async (p) =>
      page(
        p.categoryId
          ? [dto("case", "Case")]
          : p.q
            ? [dto("pro", "iPhone 18 Pro"), dto("max", "iPhone 18 Pro Max")]
            : [],
      ),
    product: async () => {
      if (fail) throw Error("offline");
      return dto("pro", "iPhone 18 Pro");
    },
  });
  try {
    await settle();
    f.route.query.product = "pro";
    await settle();
    assert.equal(f.catalog.remoteError.value, "offline");
    fail = false;
    await f.catalog.loadDetail("pro");
    await settle();
    assert.equal(f.catalog.product.value.id, "pro");
    assert.equal(f.catalog.modelRows.value.length, 2);
    assert.equal(f.catalog.visibleAccessories.value[0].id, "case");
    assert.equal(f.catalog.remoteError.value, "");
  } finally {
    f.scope.stop();
  }
});

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
test('list completion and failure do not overwrite pending detail state', async () => {
  for (const failList of [false, true]) {
    const list = deferred(), detail = deferred();
    const f = setup({
      categories: async () => page([]),
      products: () => list.promise,
      product: () => detail.promise,
    });
    try {
      f.route.query.product = 'detail';
      await settle();
      assert.equal(f.catalog.remoteBusy.value, true);
      if (failList) list.reject(Error('list offline'));
      else list.resolve(page([]));
      await settle();
      assert.equal(f.catalog.remoteBusy.value, true);
      assert.equal(f.catalog.remoteError.value, '');
      detail.resolve(dto('detail'));
      await settle();
      assert.equal(f.catalog.product.value.id, 'detail');
      assert.equal(f.catalog.remoteBusy.value, false);
      f.route.query.product = undefined;
      await settle();
      assert.equal(f.catalog.remoteError.value, failList ? 'list offline' : '');
    } finally { f.scope.stop(); }
  }
});

test('same-product retry ignores late success or failure from aborted detail', async () => {
  for (const lateFailure of [false, true]) {
    const pending = [];
    const f = setup({
      categories: async () => page([]), products: async () => page([]),
      product: (_, signal) => { const request = deferred(); pending.push({ ...request, signal }); return request.promise; },
    });
    try {
      f.route.query.product = 'detail';
      await settle();
      const retry = f.catalog.loadDetail('detail');
      assert.equal(pending[0].signal.aborted, true);
      if (lateFailure) pending[0].reject(Error('stale error'));
      else pending[0].resolve(dto('detail', 'Stale'));
      await settle();
      assert.equal(f.catalog.remoteBusy.value, true);
      assert.equal(f.catalog.remoteError.value, '');
      assert.equal(f.catalog.product.value, null);
      pending[1].resolve(dto('detail', 'Current'));
      await retry;
      assert.equal(f.catalog.product.value.name, 'Current');
      assert.equal(f.catalog.remoteBusy.value, false);
    } finally { f.scope.stop(); }
  }
});

test('disposed category and detail requests ignore even successful late responses', async () => {
  const category = deferred(), detail = deferred();
  const f = setup({
    categories: () => category.promise, products: async () => page([]), product: () => detail.promise,
  });
  f.route.query.product = 'detail';
  await settle();
  f.scope.stop();
  category.resolve(page([{ id: 'late', name: 'Late' }]));
  detail.resolve(dto('detail'));
  await settle();
  assert.deepEqual(f.catalog.filters.value, ['Все']);
  assert.equal(f.catalog.product.value, null);
});

test('changing models reuses categories, siblings and accessories but fetches fresh details', async () => {
  const calls = { categories: 0, models: 0, accessories: 0, detail: [] };
  const f = setup({
    categories: async () => { calls.categories++; return page([{ id: 'extras', name: 'Аксессуары' }]); },
    products: async p => {
      if (p.q) { calls.models++; return page([dto('pro', 'iPhone 18 Pro'), dto('max', 'iPhone 18 Pro Max')]); }
      if (p.categoryId) { calls.accessories++; return page([dto('case', 'Case')]); }
      return page([]);
    },
    product: async id => { calls.detail.push(id); return { ...dto(id, id === 'pro' ? 'iPhone 18 Pro' : 'iPhone 18 Pro Max'), unitPrice: '200' }; },
  });
  try {
    await settle(); f.route.query.product = 'pro'; await settle();
    f.route.query.product = 'max'; await settle();
    assert.deepEqual(calls, { categories: 1, models: 1, accessories: 1, detail: ['pro', 'max'] });
    assert.equal(f.catalog.modelRows.value.find(p => p.id === 'max').price, '200');
    await f.catalog.retryModels(); await f.catalog.retryAccessories();
    assert.equal(calls.models, 2); assert.equal(calls.accessories, 2); assert.equal(calls.categories, 1);
  } finally { f.scope.stop(); }
});
test('pending shared models survive product switches without publishing the old selection', async () => {
  const siblings = deferred(); let count = 0;
  const f = setup({
    categories: async () => page([]),
    products: p => { if (p.q) { count++; return siblings.promise; } return Promise.resolve(page([])); },
    product: async id => dto(id, id === 'pro' ? 'iPhone 18 Pro' : 'iPhone 18 Pro Max'),
  });
  try {
    await settle(); f.route.query.product = 'pro'; await settle();
    f.route.query.product = 'max'; await settle();
    assert.equal(count, 1);
    siblings.resolve(page([dto('pro', 'iPhone 18 Pro'), dto('max', 'iPhone 18 Pro Max')])); await settle();
    assert.equal(f.catalog.product.value.id, 'max');
    assert.equal(f.catalog.modelRows.value[0].id, 'max');
    assert.equal(f.catalog.modelsBusy.value, false);
  } finally { f.scope.stop(); }
});


for (const items of [[], [dto("detail")]]) {
  test(`direct product entry loads the list once on return and caches ${items.length} rows`, async () => {
    const list = deferred();
    let listCalls = 0;
    const f = setup({
      categories: async () => page([]),
      products: () => { listCalls++; return list.promise; },
      product: async id => dto(id),
    }, {}, { product: "detail" });
    try {
      await settle();
      assert.equal(f.catalog.product.value.id, "detail");
      assert.equal(listCalls, 0);
      f.route.query.product = undefined;
      await nextTick();
      assert.equal(listCalls, 1);
      assert.equal(f.catalog.remoteBusy.value, true);
      // Returning again while the list is pending must reuse that request.
      f.route.query.product = "detail";
      await settle();
      f.route.query.product = undefined;
      await nextTick();
      assert.equal(listCalls, 1);
      list.resolve(page(items));
      await settle();
      assert.equal(f.catalog.remoteBusy.value, false);
      assert.deepEqual(f.catalog.rows.value.map(row => row.id), items.map(row => row.id));
      f.route.query.product = "detail";
      await settle();
      f.route.query.product = undefined;
      await settle();
      assert.equal(listCalls, 1, "A successful empty list is loaded too");
    } finally { f.scope.stop(); }
  });
}

test("list loaded after direct product entry exposes failure and can be retried", async () => {
  let fail = true;
  const f = setup({
    categories: async () => page([]),
    product: async id => dto(id),
    products: async () => {
      if (fail) throw new Error("list offline");
      return page([dto("detail")]);
    },
  }, {}, { product: "detail" });
  try {
    await settle();
    f.route.query.product = undefined;
    await settle();
    assert.equal(f.catalog.remoteError.value, "list offline");
    fail = false;
    await f.catalog.loadRemote();
    assert.equal(f.catalog.remoteError.value, "");
    assert.equal(f.catalog.rows.value[0].id, "detail");
  } finally { f.scope.stop(); }
});
