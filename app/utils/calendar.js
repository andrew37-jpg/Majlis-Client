import { calendarDate } from "../services/adapters/order.js";
const escape = (s) =>
  String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
export function makeCalendar(orders) {
  const events = orders
    .filter((o) => calendarDate(o.expectedFrom))
    .map((o) => {
      const end = calendarDate(o.expectedTo) || calendarDate(o.expectedFrom);
      end.setUTCDate(end.getUTCDate() + 1);
      return [
        "BEGIN:VEVENT",
        `UID:${escape(o.id)}@majlis`,
        `DTSTAMP:${new Date()
          .toISOString()
          .replace(/[-:]/g, "")
          .replace(/\.\d{3}/, "")}`,
        `DTSTART;VALUE=DATE:${o.expectedFrom.replaceAll("-", "")}`,
        `DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replaceAll("-", "")}`,
        `SUMMARY:${escape(o.previewName || o.number)}`,
        "DESCRIPTION:Ожидаемый срок доставки. Даты могут измениться.",
        "END:VEVENT",
      ].join("\r\n");
    });
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MAJLIS//Delivery//RU",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}
export function downloadCalendar(orders) {
  if (!orders.length) throw new Error("Выберите заказ с ожидаемой датой.");
  const url = URL.createObjectURL(
    new Blob([makeCalendar(orders)], { type: "text/calendar;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "majlis-deliveries.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
