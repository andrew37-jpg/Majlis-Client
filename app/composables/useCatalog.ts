import { createCatalogReferenceData } from "../services/catalog-reference-data";
import type { Ref } from 'vue';
import type { CatalogProps, CatalogProduct } from '../types/catalog';
import type { ClientCategory } from '../types/api';
import type { RouteLocationNormalizedLoaded } from 'vue-router';
import { errorInfo } from '../utils/errors';
import { ref, computed, watch, onScopeDispose } from "vue";
import {
  catalogProduct,
  catalogNewProducts,
} from "../services/adapters/catalog.ts";

// Data lifecycle for one catalog instance; presentation and navigation stay in the view.
export function useCatalog(props: Pick<CatalogProps,"remoteSource"|"items"|"accessories">, route: Pick<RouteLocationNormalizedLoaded,"query">, { query, filter, sort, mode }: {query: Ref<string>;filter:Ref<string>;sort:Ref<string>;mode:Ref<string>}) {
  const accessoryRows = ref<CatalogProduct[]>([]),
    accessoryError = ref(""),
    accessoriesBusy = ref(false);
  const visibleAccessories = computed(() =>
    props.remoteSource
      ? accessoryRows.value.filter((a) => a.id !== product.value?.id)
      : props.accessories,
  );
  const modelRows = ref<CatalogProduct[]>([]),
    modelError = ref(""),
    modelsBusy = ref(false);
  const remoteRows = ref<CatalogProduct[]>([]),
    remoteProduct = ref<CatalogProduct | null>(null),
    categories = ref<ClientCategory[]>([]),
    remoteTotal = ref<number | string | null>(null),
    remoteMore = ref(false),
    listBusy = ref(false),
    detailBusy = ref(false),
    listError = ref(""),
    detailError = ref(""),
    categoryError = ref("");
  // List completion must not change the visible product request state.
  const remoteBusy = computed(() => mode.value === "product" ? detailBusy.value : listBusy.value);
  const remoteError = computed(() => mode.value === "product" ? detailError.value : listError.value);
  // Empty results and failed requests are distinct from a list never requested.
  let listRequested = false;
  let detailGeneration = 0;
  let generation = 0,
    listController: AbortController | undefined,
    detailController: AbortController | undefined,
    categoryController: AbortController | undefined;
  let referenceSource = props.remoteSource;
  let references = referenceSource && createCatalogReferenceData(referenceSource);
  function referenceData() {
    if (referenceSource !== props.remoteSource) {
      references?.dispose();
      referenceSource = props.remoteSource;
      references = referenceSource && createCatalogReferenceData(referenceSource);
    }
    if (!references) throw new Error("Каталог недоступен");
    return references;
  }
  const allItems = computed(() =>
    props.remoteSource ? remoteRows.value : props.items,
  );
  const product = computed(() =>
    props.remoteSource
      ? remoteProduct.value
      : props.items.find((p) => p.id === route.query.product),
  );
  const filters = computed(() =>
    props.remoteSource
      ? ["Все", ...categories.value.map((c) => c.id)]
      : ["Все", ...new Set(props.items.map((p) => p.family || ""))],
  );
  function filterLabel(key: string) {
    return categories.value.find((c) => c.id === key)?.name || key;
  }
  const rows = computed(() => {
    if (props.remoteSource) return remoteRows.value;
    const result = props.items.filter(
      (p) =>
        (filter.value === "Все" || p.family === filter.value) &&
        p.name.toLowerCase().includes(query.value.trim().toLowerCase()),
    );
    return sort.value === "new"
      ? result
      : result.sort((a, b) =>
          sort.value === "low" ? Number(a.price) - Number(b.price) : Number(b.price) - Number(a.price),
        );
  });
  async function loadRemote(append = false) {
    if (!props.remoteSource) return;
    listRequested = true;
    const current = ++generation;
    listController?.abort();
    listController = new AbortController();
    listBusy.value = true;
    listError.value = "";
    if (!append) {
      remoteRows.value = [];
      remoteTotal.value = null;
      remoteMore.value = false;
    }
    try {
      const params = {
        q: query.value.trim(),
        categoryId: filter.value === "Все" ? undefined : filter.value,
        sort: ({ new: "created_desc", low: "price_asc", high: "price_desc" } as Record<string,string>)[
          sort.value
        ],
        limit: 20,
        offset: append ? remoteRows.value.length : 0,
      };
      const isNewCategory =
        filterLabel(filter.value).trim().toLowerCase() === "новинки";
      const page = isNewCategory
        ? await catalogNewProducts(
            props.remoteSource,
            params,
            filter.value,
            listController.signal,
          )
        : await props.remoteSource!.products(params, listController.signal);
      if (current !== generation) return;
      remoteRows.value = append
        ? [...remoteRows.value, ...page.items.map(catalogProduct)]
        : page.items.map(catalogProduct);
      remoteTotal.value = page.totalCount;
      remoteMore.value = page.hasMore;
    } catch (e) {
      if (current === generation && errorInfo(e).name !== "AbortError")
        listError.value = errorInfo(e).message;
    } finally {
      if (current === generation) listBusy.value = false;
    }
  }
  async function loadCategories(force = false) {
    if (!props.remoteSource) return;
    categoryController?.abort();
    const controller = new AbortController();
    categoryController = controller;
    categoryError.value = "";
    try {
      const result = await referenceData().categories(force);
      controller.signal.throwIfAborted();
      if (categoryController !== controller) return;
      categories.value = result;
    } catch (e) {
      if (!controller.signal.aborted && categoryController === controller && errorInfo(e).name !== "AbortError") categoryError.value = errorInfo(e).message;
    }
  }
  async function loadModels(currentProduct: CatalogProduct, signal: AbortSignal, force = false) {
    const series = currentProduct.name.match(/^iPhone\s+(\d+)(?=\s|$)/i)?.[1];
    modelRows.value = [currentProduct];
    modelError.value = "";
    if (!series) return;
    modelsBusy.value = true;
    try {
      const found = new Map([[currentProduct.id, currentProduct]]);
      const models = await referenceData().models(series, force);
      signal.throwIfAborted();
      for (const model of models) found.set(model.id, model);
      // The open product was fetched separately and is fresher than cached siblings.
      found.set(currentProduct.id, currentProduct);
      if (!signal.aborted && route.query.product === currentProduct.id)
        modelRows.value = [...found.values()];
    } catch (e) {
      if (!signal.aborted && errorInfo(e).name !== "AbortError" && route.query.product === currentProduct.id)
        modelError.value = "Не удалось загрузить другие модели.";
    } finally {
      if (!signal.aborted && route.query.product === currentProduct.id) modelsBusy.value = false;
    }
  }
  async function loadAccessories(id: string, signal: AbortSignal, force = false) {
    accessoryRows.value = [];
    accessoryError.value = "";
    accessoriesBusy.value = true;
    try {
      const result = await referenceData().accessories(force);
      signal.throwIfAborted();
      if (route.query.product === id) accessoryRows.value = result;
    } catch (e) {
      if (!signal.aborted && errorInfo(e).name !== "AbortError" && route.query.product === id)
        accessoryError.value = "Не удалось загрузить аксессуары.";
    } finally {
      if (!signal.aborted && route.query.product === id) accessoriesBusy.value = false;
    }
  }
  async function loadDetail(id: string) {
    if (!props.remoteSource) return;
    const current = ++detailGeneration;
    detailController?.abort();
    const controller = new AbortController();
    detailController = controller;
    const isCurrent = () => current === detailGeneration && !controller.signal.aborted && route.query.product === id;
    remoteProduct.value = null;
    modelRows.value = [];
    modelError.value = "";
    modelsBusy.value = false;
    accessoryRows.value = [];
    accessoryError.value = "";
    accessoriesBusy.value = false;
    detailError.value = "";
    detailBusy.value = true;
    try {
      const dto = await props.remoteSource.product(id, controller.signal);
      if (!isCurrent()) return;
      remoteProduct.value = catalogProduct(dto);
      void loadModels(remoteProduct.value, controller.signal);
      void loadAccessories(id, controller.signal);
    } catch (e) {
      if (isCurrent() && errorInfo(e).name !== "AbortError")
        detailError.value = errorInfo(e).message;
    } finally {
      if (isCurrent()) detailBusy.value = false;
    }
  }
  watch([filter, sort], () => {
    if (props.remoteSource && mode.value === "list") loadRemote();
  });
  watch(
    () => route.query.product,
    (id) => {
      if (props.remoteSource) {
        if (id) loadDetail(String(id));
        else {
          ++detailGeneration;
          detailController?.abort();
          detailBusy.value = false;
          detailError.value = "";
        }
      }
    },
    { immediate: true },
  );
  if (props.remoteSource) loadCategories();
  watch(mode, (value) => {
    // A product deep link skips the list initially; returning must load it once.
    if (props.remoteSource && value === "list" && !listRequested) void loadRemote();
  }, { immediate: true });
  onScopeDispose(() => {
    generation++;
    detailGeneration++;
    listController?.abort();
    detailController?.abort();
    categoryController?.abort();
    references?.dispose();
  });
  return {
    visibleAccessories,
    modelRows,
    modelError,
    modelsBusy,
    remoteTotal,
    remoteMore,
    remoteBusy,
    remoteError,
    categoryError,
    allItems,
    product,
    filters,
    filterLabel,
    rows,
    accessoryError,
    accessoriesBusy,
    loadRemote,
    loadCategories: () => loadCategories(true),
    loadDetail,
    retryModels: () =>
      product.value && loadModels(product.value, detailController!.signal, true),
    retryAccessories: () =>
      product.value &&
      loadAccessories(product.value.id, detailController!.signal, true),
  };
}
