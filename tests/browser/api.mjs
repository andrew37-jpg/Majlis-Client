import { fixtures } from "../fixtures/orders.js";
export async function mockApi(context) {
  const messages = new Map();
  let lastReadSequence = "0";
  const state = {
    order: {
      ...structuredClone(fixtures[2]),
      revision: 1,
      statusCode: "awaiting_payment",
      paymentStatus: "unpaid",
      clientConfirmedAt: "2026-10-30T10:00:00Z",
      requiresDeliverySelection: false,
      payment: {
        id: "b1000000-0000-4000-8000-000000000001",
        status: "pending",
        amount: 118000,
        currency: "RUB",
        checkoutUrl: "https://bank.audit.invalid/pay",
        expiresAt: "2099-12-01T10:00:00Z",
        requiresReview: false,
        confirmedAt: null,
      },
    },
    reads: 0,
    orderDelay: undefined,
    products: [],
    orderError: 0,
    listError: 0,
    expired: false,
    loginOrderId: undefined,
    loginBodies: [],
    user: "fa000000-0000-4000-8000-000000000001",
    loseResponse: false,
    keys: [],
    records: new Map(),
    calls: [],
    unknown: [],
    bankOpens: 0,
  };
  await context.route("**/*", async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (u.origin === "http://127.0.0.1:5395") return route.continue();
    if (u.hostname === "bank.audit.invalid") {
      state.bankOpens++;
      return route.fulfill({
        contentType: "text/html",
        body: "<h1>Изолированный тест банка</h1>",
      });
    }
    if (u.hostname === "telegram.org")
      return route.fulfill({ contentType: "application/javascript", body: "" });
    if (u.hostname !== "api.audit.invalid") {
      state.unknown.push(u.origin + u.pathname);
      return route.abort();
    }
    const user = {
      id: state.user,
      provider: "telegram",
      username: null,
      role: "client",
      providerUserId: 123,
      displayName: "Тестовый пользователь",
    };
    const p = u.pathname,
      method = req.method();
    state.calls.push({ path: p, method });
    const headers = {
      "access-control-allow-origin": "http://127.0.0.1:5395",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers":
        "authorization,content-type,idempotency-key,x-majlis-session,ngrok-skip-browser-warning",
      "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
      "access-control-expose-headers": "X-Total-Count,X-Has-More",
      "X-Total-Count": "1",
      "X-Has-More": "false",
    };
    const respond = (body, status = 200) =>
      route.fulfill({ status, json: body, headers });
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (p === "/api/auth/client/logout" || p === "/api/auth/logout")
      return route.fulfill({ status: 204, headers });
    if (p === "/api/auth/client/refresh" || p === "/api/auth/client/telegram") {
      if (p.endsWith("/telegram")) state.loginBodies.push(req.postDataJSON());
      return state.expired
        ? respond({}, 401)
        : respond({
            accessToken: "fixture-only-not-real",
            expiresAt: "2099-12-01T12:00:00Z",
            user,
            audience: "client",
            botKey: null,
            ...(state.loginOrderId ? { orderId: state.loginOrderId } : {}),
          });
    }
    if (p === "/api/client/profile")
      return respond({
        user: { ...user, audience: "client", botKey: null },
        accounts: [],
      });
    if (p === "/api/client/orders/summary")
      return respond({ total: 1, active: 1, completed: 0 });
    if (p === "/api/client/orders") {
      const rows =
        u.searchParams.get("scope") === "completed" ? [] : [state.order];
      headers["X-Total-Count"] = String(rows.length);
      return state.listError ? respond({}, state.listError) : respond(rows);
    }
    if (p === `/api/client/orders/${state.order.id}`) {
      state.reads++;
      await state.orderDelay;
      return state.orderError
        ? respond({}, state.orderError)
        : respond(state.order);
    }
    if (p === `/api/client/orders/${state.order.id}/chat/messages`) {
      if (method === "POST") {
        const key = req.headers()["idempotency-key"];
        const text = req.postDataJSON()?.text?.trim();
        if (!key || !text) return respond({}, 400);
        const previous = messages.get(key);
        if (previous)
          return previous.text === text ? respond(previous) : respond({}, 409);
        const message = {
          id: key,
          orderId: state.order.id,
          authorId: user.id,
          authorRole: "client",
          authorName: user.displayName,
          text,
          status: "sent",
          createdAt: new Date().toISOString(),
          sequence: String(messages.size + 1),
        };
        messages.set(key, message);
        return respond(message, 201);
      }
      if (method === "GET") {
        const after = u.searchParams.get("after") ?? "0";
        const limit = Number(u.searchParams.get("limit") ?? 50);
        const remaining = [...messages.values()].filter(
          (m) => BigInt(m.sequence) > BigInt(after),
        );
        const items = remaining.slice(0, limit);
        return respond({
          items,
          nextAfter: items.at(-1)?.sequence ?? after,
          hasMore: items.length < remaining.length,
          lastReadSequence,
          unreadCount: "0",
          canSend: true,
        });
      }
    }
    if (
      method === "PUT" &&
      p === `/api/client/orders/${state.order.id}/chat/read`
    ) {
      const through = String(req.postDataJSON().throughSequence);
      if (BigInt(through) > BigInt(lastReadSequence))
        lastReadSequence = through;
      return respond({ lastReadSequence, unreadCount: "0" });
    }
    if (p === `/api/client/orders/${state.order.id}/requests`) {
      if (method === "GET") return respond([...state.records.values()]);
      const key = req.headers()["idempotency-key"];
      state.keys.push(key);
      const replay = state.records.has(key);
      if (method !== "POST" || !key) return respond({}, 400);
      const body = req.postDataJSON();
      const previous = state.records.get(key);
      if (
        previous &&
        (previous.message !== body.message || previous.type !== body.type)
      )
        return respond({}, 409);
      if (!replay)
        state.records.set(key, {
          id: key,
          orderId: state.order.id,
          status: "open",
          ...body,
        });
      if (state.loseResponse) {
        state.loseResponse = false;
        return route.abort("failed");
      }
      return respond(state.records.get(key), replay ? 200 : 201);
    }
    if (p === "/api/client/categories" || p === "/api/client/products") {
      const limit = Number(u.searchParams.get("limit") || 20);
      const offset = Number(u.searchParams.get("offset") || 0);
      const rows = p === "/api/client/products" ? state.products : [];
      return respond({
        items: rows.slice(offset, offset + limit),
        totalCount: rows.length,
        limit,
        offset,
        hasMore: offset + limit < rows.length,
      });
    }
    if (p.startsWith("/api/client/products/")) {
      const product = state.products.find(
        (item) => p === `/api/client/products/${item.id}`,
      );
      return product ? respond(product) : respond({}, 404);
    }
    state.unknown.push(method + " " + p);
    return respond({}, 404);
  });
  return state;
}
