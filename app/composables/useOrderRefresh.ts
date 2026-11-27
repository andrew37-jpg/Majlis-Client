import { onMounted, onScopeDispose } from "vue";

// Read-only synchronization while a screen is visible; never reload the document.
export function useOrderRefresh(refresh: () => Promise<unknown>, enabled: () => boolean) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = false;
  let busy = false;
  let lastAttempt = 0;
  const visible = () => document.visibilityState === "visible";
  function schedule() {
    clearTimeout(timer);
    if (active && visible()) timer = setTimeout(run, 30_000);
  }
  async function run() {
    if (!active || busy || !visible()) return;
    if (!enabled() || Date.now() - lastAttempt < 2_000) {
      schedule();
      return;
    }
    busy = true;
    lastAttempt = Date.now();
    try { await refresh(); }
    finally { busy = false; schedule(); }
  }
  function visibilityChanged() {
    clearTimeout(timer);
    if (visible()) void run();
  }
  onMounted(() => {
    active = true;
    lastAttempt = Date.now();
    schedule();
    window.addEventListener("focus", run);
    window.addEventListener("pageshow", run);
    document.addEventListener("visibilitychange", visibilityChanged);
  });
  onScopeDispose(() => {
    active = false;
    clearTimeout(timer);
    if (typeof window === "undefined") return;
    window.removeEventListener("focus", run);
    window.removeEventListener("pageshow", run);
    document.removeEventListener("visibilitychange", visibilityChanged);
  });
}
