import { addRouteMiddleware, defineNuxtPlugin, navigateTo, useRuntimeConfig } from '#imports';
import { createHttp } from '~/services/api/http.ts';
import { createApi } from '~/services/api/client.ts';
import { configurationError } from '~/services/api/config.ts';
import { createBrowserSession, consumeAuthError, browserLoginUrl } from '~/services/api/browser-session.ts';
import { isPublicOrderRoute } from '~/services/open-order.ts';
import { setMessengerProvider } from '~/integrations/messenger.ts';
import { loadMessengerSdk } from "~/integrations/messenger-sdk";
export default defineNuxtPlugin(async () => {
  const config = useRuntimeConfig().public;
  const provider = ['telegram','max'].includes(config.messenger) ? config.messenger : 'telegram';
  setMessengerProvider(provider);
  const publicEntry = isPublicOrderRoute(location.pathname);
  let sdkError = "";
  if (publicEntry) {
    // A later SPA navigation into a protected route needs a fresh auth bootstrap.
    addRouteMiddleware("public-entry-exit", to => {
      if (!isPublicOrderRoute(to.path)) return navigateTo(location.origin + to.fullPath, {external: true, replace: true});
    }, {global: true});
  } else {
    try { await loadMessengerSdk(provider); }
    catch (error) { sdkError = (error as Error).message; }
  }
  const sdk = provider === 'max' ? window.WebApp : window.Telegram?.WebApp;
  const native = typeof sdk?.initData === 'string' && !!sdk.initData.trim();
  const unauthorized = () => window.dispatchEvent(new Event('majlis:unauthorized'));
  const browserSession = native ? null : createBrowserSession({origin:config.apiBaseUrl, development:import.meta.dev, ngrokWarning:config.ngrokSkipWarning === true || String(config.ngrokSkipWarning) === 'true', onUnauthorized:unauthorized});
  // The public handoff must not consume auth errors or start an OIDC redirect.
  const isPublic = () => isPublicOrderRoute(location.pathname);
  const authNotice = browserSession && !isPublic() ? consumeAuthError(location,history) : '';
  if (browserSession) {
    // Only a redirect guard is persisted, never credentials or user data.
    const guardKey = 'majlis:oidc-redirect-pending';
    let redirecting = false;
    browserSession.startLogin = () => {
      if (isPublic() || redirecting) return;
      try { sessionStorage.setItem(guardKey, '1'); } catch {}
      redirecting = true;
      location.assign(browserLoginUrl(location, config.apiBaseUrl));
    };
    browserSession.autoLogin = () => {
      if (isPublic() || authNotice || redirecting) return;
      try {
        if (sessionStorage.getItem(guardKey)) return;
        sessionStorage.setItem(guardKey, '1');
      } catch { return; } // Without a persistent guard, keep the manual button.
      browserSession.startLogin?.();
    };
    browserSession.finishLogin = () => {
      try { sessionStorage.removeItem(guardKey); } catch {}
    };
  }
  const http = browserSession || createHttp({
    baseUrl:config.apiBaseUrl, development:import.meta.dev,
    ngrokWarning:config.ngrokSkipWarning === true || String(config.ngrokSkipWarning) === 'true',
    onUnauthorized:unauthorized,
  });
  return {provide:{client:{
    sdkUnavailable: !!sdkError,
    configError:sdkError || configurationError(config.apiBaseUrl,config.messenger),
    orderWidgetEnabled: String(config.orderWidgetEnabled) === "true",
    service:createApi(http,provider), browserSession,
    authNotice,
  }}};
});
