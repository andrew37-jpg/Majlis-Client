import test from "node:test";
import assert from "node:assert/strict";
import { bindMainButton } from "../app/services/telegram-main-button.js";
test("MainButton owns exactly one action and removes it, progress and visibility on disposal", () => {
  const calls = [];
  const button = Object.fromEntries(
    [
      "onClick",
      "offClick",
      "setText",
      "setParams",
      "disable",
      "showProgress",
      "hideProgress",
      "enable",
      "show",
      "hide",
    ].map((k) => [k, (...args) => calls.push([k, ...args])]),
  );
  const action = () => {};
  const binding = bindMainButton(
    { initData: "test-only", MainButton: button, isVersionAtLeast: () => true },
    action,
  );
  binding.update({ text: "Оплатить 114 500 ₽", visible: true, busy: true });
  binding.update({ text: "Выберите пункт", visible: false, busy: false });
  binding.destroy();
  assert.equal(calls.filter((c) => c[0] === "onClick").length, 1);
  assert.equal(calls.find((c) => c[0] === "offClick")[1], action);
  assert.ok(calls.some((c) => c[0] === "showProgress"));
  assert.deepEqual(calls.at(-1), ["hide"]);
});
test("browser fallback does not subscribe and old Telegram does not receive unsupported shine", () => {
  assert.equal(
    bindMainButton({ initData: "" }, () => {}),
    null,
  );
  assert.equal(
    bindMainButton({ initData: "test", MainButton: {} }, () => {}),
    null,
  );
  let params = 0;
  const binding = bindMainButton(
    {
      initData: "test",
      isVersionAtLeast: () => false,
      MainButton: {
        onClick() {},
        offClick() {},
        setText() {},
        setParams(value) {
          if ("has_shine_effect" in value) params++;
        },
      },
    },
    () => {},
  );
  binding.update({ text: "test", visible: true, busy: false, shine: true });
  assert.equal(params, 0);
  binding.destroy();
});
