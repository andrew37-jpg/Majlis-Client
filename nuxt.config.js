export default defineNuxtConfig({
  ssr: false,
  telemetry: false,
  pages: true,
  devtools: { enabled: false },
  modules: ["@pinia/nuxt"],
  css: [
    "~/styles/fonts.css",
    "~/styles/tokens.css",
    "~/styles/client-ui.css",
  ],
  devServer: { host: "127.0.0.1", port: 3001 },
  runtimeConfig: {
    apiUpstream: process.env.NUXT_API_UPSTREAM || process.env.NUXT_PUBLIC_API_BASE_URL || "",
    public: {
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
