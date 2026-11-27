import test from 'node:test';
import assert from 'node:assert/strict';
import {createBrowserSession,browserLoginUrl,consumeAuthError} from '../app/services/api/browser-session.ts';
const session = (id='one',token='token') => ({accessToken:token,expiresAt:new Date(Date.now()+3600000).toISOString(),user:{id}});
const json = (value,status=200) => new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const make = fetcher => createBrowserSession({origin:'https://api.test',fetcher,schedule:()=>1,cancel:()=>{}});
test('cookie restore uses exact route and headers; bearer is memory only; botKey is null',async()=>{
 const calls=[]; const s=make(async(p,o)=>{calls.push([p,o]);return p.endsWith('/refresh')?json(session()):json({ok:true});});
 assert.equal((await s.refresh()).botKey,null);await s.request('/api/client/profile');
 assert.equal(calls[0][0],'https://api.test/api/auth/client/refresh');assert.equal(calls[1][0],'https://api.test/api/client/profile');assert.equal(calls[0][1].credentials,'include');assert.equal(calls[0][1].headers['X-Majlis-Session'],'1');assert.equal(calls[0][1].headers['ngrok-skip-browser-warning'],'1');assert.equal(calls[1][1].headers.Authorization,'Bearer token');s.clearSession();
});
test('concurrent refresh is single flight; GET retries once after 401',async()=>{
 let refresh=0,get=0;const s=make(async p=>p.endsWith('/refresh')?(refresh++,json(session('one','token'+refresh))):(get++,get===1?json({},401):json({ok:true})));
 await Promise.all([s.refresh(),s.refresh()]);assert.equal(refresh,1);await s.request('/api/client/profile');assert.equal(refresh,2);assert.equal(get,2);s.clearSession();
});
test('write is never replayed after 401',async()=>{
 let writes=0;const s=make(async p=>p.endsWith('/refresh')?json(session()):(writes++,json({},401)));
 await s.refresh();await assert.rejects(s.request('/api/client/orders',{method:'POST',body:{}}),e=>e.status===401);assert.equal(writes,1);s.clearSession();
});
test('401 and 503 refresh remain distinct; malformed session rejected',async()=>{
 for(const status of [401,503]){const s=make(async()=>json({},status));await assert.rejects(s.refresh(),e=>e.status===status);s.clearSession();}
 const s=make(async()=>json({accessToken:'x',expiresAt:'bad',user:{id:'1'}}));await assert.rejects(s.refresh(),e=>e.status===502);
});
test('logout only clears after 204; failed logout leaves session usable',async()=>{
 let ok=false;const calls=[];const s=make(async(p,o)=>{calls.push([p,o]);return p.endsWith('/refresh')?json(session()):p.endsWith('/logout')?(ok?new Response(null,{status:204}):json({},503)):json({});});
 await s.refresh();await assert.rejects(s.logout());await s.request('/api/client/profile');ok=true;await s.logout();
 const c=calls.find(([p])=>p.endsWith('/logout'));assert.equal(c[0],'https://api.test/api/auth/client/logout');assert.equal(c[1].credentials,'include');assert.equal(c[1].headers['X-Majlis-Session'],'1');assert.equal(c[1].headers['ngrok-skip-browser-warning'],'1');
});
test('pending refresh cannot restore cleared session; changed user rejected',async()=>{
 let resolve;const s=make(()=>new Promise(r=>resolve=r));const pending=s.refresh();s.clearSession();resolve(json(session()));await assert.rejects(pending,e=>e.name==='AbortError');
 let i=0;const changed=make(async()=>json(session(String(++i))));await changed.refresh();await assert.rejects(changed.refresh(),e=>e.status===401);
});
test('callback error is removed without losing route or query; login keeps return path',()=>{
 const loc={href:'https://client.test/orders/1?authError=cancelled&foo=2',pathname:'/orders/1',search:'?foo=2'};let next;
 assert.match(consumeAuthError(loc,{state:null,replaceState:(_,__,u)=>next=u}),/отменён/);assert.equal(next,'/orders/1?foo=2');assert.equal(browserLoginUrl({...loc,href:'https://client.test/orders/1?foo=2#details'},'https://api.test'),'https://api.test/api/auth/client/telegram/oidc/start?returnUrl='+encodeURIComponent('https://client.test/orders/1?foo=2#details'));
});
test('expiry renewal scheduled before expiration; second GET 401 ends session',async()=>{
 let delay,callback,unauthorized=0,gets=0;
 const s=createBrowserSession({origin:'https://api.test',fetcher:async p=>p.endsWith('/refresh')?json(session()):(gets++,json({},401)),onUnauthorized:()=>unauthorized++,schedule:(fn,ms)=>{callback=fn;delay=ms;return 1;},cancel:()=>{}});
 await s.refresh();assert.ok(delay>0 && delay<3600000);assert.equal(typeof callback,'function');
 await assert.rejects(s.request('/api/client/profile'),e=>e.status===401);assert.equal(gets,2);assert.equal(unauthorized,1);
});

