import type { YandexMapsSdk } from "../types/host";
const scriptId = "majlis-yandex-maps";
const requiredClasses = [
  "YMap",
  "YMapDefaultSchemeLayer",
  "YMapDefaultFeaturesLayer",
] as const;
const loadError = "Не удалось загрузить Яндекс.Карты. Повторите попытку.";

export function createYandexMapsLoader({
  window: browserWindow,
  document: browserDocument,
  timeoutMs = 30000,
}: {window?:Window;document?:Document;timeoutMs?:number} = {}) {
  let pending: Promise<YandexMapsSdk> | undefined;

  return function load(apiKey: string) {
    if (pending) return pending;
    pending = new Promise<YandexMapsSdk>((resolve, reject) => {
      const browser = browserWindow ?? globalThis.window;
      const document = browserDocument ?? browser?.document;
      if (!browser || !document || !apiKey?.trim()) {
        reject(new Error(loadError));
        return;
      }

      let script: HTMLScriptElement | null | undefined,
        sdk: YandexMapsSdk | undefined,
        createdScript = false,
        settled = false;
      const timer = setTimeout(() => fail(), timeoutMs);

      function cleanup() {
        clearTimeout(timer);
        script?.removeEventListener("load", ready);
        script?.removeEventListener("error", fail);
      }

      function fail() {
        if (settled) return;
        settled = true;
        cleanup();
        if (createdScript) {
          script?.remove();
          if (sdk && browser.ymaps3 === sdk) delete browser.ymaps3;
        }
        reject(new Error(loadError));
      }

      async function ready() {
        sdk = browser.ymaps3;
        try {
          if (!sdk?.ready?.then) throw new Error(loadError);
          // A defined ymaps3 namespace does not mean its classes are loaded.
          await sdk.ready;
          if (settled) return;
          if (requiredClasses.some((name) => typeof sdk![name] !== "function")) {
            fail();
            return;
          }
          settled = true;
          cleanup();
          resolve(sdk);
        } catch {
          fail();
        }
      }

      if (browser.ymaps3) {
        void ready();
        return;
      }

      script =
        (document.getElementById(scriptId) ??
        document.getElementById("vue-yandex-maps")) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        createdScript = true;
        const url = new URL("https://api-maps.yandex.ru/v3/");
        url.searchParams.set("apikey", apiKey.trim());
        url.searchParams.set("lang", "ru_RU");
        script.id = scriptId;
        script.src = url.href;
        script.async = true;
        script.referrerPolicy = "strict-origin-when-cross-origin";
      }
      script.addEventListener("load", ready);
      script.addEventListener("error", fail);
      if (createdScript) document.head.appendChild(script);
    }).catch((error) => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
}

export const loadYandexMaps = createYandexMapsLoader();
