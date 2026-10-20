import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const data =
    mode === "api"
      ? "api"
      : env.VITE_DATA_MODE || (command === "serve" ? "mock" : "api");
  const provider = env.VITE_MESSENGER || "telegram";
  if (!["telegram", "max"].includes(provider))
    throw new Error("VITE_MESSENGER must be telegram or max");
  if (!["mock", "api"].includes(data))
    throw new Error("VITE_DATA_MODE must be mock or api");
  if (command === "build" && data === "mock" && mode !== "demo")
    throw new Error("Use build:demo for an explicitly marked demo build");
  if (
    data === "api" &&
    (!env.VITE_API_BASE_URL || !isHttpsOrigin(env.VITE_API_BASE_URL))
  )
    throw new Error("Provide the agreed HTTPS VITE_API_BASE_URL");
  return {
    plugins: [
      vue(),
      {
        name: "messenger-sdk",
        transformIndexHtml(html) {
          const src =
            provider === "max"
              ? "https://st.max.ru/js/max-web-app.js"
              : "https://telegram.org/js/telegram-web-app.js";
          return html.replace(
            "<!-- messenger-sdk -->",
            `<script src="${src}"></script>`,
          );
        },
      },
    ],
    base: "./",
    define: { __DATA_MODE__: JSON.stringify(data) },
  };
});

function isHttpsOrigin(value) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      u.pathname === "/" &&
      !u.search &&
      !u.hash
    );
  } catch {
    return false;
  }
}
