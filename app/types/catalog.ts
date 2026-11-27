import type { ClientApi } from '../services/api/client';
export interface CatalogProduct {
  id: string; name: string; price: string | number | null;
  isNew?: boolean; description?: string; currency?: string; priceOnRequest?: boolean;
  priceLabel?: string; family?: string; categoryId?: string | null;
  image?: string; photos: string[];
  memories: {label:string;price:string | number | null}[];
  colors: {name:string;hex?:string}[];
  details?: Record<string,string>; attributes?: Record<string,string>; selectableVariants?: unknown[];
  delivery?: string; icon?: string; subtitle?: string; screen?: string; size?: string; note?: string;
}
export interface CatalogQuestion {
  productId: string;
  name: string;
  variant: string;
}
export interface CartItem {
  key: string; name: string; price: string | number | null; quantity: number;
  productId?: string; subtitle?: string; image?: string; icon?: string; delivery?: string;
}
export interface CatalogProps {
  remoteSource?: Pick<ClientApi,'products'|'product'|'categories'>;
  items: CatalogProduct[]; accessories: CatalogProduct[];
  initialCart: CartItem[]; cartState?: {items: CartItem[]};
  contact?: (product: CatalogProduct | null | undefined) => void;
  initialSortOpen?: boolean; checkout?: (cart: CartItem[]) => Promise<unknown>;
}
