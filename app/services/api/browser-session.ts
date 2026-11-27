import type { LoginResponse } from '../../types/api';
import type { HttpOptions, RequestOptions, HttpTransport } from './http';
import { errorInfo, isRecord } from '../../utils/errors';
export interface BrowserSession extends HttpTransport {
  refresh(): Promise<LoginResponse>; clearSession(): void; logout(): Promise<void>;
  startLogin?: () => void; autoLogin?: () => void; finishLogin?: () => void;
}
interface BrowserOptions extends Omit<HttpOptions,'baseUrl'> {
  origin: string; now?: () => number; schedule?: typeof setTimeout; cancel?: typeof clearTimeout;
}
import { ApiError, createHttp } from './http.ts';
import { isId } from './params.ts';
import { configurationError } from './config.ts';

export const authErrorMessages: Record<string,string> = {
  cancelled: 'Вход отменён. Вы можете попробовать снова.',
  invalid_response: 'Не удалось подтвердить вход. Попробуйте снова.',
  provider_unavailable: 'Вход через Telegram временно недоступен.',
};
export function consumeAuthError(location: Pick<Location,"href">, history: Pick<History,"replaceState"|"state">) {
  const url = new URL(location.href);
  const value = url.searchParams.get('authError');
  if (value === null) return '';
  url.searchParams.delete('authError');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  return Object.hasOwn(authErrorMessages, value) ? authErrorMessages[value]! : 'Не удалось выполнить вход. Попробуйте снова.';
}
export function browserLoginUrl(location: Pick<Location,"href">, apiBaseUrl: string) {
  const error = configurationError(apiBaseUrl);
  if (error) throw new ApiError('configuration', error);
  return new URL('/api/auth/client/telegram/oidc/start', apiBaseUrl).href + '?returnUrl=' + encodeURIComponent(location.href);
}

// Cookie is HttpOnly and owned by the API. Access token exists only in this closure.
export function createBrowserSession({ origin, development = false, ngrokWarning = false, fetcher = fetch, onUnauthorized = () => {}, now = Date.now, schedule = setTimeout, cancel = clearTimeout }: BrowserOptions): BrowserSession {
  let session: LoginResponse | null = null, pending: Promise<LoginResponse> | null = null, timer: ReturnType<typeof setTimeout> | undefined, epoch = 0;
  // This layer owns refresh/revocation. A renewable 401 must not abort sibling requests.
  const http = createHttp({baseUrl: origin, fetcher, development, ngrokWarning, invalidateOnUnauthorized: false});
  function clearSession() {
    epoch++; cancel(timer); timer = undefined; session = null; pending = null; http.setSession(null);
  }
  async function cookieRequest<T>(path: string, consume: (response: Response) => Promise<T>): Promise<T> {
    const error = configurationError(origin);
    if (error) throw new ApiError('configuration', error);
    const headers = {'X-Majlis-Session':'1', 'ngrok-skip-browser-warning':'1'};
    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 15000);
    try {
      const response = await fetcher(new URL(path, origin).href, {method:'POST', credentials:'include', headers, cache:'no-store', signal:controller.signal});
      // Headers alone do not complete refresh: keep the deadline through body reading.
      return await consume(response);
    } catch (error) {
      if (timedOut) throw new ApiError(0, 'Сервер не ответил вовремя. Повторите запрос.');
      if (error instanceof ApiError || errorInfo(error).name === 'AbortError') throw error;
      throw new ApiError(0, 'Нет связи с сервером. Повторите попытку.');
    } finally { clearTimeout(timeout); }
  }
  function refresh(): Promise<LoginResponse> {
    if (pending) return pending;
    const current = epoch;
    const work = cookieRequest('/api/auth/client/refresh', async (response) => {
      if (current !== epoch) throw new DOMException('Aborted','AbortError');
      if (response.status !== 200) {
        if (response.status === 401) { const hadSession = !!session; clearSession(); if (hadSession) onUnauthorized(); }
        throw new ApiError(response.status, response.status === 401 ? 'Войдите через Telegram.' : response.status === 503 ? 'Вход временно недоступен. Попробуйте позже.' : response.status === 400 ? 'API отклонил заголовок сессии или адрес сайта. Проверьте настройки браузерного входа и разрешённый origin клиента на API.' : 'Не удалось восстановить сессию.');
      }
      let raw: unknown;
      let next: LoginResponse;
      try { raw = await response.json(); } catch { throw new ApiError(502,'Некорректный ответ авторизации.'); }
      if (current !== epoch) throw new DOMException('Aborted','AbortError');
      if (!isRecord(raw) || !isRecord(raw.user) || typeof raw.accessToken !== 'string' || typeof raw.expiresAt !== 'string') throw new ApiError(502,'Некорректный ответ авторизации.');
      next = raw as LoginResponse;
      if (next.orderId != null && !isId(next.orderId)) throw new ApiError(502, 'Некорректная ссылка на заказ в ответе авторизации.');
      if (typeof next?.accessToken !== 'string' || !next.accessToken.trim() || !next.user?.id || !(Date.parse(next.expiresAt) > now())) throw new ApiError(502,'Некорректный ответ авторизации.');
      if (session && session.user.id !== next.user.id) {
        clearSession(); onUnauthorized();
        throw new ApiError(401,'Аккаунт изменился. Войдите заново.');
      }
      session = {...next, botKey:null};
      http.renewSession(session);
      cancel(timer);
      const delay = Math.max(1000, (Date.parse(next.expiresAt)-now()) * 0.8);
      timer = schedule(() => { refresh().catch(() => {}); }, Math.min(delay, 2147483647));
      return session;
    });
    pending = work;
    work.finally(() => { if (pending === work) pending = null; }).catch(() => {});
    return work;
  }
  async function request(path: string, options: RequestOptions = {}) {
    const current = epoch;
    if (!session || Date.parse(session.expiresAt)-now() < 30000) await refresh();
    // Initial refresh may report 401, but must never revive a cleared session.
    if (current !== epoch) throw new DOMException('Aborted','AbortError');
    const used = session;
    try { return await http.request(path, options); }
    catch (e) {
      if (errorInfo(e).status !== 401 || current !== epoch) throw e;
      // A concurrent request may already have renewed this token.
      if (session === used) await refresh();
      else http.renewSession(session);
      if (current !== epoch) throw new DOMException('Aborted','AbortError');
      if (!['GET','HEAD'].includes((options.method || 'GET').toUpperCase())) throw new ApiError(401,'Сессия обновлена. Проверьте результат операции перед повтором.');
      try { return await http.request(path, options); }
      catch (retryError) { if (errorInfo(retryError).status === 401) { clearSession(); onUnauthorized(); } throw retryError; }
    }
  }
  return {
    request, refresh, clearSession,
    setSession: (s: LoginResponse | null) => { if (!s) clearSession(); else throw new Error('Use cookie refresh for browser sessions'); },
    image: async (value: string, options: {signal?: AbortSignal} = {}) => {
      const url = new URL(value, origin);
      if (url.origin !== new URL(origin).origin || url.username || url.password) throw new ApiError(403,'Источник изображения недоступен.');
      const result = (await request(url.pathname+url.search,{...options,responseType:'blob'})).data;
      if (!(result instanceof Blob)) throw new ApiError(502,'Источник изображения недоступен.');
      return result;
    },
    async logout() {
      await cookieRequest('/api/auth/client/logout', async (response) => {
        if (response.status !== 204) throw new ApiError(response.status,'Выход не подтверждён сервером. Попробуйте снова.');
      });
      clearSession();
    },
  };
}
