// Decimal strings stay exact. Currency scale is never assumed to be 2.
export function decimal(input: unknown) {
  let value = typeof input === "string" || typeof input === "number" ? input : null;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
      return null;
    value = String(value);
    if (/e/i.test(value)) {
      const [mantissa = "", exponent] = value.toLowerCase().split("e");
      const sign = mantissa.startsWith("-") ? "-" : "";
      const parts = mantissa.replace("-", "").split(".");
      const digits = parts.join(""),
        point = parts[0]!.length + Number(exponent);
      value =
        sign +
        (point <= 0
          ? "0." + "0".repeat(-point) + digits
          : point >= digits.length
            ? digits + "0".repeat(point - digits.length)
            : digits.slice(0, point) + "." + digits.slice(point));
    }
  }
  if (
    typeof value !== "string" ||
    value.length > 1000 ||
    !/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)
  )
    return null;
  let [whole = "", fraction = ""] = value.split(".");
  fraction = fraction.replace(/0+$/, "");
  if (whole === "-0" && !fraction) whole = "0";
  return whole + (fraction ? "." + fraction : "");
}
export function compareDecimal(a: string | number | null | undefined, b: string | number | null | undefined) {
  a = decimal(a);
  b = decimal(b);
  if (a === null || b === null) return null;
  const [aw = "", af = ""] = a.split("."),
    [bw = "", bf = ""] = b.split("."),
    scale = Math.max(af.length, bf.length);
  const ai =
    BigInt(aw.replace("-", "") + af.padEnd(scale, "0")) *
    (a[0] === "-" ? -1n : 1n);
  const bi =
    BigInt(bw.replace("-", "") + bf.padEnd(scale, "0")) *
    (b[0] === "-" ? -1n : 1n);
  return ai < bi ? -1 : ai > bi ? 1 : 0;
}
export function decimalMoney(value: string | number | null | undefined, currency?: string | null) {
  value = decimal(value);
  if (value === null) return "—";
  const [whole = "", fraction = ""] = value.split(".");
  const amount =
    (whole[0] === "-" ? "−" : "") +
    new Intl.NumberFormat("ru-RU").format(BigInt(whole.replace("-", ""))) +
    (fraction ? "," + fraction : "");
  if (!currency) return amount + " (валюта не указана)";
  try {
    const symbol = new Intl.NumberFormat("ru-RU", {
      style: "currency",
      currency,
    })
      .formatToParts(1)
      .find((p) => p.type === "currency")?.value;
    return amount + "\u00a0" + symbol;
  } catch {
    return amount + " " + currency;
  }
}
