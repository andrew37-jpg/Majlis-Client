import { hasSupplyDate } from "../services/order-dates.ts";
import type { Order } from "../types/domain";
import { errorInfo } from "./errors";
import { calendarDate } from "../services/adapters/order.ts";
const escape = (s: unknown) =>
  String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
export function calendarOrders(orders: Order[]) {
  return [
    ...new Map(
      (Array.isArray(orders) ? orders : [])
        .filter(
          (o) =>
            o &&
            !o.isCompleted &&
            hasSupplyDate(o),
        )
        .map((o) => [o.id, o]),
    ).values(),
  ];
}
function fold(line: string) {
  let result = "",
    current = "",
    size = 0;
  const encoder = new TextEncoder();
  for (const char of line) {
    const n = encoder.encode(char).length;
    if (size + n > 75) {
      result += current + "\r\n";
      current = " ";
      size = 1;
    }
    current += char;
    size += n;
  }
  return result + current;
}
export function makeCalendar(orders: Order[]) {
  const events = calendarOrders(orders).map((o) => {
    const end = calendarDate(o.expectedTo || o.expectedFrom)!;
    end.setUTCDate(end.getUTCDate() + 1);
    return [
      "BEGIN:VEVENT",
      `UID:${escape(o.id)}@majlis`,
      `DTSTAMP:${new Date()
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}/, "")}`,
      `DTSTART;VALUE=DATE:${o.expectedFrom!.replaceAll("-", "")}`,
      `DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replaceAll("-", "")}`,
      `SUMMARY:${escape(o.previewName || o.number)}`,
      "DESCRIPTION:Плановое поступление на склад в Москве. Даты могут измениться.",
      "END:VEVENT",
    ];
  });
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MAJLIS//Delivery//RU",
    ...events.flat(),
    "END:VCALENDAR",
  ]
    .map(fold)
    .join("\r\n");
}
export async function downloadCalendar(orders: Order[]) {
  const valid = calendarOrders(orders);
  if (!valid.length)
    throw new Error("Выберите заказ с корректной ожидаемой датой.");
  const file = new File([makeCalendar(valid)], "majlis-deliveries.ics", {
    type: "text/calendar;charset=utf-8",
  });
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (error) {
      if (errorInfo(error).name === "AbortError") return "cancelled";
      throw new Error("Не удалось передать файл календаря. Повторите попытку.");
    }
  }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) {
    throw new Error("В этом окне недоступна передача файла календаря. Откройте приложение в Safari и повторите экспорт. События пока не добавлены.");
  }
  const url = URL.createObjectURL(
    file,
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "majlis-deliveries.ics";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
