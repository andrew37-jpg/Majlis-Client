import { configurationError } from "../../app/services/api/config.js";
const base = new URL(location.href).searchParams.get("api");
const output = document.querySelector("#results"),
  button = document.querySelector("#retry");
async function run() {
  if (button.disabled) return;
  const error = configurationError(base);
  if (error) {
    output.textContent = error;
    return;
  }
  button.disabled = true;
  output.textContent = "Загрузка ответов реального API…";
  const results = [];
  for (const path of [
    "/openapi/client.json",
    "/api/client/order-statuses",
    "/api/shipping/cdek/widget",
  ]) {
    try {
      const r = await fetch(new URL(path, base), {
        headers: {
          Accept: "application/json",
          "ngrok-skip-browser-warning": "1",
        },
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      const value = await r.json();
      results.push({
        path,
        status: r.status,
        json: true,
        openapi: path === "/openapi/client.json" ? value.openapi : undefined,
        meaning:
          r.status === 401
            ? "Ожидаемо: требуется авторизация"
            : r.status === 400
              ? "Параметры не переданы; бизнес-сценарий не выполнялся"
              : undefined,
      });
    } catch (e) {
      results.push({
        path,
        error: "Запрос не завершён: проверьте CORS, сеть и доступность API",
      });
    }
  }
  output.textContent = JSON.stringify(
    {
      origin: location.origin,
      api: base,
      checkedAt: new Date().toISOString(),
      results,
    },
    null,
    2,
  );
  button.disabled = false;
}
button.addEventListener("click", run);
run();
