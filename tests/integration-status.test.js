import test from "node:test";
import assert from "node:assert/strict";
import { adaptOrder } from "../app/services/adapters/order.js";
test("unknown payment code is not exposed as a user label and remains available for business guards", () => {
  const o = adaptOrder({ id: "test", paymentStatus: "future_backend_code" });
  assert.equal(o.paymentLabel, "Статус оплаты уточняется");
  assert.equal(o.paymentStatus, "future_backend_code");
  assert.equal(adaptOrder({ paymentStatus: "paid" }).paymentLabel, "Оплачено");
  assert.equal(
    adaptOrder({ paymentStatus: "refunded" }).paymentLabel,
    "Возвращено",
  );
});
