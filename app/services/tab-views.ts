import { shallowReactive } from "vue";
import type { CatalogProduct } from "../types/catalog";
import type {
  ClientCategory,
  ClientProfile,
  ClientOrderCounts,
} from "../types/api";
import type { loadHomeOrders } from "./home-orders";
import type { activeOrders } from "./active-orders";
import type { receivedOrderPage } from "./received-orders";
import type { adaptOrder } from "./adapters/order";

export type Snapshot<T> = { value: T | null };
const slot = <T>(): Snapshot<T> => ({ value: null });

interface CatalogPageView {
  rows: CatalogProduct[];
  total: number | string | null;
  more: boolean;
  readAt: number;
}

export function createCatalogView() {
  return {
    filter: "Все",
    sort: "new",
    query: "",
    submitted: "",
    categories: [] as ClientCategory[],
    categoriesReadAt: null as number | null,
    pages: new Map<string, CatalogPageView>(),
  };
}

// This object is replaced on identity changes. Old requests cannot populate a new session.
export function createTabViews() {
  return {
    catalog: createCatalogView(),
    home: slot<Awaited<ReturnType<typeof loadHomeOrders>>>(),
    profile: shallowReactive({ value: null as ClientProfile | null, fromLogin: false }),
    summary: slot<ClientOrderCounts>(),
    calendar: slot<Awaited<ReturnType<typeof activeOrders>>>(),
    received: slot<Awaited<ReturnType<typeof receivedOrderPage>> & { readAt: number }>(),
    chats: slot<{
      rows: ReturnType<typeof adaptOrder>[];
      offset: number;
      hasMore: boolean;
    }>(),
  };
}
