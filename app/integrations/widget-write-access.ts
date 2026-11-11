import type { MiniAppSdk } from "../types/host";

// Called only after the server accepts initData and returns the bound order.
// This guard only controls the native prompt; it grants no server permissions.
let promptedUser: string | undefined;
export function requestOrderChatAccess(raw: string, userId: string, sdk?: MiniAppSdk) {
  const params = new URLSearchParams(raw);
  const invite = params.get("start_param") || "";
  if (!invite.startsWith("order_") || invite.length <= 6 || !userId || promptedUser === userId) return;
  try {
    if (!sdk?.isVersionAtLeast?.("6.9") || !sdk.requestWriteAccess) return;
    if (JSON.parse(params.get("user") || "{}")?.allows_write_to_pm === true) return;
    promptedUser = userId;
    sdk.requestWriteAccess(() => {});
  } catch {
    // Older or interrupted hosts must still open the order.
  }
}
