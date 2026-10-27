import { ApiError, createHttp } from './http.js';
import { configurationError } from './config.js';

export const authErrorMessages = {
  cancelled: 'Вход отменён. Вы можете попробовать снова.',
  invalid_response: 'Не удалось подтвердить вход. Попробуйте снова.',
  provider_unavailable: 'Вход через Telegram временно недоступен.',
};
export function consumeAuthError(location, history) {
  const url = new URL(location.href);
  const value = url.searchParams.get('authError');
  if (value === null) return '';
  url.searchParams.delete('authError');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  return authErrorMessages[value] || 'Не удалось выполнить вход. Попробуйте снова.';
}
export function browserLoginUrl(location, apiBaseUrl) {
  const error = configurationError(apiBaseUrl);
  if (error) throw new ApiError('configuration', error);
  return new URL('/api/auth/client/telegram/oidc/start', apiBaseUrl).href + '?returnUrl=' + encodeURIComponent(location.href);
}

// Cookie is HttpOnly and owned by the API. Access token exists only in this closure.
export function createBrowserSession({ origin, development = false, ngrokWarning = false, fetcher = fetch, onUnauthorized = () => {}, now = Date.now, schedule = setTimeout, cancel = clearTimeout }) {
  let session = null, pending = null, timer, epoch = 0;
  const http = createHttp({baseUrl: origin, fetcher, development, ngrokWarning});
  function clearSession() {
    epoch++; cancel(timer); timer = undefined; session = null; pending = null; http.setSession(null);
  }
  async function cookieRequest(path) {
    const error = configurationError(origin);
    if (error) throw new ApiError('configuration', error);
    const headers = {'X-Majlis-Session':'1', 'ngrok-skip-browser-warning':'1'};
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      return await fetcher(new URL(path, origin).href, {method:'POST', credentials:'include', headers, cache:'no-store', signal:controller.signal});
    } catch { throw new ApiError(0, 'Нет связи с сервером. Повторите попытку.'); }
    finally { clearTimeout(timeout); }
  }
  function refresh() {
    if (pending) return pending;
    const current = epoch;
    const work = (async () => {
      const response = await cookieRequest('/api/auth/client/refresh');
      if (current !== epoch) throw new DOMException('Aborted','AbortError');
      if (response.status !== 200) {
        if (response.status === 401) { const hadSession = !!session; clearSession(); if (hadSession) onUnauthorized(); }
        throw new ApiError(response.status, response.status === 401 ? 'Войдите через Telegram.' : response.status === 503 ? 'Вход временно недоступен. Попробуйте позже.' : response.status === 400 ? 'API отклонил заголовок сессии или адрес сайта. Проверьте настройки браузерного входа и разрешённый origin клиента на API.' : 'Не удалось восстановить сессию.');
      }
      let next;
      try { next = await response.json(); } catch { throw new ApiError(502,'Некорректный ответ авторизации.'); }
      if (current !== epoch) throw new DOMException('Aborted','AbortError');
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
    })();
    pending = work;
    work.finally(() => { if (pending === work) pending = null; }).catch(() => {});
    return work;
  }
  async function request(path, options = {}) {
    const current = epoch;
    if (!session || Date.parse(session.expiresAt)-now() < 30000) await refresh();
    // Initial refresh may report 401, but must never revive a cleared session.
    if (current !== epoch) throw new DOMException('Aborted','AbortError');
    const used = session;
    try { return await http.request(path, options); }
    catch (e) {
      if (e.status !== 401 || current !== epoch) throw e;
      // A concurrent request may already have renewed this token.
      if (session === used) await refresh();
      else http.renewSession(session);
      if (current !== epoch) throw new DOMException('Aborted','AbortError');
      if (!['GET','HEAD'].includes((options.method || 'GET').toUpperCase())) throw new ApiError(401,'Сессия обновлена. Проверьте результат операции перед повтором.');
      try { return await http.request(path, options); }
      catch (retryError) { if (retryError.status === 401) { clearSession(); onUnauthorized(); } throw retryError; }
    }
  }
  return {
    request, refresh, clearSession,
    setSession: (s) => { if (!s) clearSession(); else throw new Error('Use cookie refresh for browser sessions'); },
    image: async (value, options = {}) => {
      const url = new URL(value, origin);
      if (url.origin !== new URL(origin).origin || url.username || url.password) throw new ApiError(403,'Источник изображения недоступен.');
      return (await request(url.pathname+url.search,{...options,responseType:'blob'})).data;
    },
    async logout() {
      const response = await cookieRequest('/api/auth/client/logout');
      if (response.status !== 204) throw new ApiError(response.status,'Выход не подтверждён сервером. Попробуйте снова.');
      clearSession();
    },
  };
}
