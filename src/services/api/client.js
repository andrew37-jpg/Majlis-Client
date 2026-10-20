const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function idPath(id) {
  if (!uuid.test(id) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id))
    throw new Error("Некорректный идентификатор");
  return id;
}
export function query(params = {}) {
  const p = { ...params };
  if (p.q?.length > 100) throw new Error("Поиск: не более 100 символов");
  if (
    p.limit !== undefined &&
    (!Number.isInteger(p.limit) || p.limit < 1 || p.limit > 100)
  )
    throw new Error("Некорректный размер страницы");
  if (p.offset !== undefined && (!Number.isInteger(p.offset) || p.offset < 0))
    throw new Error("Некорректное смещение");
  if (p.scope && !["all", "active", "completed"].includes(p.scope))
    throw new Error("Некорректная вкладка");
  return new URLSearchParams(
    Object.entries(p).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    ),
  ).toString();
}
export function createApi(http, provider = "telegram") {
  if (!["telegram", "max"].includes(provider))
    throw new Error("Unsupported auth provider");
  const get = async (p, signal) => (await http.request(p, { signal })).data;
  const post = async (p, body, options = {}) =>
    (await http.request(p, { method: "POST", body, ...options })).data;
  const order = (id) => `/api/client/orders/${idPath(id)}`;
  const link = (id) => `/api/client/account-links/${idPath(id)}`;
  return {
    async login(initData) {
      if (typeof initData !== "string" || !initData.trim())
        throw new Error("Откройте приложение через бота в Telegram или MAX.");
      const s = await post(
        `/api/auth/client/${provider}`,
        { initData },
        { auth: false },
      );
      if (
        typeof s?.accessToken !== "string" ||
        !s.accessToken.trim() ||
        !Number.isFinite(Date.parse(s.expiresAt)) ||
        Date.parse(s.expiresAt) <= Date.now()
      ) {
        http.setSession(null);
        throw new Error(
          "Сервер вернул некорректную сессию. Проверьте accessToken и expiresAt.",
        );
      }
      http.setSession(s);
      return s;
    },
    me: () => get("/api/auth/me"),
    async logout() {
      try {
        await post("/api/auth/logout");
      } finally {
        http.setSession(null);
      }
    },
    profile: (signal) => get("/api/client/profile", signal),
    accounts: () => get("/api/client/accounts"),
    statuses: (signal) => get("/api/client/order-statuses", signal),
    summary: (signal) => get("/api/client/orders/summary", signal),
    async orders(params, signal) {
      const r = await http.request("/api/client/orders?" + query(params), {
        signal,
      });
      if (!Array.isArray(r.data))
        throw new Error("Некорректный список заказов");
      return {
        items: r.data,
        total: r.headers.has("X-Total-Count")
          ? Number(r.headers.get("X-Total-Count"))
          : null,
        hasMore: r.headers.has("X-Has-More")
          ? r.headers.get("X-Has-More").toLowerCase() === "true"
          : r.data.length === (params.limit || 20),
      };
    },
    order: (id, signal) => get(order(id), signal),
    tracking: (id, signal) => get(order(id) + "/tracking", signal),
    requests: (id, params, signal) =>
      get(order(id) + "/requests?" + query(params), signal),
    createRequest: (id, body, key) =>
      post(order(id) + "/requests", body, {
        headers: { "Idempotency-Key": idPath(key) },
      }),
    createLink: () => post("/api/client/account-links"),
    acceptLink: (linkToken) =>
      post("/api/client/account-links/accept", { linkToken }),
    link: (id) => get(link(id)),
    confirmLink: (id, candidateIdentityId) =>
      post(link(id) + "/confirm", {
        candidateIdentityId: idPath(candidateIdentityId),
      }),
    cancelLink: (id) => post(link(id) + "/cancel"),
  };
}
