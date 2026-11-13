import type { MiniAppSdk } from "~/types/host";

// The native prompt controls consent. Only the API session determines the destination.
export function requestOrderChatAccess(
  raw: string,
  sdk?: MiniAppSdk,
): Promise<boolean> {
  try {
    const user = JSON.parse(new URLSearchParams(raw).get("user") || "{}");
    if (user?.allows_write_to_pm === true) return Promise.resolve(true);
    if (!sdk?.isVersionAtLeast?.("6.9") || !sdk.requestWriteAccess)
      return Promise.resolve(false);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 30000);
      try {
        sdk.requestWriteAccess!((allowed) => {
          clearTimeout(timer);
          resolve(allowed === true);
        });
      } catch {
        clearTimeout(timer);
        resolve(false);
      }
    });
  } catch {
    return Promise.resolve(false);
  }
}
