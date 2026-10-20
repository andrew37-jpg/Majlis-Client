import { defineStore } from "pinia";
import { ref } from "vue";
import { service, isMock, setScenario } from "../services/index.js";
import { readInitData, provider } from "../integrations/messenger.js";
export const useApp = defineStore("app", () => {
  const authorized = ref(false),
    authError = ref(""),
    authLoading = ref(false),
    profile = ref(null),
    sheet = ref(null),
    notice = ref(""),
    scenario = ref("transit"),
    selection = ref(null);
  const scope = ref("all"),
    q = ref(""),
    status = ref(""),
    notifications = ref(true),
    vibration = ref(true);
  let noticeTimer;
  async function login() {
    if (authLoading.value) return;
    authLoading.value = true;
    authError.value = "";
    try {
      await service.login(isMock ? "" : readInitData(provider));
      profile.value = await service.profile();
      authorized.value = true;
    } catch (e) {
      profile.value = null;
      authError.value = e.message;
      authorized.value = false;
    } finally {
      authLoading.value = false;
    }
  }
  function notify(text) {
    notice.value = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice.value = ""), 4500);
  }
  function open(type, data = {}) {
    sheet.value = { type, ...data };
  }
  function demo(value) {
    scenario.value = value;
    setScenario(value);
  }
  function unavailable() {
    notify("Сейчас это действие недоступно. Попробуйте позже.");
  }
  async function logout() {
    try {
      await service.logout();
      authorized.value = false;
      profile.value = null;
    } catch (e) {
      notify(e.message);
    } finally {
      authorized.value = false;
      profile.value = null;
      sheet.value = null;
    }
  }
  return {
    authorized,
    authError,
    authLoading,
    profile,
    sheet,
    notice,
    scenario,
    selection,
    scope,
    q,
    status,
    notifications,
    vibration,
    login,
    notify,
    open,
    demo,
    unavailable,
    logout,
    isMock,
  };
});
