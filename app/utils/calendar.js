import { calendarDate } from "../services/adapters/order.js";
const escape = (s) =>
  String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
export function calendarOrders(orders) {
  return [
    ...new Map(
      (Array.isArray(orders) ? orders : [])
        .filter(
          (o) =>
            o &&
            !o.isCompleted &&
            calendarDate(o.expectedFrom) &&
            (!o.expectedTo ||
              (calendarDate(o.expectedTo) && o.expectedTo >= o.expectedFrom)),
        )
        .map((o) => [o.id, o]),
    ).values(),
  ];
}
function fold(line) {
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
export function makeCalendar(orders) {
  const events = calendarOrders(orders).map((o) => {
    const end = calendarDate(o.expectedTo || o.expectedFrom);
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
export function downloadCalendar(orders) {
  const valid = calendarOrders(orders);
  if (!valid.length)
    throw new Error("Выберите заказ с корректной ожидаемой датой.");
  const url = URL.createObjectURL(
    new Blob([makeCalendar(valid)], { type: "text/calendar;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "majlis-deliveries.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
