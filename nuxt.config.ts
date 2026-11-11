import { defineNuxtConfig } from "nuxt/config";
export default defineNuxtConfig({
  ssr: false,
  telemetry: false,
  pages: true,
  devtools: { enabled: false },
  // Device previews update only after a manual reload.
  vite: { server: { hmr: false, ws: false } },
  hooks: {
    // Nuxt CLI attaches its HMR socket after reading vite.server options.
    // Disable both transports after that override, before Vite starts.
    "vite:configResolved"(config) {
      const server = config.server || {};
      Object.assign(config, { server });
      server.hmr = false;
      server.ws = false;
    },
  },
  modules: ["@pinia/nuxt"],
  css: [
    "~/styles/fonts.css",
    "~/styles/tokens.css",
    "~/styles/client-ui.css",
  ],
  devServer: { host: "127.0.0.1", port: 3001 },
  routeRules: {
    "/open-order": {
      headers: {
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
    "/open-order/": {
      headers: {
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    },
  },
  runtimeConfig: {
    apiUpstream: process.env.NUXT_API_UPSTREAM || process.env.NUXT_PUBLIC_API_BASE_URL || "",
    public: {
      orderWidgetEnabled: false,
      telegramClientBotUsername: process.env.NUXT_PUBLIC_TELEGRAM_CLIENT_BOT_USERNAME || "",
      yandexMapsKey: process.env.NUXT_PUBLIC_YANDEX_MAPS_KEY || "",
      supportUrl: process.env.NUXT_PUBLIC_SUPPORT_URL || "",
      messenger: process.env.NUXT_PUBLIC_MESSENGER || "telegram",
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL || "",
      ngrokSkipWarning: process.env.NUXT_PUBLIC_NGROK_SKIP_WARNING === "true",
    },
  },
  app: {
    head: {
      title: "MAJLIS",
      htmlAttrs: { lang: "ru" },
      meta: [
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1, viewport-fit=cover",
        },
        { name: "theme-color", content: "#101c63" },
      ],
      script: [
        {
          src:
            process.env.NUXT_PUBLIC_MESSENGER === "max"
              ? "https://st.max.ru/js/max-web-app.js"
              : "https://telegram.org/js/telegram-web-app.js",
        },
      ],
    },
  },
});
