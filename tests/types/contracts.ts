// Compile-time regressions against the actual generated OpenAPI types.
import type {
  SelectClientDeliveryCommand,
  SendOrderMessage,
  MarkOrderChatRead,
  CdekPickupPoint,
} from "../../app/types/api.js";
export const delivery = {
  revision: "9007199254740994",
  method: "cdek_pickup",
  pickupCode: "TEST-POINT",
} satisfies SelectClientDeliveryCommand;
export const staleDelivery: SelectClientDeliveryCommand = {
  ...delivery,
  // @ts-expect-error recipient/address editing is not part of delivery selection.
  city: "Test city",
};
export const message = {
  text: "Synthetic contract test",
} satisfies SendOrderMessage;
// @ts-expect-error text is mandatory; an empty object cannot send a chat message.
export const emptyMessage: SendOrderMessage = {};
export const read = {
  throughSequence: "9007199254740994",
} satisfies MarkOrderChatRead;
export const point = {
  code: "TEST-POINT",
  city: "Test",
  address: "Test",
  addressFull: "Test",
  workTime: "Test",
  longitude: 0,
  latitude: 0,
} satisfies CdekPickupPoint;
// @ts-expect-error API coordinates cannot be a boolean.
export const badPoint: CdekPickupPoint = { ...point, longitude: true };
