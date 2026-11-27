import type { ClientOrderDetails } from "./order-contract";
import type { ClientDelivery, ClientOrderItem, ClientOrderCounts, OrderMessage } from './api';

// Optional presentation inputs already consumed by the existing UI. API types remain generated.
export type OrderItem = Omit<ClientOrderItem, 'quantity' | 'unitPrice' | 'lineAmount'> & {
  quantity?: number | string | null; unitPrice?: number | string | null; lineAmount?: number | string | null;
};
export type Order = Omit<ClientOrderDetails, 'total' | 'itemCount' | 'quantityCount' | 'items' | 'statusHistory' | 'delivery'> & {
  id: string;
  total?: number | string | null;
  itemCount?: number | string | null;
  quantityCount?: number | string | null;
  items?: OrderItem[];
  statusHistory?: ClientOrderDetails['statusHistory'];
  // Local presentation only, always derived from statusCode by adaptOrder.
  statusName?: string;
  statusDescription?: string;
  delivery?: (ClientDelivery & { method?: string | null }) | null;
  paymentLabel?: string;
  chatPresentation?: import("./chat").ChatPresentation;
  source?: string;
  chatPreview?: {stage?:string;text?:string;time?:string;unread?:number;status?:string;preview?:string;lastMessage?:string};
  price_valid_until?: string | null;
};
export interface OrderQuery { scope?: string; q?: string; status?: string; limit?: number; offset?: number; }
export interface OrderPage { items: Order[]; total?: number | null; hasMore?: boolean | null; }
export interface OrdersReader {
  orders(params: OrderQuery, signal?: AbortSignal): Promise<OrderPage>;
  order(id: string, signal?: AbortSignal): Promise<Order>;
  summary(signal?: AbortSignal): Promise<ClientOrderCounts>;
}
export interface ChatSendState { busy?: boolean; pending?: {id: string; text: string; key: string} | null; }
export type ChatSend = (id: string, text: string, key: string, signal?: AbortSignal) => Promise<OrderMessage>;

// The form can be incomplete; createApi validates revision before sending the command.
export type DeliverySelection = Omit<import("./api").SelectClientDeliveryCommand, "revision"> & {revision?: string | number};
