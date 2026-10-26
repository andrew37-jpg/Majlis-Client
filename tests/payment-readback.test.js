import test from "node:test";
import assert from "node:assert/strict";
import { runPaymentCommand } from "../app/services/payment-command.js";
import { paymentState } from "../app/services/payments.js";
const id = "10000000-0000-4000-8000-000000000001";
test("both payment commands read back the order; immediate server paid needs no checkout URL", async () => {
  for (const command of ["confirmOrder", "preparePayment"]) {
    const calls = [];
    const service = {
      [command]: async (got, revision) => {
        calls.push(command);
        assert.equal(got, id);
        assert.equal(revision, "9007199254740994");
        return { id, paymentStatus: "paid" };
      },
      order: async (got) => {
        calls.push("order");
        assert.equal(got, id);
        return { id, paymentStatus: "paid", payment: { checkoutUrl: null } };
      },
    };
    const result = await runPaymentCommand(
      service,
      command,
      id,
      "9007199254740994",
    );
    assert.deepEqual(calls, [command, "order"]);
    assert.equal(paymentState(result).paid, true);
    assert.equal(paymentState(result).checkoutUrl, null);
  }
});
test("paid command response cannot override a pending GET; read failure is not success", async () => {
  const service = {
    confirmOrder: async () => ({ id, paymentStatus: "paid" }),
    order: async () => ({
      id,
      paymentStatus: "unpaid",
      payment: { status: "pending" },
    }),
  };
  assert.equal(
    paymentState(await runPaymentCommand(service, "confirmOrder", id, 1)).paid,
    false,
  );
  service.order = async () => {
    throw new Error("network");
  };
  await assert.rejects(
    runPaymentCommand(service, "confirmOrder", id, 1),
    /network/,
  );
});
test("unknown command, wrong order and ambiguous command failure never trigger automatic retries", async () => {
  let writes = 0,
    reads = 0;
  const service = {
    confirmOrder: async () => {
      writes++;
      throw new Error("unknown outcome");
    },
    order: async () => {
      reads++;
      return { id };
    },
  };
  await assert.rejects(
    runPaymentCommand(service, "confirmOrder", id, 1),
    /unknown outcome/,
  );
  assert.equal(writes, 1);
  assert.equal(reads, 0);
  await assert.rejects(
    runPaymentCommand(service, "other", id, 1),
    /Неизвестная/,
  );
  assert.equal(writes, 1);
  service.confirmOrder = async () => ({ id });
  service.order = async () => ({ id: "wrong" });
  await assert.rejects(
    runPaymentCommand(service, "confirmOrder", id, 1),
    /другой заказ/,
  );
});
