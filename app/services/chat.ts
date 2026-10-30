import type { ChatSend, ChatSendState } from "../types/domain";
import type { OrderMessage } from "../types/api";
export function createChatSender(
  send: ChatSend,
  makeId: () => string = () => crypto.randomUUID(),
  state: ChatSendState = {},
) {
  return async (id: string, text: string, signal?: AbortSignal) => {
    if (state.busy) throw new Error("Сообщение уже отправляется.");
    text = text.trim();
    if (!text) throw new Error("Введите сообщение.");
    if (
      !state.pending ||
      state.pending.id !== id ||
      state.pending.text !== text
    )
      state.pending = { id, text, key: makeId() };
    state.busy = true;
    try {
      const result = await send(id, text, state.pending.key, signal);
      state.pending = null;
      return result;
    } finally {
      state.busy = false;
    }
  };
}
export function mergeMessages(previous: OrderMessage[], incoming: OrderMessage[]) {
  const byId = new Map(previous.map((m) => [m.id, m]));
  for (const m of incoming) {
    const existing = byId.get(m.id);
    // A refresh often returns the same records as new JSON objects. Keep their
    // identities so Vue only updates bubbles whose server fields changed.
    const keys = Object.keys(m) as (keyof OrderMessage)[];
    if (!existing || Object.keys(existing).length !== keys.length ||
        keys.some(key => existing[key] !== m[key])) byId.set(m.id, m);
  }
  return [...byId.values()].sort((a, b) =>
    BigInt(a.sequence) < BigInt(b.sequence)
      ? -1
      : BigInt(a.sequence) > BigInt(b.sequence)
        ? 1
        : 0,
  );
}
