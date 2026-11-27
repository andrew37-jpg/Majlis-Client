import { useApp } from "~/stores/app";
import { useService } from "./useService";
import { createRequestSender } from "~/services/requests";

/** Ambiguous sends survive navigation, but never cross an account boundary. */
export function useSessionRequestSender() {
  const app = useApp();
  const { service } = useService();
  return async (id: string, type: string, message: string) => {
    const signature = JSON.stringify({ id, type, message: message.trim() });
    app.requestStates[signature] ??= {};
    const state = app.requestStates[signature]!;
    const result = await createRequestSender(
      service.createRequest,
      undefined,
      state,
    )(id, type, message);
    // The old request may settle after logout. It cannot touch the new session.
    if (app.requestStates[signature] === state)
      delete app.requestStates[signature];
    return result;
  };
}
