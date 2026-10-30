import type { ClientApi } from '../services/api/client';
import type { BrowserSession } from '../services/api/browser-session';
export interface ClientContext {service: ClientApi;configError:string;browserSession: BrowserSession | null;authNotice:string}
declare module '#app' { interface NuxtApp { $client: ClientContext } }
