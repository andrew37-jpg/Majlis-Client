import type { OrderMessage } from '~/types/api';
import type { ChatSendState } from '../types/domain';
import type { ClientApi } from '../services/api/client';
import { errorInfo } from '../utils/errors';
interface ChatContext {
  app: {chatDrafts: Record<string,string>;chatStates: Record<string,ChatSendState>;sheet: unknown;authorized:boolean;notify(text:string):void};
  service: Pick<ClientApi,'sendMessage'|'markChatRead'|'chatMessages'>;
  haptics: {play(kind: string):void};
}
import { ref, computed, nextTick, onMounted, onScopeDispose } from "vue";
import { createChatSender, mergeMessages } from "../services/chat.ts";

// One instance per mounted order chat. The caller supplies application services.
export function useOrderChat(props: {orderId:string;emptyPrompt?:boolean;draftKey?:string}, { app, service, haptics }: ChatContext) {
  const draftKey = props.draftKey || props.orderId;
  const rows = ref<OrderMessage[]>([]),
    text = computed({
      get: () => app.chatDrafts[draftKey] || "",
      set: (value) => {
        app.chatDrafts[draftKey] = value;
      },
    }),
    hasMore = ref(false),
    refreshing = ref(false),
    error = ref(""),
    retrySend = ref(false),
    readError = ref(""),
    loading = ref(true),
    sending = ref(false),
    canSend = ref(false),
    unread = ref("0"),
    feed = ref<HTMLElement | {$el: HTMLElement} | null>(null);
  if (!app.chatStates[props.orderId]) app.chatStates[props.orderId] = {};
  const sendState = app.chatStates[props.orderId];
  const send = createChatSender(
    service.sendMessage,
    () => crypto.randomUUID(),
    sendState,
  );
  const controller = new AbortController();
  let accessVersion = 0;
  let alive = true,
    fetching = false,
    observer: IntersectionObserver | undefined,
    cursor = "0",
    readSequence = "0",
    seenSequence = "0",
    marking = false;
  const visible = () =>
    document.visibilityState === "visible" && !app.sheet && app.authorized;
  const readFailure = "Не удалось отметить сообщения прочитанными.";
  async function markRead() {
    if (marking || !visible() || BigInt(seenSequence) <= BigInt(readSequence))
      return;
    const version = accessVersion;
    marking = true;
    try {
      while (
        alive &&
        visible() &&
        BigInt(seenSequence) > BigInt(readSequence)
      ) {
        const target = seenSequence;
        const result = await service.markChatRead(
          props.orderId,
          target,
          controller.signal,
        );
        if (!alive || version !== accessVersion) return;
        if (BigInt(target) > BigInt(readSequence)) {
          if (BigInt(result.lastReadSequence) <= BigInt(readSequence)) {
            readError.value = readFailure;
            return;
          }
          readSequence = String(result.lastReadSequence);
          unread.value = String(result.unreadCount);
          readError.value = "";
        }
      }
    } catch (e) {
      if (alive && version === accessVersion && errorInfo(e).name !== "AbortError")
        readError.value = readFailure;
    } finally {
      marking = false;
    }
  }
  async function observeRows() {
    await nextTick();
    if (!alive || !feed.value) return;
    observer?.disconnect();
    const version = accessVersion;
    observer = new IntersectionObserver(
      (entries) => {
        if (!alive || version !== accessVersion || !visible()) return;
        for (const entry of entries)
          if (entry.isIntersecting && entry.intersectionRatio >= 1) {
            const value = (entry.target as HTMLElement).dataset.sequence;
            if (value && BigInt(value) > BigInt(seenSequence)) seenSequence = value;
          }
        markRead();
      },
      { threshold: 1 },
    );
    ("$el" in feed.value ? feed.value.$el : feed.value)
      .querySelectorAll("[data-sequence]")
      .forEach((el) => observer!.observe(el));
  }
  async function refresh(advance = false) {
    if (fetching || !alive) return;
    fetching = true;
    retrySend.value = false;
    refreshing.value = true;
    error.value = "";
    try {
      do {
        const page = await service.chatMessages(
          props.orderId,
          cursor,
          controller.signal,
        );
        if (!alive) return;
        const next = String(page.nextAfter);
        if (page.hasMore && BigInt(next) <= BigInt(cursor)) {
          error.value = "Сервер не продвинул курсор чата. Повторите загрузку.";
          haptics.play("error");
          return;
        }
        rows.value = mergeMessages(rows.value, page.items);
        cursor = next;
        canSend.value = page.canSend;
        if (BigInt(page.lastReadSequence) >= BigInt(readSequence)) {
          readSequence = String(page.lastReadSequence);
          unread.value = String(page.unreadCount);
        }
        hasMore.value = page.hasMore;
      } while (hasMore.value && !advance && alive);
      await observeRows();
    } catch (e) {
      if (alive && errorInfo(e).name !== "AbortError") {
        const info = errorInfo(e);
        if (info.status === 401 || info.status === 403 || info.status === 404) {
          // A later send/receipt must not repopulate a chat whose read access was revoked.
          ++accessVersion;
          observer?.disconnect();
          rows.value = [];
          cursor = readSequence = seenSequence = "0";
          unread.value = "0";
          canSend.value = hasMore.value = false;
          readError.value = "";
        }
        error.value = info.message;
        haptics.play("error");
      }
    } finally {
      fetching = false;
      refreshing.value = false;
      if (alive) loading.value = false;
    }
  }
  function visibilityChanged() {
    if (visible()) observeRows();
  }
  async function submit() {
    if (sending.value || !canSend.value) return;
    if (!text.value.trim()) {
      if (props.emptyPrompt) app.notify("Выберите вопрос или напишите свой");
      return;
    }
    retrySend.value = false;
    if (text.value.trim().length > 4000) {
      error.value = "Сократите сообщение до 4000 символов.";
      return;
    }
    sending.value = true;
    error.value = "";
    const draft = text.value;
    const version = accessVersion;
    try {
      const result = await send(props.orderId, draft, controller.signal);
      if (version !== accessVersion) return;
      // Clear the shared draft after success even if navigation disposed this instance.
      if (app.chatStates[props.orderId] === sendState && text.value === draft)
        text.value = "";
      if (!alive) return;
      rows.value = mergeMessages(rows.value, [result]);
      haptics.play("success");
      await refresh();
    } catch (e) {
      if (alive && version === accessVersion && errorInfo(e).name !== "AbortError") {
        retrySend.value = true;
        error.value = errorInfo(e).message;
        haptics.play("error");
      }
    } finally {
      if (alive) sending.value = false;
    }
  }
  onMounted(() => {
    refresh();
    document.addEventListener("visibilitychange", visibilityChanged);
  });
  onScopeDispose(() => {
    alive = false;
    controller.abort();
    observer?.disconnect();
    document.removeEventListener("visibilitychange", visibilityChanged);
  });

  return {
    rows,
    text,
    hasMore,
    refreshing,
    error,
    readError,
    loading,
    sending,
    retrySend,
    canSend,
    unread,
    feed,
    refresh,
    submit,
    markRead,
  };
}
