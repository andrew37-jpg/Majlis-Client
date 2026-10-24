import { configurationError } from "./config.js";
export class ApiError extends Error {
  constructor(status, message, errors = {}) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}
const messages = {
  400: "Проверьте введённые данные.",
  401: "Сессия завершена. Откройте приложение заново через бота.",
  403: "Нет доступа к этому действию.",
  404: "Объект не найден или недоступен.",
  409: "Данные изменились. Обновите страницу и проверьте их.",
  410: "Срок действия кода истёк. Создайте новый.",
  429: "Слишком много запросов. Попробуйте через минуту.",
  503: "Сервис временно недоступен. Попробуйте позже.",
};
export function createHttp({
  baseUrl,
  fetcher = fetch,
  onUnauthorized = () => {},
  ngrokWarning = false,
  development = false,
  timeout = 15000,
}) {
  let generation = 0;
  let token = null,
    expires = 0;
  const setSession = (session) => {
    ++generation;
    token = session?.accessToken || null;
    expires = Date.parse(session?.expiresAt || "") || 0;
  };
  async function request(
    path,
    {
      method = "GET",
      body,
      headers = {},
      signal,
      auth = true,
      allowSessionChange = false,
    } = {},
  ) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const configError = configurationError(baseUrl);
    if (configError) throw new ApiError("configuration", configError);
    if (auth && (!token || Date.now() >= expires)) {
      setSession(null);
      onUnauthorized();
      throw new ApiError(401, messages[401]);
    }
    const sessionGeneration = generation;
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeout);
    try {
      const h = { Accept: "application/json", ...headers };
      if (body !== undefined) h["Content-Type"] = "application/json";
      if (auth) h.Authorization = `Bearer ${token}`;
      if (
        development &&
        (ngrokWarning ||
          /(^|\.)ngrok(-free)?\.(app|io)$/.test(new URL(baseUrl).hostname))
      )
        h["ngrok-skip-browser-warning"] = "1";
      const response = await fetcher(baseUrl.replace(/\/$/, "") + path, {
        method,
        headers: h,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        cache: "no-store",
        credentials: "omit",
      });
      if (
        signal?.aborted ||
        (sessionGeneration !== generation && !allowSessionChange)
      )
        throw new DOMException("Aborted", "AbortError");
      if (response.headers.get("ngrok-error-code")) {
        const error = new ApiError(
          503,
          "Сервис временно недоступен. Повторите позже.",
        );
        error.code = "backend_unavailable";
        throw error;
      }
      const text = response.status === 204 ? "" : await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        if (response.ok)
          throw new ApiError(
            502,
            "Получен некорректный ответ. Попробуйте позже.",
          );
      }
      if (
        signal?.aborted ||
        (sessionGeneration !== generation && !allowSessionChange)
      )
        throw new DOMException("Aborted", "AbortError");
      if (!response.ok) {
        if (response.status === 401 && sessionGeneration === generation) {
          setSession(null);
          onUnauthorized();
        }
        throw new ApiError(
          response.status,
          messages[response.status] ||
            "Не удалось выполнить запрос. Попробуйте позже.",
          data?.errors || {},
        );
      }
      return { data, headers: response.headers, status: response.status };
    } catch (error) {
      if (
        error instanceof ApiError ||
        (error.name === "AbortError" && !timedOut)
      )
        throw error;
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      throw new ApiError(
        0,
        timedOut
          ? "Сервер не ответил вовремя. Повторите запрос."
          : "Нет связи с сервером. Проверьте подключение.",
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  return { request, setSession };
}
