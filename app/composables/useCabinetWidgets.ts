import { ref } from "vue";
import { requestOrderChatAccess } from "~/integrations/widget-write-access";
import type { MiniAppSdk } from "~/types/host";

export function useCabinetWidgets() {
  const enabled = ref(false),
    busy = ref(false),
    message = ref("");
  let context: {
    token: string;
    raw: string;
    sdk?: MiniAppSdk;
    allowed: boolean;
    controller: AbortController;
  } | null = null;
  function reset() {
    context?.controller.abort();
    context = null;
    enabled.value = busy.value = false;
    message.value = "";
  }
  async function sync() {
    const current = context;
    if (!current || busy.value) return;
    busy.value = true;
    message.value = "";
    try {
      current.allowed ||= await requestOrderChatAccess(
        current.raw,
        current.sdk,
      );
      if (current !== context) return;
      if (!current.allowed) {
        message.value =
          "Чтобы получить карточки, разрешите боту писать в личный чат.";
        return;
      }
      const response = await fetch("/client-widgets/sync", {
        method: "POST",
        headers: { Authorization: "Bearer " + current.token },
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        signal: current.controller.signal,
      });
      if (!response.ok) throw new Error(String(response.status));
      const result = await response.json();
      if (current !== context) return;
      if (
        !["sent", "updated", "unchanged", "failed"].every(
          (k) => Number.isSafeInteger(result?.[k]) && result[k] >= 0,
        )
      )
        throw new Error();
      if (result.failed)
        message.value =
          "Часть карточек не обновилась. Повторите синхронизацию.";
      else if (result.sent + result.updated + result.unchanged)
        message.value = "Карточки заказов в чате бота актуальны.";
      else message.value = "В кабинете пока нет заказов.";
    } catch (e) {
      if (current !== context) return;
      if (e instanceof Error && e.message === "403") {
        current.allowed = false;
        message.value =
          "Откройте личный чат бота, разрешите сообщения и повторите.";
      } else
        message.value =
          "Не удалось обновить карточки заказов. Попробуйте ещё раз.";
    } finally {
      if (current === context) busy.value = false;
    }
  }
  function start(token: string, raw: string, sdk?: MiniAppSdk) {
    reset();
    context = {
      token,
      raw,
      sdk,
      allowed: false,
      controller: new AbortController(),
    };
    enabled.value = true;
    void sync();
  }
  return { enabled, busy, message, start, sync, reset };
}
