import type { ClientRequestDetails } from "../types/api";
export interface RequestSendState {busy?: boolean; previous?: {signature:string;key:string;body:{type:string;message:string}} | null}
export function createRequestSender(
  send: (id: string, body: {type: string; message: string}, key: string) => Promise<ClientRequestDetails>,
  makeId: () => string = () => crypto.randomUUID(),
  state: RequestSendState = {},
) {
  return async (id: string, type: string, message = "") => {
    if (state.busy) throw new Error("Отправка уже выполняется");
    const body = { type, message: message.trim() };
    if (
      !["contact_manager", "data_correction"].includes(type) ||
      body.message.length > 2000 ||
      (type === "data_correction" && !body.message)
    )
      throw new Error("Укажите сообщение до 2000 символов.");
    const signature = JSON.stringify({ id, body });
    if (state.previous?.signature !== signature)
      state.previous = { signature, key: makeId(), body };
    state.busy = true;
    try {
      const result = await send(id, state.previous.body, state.previous.key);
      if (
        !result ||
        typeof result.id !== "string" ||
        !result.id ||
        (result.orderId && result.orderId !== id)
      )
        throw new Error(
          "Сервер не подтвердил сохранение обращения. Повторите проверку.",
        );
      state.previous = null;
      return result;
    } finally {
      state.busy = false;
    }
  };
}
