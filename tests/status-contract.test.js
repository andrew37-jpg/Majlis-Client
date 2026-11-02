import test from "node:test";
import assert from "node:assert/strict";
import { createApi } from "../app/services/api/client.ts";
import { adaptOrder } from "../app/services/adapters/order.ts";
import { assertOrderData } from "../app/services/api/order-validation.ts";
import { orderStatuses, supplyStatuses, orderStatus } from "../app/services/order-status.ts";
import { homePresentation } from "../app/services/home-presentation.ts";
import { detailTimeline } from "../app/services/order-detail-presentation.ts";
import { orderProgress, supplyDateParts } from "../app/services/order-presentation.ts";
import { supplyDateLabel, buyerDeliveryDateLabel, supplyOnDay } from "../app/services/order-dates.ts";
import { calendarOrders, makeCalendar } from "../app/utils/calendar.ts";
import { createChatTimeline } from "../app/services/chat-timeline.ts";
import { effectScope, nextTick } from "vue";
import { useOrders } from "../app/composables/useOrders.ts";
const id = "a1000000-0000-4000-8000-000000000001";
const event = (statusCode, changedAt = "2026-10-30T08:00:00Z") => ({statusCode, changedAt});
test("approved supply codes and working-day ranges are local and exact", () => {
  assert.deepEqual(supplyStatuses.map(s => [s.code, ...s.workingDays]), [
    ["purchased_us",1,1],["received_us",2,3],["international_carrier",4,4],
    ["departed_us",5,7],["in_transit_turkey",8,10],["arrived_istanbul",11,11],
    ["processing_turkey",12,14],["departed_turkey",15,17],["customs",18,19],["received_moscow",20,20],
  ]);
  assert.equal(new Set(orderStatuses.map(s => s.code)).size, orderStatuses.length);
});
test("DTO without removed fields adapts and does not trust old server labels", () => {
  const dto={id,statusCode:"customs",statusHistory:[event("customs")],supplyPlanPending:true};
  assertOrderData(dto);
  assert.equal(adaptOrder(dto).statusName,"Таможенное оформление в России");
  assert.equal(adaptOrder({...dto,statusName:"Можно забирать"}).statusName,"Таможенное оформление в России");
  assert.equal(adaptOrder({...dto,statusCode:"unknown"}).statusName,"Статус уточняется");
});
test("statusHistory validates nested types, preserves unknown codes and nullable absence", () => {
  for (const value of [null,[],[event("unknown")]]) assertOrderData({id,statusHistory:value});
  for (const statusHistory of [{},[null],[{statusCode:1,changedAt:"date"}],[{statusCode:"customs"}],[{statusCode:"customs",changedAt:42}]])
    assert.throws(()=>assertOrderData({id,statusHistory}),/некорректные данные/);
  assert.throws(()=>assertOrderData({id,supplyPlanPending:"true"}),/некорректные данные/);
});
test("all transitions including duplicates and unknown codes appear in detail and chat", () => {
  const statusHistory=[event("purchased_us"),event("received_us"),event("purchased_us"),event("purchased_us"),event("future_code")];
  const order={id,statusCode:"future_code",statusHistory};
  const detail=detailTimeline(order),chat=createChatTimeline()([],statusHistory);
  assert.equal(detail.length,5);assert.equal(chat.length,5);
  assert.equal(new Set(detail.map(e=>e.key)).size,5);assert.equal(new Set(chat.map(e=>e.key)).size,5);
  assert.deepEqual(detail.map(e=>e.event.statusCode),statusHistory.map(e=>e.statusCode));
  assert.equal(chat.at(-1).message.text,"Статус уточняется");
});
test("invalid event date remains visible without inventing a date or stage", () => {
  assert.equal(detailTimeline({id,statusHistory:[event("future_code","invalid") ]})[0].date,"—");
});
test("supplyPlanPending hides stale Moscow dates but keeps buyer delivery independent", () => {
  const order={id,expectedFrom:"2026-11-20",expectedTo:"2026-11-21",supplyPlanPending:true,delivery:{expectedFrom:"2026-11-25",expectedTo:"2026-11-27"}};
  assert.equal(supplyDateLabel(order),"Дата рассчитывается");
  assert.equal(supplyDateParts(order).days,undefined);
  assert.equal(buyerDeliveryDateLabel(order),"25–27 нояб");
  assert.equal(supplyOnDay(order,"2026-11-20"),false);
  assert.deepEqual(calendarOrders([order]),[]);
  const planned={...order,supplyPlanPending:false};
  assert.equal(supplyDateLabel(planned),"20–21 нояб");
  assert.equal(supplyOnDay(planned,"2026-11-20"),true);
  const ics=makeCalendar([planned]);
  assert.match(ics,/DTSTART;VALUE=DATE:20261120/);
  assert.match(ics,/Плановое поступление на склад/);
  assert.doesNotMatch(ics,/DTSTART;VALUE=DATE:20261125/);
});
test("skipped steps are not fabricated as completed; return transitions stay current", () => {
  const order={id,statusCode:"received_us",statusHistory:[event("purchased_us"),event("customs"),event("received_us")]};
  const p=orderProgress(order);assert.equal(p.current,1);assert.equal(p.done,2);
  assert.equal(p.steps[2].state,"planned");assert.equal(p.next.key,"international_carrier");
});
test("orders filters work from local statuses while counts fail, without the removed endpoint",async()=>{
  const scope=effectScope();let legacyCalls=0;
  const state=scope.run(()=>useOrders({scope:"all",q:"",status:""},{orders:async()=>({items:[],hasMore:false}),summary:async()=>{throw Error("offline")},statuses:async()=>{legacyCalls++;throw Error("removed")}}));
  try { await new Promise(r=>setTimeout(r,20));await nextTick();assert.equal(legacyCalls,0);assert.ok(state.statuses.some(s=>s.code==="customs"));assert.equal(state.metadataError.value,"offline"); }
  finally { scope.stop(); }
  assert.equal("statuses" in createApi({request(){throw Error("unexpected")},setSession(){},image(){throw Error("unexpected")}}),false);
});

test("unapproved terminal codes do not infer pickup or cancellation from legacy text", () => {
  for (const statusName of ["Можно забирать", "Получен", "Отменён", "Передан в доставку"]) {
    assert.equal(homePresentation({id,statusCode:"fixture_unapproved",statusName,isCompleted:true}).kind,"unknown");
  }
});

 test("confirmed order has a start marker without fabricating supply progress", () => {
  const order = { id, statusCode: "confirmed", statusHistory: [] };
  const progress = orderProgress(order);
  assert.equal(progress.awaitingSupply, true);
  assert.equal(progress.current, -1);
  assert.equal(progress.done, 0);
  assert.equal(progress.total, 10);
  assert.ok(progress.steps.every(step => step.state === "planned"));
  assert.equal(progress.next.key, "purchased_us");
  assert.equal(homePresentation(order).stage, "Подготовка к поставке");
  assert.equal(orderProgress({ ...order, statusCode: "purchased_us" }).awaitingSupply, false);
  assert.equal(orderProgress({ ...order, statusCode: "purchased_us" }).current, 0);
  assert.equal(orderProgress({ ...order, statusCode: "unknown" }).awaitingSupply, false);
});
