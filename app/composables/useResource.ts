import { errorInfo } from "../utils/errors";
import { type Ref, ref, onScopeDispose } from "vue";
import type { Snapshot } from "../services/tab-views";
export function useResource<T, Args extends unknown[]>(loader: (signal: AbortSignal, ...args: Args) => Promise<T>, snapshot?: Snapshot<T>) {
  const data = ref<T | null>(snapshot?.value ?? null) as Ref<T | null>,
    error = ref(""),
    refreshError = ref(""),
    refreshing = ref(false),
    loading = ref(false),
    status = ref<string | number>("idle");
  let controller: AbortController | undefined,
    seq = 0,
    disposed = false;
  function cancel() {
    ++seq;
    controller?.abort();
    controller = undefined;
    data.value = null;
    error.value = "";
    refreshError.value = "";
    loading.value = false;
    refreshing.value = false;
    status.value = "idle";
  }
  function accept(value: T) {
    if (disposed) return;
    ++seq;
    controller?.abort();
    controller = undefined;
    if (snapshot) snapshot.value = value;
    data.value = value;
    error.value = refreshError.value = "";
    loading.value = refreshing.value = false;
    status.value = "success";
  }
  async function request(background: boolean, ...args: Args) {
    if (disposed || (background && (loading.value || refreshing.value))) return;
    controller?.abort();
    controller = new AbortController();
    const current = ++seq;
    refreshing.value = background;
    loading.value = !background;
    refreshError.value = "";
    if (!background) {
      error.value = "";
      data.value = null;
      status.value = "loading";
    }
    try {
      const value = await loader(controller.signal, ...args);
      if (current === seq) {
        if (snapshot) snapshot.value = value;
        data.value = value;
        error.value = "";
        status.value = "success";
      }
    } catch (e) {
      if (current === seq) {
        const info = errorInfo(e);
        if (info.name === "AbortError") {
          if (!background) status.value = "idle";
        } else if (background && data.value !== null && info.status !== 401 && info.status !== 403 && info.status !== 404) {
          // A transient read failure must not unmount the UI or erase drafts/scroll.
          refreshError.value = info.message;
        } else {
          error.value = info.message;
          status.value = info.status ?? "error";
          if (snapshot) snapshot.value = null;
          data.value = null;
        }
      }
    } finally {
      if (current === seq) {
        loading.value = false;
        refreshing.value = false;
      }
    }
  }
  const load = (...args: Args) => request(false, ...args);
  const refresh = (...args: Args) => request(true, ...args);
  const revalidate = (...args: Args) => request(data.value !== null, ...args);
  onScopeDispose(() => {
    disposed = true;
    ++seq;
    controller?.abort();
  });
  return { data, error, loading, status, load, accept, cancel, refresh, revalidate, refreshError, refreshing };
}
