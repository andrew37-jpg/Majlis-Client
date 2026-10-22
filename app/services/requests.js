export function createRequestSender(send, makeId = () => crypto.randomUUID()) {
  let previous = null,
    busy = false;
  return async (id, type, message = "") => {
    if (busy) throw new Error("Отправка уже выполняется");
    const body = { type, message: message.trim() };
    if (
      !["contact_manager", "data_correction"].includes(type) ||
      body.message.length > 2000 ||
      (type === "data_correction" && !body.message)
    )
      throw new Error("Укажите сообщение до 2000 символов.");
    const signature = JSON.stringify({ id, body });
    if (previous?.signature !== signature)
      previous = { signature, key: makeId(), body };
    busy = true;
    try {
      const result = await send(id, previous.body, previous.key);
      previous = null;
      return result;
    } finally {
      busy = false;
    }
  };
}
