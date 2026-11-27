import {
  computed,
  nextTick,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
} from "vue";
import type {
  GeneralChatAdapter,
  GeneralChatMessage,
} from "../types/general-chat";
import type { ChatPresentation } from "../types/chat";
import type { ChatSendState } from "../types/domain";
import {
  assertGeneralMessage,
  assertGeneralPage,
  mergeGeneralMessages,
} from "../services/general-chat";
import { errorInfo } from "../utils/errors";

interface GeneralChatContext {
  adapter?: GeneralChatAdapter;
  app: {
    chatDrafts: Record<string, string>;
    chatStates: Record<string, ChatSendState>;
    authorized: boolean;
    sheet: unknown;
  };
}
export function useGeneralChat({ adapter, app }: GeneralChatContext) {
  const rows = shallowRef<GeneralChatMessage[]>([]);
  const text = computed({
    get: () => app.chatDrafts.general || "",
    set: (value: string) => {
      app.chatDrafts.general = value;
    },
  });
  const loading = ref(!!adapter),
    refreshing = ref(false),
    sending = ref(false),
    hasMore = ref(false);
  const loadError = ref(""),
    sendError = ref(""),
    readError = ref("");
  const allowed = ref(false),
    manager = ref<ChatPresentation>({});
  const feed = ref<HTMLElement | { $el: HTMLElement } | null>(null);
  app.chatStates.general ||= {};
  const state = app.chatStates.general;
  const currentSession = () =>
    app.authorized && app.chatStates.general === state;
  const canSend = computed(
    () =>
      !!adapter &&
      allowed.value &&
      currentSession() &&
      (!state.busy || sending.value),
  );
  const presentation = computed<ChatPresentation>(() => ({
    replyNote: "Переписка с менеджером",
    ...manager.value,
    attachments: false,
  }));
  const error = computed(() => sendError.value || loadError.value);
  const controller = new AbortController();
  let alive = true,
    cursor: string | null = null,
    fetching = false,
    marking = false;
  let observer: IntersectionObserver | undefined;
  const seen = new Set<string>(),
    acknowledged = new Set<string>();
  const visible = () =>
    alive &&
    currentSession() &&
    document.visibilityState === "visible" &&
    !app.sheet;

  async function markRead() {
    if (!adapter?.markRead || marking || !visible()) return;
    const ids = [...seen].filter((id) => !acknowledged.has(id));
    if (!ids.length) return;
    marking = true;
    try {
      await adapter.markRead(ids, controller.signal);
      if (!alive || !currentSession()) return;
      ids.forEach((id) => acknowledged.add(id));
      readError.value = "";
    } catch (e) {
      if (alive && currentSession() && errorInfo(e).name !== "AbortError")
        readError.value = "Не удалось отметить сообщения прочитанными.";
    } finally {
      marking = false;
    }
    if (
      alive &&
      !readError.value &&
      [...seen].some((id) => !acknowledged.has(id))
    )
      void markRead();
  }
  async function observeRows() {
    await nextTick();
    if (!alive || !adapter?.markRead || !feed.value) return;
    observer?.disconnect();
    const root = "$el" in feed.value ? feed.value.$el : feed.value;
    observer = new IntersectionObserver(
      (entries) => {
        if (!visible()) return;
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.readMessageId;
          if (entry.isIntersecting && entry.intersectionRatio >= 1 && id)
            seen.add(id);
        }
        void markRead();
      },
      { threshold: 1, root: root.querySelector(".reader-feed") },
    );
    root
      .querySelectorAll(".reader-message:not(.is-mine) [data-read-message-id]")
      .forEach((node) => observer!.observe(node));
  }
  async function refresh() {
    if (!adapter || fetching || !alive || !currentSession()) return;
    fetching = true;
    refreshing.value = true;
    loadError.value = "";
    try {
      const page = await adapter.load({
        after: cursor,
        signal: controller.signal,
      });
      assertGeneralPage(page);
      if (!alive || !currentSession()) return;
      if (page.hasMore && (!page.nextCursor || page.nextCursor === cursor))
        throw new Error(
          "Не удалось загрузить продолжение переписки. Попробуйте ещё раз.",
        );
      rows.value = mergeGeneralMessages(rows.value, page.messages);
      cursor = page.nextCursor;
      hasMore.value = page.hasMore;
      allowed.value = page.canSend;
      if (page.presentation) manager.value = page.presentation;
      await observeRows();
    } catch (e) {
      if (alive && currentSession() && errorInfo(e).name !== "AbortError")
        loadError.value = errorInfo(e).message;
    } finally {
      fetching = false;
      if (alive) {
        refreshing.value = false;
        loading.value = false;
      }
    }
  }
  async function submit() {
    if (
      !adapter ||
      !canSend.value ||
      state.busy ||
      sending.value ||
      !text.value.trim()
    )
      return;
    const draft = text.value,
      content = draft.trim();
    if (!state.pending || state.pending.text !== content)
      state.pending = {
        id: "general",
        text: content,
        key: crypto.randomUUID(),
      };
    state.busy = true;
    sending.value = true;
    sendError.value = "";
    try {
      const message = await adapter.send(content, {
        idempotencyKey: state.pending.key,
        signal: controller.signal,
      });
      assertGeneralMessage(message);
      if (message.authorRole !== "client")
        throw new Error("Сервер не подтвердил отправку сообщения.");
      if (!currentSession()) return;
      state.pending = null;
      // Preserve any newer draft and do not clear another session after logout.
      if (text.value === draft) text.value = "";
      if (!alive) return;
      rows.value = mergeGeneralMessages(rows.value, [message]);
      await observeRows();
    } catch (e) {
      if (alive && currentSession() && errorInfo(e).name !== "AbortError")
        sendError.value = errorInfo(e).message;
    } finally {
      state.busy = false;
      if (alive) sending.value = false;
    }
  }
  async function retry() {
    if (sendError.value) await submit();
    else if (readError.value) await markRead();
    else await refresh();
  }
  const visibilityChanged = () => {
    if (visible()) void observeRows();
  };
  onMounted(() => {
    if (adapter) void refresh();
    if (adapter?.markRead)
      document.addEventListener("visibilitychange", visibilityChanged);
  });
  onScopeDispose(() => {
    alive = false;
    controller.abort();
    observer?.disconnect();
    if (adapter?.markRead)
      document.removeEventListener("visibilitychange", visibilityChanged);
  });
  return {
    rows,
    text,
    loading,
    refreshing,
    sending,
    hasMore,
    canSend,
    presentation,
    error,
    readError,
    feed,
    refresh,
    submit,
    retry,
  };
}
