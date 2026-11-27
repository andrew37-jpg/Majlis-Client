import test from 'node:test';
import assert from 'node:assert/strict';
import { errorInfo } from '../app/utils/errors.ts';
import { createApi } from '../app/services/api/client.ts';
import { createCatalogApi } from '../app/services/api/catalog.ts';

test('unknown thrown values cannot break UI error handling', () => {
  for (const value of [null, undefined, 42, 'offline', [], {message: 12}]) {
    const info = errorInfo(value);
    assert.equal(typeof info.message, 'string');
    assert.ok(info.message.length);
  }
});
test('typed error boundary preserves aborts, conflicts and field errors', () => {
  assert.equal(errorInfo(new DOMException('Aborted', 'AbortError')).name, 'AbortError');
  const details = {phone:['Неверный номер']};
  assert.deepEqual(errorInfo({message:'Заказ изменён',status:409,errors:details}), {
    name:'',message:'Заказ изменён',status:409,errors:details,
  });
});
test('TypeScript contracts do not replace runtime order validation', async () => {
  for (const data of [null, {}, [null], [{id:'invalid'}]]) {
    const api = createApi({request:async()=>({data,headers:new Headers(),status:200})});
    await assert.rejects(api.orders({scope:'all'}));
  }
});
test('catalog rejects malformed external product data after migration', async () => {
  for (const data of [null, [], {id:'invalid',name:'Phone'}]) {
    const api = createCatalogApi({request:async()=>({data,headers:new Headers(),status:200})});
    await assert.rejects(api.product('c1000000-0000-4000-8000-000000000001'));
  }
});

test('order reads reject a different identity and malformed nested DTOs', async () => {
 const id = 'a1000000-0000-4000-8000-000000000001';
 const invalid = [
  {id:'a1000000-0000-4000-8000-000000000002'},
  {id,items:[null]}, {id,items:[{name:{text:'invalid'}}]},
  {id,items:[{selectedOptions:{color:42}}]},
  {id,statusHistory:[null]}, {id,statusHistory:[{statusCode:"customs",changedAt:42}]},
  {id,payment:{requiresReview:'false'}}, {id,delivery:{events:[null]}},
 ];
 for (const data of invalid) {
  const api = createApi({request:async()=>({data,headers:new Headers(),status:200})});
  await assert.rejects(api.order(id), error => error.status === 502);
 }
 const api = createApi({request:async()=>({data:[{id,items:[null]}],headers:new Headers(),status:200})});
 await assert.rejects(api.orders({scope:'all'}), error => error.status === 502);
});

test('order validation preserves optional/null data, unknown statuses and exact money strings', async () => {
 const id = 'a1000000-0000-4000-8000-000000000001';
 for (const data of [
  {id},
  {id,total:null,itemCount:null,quantityCount:null,statusHistory:null,delivery:null,payment:null},
  {id,total:'9007199254740993.01',statusCode:'future_backend_status',items:[{imageUrl:null,productId:null,unitPrice:null}]},
 ]) {
  const api = createApi({request:async()=>({data,headers:new Headers(),status:200})});
  assert.deepEqual(await api.order(id), data);
 }
});
