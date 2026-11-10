import test from 'node:test';
import assert from 'node:assert/strict';
import { effectScope, reactive, nextTick } from 'vue';
import { useOrders } from '../app/composables/useOrders.ts';
const wait = ms => new Promise(r => setTimeout(r, ms));
const item = id => ({id,items:[{imageUrl:'/image/'+id}]});
function setup(overrides={}) {
 const app=reactive({scope:'all',q:'',status:''});
 const scope=effectScope();
 const service={orders:async()=>({items:[],hasMore:false}),statuses:async()=>[],summary:async()=>({total:0}),...overrides};
 const orders=scope.run(()=>useOrders(app,service));
 return {app,scope,orders};
}
test('orders preserves pagination, filters, thumbnails and metadata',async()=>{
 const calls=[];const f=setup({orders:async params=>{calls.push(params);return {items:[item(params.offset?'b':'a')],hasMore:!params.offset}},statuses:async()=>[{code:'paid',name:'Оплачен'}],summary:async()=>({total:2})});
 try {
 await wait(20);await f.orders.load(true);await nextTick();
 assert.deepEqual(f.orders.rows.value.map(x=>x.id),['a','b']);
 assert.equal(calls[1].offset,1);assert.equal(f.orders.rows.value[0].items[0].imageUrl,'/image/a');assert.equal(f.orders.counts.value.total,2);
 f.app.scope='active';f.app.status='paid';await wait(20);
 assert.equal(calls.at(-1).offset,0);assert.equal(calls.at(-1).scope,'active');assert.equal(calls.at(-1).status,'paid');assert.equal(f.orders.rows.value.length,1);
 }finally{f.scope.stop()}
});
test('orders ignores late response and cancels pending request on disposal',async()=>{
 let finish,signal;const f=setup({orders:(_,s)=>{signal=s;return new Promise(r=>finish=r)}});
 await wait(20);f.scope.stop();assert.equal(signal.aborted,true);
 finish({items:[item('late')],hasMore:false});await nextTick();await wait(0);
 assert.deepEqual(f.orders.rows.value,[]);
});
test('search debounce sends only latest query and metadata can retry',async()=>{
 const calls=[];let fail=true;const f=setup({orders:async p=>{calls.push(p.q);return {items:[],hasMore:false}},summary:async()=>{if(fail)throw Error('offline');return {total:3}}});
 try {
 await wait(20);assert.equal(f.orders.metadataError.value,'offline');
 f.app.q='mac';await nextTick();f.app.q='macbook';await nextTick();await wait(280);
 assert.deepEqual(calls,['','macbook']);
 fail=false;await f.orders.loadMetadata();await nextTick();assert.equal(f.orders.metadataError.value,'');assert.equal(f.orders.counts.value.total,3);
 }finally{f.scope.stop()}
});

test('filter change invalidates old results before the debounce expires', async () => {
 let resolveOld, oldSignal;
 const calls = [];
 const f = setup({ orders: (params, signal) => {
  calls.push(params.q);
  if (params.q) return Promise.resolve({items:[item('new')],hasMore:false});
  oldSignal = signal;
  return new Promise(resolve => resolveOld = resolve);
 }});
 try {
  await wait(20);
  f.app.q = 'MacBook';
  assert.equal(oldSignal.aborted, true);
  resolveOld({items:[item('old')],hasMore:true});
  await nextTick(); await wait(0);
  assert.deepEqual(f.orders.rows.value, []);
  assert.equal(f.orders.data.value, null);
  await wait(280);
  assert.deepEqual(calls, ['', 'MacBook']);
  assert.deepEqual(f.orders.rows.value.map(row => row.id), ['new']);
 } finally { f.scope.stop(); }
});

test('order list renders before optional thumbnails, then applies each completed image', async () => {
 const detail = new Map();
 const f = setup({
  orders: async () => ({items:[{id:'a'}, {id:'b'}],hasMore:false}),
  order: (id) => new Promise(resolve => detail.set(id, resolve)),
 });
 try {
  await wait(20);
  assert.deepEqual(f.orders.rows.value.map(row => row.id), ['a', 'b']);
  assert.equal(f.orders.loading.value, false);
  assert.equal(f.orders.rows.value[0].items, undefined);
  detail.get('a')(item('a'));
  await nextTick(); await wait(0);
  assert.equal(f.orders.rows.value[0].items[0].imageUrl, '/image/a');
  assert.equal(f.orders.rows.value[1].items, undefined);
 } finally { f.scope.stop(); }
});

test('invalid list adaptation becomes a retryable resource error', async () => {
 let bad = true;
 const f = setup({orders: async () => ({items:[bad ? {id:'a',items:[null]} : item('a')],hasMore:false})});
 try {
  await wait(20);
  assert.match(f.orders.error.value, /Некорректные данные заказа/);
  assert.deepEqual(f.orders.rows.value, []);
  bad = false;
  await f.orders.load(); await nextTick();
  assert.equal(f.orders.error.value, '');
  assert.equal(f.orders.rows.value[0].id, 'a');
 } finally { f.scope.stop(); }
});

test('retry after an append error preserves earlier pages and repeats the offset', async () => {
 const offsets = [];
 let fail = true;
 const f = setup({ orders: async ({offset}) => {
   offsets.push(offset);
   if (offset && fail) throw Error('offline');
   return {items:[item(offset ? 'b' : 'a')], hasMore:!offset};
 }});
 try {
   await wait(20); await f.orders.load(true);
   fail = false; await f.orders.retry(); await nextTick();
   assert.deepEqual(offsets,[0,1,1]);
   assert.deepEqual(f.orders.rows.value.map(o => o.id),['a','b']);
 } finally { f.scope.stop(); }
});
