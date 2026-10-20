import { provider } from "../integrations/messenger.js";
import { createHttp } from "./api/http.js";
import { createApi } from "./api/client.js";
import { createMock } from "./mock/index.js";
export const isMock = __DATA_MODE__ === "mock";
let scenario = "transit";
export const setScenario = (v) => {
  scenario = v;
};
const http = createHttp({
  baseUrl: import.meta.env.VITE_API_BASE_URL || "",
  ngrokWarning: import.meta.env.VITE_NGROK_SKIP_WARNING === "true",
  onUnauthorized: () => window.dispatchEvent(new Event("majlis:unauthorized")),
});
export const service = isMock
  ? createMock(() => scenario)
  : createApi(http, provider);
