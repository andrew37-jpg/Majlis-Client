import { baseOrder } from "./fixtures/base-order.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import { effectScope } from 'vue';
import { useResource } from '../app/composables/useResource.ts';
import { orderArrival } from '../app/services/order-dates.ts';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
test('arrival distinguishes buyer delivery from Moscow and respects pending plan', () => {
 const o={ ...baseOrder, expectedFrom:'2026-12-03',expectedTo:'2026-12-03',delivery:{city:'Иваново'}};
 assert.equal(orderArrival(o).label,'3 дек'); assert.equal(orderArrival(o).caption,'плановое поступление в Москву');
 const buyer={...o,delivery:{city:'Иваново',expectedFrom:'2026-12-05',expectedTo:'2026-12-07'}};
 assert.equal(orderArrival(buyer).label,'5–7 дек'); assert.match(orderArrival(buyer).caption,/Иваново/);
 assert.equal(orderArrival({...o,supplyPlanPending:true}).from,null);
 assert.equal(orderArrival({...buyer,supplyPlanPending:true}).label,'5–7 дек');
 assert.equal(orderArrival({...o,expectedFrom:'invalid'}).from,null);
 assert.equal(orderArrival({...buyer,delivery:{expectedFrom:'2026-12-08',expectedTo:'2026-12-01'}}).label,'3 дек');
});
test('background reads retain UI, deduplicate, preserve data on network error and clear denied access',async()=>{
 const scope=effectScope(); let calls=0; let response=()=>Promise.resolve('initial');
 const resource=scope.run(()=>useResource(async()=>{calls++;return response();}));
 try {
 await resource.load(); const next=deferred(); response=()=>next.promise;
 const work=resource.refresh(); await resource.refresh(); assert.equal(calls,2); assert.equal(resource.loading.value,false);assert.equal(resource.data.value,'initial');
 next.resolve('fresh');await work;assert.equal(resource.data.value,'fresh');
 response=async()=>{throw Error('offline');}; await resource.refresh();assert.equal(resource.data.value,'fresh');assert.equal(resource.refreshError.value,'offline');
 response=async()=>{throw Object.assign(Error('denied'),{status:403});};await resource.refresh();assert.equal(resource.data.value,null);
 } finally { scope.stop(); }
});
test('route change and unmount reject late background responses',async()=>{
 const scope=effectScope(); const slow=deferred(); let signal;
 const r=scope.run(()=>useResource(async(s,id)=>{signal=s;return id==='slow'?slow.promise:id;}));
 await r.load('initial');const work=r.refresh('slow'); await r.load('new');slow.resolve('stale');await work;assert.equal(r.data.value,'new');
 const pending=deferred(); const s2=effectScope(); const r2=s2.run(()=>useResource(async s=>{signal=s;return pending.promise;})); const req=r2.refresh();s2.stop();assert.equal(signal.aborted,true);pending.resolve('late');await req;assert.equal(r2.data.value,null);scope.stop();
});
