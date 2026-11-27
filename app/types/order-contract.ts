import type { ClientOrderDetails as PublishedOrder } from "./api";
// Backend change notice supplied on 2026-10-30. Published OpenAPI is still old.
// See docs/order-status-contract.md for the source and verification boundary.
export interface OrderStatusEvent { statusCode: string; changedAt: string; }
export type ClientOrderDetails = Omit<PublishedOrder,
  "statusName" | "statusDescription" | "history" | "schedule"
> & { statusHistory?: OrderStatusEvent[] | null; supplyPlanPending?: boolean; };
