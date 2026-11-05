import { isRecord } from "../utils/errors.ts";

// Only this route is public; never exempt a prefix such as /open-order/anything.
export function isPublicOrderRoute(path: string): boolean {
  return path === "/open-order" || path === "/open-order/";
}

export type OrderLink =
  | { kind: "ready"; href: string }
  | { kind: "invalid" }
  | { kind: "unavailable" };

export function telegramOrderLink(
  startapp: unknown,
  username: unknown,
): OrderLink {
  // The saved API contract documents order_…, but no token alphabet or length.
  // Keep the opaque suffix intact. Only the backend validates ownership/expiry.
  if (
    typeof startapp !== "string" ||
    !startapp.startsWith("order_") ||
    startapp.length === 6
  )
    return { kind: "invalid" };
  // Telegram bot username syntax; no @, URL, whitespace or path is accepted.
  if (
    typeof username !== "string" ||
    !/^[a-z0-9_]{5,32}$/i.test(username) ||
    !/bot$/i.test(username)
  )
    return { kind: "unavailable" };
  const url = new URL(`https://t.me/${username}`);
  url.searchParams.set("startapp", startapp);
  return { kind: "ready", href: url.href };
}

export function redirectToTelegramOnce(
  href: string,
  history: {
    readonly state: unknown;
    replaceState(data: unknown, unused: string): void;
  },
  location: Pick<Location, "assign">,
): void {
  const state = isRecord(history.state) ? history.state : {};
  if (state.majlisOrderRedirectAttempted === true) return;
  try {
    // A boolean on this history entry survives Back/reload without storing the token.
    // Preserve Vue Router's state. If history/navigation is blocked, the link still works.
    history.replaceState({ ...state, majlisOrderRedirectAttempted: true }, "");
    location.assign(href);
  } catch {
    // Embedded browsers may block automatic navigation; keep the manual action available.
  }
}
