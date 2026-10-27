import { defineEventHandler, getRequestURL, proxyRequest, createError } from 'h3';
import { useRuntimeConfig } from '#imports';

// OIDC secrets and cookies belong to the API; the browser sees one origin.
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  let upstream: URL;
  try {
    upstream = new URL(config.apiUpstream as string);
    if (!['https:', 'http:'].includes(upstream.protocol) || upstream.username || upstream.password || upstream.pathname !== '/' || upstream.search || upstream.hash) throw new Error();
    if (upstream.protocol === 'http:' && !['127.0.0.1', 'localhost', '[::1]'].includes(upstream.hostname)) throw new Error();
  } catch { throw createError({statusCode:503,statusMessage:'API upstream is not configured'}); }
  const url = getRequestURL(event);
  if (upstream.origin === url.origin) throw createError({statusCode:503,statusMessage:'API proxy loop'});
  try { return await proxyRequest(event, upstream.origin + url.pathname + url.search, {
    fetchOptions: {redirect:'manual'},
    cookieDomainRewrite: {'*': ''},
    headers: {'x-forwarded-host': url.host, 'x-forwarded-proto': url.protocol.slice(0, -1)},
  }); } catch { throw createError({statusCode:503,statusMessage:'API temporarily unavailable'}); }
});
