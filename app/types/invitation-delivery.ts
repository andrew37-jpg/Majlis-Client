// Frontend adapter contract. The backend team defines the wire format and endpoints.
export type InvitationMethod = "cdek" | "pickup" | "moscowCourier";
export interface InvitationDelivery {
  recipientName: string;
  phone: string;
  city: string;
  method: InvitationMethod;
}
export interface InvitationContext {
  orderId: string;
  city: string | null;
  deliverySaved: boolean;
}
export interface InvitationDeliveryAdapter {
  /** Only a verified invitation can return an order. Null means invalid, expired or revoked. */
  resolve(
    startapp: string,
    signal: AbortSignal,
  ): Promise<InvitationContext | null>;
  /** Return saved only after persistence is confirmed for this invitation and order. */
  save(
    request: {
      startapp: string;
      orderId: string;
      delivery: InvitationDelivery;
      operationId: string;
    },
    signal: AbortSignal,
  ): Promise<
    | { kind: "saved"; orderId: string }
    | { kind: "invalid" }
    | { kind: "orderChanged" }
  >;
}
