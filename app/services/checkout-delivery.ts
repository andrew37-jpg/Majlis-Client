import type { DeliverySelection, Order } from "../types/domain";
import type { ClientApi } from "./api/client";
import { errorInfo } from "../utils/errors.ts";

type Result =
  | { kind: "saved" | "savedWithoutRefresh"; order: Order }
  | { kind: "conflict" | "unconfirmed"; order?: Order; message: string }
  | { kind: "unavailable"; message: string }
  | { kind: "aborted" | "busy" };

export function createCheckoutDelivery(
  service: Pick<ClientApi, "order" | "selectDelivery">,
) {
  let saving = false;
  return async (
    id: string,
    body: DeliverySelection,
    signal: AbortSignal,
  ): Promise<Result> => {
    if (signal.aborted) return { kind: "aborted" };
    if (saving) return { kind: "busy" };
    saving = true;
    try {
      let saved: Order;
      try {
        saved = await service.selectDelivery(id, body, signal);
      } catch (error) {
        if (signal.aborted) return { kind: "aborted" };
        const info = errorInfo(error);
        if ([401, 403, 404].includes(Number(info.status)))
          return { kind: "unavailable", message: info.message };
        if (info.status !== 409)
          return { kind: "unconfirmed", message: info.message };
        let fresh;
        try {
          fresh = await service.order(id, signal);
        } catch (readError) {
          const failure = errorInfo(readError);
          if (
            !signal.aborted &&
            [401, 403, 404].includes(Number(failure.status))
          )
            return { kind: "unavailable", message: failure.message };
        }
        return signal.aborted
          ? { kind: "aborted" }
          : { kind: "conflict", order: fresh, message: info.message };
      }
      if (signal.aborted) return { kind: "aborted" };
      try {
        const fresh = await service.order(id, signal);
        return signal.aborted
          ? { kind: "aborted" }
          : { kind: "saved", order: fresh };
      } catch (error) {
        if (signal.aborted) return { kind: "aborted" };
        const failure = errorInfo(error);
        if ([401, 403, 404].includes(Number(failure.status)))
          return {
            kind: "unavailable",
            message: "Выбор сохранён. " + failure.message,
          };
        return { kind: "savedWithoutRefresh", order: saved };
      }
    } finally {
      saving = false;
    }
  };
}
