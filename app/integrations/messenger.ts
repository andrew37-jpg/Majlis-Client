// Provider selects an SDK, never establishes trusted identity. The server validates initData.
export function readInitData(provider: string, scope: Pick<Window, "WebApp" | "Telegram"> = window) {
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
export let provider = "telegram";
export function setMessengerProvider(value: string) {
  if (!["telegram", "max"].includes(value))
    throw new Error("Unsupported messenger");
  provider = value;
}
