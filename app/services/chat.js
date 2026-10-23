export function createChatSender(
  send,
  makeId = () => crypto.randomUUID(),
  state = {},
) {
  return async (id, text, signal) => {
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
export function mergeMessages(previous, incoming) {
  const byId = new Map(previous.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) =>
    BigInt(a.sequence) < BigInt(b.sequence)
      ? -1
      : BigInt(a.sequence) > BigInt(b.sequence)
        ? 1
        : 0,
  );
}
