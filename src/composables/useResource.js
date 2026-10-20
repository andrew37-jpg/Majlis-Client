import { ref, onScopeDispose } from "vue";
export function useResource(loader) {
  const data = ref(null),
    error = ref(""),
    loading = ref(false);
  let controller,
    seq = 0;
  async function load(...args) {
    controller?.abort();
    controller = new AbortController();
    const current = ++seq;
    loading.value = true;
    error.value = "";
    try {
      const value = await loader(controller.signal, ...args);
      if (current === seq) data.value = value;
    } catch (e) {
      if (current === seq && e.name !== "AbortError") {
        error.value = e.message;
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
  return { data, error, loading, load };
}
