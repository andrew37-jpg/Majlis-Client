import type { InvitationDeliveryAdapter } from "./invitation-delivery";
import type { GeneralChatAdapter } from "./general-chat";
import type { ClientApi } from "../services/api/client";
import type { BrowserSession } from "../services/api/browser-session";
export interface ClientContext {
  orderWidgetEnabled?: boolean;
  invitationDelivery?: InvitationDeliveryAdapter;
  generalChat?: GeneralChatAdapter;
  service: ClientApi;
  sdkUnavailable?: boolean;
  configError: string;
  browserSession: BrowserSession | null;
  authNotice: string;
}
declare module "#app" {
  interface NuxtApp {
    $client: ClientContext;
  }
}
