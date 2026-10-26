import { clearPositions } from "../services/navigation-context.js";
import { defineStore } from "pinia";
import { ref } from "vue";
import { useService } from "../composables/useService.js";
import { useRouter } from "#imports";
import { readInitData, provider } from "../integrations/messenger.js";
export const useApp = defineStore("app", () => {
  const { service, configError } = useService();
  const router = useRouter();
  const authorized = ref(false),
    authError = ref(""),
    authLoading = ref(false),
    authStatus = ref(null),
    views = ref({}),
    chatDrafts = ref({}),
    chatStates = ref({}),
    questionStates = ref({}),
    profile = ref(null),
    sheet = ref(null),
    notice = ref(""),
    selection = ref(null),
    scope = ref("all"),
    q = ref(""),
    status = ref(""),
    sessionVersion = ref(0),
    logoutLoading = ref(false);
  let noticeTimer,
    generation = 0;
  function clearSession() {
    ++generation;
    service.clearSession();
    clearPositions();
    views.value = {};
    chatDrafts.value = {};
    chatStates.value = {};
    questionStates.value = {};
    authorized.value = false;
    profile.value = selection.value = sheet.value = null;
    scope.value = "all";
    q.value = status.value = notice.value = "";
    clearTimeout(noticeTimer);
    sessionVersion.value++;
  }
  async function login() {
    if (authLoading.value || logoutLoading.value) return;
    clearSession();
    const current = generation;
    authLoading.value = true;
    authError.value = "";
    authStatus.value = null;
    try {
      if (configError) {
        authStatus.value = "configuration";
        throw new Error(configError);
      }
      const raw = readInitData(provider);
      const session = await service.login(raw);
      if (current !== generation) return;
      const result = await service.profile();
      if (current !== generation) return;
      profile.value = result;
      if (session.orderId)
        await router.replace({
          path: "/orders/" + session.orderId,
          // Documented signed checkout_ return controls only verification; server owns access/payment.
          query: new URLSearchParams(raw)
            .get("start_param")
            ?.startsWith("checkout_")
            ? { checkout: "1", verify: "1" }
            : {},
        });
      if (current !== generation) return;
      authorized.value = true;
    } catch (e) {
      if (current === generation) {
        service.clearSession();
        profile.value = null;
        authorized.value = false;
        authError.value = e.message;
        authStatus.value ??= e.status ?? "authorization";
      }
    } finally {
      authLoading.value = false;
    }
  }
  function unauthorized() {
    clearSession();
    authStatus.value = 401;
    authError.value =
      "Сессия завершена. Откройте приложение заново через бота.";
  }
  function notify(text, duration = 2600) {
    notice.value = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice.value = ""), duration);
  }
  function open(type, data = {}) {
    sheet.value = { type, ...data };
  }
  function unavailable() {
    notify("Эта возможность пока не подключена к серверу.");
  }
  async function logout() {
    if (logoutLoading.value) return;
    logoutLoading.value = true;
    const pending = service.logout();
    clearSession();
    authError.value = "Вы вышли из аккаунта.";
    try {
      await pending;
    } catch {
      authError.value =
        "Вы вышли на этом устройстве. Отзыв сессии сервером не подтверждён.";
    } finally {
      logoutLoading.value = false;
    }
  }
  return {
    views,
    chatDrafts,
    chatStates,
    questionStates,
    authorized,
    authError,
    authLoading,
    authStatus,
    profile,
    sheet,
    notice,
    selection,
    scope,
    q,
    status,
    sessionVersion,
    logoutLoading,
    configError,
    login,
    notify,
    open,
    unavailable,
    logout,
    unauthorized,
    clearSession,
  };
});
