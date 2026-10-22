import { ref, onScopeDispose } from "vue";
export function useResource(loader) {
  const data = ref(null),
    error = ref(""),
    loading = ref(false),
    status = ref("idle");
  let controller,
    seq = 0;
  async function load(...args) {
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
      if (current === seq && e.name !== "AbortError") {
        error.value = e.message;
        status.value = e.status ?? "error";
        data.value = null;
      }
    } finally {
      if (current === seq) loading.value = false;
    }
  }
  onScopeDispose(() => {
    ++seq;
    controller?.abort();
  });
  return { data, error, loading, status, load };
}
