import test from "node:test";
import assert from "node:assert/strict";
import { createRenderer, h, reactive } from "vue";
import { useOrderChat } from "../app/composables/useOrderChat.ts";
const renderer = createRenderer({
  createElement: () => ({}),
  insert() {},
  remove() {},
  setElementText() {},
  patchProp() {},
  parentNode() {},
  nextSibling() {},
  createText: () => ({}),
  createComment: () => ({}),
  setText() {},
  setComment() {},
});
const page = {
  items: [],
  nextAfter: "0",
  hasMore: false,
  canSend: true,
  unreadCount: 0,
  lastReadSequence: "0",
};
function mount(service) {
  const listeners = new Set();
  globalThis.document = {
    visibilityState: "visible",
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  };
  const state = reactive({
    chatDrafts: {},
    chatStates: {},
    authorized: true,
    sheet: null,
  });
  let chat;
  const instance = renderer.createApp({
    setup() {
      chat = useOrderChat(
        { orderId: "order" },
        { app: state, service, haptics: { play() {} } },
      );
      return () => h("div");
    },
  });
  instance.mount({});
  return {
    chat,
    state,
    listeners,
    unmount: () => {
      instance.unmount();
      delete globalThis.document;
    },
  };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
test("unmount aborts pending loading, removes listeners and ignores late results", async () => {
  let resolve, signal;
  const fixture = mount({
    chatMessages: (_, __, s) => {
      signal = s;
      return new Promise((r) => (resolve = r));
    },
    sendMessage() {},
  });
  assert.equal(fixture.listeners.size, 1);
  fixture.unmount();
  assert.equal(signal.aborted, true);
  assert.equal(fixture.listeners.size, 0);
  resolve({ ...page, items: [{ id: "late", sequence: "1" }] });
  await settle();
  assert.deepEqual(fixture.chat.rows.value, []);
});
test("failed send keeps draft and retry uses same idempotency key", async () => {
  const keys = [];
  let fail = true;
  const fixture = mount({
    chatMessages: async () => page,
    sendMessage: async (id, text, key) => {
      keys.push(key);
      if (fail) throw Error("offline");
      return { id: "sent", sequence: "1", text };
    },
  });
  try {
    await settle();
    fixture.chat.text.value = "hello";
    await fixture.chat.submit();
    assert.equal(fixture.chat.text.value, "hello");
    assert.equal(fixture.chat.error.value, "offline");
    fail = false;
    await fixture.chat.submit();
    assert.equal(fixture.chat.text.value, "");
    assert.equal(keys.length, 2);
    assert.equal(keys[0], keys[1]);
    assert.equal(fixture.chat.rows.value.length, 1);
  } finally {
    fixture.unmount();
  }
});
