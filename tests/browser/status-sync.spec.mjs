import { test, expect } from '@playwright/test';
import { mockApi } from './api.mjs';
async function setup(context) {
 const api=await mockApi(context);
 Object.assign(api.order,{statusCode:'received_moscow',paymentStatus:'paid',expectedFrom:'2026-12-03',expectedTo:'2026-12-03',supplyPlanPending:false,delivery:{carrier:'cdek'},statusHistory:[{statusCode:'purchased_us',changedAt:'2026-11-01T10:00:00Z'}]});
 api.order.payment.status='succeeded';return api;
}
for (const [width,height] of [[375,812],[768,1024],[1440,900]]) test(`tracker and dates ${width}`,async({page,context},testInfo)=>{
 const api=await setup(context); const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width,height});await page.goto('/');
 await expect(page.locator('.client-progress .done')).toHaveCount(9);
 await expect(page.locator('.client-progress .current')).toHaveCount(1);
 await expect(page.locator('.home-dates')).toContainText('3');
 await expect(page.locator('.home-date-caption')).toHaveText('плановое поступление в Москву');
 await expect(page.locator('.event-card .event-status')).toHaveText('В Москве');
 await expect(page.locator('.event-card time')).toHaveCount(0);
 await expect(page.locator('.client-progress-caption')).not.toContainText('cdek');
 await page.screenshot({path:testInfo.outputPath(`status-${width}.png`),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(errors).toEqual([]);expect(api.unknown).toEqual([]);
});
test('visible home refreshes current status, rollback and dates without page reload',async({page,context})=>{
 const api=await setup(context);await page.clock.install();await page.goto('/');
 await expect(page.locator('.client-progress .done')).toHaveCount(9);
 await page.evaluate(()=>window.testDocumentMarker='same-document');
 api.order.statusCode='received_us';api.order.statusHistory.push({statusCode:'received_moscow',changedAt:'2026-11-05T10:00:00Z'});
 api.order.delivery={city:'Иваново',carrier:'cdek',expectedFrom:'2026-12-05',expectedTo:'2026-12-07'};
 await page.clock.fastForward(31_000);
 await expect(page.locator('.client-progress .done')).toHaveCount(1);
 await expect(page.locator('.home-status-stage')).toContainText('2 из 10');
 await expect(page.locator('.home-order-rows')).toContainText('Склад США');
 await expect(page.locator('.home-dates')).toContainText('5–7');
 await expect(page.locator('.home-date-caption')).toContainText('Иваново');
 expect(await page.evaluate(()=>window.testDocumentMarker)).toBe('same-document');
 api.listError=500;await page.clock.fastForward(31_000);
 await expect(page.getByText('Не удалось обновить заказы.',{exact:false})).toBeVisible();
 await expect(page.locator('.client-progress .done')).toHaveCount(1);
 api.listError=0;api.order.statusCode='customs';await page.getByRole('button',{name:'Повторить',exact:true}).click();
 await expect(page.locator('.client-progress .done')).toHaveCount(8);
});
test('chat status refresh retains draft and navigation stops order polling',async({page,context})=>{
 const api=await setup(context);await page.clock.install();await page.goto(`/chats?order=${api.order.id}`);
 await expect(page.locator('.chat-context-facts b')).toHaveText('В Москве');
 const input=page.getByPlaceholder('Сообщение');await input.fill('Черновик не отправлять');
 api.order.statusCode='customs';await page.clock.fastForward(31_000);
 await expect(page.locator('.chat-context-facts b')).toHaveText('Таможня в России');
 await expect(input).toHaveValue('Черновик не отправлять');
 await page.locator('.chat-context').click();
 await expect(page.locator('.detail-event')).toContainText('Таможня в России');
 api.order.statusCode='received_us';await page.clock.fastForward(31_000);
 await expect(page.locator('.detail-event')).toContainText('Склад США');
 await page.goto('/open-order');const reads=api.reads;await page.clock.fastForward(61_000);expect(api.reads).toBe(reads);
 expect(api.calls.filter(c=>c.method==='POST'&&!c.path.startsWith('/api/auth/'))).toEqual([]);
});
test('all approved stages progress, hidden screen pauses and return events deduplicate',async({page,context})=>{
 const api=await setup(context);await page.clock.install();await page.goto('/');
 await expect(page.locator('.client-progress .done')).toHaveCount(9);
 const codes=['purchased_us','received_us','international_carrier','departed_us','in_transit_turkey','arrived_istanbul','processing_turkey','departed_turkey','customs','received_moscow'];
 for (let index=0; index<codes.length; index++) {
   api.order.statusCode=codes[index];await page.clock.fastForward(31_000);
   await expect(page.locator('.client-progress .done')).toHaveCount(index);
   await expect(page.locator('.client-progress i').nth(index)).toHaveClass('current');
 }
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
 const before=api.reads;await page.clock.fastForward(61_000);expect(api.reads).toBe(before);
 api.order.statusCode='received_us';
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('pageshow'));});
 await expect(page.locator('.client-progress .done')).toHaveCount(1);expect(api.reads).toBe(before+1);
});
for (const [code,label,paid] of [
 ['awaiting_confirmation','Ожидает подтверждения',false],
 ['awaiting_payment','Ожидание оплаты',false],
 ['confirmed','Заказ подтверждён',true],
]) test(`pre-supply status ${code}`,async({page,context})=>{
 const api=await setup(context);
 Object.assign(api.order,{statusCode:code,paymentStatus:paid?'paid':'unpaid',clientConfirmedAt:code==='awaiting_confirmation'?null:'2026-11-01T10:00:00Z',statusHistory:[]});
 api.order.payment=paid?{status:'succeeded'}:null;
 await page.goto('/');
 await expect(page.locator('.home-order-rows')).toContainText(label);
 await expect(page.locator('.client-progress .done')).toHaveCount(0);
 if (code==='confirmed') {
   await expect(page.locator('.client-progress')).toHaveClass(/awaiting-supply/);
   await expect(page.locator('.home-status-stage')).toHaveText('Подготовка к поставке');
 } else {
   await expect(page.getByRole('button',{name:'Перейти к оплате',exact:true})).toBeVisible();
   await expect(page.locator('.client-progress')).toHaveCount(0);
 }
 await page.goto(`/orders/${api.order.id}?details=1&history=1`);
 await expect(page.locator('.order-detail')).toBeVisible();
 await page.goto(`/chats?order=${api.order.id}`);
 await expect(page.locator('.chat-context-facts b')).toHaveText(label);
});
