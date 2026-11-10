import test from 'node:test';import assert from 'node:assert/strict';import {createApi} from '../app/services/api/client.ts';import {catalogProduct} from '../app/services/adapters/catalog.ts';
const id='11111111-1111-4111-8111-111111111111';
const dto={id,name:'Товар API',currency:'KWD',unitPrice:'9007199254740993.1234',priceOnRequest:false,images:[],options:{memory:[{value:'Объём API',unitPrice:'1.123456'}],color:['Цвет API']},attributes:{Размер:'Из API'},selectableVariants:[]};
test('catalog sends only documented filters and keeps exact server prices',async()=>{const calls=[];const api=createApi({request:async(path,options)=>{calls.push({path,options});return {data:{items:[dto],totalCount:'1',limit:'20',offset:'0',hasMore:false}}}});const page=await api.products({q:'Pro',sort:'price_asc',limit:20,offset:0});assert.match(calls[0].path,/\/api\/client\/products\?/);assert.match(calls[0].path,/sort=price_asc/);assert.equal(catalogProduct(page.items[0]).price,'9007199254740993.1234');assert.equal(catalogProduct(dto).memories[0].price,'1.123456');assert.equal(catalogProduct(dto).delivery,undefined);assert.equal(catalogProduct(dto).colors[0].hex,undefined);assert.equal(catalogProduct({...dto,priceOnRequest:true}).price,null);assert.equal(calls.length,1)});
test('catalog rejects unknown sorting, malformed paging and wrong product identity',async()=>{let calls=0;let response={items:[],totalCount:0,limit:20,offset:0,hasMore:true};const api=createApi({request:async()=>{calls++;return {data:response}}});assert.throws(()=>api.products({sort:'guessed'}));assert.equal(calls,0);await assert.rejects(api.products(),/страницу/);response={...dto,id:'22222222-2222-4222-8222-222222222222'};await assert.rejects(api.product(id),/другой товар/)});

test('malformed nested catalog data is rejected before rendering list or detail', async () => {
  const malformed = [
    { options: { memory: [null], color: [] } },
    { options: { memory: [{ value: '256', unitPrice: {} }], color: [] } },
    { options: { memory: [], color: [null] } },
    { images: [null] },
    { images: [{ position: 'first', contentUrl: '/image', thumbnailUrl: '/thumb' }] },
    { images: [{ position: 0, contentUrl: null, thumbnailUrl: '/thumb' }] },
    { unitPrice: 'NaN' },
    { description: {} },
    { selectableVariants: [null] },
    { attributes: { memory: {} } },
  ];
  for (const fields of malformed) {
    const value = { ...dto, ...fields };
    const api = createApi({ request: async (path) => ({ data: path.includes('?')
      ? { items: [value], totalCount: 1, limit: 20, offset: 0, hasMore: false }
      : value }) });
    await assert.rejects(api.products(), /некорректный товар/);
    await assert.rejects(api.product(id), /некорректный товар/);
  }
});

test('valid image order and nullable display fields retain existing catalog presentation', async () => {
  const value = { ...dto, description: null, categoryName: null, priceLabel: null,
    images: [
      { position: '2', contentUrl: '/back', thumbnailUrl: '/back-thumb' },
      { position: 0, contentUrl: '/front', thumbnailUrl: '/front-thumb' },
    ],
  };
  const api = createApi({ request: async () => ({ data: value }) });
  const product = catalogProduct(await api.product(id));
  assert.equal(product.image, '/front-thumb');
  assert.deepEqual(product.photos, ['/front', '/back']);
  assert.equal(value.images[0].position, '2'); // Sorting must not mutate API data.
  assert.equal(product.price, dto.unitPrice);
  assert.equal(product.description, '');
});

test("catalog rejects a repeated first page returned for a later offset", async () => {
 const api = createApi({request: async () => ({data:{items:[dto],totalCount:2,limit:1,offset:0,hasMore:true}})});
 await assert.rejects(api.products({limit:1,offset:1}), /страницу/);
});
