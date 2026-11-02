import type {
  GeneralChatMessage,
  GeneralChatPage,
} from "../types/general-chat";
import { isRecord } from "../utils/errors";

export function assertGeneralMessage(
  value: unknown,
): asserts value is GeneralChatMessage {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !value.id.trim() ||
    typeof value.text !== "string" ||
    typeof value.createdAt !== "string" ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    (value.authorRole !== "client" && value.authorRole !== "manager") ||
    typeof value.authorName !== "string" ||
    (value.status != null && typeof value.status !== "string") ||
    (value.readLabel != null && typeof value.readLabel !== "string") ||
    (value.isRead != null && typeof value.isRead !== "boolean")
  ) {
    throw new Error("Не удалось подтвердить сообщение. Попробуйте ещё раз.");
  }
}
export function assertGeneralPage(
  value: unknown,
): asserts value is GeneralChatPage {
  if (
    !isRecord(value) ||
    !Array.isArray(value.messages) ||
    typeof value.hasMore !== "boolean" ||
    typeof value.canSend !== "boolean" ||
    (value.nextCursor !== null && typeof value.nextCursor !== "string")
  ) {
    throw new Error("Не удалось загрузить переписку. Попробуйте ещё раз.");
  }
  value.messages.forEach(assertGeneralMessage);
  if (value.presentation != null) {
    const p = value.presentation;
    if (
      !isRecord(p) ||
      ["managerName", "managerNote", "replyNote"].some(
        (key) => p[key] != null && typeof p[key] !== "string",
      ) ||
      (p.attachments != null && typeof p.attachments !== "boolean")
    )
      throw new Error("Не удалось загрузить данные менеджера.");
  }
}
export function mergeGeneralMessages(
  previous: GeneralChatMessage[],
  incoming: GeneralChatMessage[],
): GeneralChatMessage[] {
  const byId = new Map(previous.map((message) => [message.id, message]));
  for (const message of incoming) {
    const old = byId.get(message.id);
    const keys = Object.keys(message) as (keyof GeneralChatMessage)[];
    if (
      !old ||
      Object.keys(old).length !== keys.length ||
      keys.some((key) => old[key] !== message[key])
    )
      byId.set(message.id, message);
  }
  return [...byId.values()].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
  );
}