test('provider unavailable is displayed and removed from the return URL',()=>{
 const loc={href:'https://client.test/orders?authError=provider_unavailable&tab=active#last'};
 let next; const state={position:3};
 const message=consumeAuthError(loc,{state,replaceState:(saved,_,url)=>{assert.equal(saved,state);next=url;}});
 assert.match(message,/Вход через Telegram временно недоступен/);
 assert.equal(next,'/orders?tab=active#last');
});

test('renewable 401 does not cancel a parallel GET or an in-flight write', async () => {
 for (const method of ['GET', 'POST']) {
  let releaseUnauthorized, releaseSibling, siblingSignal;
  let refreshes = 0, attempts = 0, siblingCalls = 0;
  const s = make(async (url, options) => {
   if (url.endsWith('/refresh')) return json(session('one', 'token' + ++refreshes));
   if (url.endsWith('/expired')) {
    if (++attempts === 1) return new Promise(resolve => releaseUnauthorized = () => resolve(json({}, 401)));
    return json({ renewed: true });
   }
   siblingCalls++;
   siblingSignal = options.signal;
   return new Promise((resolve, reject) => {
    releaseSibling = () => resolve(json({ saved: true }));
    options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
   });
  });
  try {
   await s.refresh();
   const first = s.request('/expired');
   const sibling = s.request('/sibling', { method });
   const results = Promise.all([first, sibling]);
   releaseUnauthorized();
   assert.equal((await first).data.renewed, true);
   assert.equal(siblingSignal.aborted, false);
   releaseSibling();
   assert.equal((await results)[1].data.saved, true);
   assert.equal(refreshes, 2);
   assert.equal(siblingCalls, 1);
  } finally { s.clearSession(); }
 }
});

test('parallel 401 responses share refresh and both reads retry', async () => {
 let refreshes = 0;
 const calls = new Map();
 const s = make(async (url, options) => {
  if (url.endsWith('/refresh')) return json(session('one', 'token' + ++refreshes));
  calls.set(url, (calls.get(url) || 0) + 1);
  return options.headers.Authorization === 'Bearer token1' ? json({}, 401) : json({ ok: true });
 });
 try {
  await s.refresh();
  const results = await Promise.all([s.request('/a'), s.request('/b')]);
  assert.ok(results.every(result => result.data.ok));
  assert.equal(refreshes, 2);
  assert.deepEqual([...calls.values()], [2, 2]);
 } finally { s.clearSession(); }
});

test('explicit browser session clear still aborts all private requests', async () => {
 const signals = [];
 const s = make(async (url, options) => {
  if (url.endsWith('/refresh')) return json(session());
  signals.push(options.signal);
  return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
 });
 await s.refresh();
 const pending = Promise.allSettled([s.request('/a'), s.request('/b')]);
 s.clearSession();
 assert.ok(signals.every(signal => signal.aborted));
 assert.ok((await pending).every(result => result.status === 'rejected' && result.reason.name === 'AbortError'));
});


test('refresh timeout includes a stalled response body and permits a fresh retry', async (t) => {
 t.mock.timers.enable({apis: ['setTimeout']});
 let body, signal, calls = 0, settled = false;
 const s = make(async (_url, options) => {
  calls++;
  if (calls > 1) return json(session());
  signal = options.signal;
  return new Response(new ReadableStream({
   start(controller) {
    body = controller;
    controller.enqueue(new TextEncoder().encode('{"accessToken":'));
    signal.addEventListener('abort', () => controller.error(signal.reason), {once: true});
   },
  }), {headers: {'Content-Type': 'application/json'}});
 });
 const first = s.refresh();
 const shared = s.refresh();
 assert.equal(first, shared);
 const result = first.then(
  value => { settled = true; return {value}; },
  error => { settled = true; return {error}; },
 );
 try {
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(15001);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, true, 'Headers must not end the response-body timeout');
  assert.equal(signal.aborted, true);
  const {error} = await result;
  assert.equal(error.status, 0);
  assert.match(error.message, /вовремя/);
  assert.equal((await s.refresh()).user.id, 'one');
  assert.equal(calls, 2);
 } finally {
  if (!signal.aborted) body.error(new Error('test cleanup'));
  await result;
  s.clearSession();
 }
});

test('invalid JSON from refresh remains a response error, not a timeout', async () => {
 const s = make(async () => new Response('{invalid', {headers: {'Content-Type': 'application/json'}}));
 try { await assert.rejects(s.refresh(), error => error.status === 502); }
 finally { s.clearSession(); }
});

test('invalid orderId in a browser session cannot become a client route', async () => {
 const s=make(async()=>json({...session(),orderId:'../profile?other=1'}));
 try { await assert.rejects(s.refresh(), {status:502}); }
 finally { s.clearSession(); }
});
