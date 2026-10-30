import test from 'node:test';
import assert from 'node:assert/strict';
import { deliveryMode, deliveryTitle, requiresDeliveryChoice, OFFICE_ADDRESS } from '../app/services/delivery-selection.ts';
test('office pickup needs no CDEK address even with stale required flag', () => {
 const order = { requiresDeliverySelection:true, delivery:{deliveryType:'ivanovo_office'} };
 assert.equal(deliveryMode(order),'office'); assert.equal(requiresDeliveryChoice(order),false);
 assert.equal(deliveryTitle(order),`Самовывоз · ${OFFICE_ADDRESS}`);
});
test('Moscow address uses courier and goes directly to payment', () => {
 const order = { requiresDeliverySelection:true, delivery:{city:'г. Москва',address:'Тестовый адрес'} };
 assert.equal(deliveryMode(order),'courier'); assert.equal(requiresDeliveryChoice(order),false);
 assert.equal(deliveryTitle(order),'Курьер · Тестовый адрес');
 assert.equal(requiresDeliveryChoice({...order,delivery:{city:'Москва'}}),true);
});
test('explicit CDEK selection in Moscow is preserved; other cities use CDEK', () => {
 assert.equal(deliveryMode({delivery:{city:'Москва',deliveryType:'cdek_pickup'}}),'cdek');
 assert.equal(deliveryMode({delivery:{city:'Иваново'}}),'cdek');
 assert.equal(deliveryMode({delivery:{city:'Московская область'}}),'cdek');
 assert.equal(requiresDeliveryChoice({requiresDeliverySelection:true,delivery:{city:'Казань'}}),true);
});
