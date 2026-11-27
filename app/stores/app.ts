import type { OrderStatus } from "../services/order-status";
import type { Order, ChatSendState } from "../types/domain";
import type { RequestSendState } from "../services/requests";
import { errorInfo } from "../utils/errors";
export type OrderSheetType =
  | "payment"
  | "delivery"
  | "tracking"
  | "items"
  | "correction";
type OtherSheetType =
  | "choose"
  | "accounts"
  | "name"
  | "orderStages"
  | "calendar"
  | "about"
  | "day"
  | "catalog"
  | "bind";
import type { CatalogQuestion } from "../types/catalog";
interface SheetData {
  productQuestion?: CatalogQuestion;
  order?: Order | null;
  orders?: Order[];
  statuses?: readonly OrderStatus[];
  onUpdated?: (order: Order) => void;
  date?: string;
  category?: string;
}
type OrderSheetData = SheetData & { order: Order };
export type SheetContext =
  | ({ type: OrderSheetType } & OrderSheetData)
  | ({ type: OtherSheetType } & SheetData);
interface QuestionState {
  text: string;
  sent: { id?: string; text: string }[];
  request: RequestSendState;
}
import { clearPositions } from "../services/navigation-context.ts";
import { useHaptics } from "./haptics.ts";
import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";
import { createTabViews } from "../services/tab-views";
import { useService } from "../composables/useService.ts";
import { useRouter } from "#imports";
import { useCabinetWidgets } from "../composables/useCabinetWidgets";
import { readInitData, provider } from "../integrations/messenger.ts";
export const useApp = defineStore("app", () => {
  const {
    service,
    configError,
    browserSession,
    authNotice,
    orderWidgetEnabled,
  } = useService();
  const router = useRouter();
  const haptics = useHaptics();
  const widgets = useCabinetWidgets();
  const tabViews = shallowRef(createTabViews());
  const authorized = ref(false),
    authError = ref(""),
    authLoading = ref(false),
    authStatus = ref<string | number | null>(null),
    views = ref<
      Record<
        string,
        { month?: number; history?: boolean; items?: boolean; orderId?: string }
      >
    >({}),
    chatDrafts = ref<Record<string, string>>({}),
    chatStates = ref<Record<string, ChatSendState>>({}),
    requestStates = ref<Record<string, RequestSendState>>({}),
    questionStates = ref<Record<string, QuestionState>>({}),
    profile = computed(() => tabViews.value.profile.value),
    sheet = ref<SheetContext | null>(null),
    notice = ref(""),
    selection = ref<Order | null>(null),
    scope = ref("all"),
    q = ref(""),
    status = ref(""),
    sessionVersion = ref(0),
    logoutLoading = ref(false);
  let noticeTimer: ReturnType<typeof setTimeout> | undefined,
    generation = 0;
  function clearSession() {
    widgets.reset();
    haptics.reset();
    ++generation;
    service.clearSession();
    clearPositions();
    tabViews.value = createTabViews();
    views.value = {};
    chatDrafts.value = {};
    chatStates.value = {};
    questionStates.value = {};
    requestStates.value = {};
    authorized.value = false;
    selection.value = sheet.value = null;
    scope.value = "all";
    q.value = status.value = notice.value = "";
    clearTimeout(noticeTimer);
    sessionVersion.value++;
  }
  async function login() {
    if (authLoading.value || logoutLoading.value) return;
    clearSession();
    const current = generation;
    let restoringBrowserSession = !!browserSession;
    if (configError) {
      authStatus.value = "configuration";
      authError.value = authNotice || configError;
      return;
    }
    authLoading.value = true;
    authError.value = "";
    authStatus.value = null;
    try {
      const raw = browserSession ? "" : readInitData(provider);
      const session = browserSession
        ? await browserSession.refresh()
        : await service.login(raw);
      restoringBrowserSession = false;
      if (current !== generation) return;
      const result = await service.profile();
      if (current !== generation) return;
      tabViews.value.profile.value = result;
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
      tabViews.value.profile.fromLogin =
        router.currentRoute.value.path === "/profile";
      authorized.value = true;
      haptics.bind(session.user?.id, provider);
      browserSession?.finishLogin?.();
      if (
        orderWidgetEnabled &&
        provider === "telegram" &&
        !browserSession &&
        session.accessToken
      )
        widgets.start(session.accessToken, raw, window.Telegram?.WebApp);
      if (authNotice) notify(authNotice, 6000);
    } catch (e) {
      if (current === generation) {
        service.clearSession();
        tabViews.value.profile.value = null;
        authorized.value = false;
        authError.value = authNotice || errorInfo(e).message;
        authStatus.value ??= errorInfo(e).status ?? "authorization";
        if (
          restoringBrowserSession &&
          errorInfo(e).status === 401 &&
          !authNotice
        )
          browserSession?.autoLogin?.();
      }
    } finally {
      authLoading.value = false;
    }
  }
  function unauthorized() {
    clearSession();
    authStatus.value = 401;
    authError.value = browserSession
      ? "Войдите через Telegram."
      : "Сессия завершена. Откройте приложение заново через бота.";
  }
  function notify(text: string, duration = 2600) {
    notice.value = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => (notice.value = ""), duration);
  }
  function open(
    ...args: [OrderSheetType, OrderSheetData] | [OtherSheetType, SheetData?]
  ) {
    const [type, data] = args;
    switch (type) {
      case "payment":
      case "delivery":
      case "tracking":
      case "items":
      case "correction":
        sheet.value = { ...data, type, order: data.order };
        break;
      default:
        sheet.value = { ...data, type };
    }
  }
  function unavailable() {
    notify("Эта возможность пока не подключена к серверу.");
  }
  async function logout() {
    if (logoutLoading.value) return;
    logoutLoading.value = true;
    if (browserSession) {
      try {
        await browserSession.logout();
        clearSession();
        authStatus.value = 401;
        authError.value = "Вы вышли из аккаунта.";
      } catch (e) {
        notify(errorInfo(e).message, 6000);
      } finally {
        logoutLoading.value = false;
      }
      return;
    }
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
    isBrowser: !!browserSession,
    browserAuthNotice: authNotice,
    startBrowserLogin: () => browserSession?.startLogin?.(),
    views,
    tabViews,
    chatDrafts,
    chatStates,
    questionStates,
    requestStates,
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
    widgetsEnabled: widgets.enabled,
    widgetsBusy: widgets.busy,
    widgetsNotice: widgets.message,
    syncWidgets: widgets.sync,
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
