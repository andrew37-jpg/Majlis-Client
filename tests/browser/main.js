// Isolated test application. Never imported by Nuxt, never calls a real server.
import { createApp, h, ref } from 'vue';
import { createPinia } from 'pinia';
import { createRouter,createWebHistory,RouterView,RouterLink } from 'vue-router';
import Layout from '~/layouts/default.vue';
import Home from '~/pages/index.vue';
import Orders from '~/pages/orders/index.vue';
import Order from '~/pages/orders/[id].vue';
import Profile from '~/pages/profile.vue';
import Manager from '~/pages/manager.vue';
import Catalog from '~/pages/catalog.vue';
import Result from '~/components/ResultScreen.vue';
import {createHttp} from '~/services/api/http.js';
import {createApi} from '~/services/api/client.js';
import '~/styles/tokens.css';import '~/styles/app.css';
const scenario = new URL(location.href).searchParams.get('case') || 'data';
const calls=ref(0);
const id='a1000000-0000-4000-8000-000000000001';
const dto={id,number:'TEST-ONLY',previewName:'Тестовый ответ API',statusName:'Статус из API',paymentStatus:'unknown-code',isCompleted:false,currency:'RUB',total:null,itemCount:1,quantityCount:1,expectedFrom:null,expectedTo:null,items:[{id,name:'Позиция тестового ответа',quantity:1,lineAmount:null}],history:[],delivery:null};
if ((scenario.startsWith('payment') || scenario.startsWith('flow') || scenario.startsWith('cdek'))) Object.assign(dto, {
 revision: '1', statusCode: 'awaiting_confirmation', clientConfirmedAt: null, payment: null,
 subtotal: '1200', total: '1400', deliveryAmount: '200', paid: '0', refunded: '0', netPaid: '0',
 delivery: { recipientName: 'Тестовый получатель', city: 'Тестовый город' },
 items: [{id, name: 'Тестовая позиция для проверки оплаты', quantity: 1, lineAmount: '1200'}]
});
if (scenario.startsWith('flow')) dto.requiresDeliverySelection=true;
if (scenario.startsWith('cdek')) Object.assign(dto, {requiresDeliverySelection:false, delivery:{recipientName:'Тестовый получатель', method:'cdek_pickup', pickupCode:'MSK93', city:null,address:null,pickupName:null}});
if (scenario === 'cdek-confirmed') Object.assign(dto,{statusCode:'awaiting_payment',clientConfirmedAt:'2026-10-23T08:00:00Z'});
if(scenario==='cdek-paid') dto.payment={confirmedAt:'2026-10-23T08:00:00Z',amount:'1400',currency:'RUB',status:'paid'};
const chatRows=[{id,orderId:id,sequence:'1',authorRole:'manager',authorName:'Тестовый менеджер',text:'Тестовое сообщение менеджера',createdAt:'2026-10-23T08:00:00Z',status:'sent'}];
if(scenario==='chat-long') {
 chatRows.splice(0,chatRows.length,...Array.from({length:120},(_,i)=>({...chatRows[0],id:`a1000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,sequence:String(i+1),text:`Сообщение длинной переписки ${i+1}`})));
}
let readSequence='0';
const json=(v,status=200,headers={})=>new Response(JSON.stringify(v),{status,headers});
const fetcher=async(url,opts)=>{
  calls.value++;
  await new Promise((resolve,reject)=>{const t=setTimeout(resolve,100);opts.signal?.addEventListener('abort',()=>{clearTimeout(t);reject(new DOMException('Aborted','AbortError'));},{once:true});});
  if(url.includes('/auth/client/'))return json({accessToken:'isolated-test',expiresAt:'2099-01-01',orderId:scenario.startsWith('flow-link')?id:null});
  if(url.endsWith('/profile'))return json({user:{id,displayName:null,providerUserId:null},accounts:[]});
  if(scenario==='network')throw new TypeError('test network');
  if(/^\d{3}$/.test(scenario))return json({},Number(scenario));
  if(url.endsWith('/logout'))return new Response(null,{status:204});
  if(url.endsWith('/summary') && scenario==='profile-summary-error')return json({},503);
  if(url.endsWith('/summary'))return json({total:scenario==='empty'?0:1,active:scenario==='empty'?0:1,completed:0});
  if(url.endsWith('/accounts')||url.endsWith('/order-statuses'))return json([]);
  if(url.includes('/orders?'))return json(scenario==='empty'?[]:[dto],200,{'X-Total-Count':scenario==='empty'?'0':'1','X-Has-More':'false'});
  if(url.includes('/shipping/cdek/pickup-points/')) {
    if (scenario === 'cdek-404') return json({},404);
    if (scenario === 'cdek-503') return json({},503);
    return json({code:'MSK93',city:'Москва',address:'ул. Тестовая, 1',addressFull:'Москва, ул. Тестовая, 1',workTime:'10:00–20:00'});
  }
  if(url.endsWith('/delivery') && opts.method==='PUT') {
    const body=JSON.parse(opts.body); dto.requiresDeliverySelection=false; dto.revision='2';
    dto.delivery={recipientName:'Тестовый получатель',method:body.method,pickupCode:body.pickupCode||null,city:body.method==='ivanovo_office'?'Иваново':null,address:body.method==='ivanovo_office'?'Офис MAJLIS':null}; return json(dto);
  }
  if(url.includes('/chat/messages') && opts.method==='POST') {
    const m={...chatRows[0],id:'b1000000-0000-4000-8000-000000000002',sequence:'2',authorRole:'client',authorName:'Тестовый клиент',text:JSON.parse(opts.body).text};chatRows.push(m);return json(m,201);
  }
  if(url.includes('/chat/messages?')) {
    const after=new URL(url).searchParams.get('after');
    const remaining=chatRows.filter(m=>BigInt(m.sequence)>BigInt(after)); const page=remaining.slice(0,50);
    return json({items:page,nextAfter:page.at(-1)?.sequence||after,hasMore:remaining.length>page.length,unreadCount:readSequence==='0'?1:0,lastReadSequence:readSequence,canSend:scenario!=='flow-closed'});
  }
  if(url.endsWith('/chat/read')) {readSequence=JSON.parse(opts.body).throughSequence;return json({lastReadSequence:readSequence,unreadCount:0});}
  if(url.endsWith('/tracking'))return json({available:false,carrier:null,number:null,url:null});
  if(url.includes('/requests?'))return json([]);
  if(url.endsWith('/requests')&&opts.method==='POST')return json({id,orderId:id,status:'open',message:JSON.parse(opts.body).message},201);
  if ((url.endsWith('/confirm') || url.endsWith('/payment')) && opts.method === 'POST') {
    if (scenario === 'payment-conflict') return json({}, 409);
    Object.assign(dto, { revision: '2', statusCode: 'awaiting_payment', clientConfirmedAt: '2026-10-22T00:00:00Z',
      payment: { status: scenario === 'payment-creating' ? 'creating' : 'pending', amount: '1200', currency: 'RUB',
        requiresReview: scenario === 'payment-review', checkoutUrl: 'https://checkout.example.test/test-only', expiresAt: '2099-01-01' } });
    return json(dto);
  }
  if(url.endsWith('/'+id))return json(dto);
  return json({},404);
};
window.Telegram={WebApp:{initData:'isolated=signed-test-only'}};
const http=createHttp({baseUrl:'https://test-only.invalid',fetcher,onUnauthorized:()=>window.dispatchEvent(new Event('majlis:unauthorized'))});
const router=createRouter({history:createWebHistory(),routes:[{path:'/',component:Home},{path:'/orders',component:Orders},{path:'/orders/:id',component:Order},{path:'/profile',component:Profile},{path:'/manager',component:Manager},{path:'/catalog',component:Catalog},{path:'/:pathMatch(.*)*',component:Result}]});
const app=createApp({setup(){return()=>h('div',[
 h('aside',{style:'position:relative;z-index:1000;background:#fff;color:#111;padding:8px;font:12px sans-serif'},[
  'Изолированный тест API · запросов: '+calls.value+' ',h('select',{'aria-label':'Тестовый ответ',value:scenario,onChange:e=>{location.href=location.pathname+'?case='+e.target.value}},['data','empty','network','401','403','404','500'].map(v=>h('option',{value:v},v)))]),
 h(Layout,null,{default:()=>h(RouterView)})]);}});
app.provide('test-nuxt',{$client:{configError:'',service:createApi(http)}});
app.use(createPinia());app.use(router);app.component('NuxtLink',RouterLink);app.mount('#app');
