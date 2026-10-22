import { defineNuxtPlugin, useRuntimeConfig } from "#imports";
import { createHttp } from "~/services/api/http.js";
import { createApi } from "~/services/api/client.js";
import { configurationError } from "~/services/api/config.js";
import { setMessengerProvider } from "~/integrations/messenger.js";
export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig().public;
  const configError = configurationError(config.apiBaseUrl, config.messenger);
  const provider = ["telegram", "max"].includes(config.messenger)
    ? config.messenger
    : "telegram";
  setMessengerProvider(provider);
  const http = createHttp({
    baseUrl: config.apiBaseUrl,
    development: import.meta.dev,
    ngrokWarning:
      config.ngrokSkipWarning === true || config.ngrokSkipWarning === "true",
    onUnauthorized: () =>
      window.dispatchEvent(new Event("majlis:unauthorized")),
  });
  return {
    provide: { client: { configError, service: createApi(http, provider) } },
  };
});
