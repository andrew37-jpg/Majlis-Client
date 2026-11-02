import { profileNativeTop } from "./safe-area.ts";
import { provider } from "../messenger.ts";
// Compatibility name for existing UI callers; SDK is selected explicitly.
export const telegram = () =>
  provider === "max" ? window.WebApp : window.Telegram?.WebApp;
export const initData = () => telegram()?.initData || "";
export function safeUrl(value: string) {
  try {
    const u = new URL(value);
    return ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password
      ? u
      : null;
  } catch {
    return null;
  }
}
export function openExternal(value: string) {
  const u = safeUrl(value);
  if (!u) throw new Error("Ссылка недоступна.");
  const tg = telegram();
  if (u.hostname === "t.me" && tg?.openTelegramLink)
    tg.openTelegramLink(u.href);
  else if (tg?.openLink) tg.openLink(u.href);
  else window.open(u.href, "_blank", "noopener,noreferrer");
}
export async function copyText(value: unknown) {
  if (!value) throw new Error("Нет данных для копирования.");
  if (!navigator.clipboard)
    throw new Error("Копирование недоступно. Выделите номер вручную.");
  await navigator.clipboard.writeText(String(value));
}
export function setupTelegram(back: () => void) {
  const tg = telegram();
  let unfocusedHeight = 0;
  const update = () => {
    const viewport = window.visualViewport;
    const h = viewport?.height || window.innerHeight;
    const height = Math.min(tg?.viewportHeight || h, h);
    const composing = document.activeElement?.matches(".reader-compose textarea") ?? false;
    if (!composing) unfocusedHeight = height;
    // A focused field alone is not proof of a soft keyboard (e.g. a hardware keyboard).
    // Ignore small browser-toolbar changes and pinch zoom when removing the bottom inset.
    const keyboard = composing && (viewport?.scale || 1) === 1 &&
      Math.max(unfocusedHeight, window.innerHeight) - height > 80;
    document.documentElement.dataset.chatKeyboard = String(keyboard);
    document.documentElement.style.setProperty(
      "--viewport-offset-top", `${Math.max(0, viewport?.offsetTop || 0)}px`,
    );
    document.documentElement.style.setProperty("--profile-native-top", `${profileNativeTop(tg)}px`);
    document.documentElement.style.setProperty(
      "--viewport-height",
      `${height}px`,
    );
    document.documentElement.style.setProperty(
      "--safe-bottom",
      `${tg?.contentSafeAreaInset?.bottom || tg?.safeAreaInset?.bottom || 0}px`,
    );
    document.documentElement.style.setProperty(
      "--safe-top",
      `${tg?.contentSafeAreaInset?.top || 0}px`,
    );
  };
  tg?.ready?.();
  tg?.expand?.();
  tg?.isVersionAtLeast?.("6.1") && tg?.BackButton?.onClick(back);
  const events = [
    "viewportChanged",
    ...(tg?.isVersionAtLeast?.("8.0")
      ? ["safeAreaChanged", "contentSafeAreaChanged"]
      : []),
  ];
  events.forEach((e) => tg?.onEvent?.(e, update));
  window.visualViewport?.addEventListener("resize", update);
  window.visualViewport?.addEventListener("scroll", update);
  window.addEventListener("resize", update);
  document.addEventListener("focusin", update);
  document.addEventListener("focusout", update);
  update();
  return () => {
    events.forEach((e) => tg?.offEvent?.(e, update));
    if (tg?.isVersionAtLeast?.("6.1")) {
      tg?.BackButton?.offClick(back);
      tg?.BackButton?.hide();
    }
    window.visualViewport?.removeEventListener("resize", update);
    window.visualViewport?.removeEventListener("scroll", update);
    window.removeEventListener("resize", update);
    document.removeEventListener("focusin", update);
    document.removeEventListener("focusout", update);
    delete document.documentElement.dataset.chatKeyboard;
    document.documentElement.style.removeProperty("--viewport-offset-top");
  };
}
