import { errorInfo } from "../utils/errors";
import { type Ref, ref, onScopeDispose } from "vue";
export function useResource<T, Args extends unknown[]>(loader: (signal: AbortSignal, ...args: Args) => Promise<T>) {
  const data = ref<T | null>(null) as Ref<T | null>,
    error = ref(""),
    loading = ref(false),
    status = ref<string | number>("idle");
  let controller: AbortController | undefined,
    seq = 0;
  function cancel() {
    ++seq;
    controller?.abort();
    controller = undefined;
    data.value = null;
    error.value = "";
    loading.value = false;
    status.value = "idle";
  }
  async function load(...args: Args) {
    controller?.abort();
    controller = new AbortController();
    const current = ++seq;
    loading.value = true;
    error.value = "";
    data.value = null;
    status.value = "loading";
    try {
      const value = await loader(controller.signal, ...args);
      if (current === seq) {
        data.value = value;
        status.value = "success";
      }
    } catch (e) {
      if (current === seq) {
        if (errorInfo(e).name === "AbortError") status.value = "idle";
        else {
          error.value = errorInfo(e).message;
          status.value = errorInfo(e).status ?? "error";
          data.value = null;
        }
      }
    } finally {
      if (current === seq) loading.value = false;
    }
  }
  onScopeDispose(() => {
    ++seq;
    controller?.abort();
  });
  return { data, error, loading, status, load, cancel };
}
