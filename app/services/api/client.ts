import type { DeliverySelection } from "../../types/domain";
import type * as API from '../../types/api';
import type { Order, OrderQuery } from '../../types/domain';
import type { HttpTransport, RequestOptions } from './http';
import { isRecord } from '../../utils/errors';
export type Query = OrderQuery & {sort?: string; categoryId?: string};
import { createCatalogApi } from "./catalog.ts";
import { ApiError } from "./http.ts";
import { assertOrderData } from "./order-validation.ts";
import { pickupCode } from "../delivery.ts";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function idPath(id: string) {
  if (!uuid.test(id) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id))
    throw new Error("Некорректный идентификатор");
  return id;
}
export function query(params: Query = {}) {
  const p = { ...params };
  if ((p.q?.length ?? 0) > 100) throw new Error("Поиск: не более 100 символов");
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
    ).map(([key, value]) => [key, String(value)]),
  ).toString();
}
export function createApi(http: HttpTransport, provider = "telegram") {
  if (!["telegram", "max"].includes(provider))
    throw new Error("Unsupported auth provider");
  let authEpoch = 0;
  const checked = <T>(value: unknown, array = false): T => {
    if (
      array
        ? !Array.isArray(value)
        : !value || typeof value !== "object" || Array.isArray(value)
    )
      throw new ApiError(502, "Сервер вернул некорректные данные.");
    // The endpoint contract supplies T; the existing runtime shape check stays in place.
    return value as T;
  };
  const get = async <T>(p: string, signal?: AbortSignal, array = false) =>
    checked<T>((await http.request(p, { signal })).data, array);
  const post = async <T>(p: string, body?: unknown, options: RequestOptions = {}): Promise<T> => {
    const r = await http.request(p, { method: "POST", body, ...options });
    return p === "/api/auth/logout" ? r.data as T : checked<T>(r.data);
  };
  const entity = <T extends {id?: string}>(v: T): T => {
    checked(v);
    if (!uuid.test(v.id || ""))
      throw new ApiError(502, "Сервер не подтвердил результат операции.");
    return v;
  };
  const linkView = (v: API.AccountLinkView) => {
    entity(v);
    if (
      typeof v.status !== "string" ||
      !Number.isFinite(Date.parse(v.expiresAt))
    )
      throw new ApiError(502, "Некорректное состояние связывания.");
    return v;
  };
  const sequence = (value: unknown) => {
    if (
      !(
        (typeof value === "string" && /^(?:0|[1-9]\d*)$/.test(value)) ||
        (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
      )
    )
      throw new ApiError(502, "Некорректный курсор чата.");
    return String(value);
  };
  const message = (value: API.OrderMessage, id: string) => {
    entity(value);
    sequence(value.sequence);
    if (
      value.orderId !== id ||
      typeof value.text !== "string" ||
      typeof value.authorRole !== "string" ||
      typeof value.authorName !== "string"
    )
      throw new ApiError(502, "Некорректное сообщение чата.");
    return value;
  };
  const order = (id: string) => `/api/client/orders/${idPath(id)}`;
  const revisionBody = (revision: unknown) => {
    if (
      !(typeof revision === "string" && /^-?(?:0|[1-9]\d*)$/.test(revision)) &&
      !(typeof revision === "number" && Number.isSafeInteger(revision))
    )
      throw new Error(
        "Обновите заказ: версия данных отсутствует или некорректна.",
      );
    return { revision };
  };
  const orderData = (value: unknown, id?: string) => {
    assertOrderData(value);
    entity(value);
    if (id !== undefined && value.id !== id) throw new ApiError(502, "Сервер вернул другой заказ.");
    return value;
  };
  const paymentOrder = (value: unknown, id: string) => {
    const result = orderData(value, id);
    revisionBody(result.revision);
    return result;
  };
  const link = (id: string) => `/api/client/account-links/${idPath(id)}`;
  return {
    ...createCatalogApi(http),
    clearSession: () => {
      ++authEpoch;
      http.setSession(null);
    },
    imageContent: (url: string, signal?: AbortSignal) => http.image(url, { signal }),
    async login(initData: string) {
      const epoch = ++authEpoch;
      if (typeof initData !== "string" || !initData.trim())
        throw new Error("Откройте приложение через бота в Telegram или MAX.");
      const s = await post<API.LoginResponse>(
        `/api/auth/client/${provider}`,
        { initData },
        { auth: false },
      );
      if (epoch !== authEpoch) throw new DOMException("Aborted", "AbortError");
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
      if (s.orderId != null) idPath(s.orderId);
      if (epoch !== authEpoch) throw new DOMException("Aborted", "AbortError");
      http.setSession(s);
      return s;
    },
    me: (signal?: AbortSignal) => get<API.SessionInfo>("/api/auth/me", signal),
    async logout() {
      try {
        await post("/api/auth/logout", undefined, { allowSessionChange: true });
      } finally {
        http.setSession(null);
      }
    },
    profile: async (signal?: AbortSignal) => {
      const v = await get<API.ClientProfile>("/api/client/profile", signal);
      if (!v?.user || !Array.isArray(v.accounts))
        throw new ApiError(502, "Некорректный ответ профиля.");
      return v;
    },
    accounts: (signal?: AbortSignal) => get<API.LinkedAccount[]>("/api/client/accounts", signal, true),
    summary: (signal?: AbortSignal) => get<API.ClientOrderCounts>("/api/client/orders/summary", signal),
    async orders(params: OrderQuery, signal?: AbortSignal) {
      const r = await http.request("/api/client/orders?" + query(params), {
        signal,
      });
      if (!Array.isArray(r.data))
        throw new Error("Некорректный список заказов");
      const items = r.data.map((value) => orderData(value));
      const rawTotal = r.headers.get("X-Total-Count");
      const total =
        rawTotal !== null &&
        /^\d+$/.test(rawTotal) &&
        Number.isSafeInteger(Number(rawTotal))
          ? Number(rawTotal)
          : null;
      const rawMore = r.headers.get("X-Has-More")?.toLowerCase();
      return {
        items,
        total,
        hasMore: rawMore === "true" ? true : rawMore === "false" ? false : null,
      };
    },
    order: async (id: string, signal?: AbortSignal) => orderData(await get<unknown>(order(id), signal), id),
    confirmOrder: async (id: string, revision: number | string | undefined, signal?: AbortSignal) =>
      paymentOrder(
        await post<Order>(order(id) + "/confirm", revisionBody(revision), { signal }),
        id,
      ),
    preparePayment: async (id: string, revision: number | string | undefined, signal?: AbortSignal) =>
      paymentOrder(
        await post<Order>(order(id) + "/payment", revisionBody(revision), { signal }),
        id,
      ),
    selectDelivery: async (id: string, body: DeliverySelection, signal?: AbortSignal) => {
      revisionBody(body.revision);
      if (!["cdek_pickup", "ivanovo_office"].includes(body.method || ""))
        throw new Error("Выберите способ получения.");
      const payload: API.SelectClientDeliveryCommand = { ...revisionBody(body.revision), method: body.method };
      if (body.method === "cdek_pickup")
        payload.pickupCode = pickupCode(body.pickupCode);
      return paymentOrder(
        checked<Order>(
          (
            await http.request(order(id) + "/delivery", {
              method: "PUT",
              body: payload,
              signal,
            })
          ).data,
        ),
        id,
      );
    },
    pickupPoint: async (code: string, signal?: AbortSignal) => {
      const normalized = pickupCode(code);
      const point = await get<API.CdekPickupPoint>(
        "/api/shipping/cdek/pickup-points/" + encodeURIComponent(normalized),
        signal,
      );
      if (
        point.code !== normalized ||
        typeof point.city !== "string" ||
        typeof point.address !== "string" ||
        typeof point.addressFull !== "string"
      )
        throw new ApiError(502, "Сервер вернул некорректный адрес ПВЗ.");
      return point;
    },
    chatMessages: async (id: string, after: string | number = "0", signal?: AbortSignal) => {
      const cursor = sequence(after);
      const page = await get<API.OrderChatPage>(
        order(id) +
          "/chat/messages?" +
          new URLSearchParams({ after: cursor, limit: "50" }),
        signal,
      );
      if (
        !Array.isArray(page.items) ||
        typeof page.hasMore !== "boolean" ||
        typeof page.canSend !== "boolean"
      )
        throw new ApiError(502, "Некорректный ответ чата.");
      sequence(page.nextAfter);
      sequence(page.lastReadSequence);
      sequence(page.unreadCount);
      for (const m of page.items) message(m, id);
      return page;
    },
    sendMessage: async (id: string, text: string, key: string, signal?: AbortSignal) => {
      if (typeof text !== "string" || !text.trim())
        throw new Error("Введите сообщение.");
      return message(
        await post<API.OrderMessage>(
          order(id) + "/chat/messages",
          { text: text.trim() },
          { headers: { "Idempotency-Key": idPath(key) }, signal },
        ),
        id,
      );
    },
    markChatRead: async (id: string, throughSequence: number | string, signal?: AbortSignal) => {
      const result = checked<API.OrderChatReadState>(
        (
          await http.request(order(id) + "/chat/read", {
            method: "PUT",
            body: { throughSequence: sequence(throughSequence) },
            signal,
          })
        ).data,
      );
      sequence(result.lastReadSequence);
      sequence(result.unreadCount);
      return result;
    },
    tracking: async (id: string, signal?: AbortSignal) => {
      const v = await get<API.ClientTracking>(order(id) + "/tracking", signal);
      if (typeof v.available !== "boolean")
        throw new ApiError(502, "Некорректные данные отслеживания.");
      return v;
    },
    requests: (id: string, params: Query, signal?: AbortSignal) =>
      get<API.ClientRequestDetails[]>(order(id) + "/requests?" + query(params), signal, true),
    createRequest: async (id: string, body: API.CreateClientRequestCommand, key: string) =>
      entity(
        await post<API.ClientRequestDetails>(order(id) + "/requests", body, {
          headers: { "Idempotency-Key": idPath(key) },
        }),
      ),
    createLink: async () => {
      const v = await post<API.CreatedAccountLink>("/api/client/account-links");
      linkView(v.request);
      if (!v.linkToken || typeof v.linkToken !== "string")
        throw new ApiError(502, "Сервер не вернул код связывания.");
      return v;
    },
    acceptLink: async (linkToken: string) =>
      linkView(await post<API.AccountLinkView>("/api/client/account-links/accept", { linkToken })),
    link: async (id: string) => linkView(await get<API.AccountLinkView>(link(id))),
    confirmLink: async (id: string, candidateIdentityId: string) =>
      linkView(
        await post<API.AccountLinkView>(link(id) + "/confirm", {
          candidateIdentityId: idPath(candidateIdentityId),
        }),
      ),
    cancelLink: async (id: string) => linkView(await post<API.AccountLinkView>(link(id) + "/cancel")),
  };
}

export type ClientApi = ReturnType<typeof createApi>;
