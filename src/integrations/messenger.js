// Provider selects an SDK, never establishes trusted identity. The server validates initData.
export function readInitData(provider, scope = window) {
  if (!["telegram", "max"].includes(provider))
    throw new Error("Неизвестный мессенджер.");
  const sdk = provider === "max" ? scope.WebApp : scope.Telegram?.WebApp;
  const raw = sdk?.initData;
  if (typeof raw !== "string" || !raw.trim())
    throw new Error(
      `Откройте приложение через ${provider === "max" ? "MAX" : "Telegram"}-бота.`,
    );
  return raw;
}
export const provider = import.meta.env?.VITE_MESSENGER || "telegram";
