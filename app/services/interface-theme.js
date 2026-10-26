// Visual ownership only: this does not change routing, access or API behavior.
export function interfaceTheme(path) {
  path = path.replace(/\/+$/, "") || "/";
  return path === "/" ||
    path === "/profile" ||
    path === "/chats" ||
    /^\/orders\/[^/]+\/?$/.test(path) ||
    /^\/result(?:\/|$)/.test(path)
    ? "client"
    : "legacy";
}
