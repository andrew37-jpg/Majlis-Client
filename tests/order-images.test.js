import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrderImageLoader } from '../app/services/chat-order-images.ts';

const tick = () => new Promise(resolve => setImmediate(resolve));
const image = id => ({id,items:[{imageUrl:'/image/'+id}]});

test('thumbnail queue is bounded across appended pages and applies images incrementally', async () => {
 const pending = new Map(), calls = [], applied = [];
 const loader = createOrderImageLoader({order: (id) => {
  calls.push(id);
  return new Promise(resolve => pending.set(id, resolve));
 }}, (id) => applied.push(id));
 try {
  loader.load(Array.from({length:8}, (_, index) => ({id:String(index)})));
  loader.load([{id:'8'},{id:'1'},image('existing')]);
  assert.deepEqual(calls, ['0','1','2','3']);
  pending.get('1')(image('1')); await tick();
  assert.deepEqual(applied, ['1']);
  assert.deepEqual(calls, ['0','1','2','3','4']);
  pending.get('0')(image('0')); await tick();
  assert.deepEqual(applied, ['1','0']);
  assert.equal(calls.filter(id => id === '1').length, 1);
 } finally { loader.clear(); }
});

test('clear cancels active thumbnails, discards queued work and ignores a late result', async () => {
 const pending = [], applied = [];
 const loader = createOrderImageLoader({order: (id, signal) => new Promise(resolve => pending.push({id,signal,resolve}))}, id => applied.push(id));
 loader.load(Array.from({length:5}, (_, index) => ({id:String(index)})));
 loader.clear();
 assert.ok(pending.every(request => request.signal.aborted));
 pending[0].resolve(image('0')); await tick();
 assert.deepEqual(applied, []);
 assert.equal(pending.length, 4);
 loader.load([{id:'new'}]);
 pending.at(-1).resolve(image('new')); await tick();
 assert.deepEqual(applied, ['new']);
 loader.clear();
});

test('failed or mismatched thumbnail does not block the next queued order', async () => {
 const calls = [], applied = [];
 const loader = createOrderImageLoader({order: async id => {
  calls.push(id);
  if (id === '0') throw new Error('offline');
  return image(id === '1' ? 'wrong-order' : id);
 }}, id => applied.push(id));
 loader.load(Array.from({length:6}, (_, index) => ({id:String(index)})));
 await tick();
 assert.equal(calls.length, 6);
 assert.deepEqual(applied.sort(), ['2','3','4','5']);
 loader.clear();
});
