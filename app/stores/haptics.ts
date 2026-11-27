import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

export const useHaptics = defineStore('haptics', () => {
  const enabled = ref(false), supported = ref(false);
  let key: string | null = null, last = { tap: -Infinity, result: -Infinity };
  const sdk = () => typeof window !== 'undefined' ? window.Telegram?.WebApp : null;
  function reset() { key = null; enabled.value = false; supported.value = false; last = { tap: -Infinity, result: -Infinity }; }
  function bind(userId: string | number | undefined, provider: string) {
    reset();
    if (!userId || provider !== 'telegram') return;
    const api = sdk();
    supported.value = !!api?.initData && typeof api?.HapticFeedback?.impactOccurred === 'function';
    key = `majlis:haptics:v1:${provider}:${encodeURIComponent(String(userId))}`;
    try { enabled.value = localStorage.getItem(key) === '1'; } catch { enabled.value = false; }
  }
  function play(kind = 'tap') {
    if (!enabled.value || !supported.value) return;
    const now = performance.now();
    const channel = kind === "success" || kind === "error" ? "result" : "tap";
    if (now - last[channel] < 70) return;
    try {
      const feedback = sdk()?.HapticFeedback;
      if (kind === 'success' || kind === 'error') feedback?.notificationOccurred?.(kind);
      else feedback?.impactOccurred?.('light');
      last[channel] = now;
    } catch { /* A host without working haptics must not interrupt the action. */ }
  }
  function toggle() {
    if (!supported.value || !key) throw new Error('Тактильный отклик доступен в поддерживаемом Telegram Mini App.');
    const next = !enabled.value;
    try { localStorage.setItem(key, next ? '1' : '0'); }
    catch { throw new Error('Не удалось сохранить настройку на этом устройстве.'); }
    enabled.value = next;
    if (next) play();
  }
  const description = computed(() => supported.value ? 'Отклик на нажатия · на этом устройстве' : 'Доступно в Telegram Mini App');
  return { enabled, supported, description, bind, reset, play, toggle };
});
