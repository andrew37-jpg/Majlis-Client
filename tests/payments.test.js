import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../app/services/api/client.ts';
import { createHttp } from '../app/services/api/http.ts';
import { paymentState } from '../app/services/payments.ts';
const id = 'a1000000-0000-4000-8000-000000000001';
test('payment POST sends Bearer and exact int64 revision to each documented endpoint', async () => {
  const calls = [];
  const http = createHttp({baseUrl:'https://api.example.test',fetcher:async (url,options)=>{
    calls.push({url,options});
    return new Response(JSON.stringify({id,revision:'9223372036854775806',payment:null}));
  }});
  http.setSession({accessToken:'test-only',expiresAt:'2099-01-01'});
  const api=createApi(http);
  for (const method of ['confirmOrder','preparePayment']) await api[method](id,'9223372036854775805');
  assert.deepEqual(calls.map(c=>c.url),['confirm','payment'].map(p=>`https://api.example.test/api/client/orders/${id}/${p}`));
  for(const {options} of calls){
    assert.equal(options.method,'POST');
    assert.equal(options.headers.Authorization,'Bearer test-only');
    assert.deepEqual(JSON.parse(options.body),{revision:'9223372036854775805'});
  }
  for(const revision of [undefined,null,NaN,1.5,Number.MAX_SAFE_INTEGER+1,'1.2',''])
    await assert.rejects(api.confirmOrder(id,revision));
  assert.equal(calls.length,2);
});
test('payment errors propagate without automatic POST retry or fake success', async()=>{
  for(const status of [400,401,403,404,409,503]){
    let calls=0;
    const api=createApi({request:async()=>{calls++;throw Object.assign(new Error('server'),{status});}});
    await assert.rejects(api.confirmOrder(id,1),e=>e.status===status);
    assert.equal(calls,1);
  }
  for(const data of [null,{}, {id,revision:null},{id:'b1000000-0000-4000-8000-000000000001',revision:1}]){
    const api=createApi({request:async()=>({data})});
    await assert.rejects(api.preparePayment(id,1));
  }
});
const order={ id, statusCode:'awaiting_payment',clientConfirmedAt:'2026-10-22T00:00:00Z',payment:{status:'pending',checkoutUrl:'https://checkout.example.test/pay',expiresAt:'2099-01-01',requiresReview:false}};
test('review, creating, confirmed and expired links cannot open checkout',()=>{
  assert.equal(paymentState(order).checkoutUrl,'https://checkout.example.test/pay');
  for(const patch of [{requiresReview:true},{status:'creating'},{confirmedAt:'2026-10-22T00:00:00Z'},{status:'failed'},{expiresAt:'2000-01-01'},{expiresAt:'invalid'},{checkoutUrl:'javascript:alert(1)'},{checkoutUrl:'http://checkout.example.test'},{checkoutUrl:'https://user:pass@example.test'}])
    assert.equal(paymentState({...order,payment:{...order.payment,...patch}}).checkoutUrl,null);
  for(const patch of [{requiresReview:true},{status:'creating'},{confirmedAt:'2026-10-22T00:00:00Z'}])
    assert.equal(paymentState({...order,payment:{...order.payment,...patch}}).canPrepare,false);
  assert.equal(paymentState({...order,payment:{...order.payment,status:'failed'}}).canPrepare,true);
  assert.equal(paymentState({...order,statusCode:'unknown'}).canPrepare,false);
  assert.equal(paymentState({ id, statusCode:'awaiting_confirmation'}).canConfirm,true);
  assert.equal(paymentState({ id, statusCode:'awaiting_confirmation',clientConfirmedAt:'2026-10-22'}).canConfirm,false);
});
