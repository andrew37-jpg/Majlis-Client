import test from 'node:test';
import assert from 'node:assert/strict';
import { activeOrders } from '../app/services/active-orders.ts';
import { createChatSender } from '../app/services/chat.ts';
import { createPinia, setActivePinia } from 'pinia';
import { useHaptics } from '../app/stores/haptics.ts';
test('calendar loads every page and deduplicates boundary rows', async () => {
 const offsets=[];
 const result=await activeOrders({orders:async ({offset})=>{offsets.push(offset);return offset===0?{items:[{id:'a'},{id:'b'}],hasMore:true}:{items:[{id:'b'},{id:'c'}],hasMore:false}}});
 assert.deepEqual(offsets,[0,2]); assert.deepEqual(result.items.map(x=>x.id),['a','b','c']);
});
test('calendar rejects stalled pages and respects cancellation',async()=>{
 await assert.rejects(activeOrders({orders:async()=>({items:[],hasMore:true})}));
 const c=new AbortController();c.abort();await assert.rejects(activeOrders({orders:()=>assert.fail()},c.signal),{name:'AbortError'});
});
test('send retries retain idempotency key and reject simultaneous submissions',async()=>{
 let release;const keys=[];let first=true;const send=createChatSender(async(id,text,key)=>{keys.push(key);if(first){first=false;await new Promise(r=>release=r);throw new Error('offline')}return {id}},()=> 'stable-key');
 const pending=send('a','hello');await assert.rejects(send('a','hello'));release();await assert.rejects(pending);await send('a','hello');assert.deepEqual(keys,['stable-key','stable-key']);
});
test('success haptics are not suppressed by preceding tap; reset disables feedback',()=>{
 const calls=[];globalThis.window={Telegram:{WebApp:{initData:'test',HapticFeedback:{impactOccurred:x=>calls.push(x),notificationOccurred:x=>calls.push(x)}}}};globalThis.localStorage={getItem:()=> '1'};
 try{setActivePinia(createPinia());const h=useHaptics();h.bind('a','telegram');h.play();h.play('success');assert.deepEqual(calls,['light','success']);h.reset();h.play();assert.equal(calls.length,2)}finally{delete globalThis.window;delete globalThis.localStorage}
});
