// Only this route is public; never exempt a prefix such as /open-order/anything.
export function isPublicOrderRoute(path: string): boolean {
  return path === "/open-order" || path === "/open-order/";
}

export type OrderLink =
  | { kind: "ready"; startapp: string; href: string }
  | { kind: "invalid" }
  | { kind: "unavailable" };

export function isOrderInvitation(value: unknown): value is string {
  return (
    typeof value === "string" && value.startsWith("order_") && value.length > 6
  );
}

export function telegramOrderLink(
  startapp: unknown,
  username: unknown,
): OrderLink {
  // The saved API contract documents order_…, but no token alphabet or length.
  // Keep the opaque suffix intact. Only the backend validates ownership/expiry.
  if (!isOrderInvitation(startapp)) return { kind: "invalid" };
  // Telegram bot username syntax; no @, URL, whitespace or path is accepted.
  if (
    typeof username !== "string" ||
    !/^[a-z0-9_]{5,32}$/i.test(username) ||
    !/bot$/i.test(username)
  )
    return { kind: "unavailable" };
  const url = new URL(`https://t.me/${username}`);
  url.searchParams.set("startapp", startapp);
  url.searchParams.set("mode", "fullscreen");
  return { kind: "ready", startapp, href: url.href };
}

// Accept invitations copied from the manager. Only the token is forwarded.
export function copiedOrderInvitation(
  value: string,
  origin: string,
  username: string,
) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  const tokens = url.searchParams.getAll("startapp");
  if (
    tokens.length !== 1 ||
    !isOrderInvitation(tokens[0]) ||
    url.username ||
    url.password
  )
    return null;
  const ownForm = url.origin === origin && isPublicOrderRoute(url.pathname);
  const bot =
    url.origin === "https://t.me" &&
    url.pathname.replace(/\/$/, "").toLowerCase() ===
      "/" + username.toLowerCase();
  return ownForm || bot ? tokens[0] : null;
}
