import type { OrderStatusEvent } from "../types/order-contract";
import { orderStatus } from "./order-status.ts";
import type { ChatMessage } from "../types/chat";

export function createChatTimeline() {
  const day = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
  });
  const time = new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
  type Labels = {
    source: string;
    dayOverride?: string;
    timeOverride?: string;
    timestamp: number;
    dayLabel: string;
    timeLabel: string;
  };
  const labels = new WeakMap<ChatMessage, Labels>();
  const events = new WeakMap<OrderStatusEvent, ChatMessage>();
  function prepare(message: ChatMessage, key: string) {
    const source = message.createdAt || "",
      dayOverride = message.dayLabel,
      timeOverride = message.timeLabel;
    let cached = labels.get(message);
    if (
      !cached ||
      cached.source !== source ||
      cached.dayOverride !== dayOverride ||
      cached.timeOverride !== timeOverride
    ) {
      const timestamp = Date.parse(source),
        valid = Number.isFinite(timestamp);
      cached = {
        source,
        dayOverride,
        timeOverride,
        timestamp: valid ? timestamp : 0,
        dayLabel:
          dayOverride || (valid ? day.format(timestamp) : "Дата не указана"),
        timeLabel:
          timeOverride || (valid ? time.format(timestamp) : "Время не указано"),
      };
      labels.set(message, cached);
    }
    return {
      key,
      message,
      timestamp: cached.timestamp,
      dayLabel: cached.dayLabel,
      timeLabel: cached.timeLabel,
    };
  }
  return (messages: ChatMessage[], history: OrderStatusEvent[]) => {
    const rows = messages.map((message) =>
      prepare(message, `message:${message.id}`),
    );
    const occurrences = new Map<string, number>();
    for (const event of history) {
      const identity = `${event.statusCode}:${event.changedAt}`;
      const occurrence = occurrences.get(identity) || 0;
      occurrences.set(identity, occurrence + 1);
      const id = `${identity}:${occurrence}`;
      const text = orderStatus(event.statusCode).name;
      let message = events.get(event);
      if (
        !message ||
        message.id !== id ||
        message.text !== text ||
        message.createdAt !== event.changedAt
      ) {
        message = {
          id: id,
          kind: "system",
          text,
          createdAt: event.changedAt,
        };
        events.set(event, message);
      }
      rows.push(prepare(message, `event:${id}`));
    }
    rows.sort((a, b) => a.timestamp - b.timestamp);
    return rows.map((row, index) => ({
      ...row,
      showDay: !index || row.dayLabel !== rows[index - 1]?.dayLabel,
    }));
  };
}
