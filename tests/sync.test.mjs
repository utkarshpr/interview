import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeStores, clean } from '../src/sync/merge.js';
import { syncOnce } from '../src/sync/engine.js';

const start = () => ({ activeProfileId: 'local-default', profiles: [{ id: 'local-default', name: 'Me', completed: ['a'], itemData: {}, todos: [{ id: 't1', text: 'Old', done: false }], sessions: [] }] });

function makeCloud() {
  let row = null, version = 0;
  return {
    peek: () => row?.payload,
    async stamp() { return row?.stamp ?? null; },
    async read() { return row && clean(row); },
    async write(payload, expected) {
      if ((row?.stamp ?? null) !== expected) return null;
      row = { payload: clean(payload), stamp: String(++version) };
      return row.stamp;
    },
  };
}

function device(cloud, data = start()) {
  let store = data, saved = { base: undefined, stamp: null };
  return {
    get me() { return store.profiles[0]; },
    memory: { load: () => saved, save: (base, stamp) => { saved = { base: clean(base), stamp }; }, backup() {} },
    edit(change) { store = clean(store); change(store.profiles[0]); },
    sync() { return syncOnce({ cloud, memory: this.memory, getLocal: () => store, applyLocal: (update) => { store = update(store); } }); },
  };
}

async function pair() {
  const cloud = makeCloud(), phone = device(cloud), laptop = device(cloud);
  await phone.sync(); await laptop.sync();
  return { cloud, phone, laptop };
}

test('work done on both devices is all kept', async () => {
  const { phone, laptop } = await pair();
  phone.edit((p) => { p.completed.push('phone'); p.itemData.q1 = { note: 'from phone' }; p.todos.push({ id: 't2', text: 'Phone', done: false }); });
  laptop.edit((p) => { p.completed.push('laptop'); p.itemData.q2 = { note: 'from laptop' }; p.sessions.push({ endedAt: 5, minutes: 30 }); });
  await phone.sync(); await laptop.sync(); await phone.sync();
  for (const d of [phone, laptop]) {
    assert.deepEqual([...d.me.completed].sort(), ['a', 'laptop', 'phone']);
    assert.equal(d.me.itemData.q1.note, 'from phone');
    assert.equal(d.me.itemData.q2.note, 'from laptop');
    assert.equal(d.me.todos.length, 2);
    assert.equal(d.me.sessions.length, 1);
  }
});

test('unticking and deleting reach the other device', async () => {
  const { phone, laptop } = await pair();
  phone.edit((p) => { p.completed = []; p.todos = []; });
  await phone.sync(); await laptop.sync();
  assert.deepEqual(laptop.me.completed, []);
  assert.deepEqual(laptop.me.todos, []);
});

test('an edit beats a delete, so nothing typed is lost', async () => {
  const { phone, laptop } = await pair();
  phone.edit((p) => { p.todos = []; });
  laptop.edit((p) => { p.todos[0].text = 'Rewritten'; });
  await phone.sync(); await laptop.sync();
  assert.equal(laptop.me.todos[0].text, 'Rewritten');
});

test('a new, empty device takes the cloud copy', async () => {
  const cloud = makeCloud(), laptop = device(cloud);
  laptop.edit((p) => { p.name = 'Real name'; p.completed.push('b'); });
  await laptop.sync();
  const fresh = device(cloud, { activeProfileId: 'local-default', profiles: [{ id: 'local-default', name: 'My learning plan', completed: [], itemData: {}, sessions: [] }] });
  await fresh.sync();
  assert.equal(fresh.me.name, 'Real name');
  assert.deepEqual(fresh.me.completed, ['a', 'b']);
});

test('nothing is written when nothing changed, and a change made mid-sync survives', async () => {
  const { cloud, phone, laptop } = await pair();
  const before = await cloud.stamp();
  await phone.sync(); await laptop.sync();
  assert.equal(await cloud.stamp(), before);

  laptop.edit((p) => p.completed.push('laptop'));
  await laptop.sync();
  const read = cloud.read;
  cloud.read = async () => { const row = await read(); phone.edit((p) => p.completed.push('typed-meanwhile')); return row; };
  await phone.sync();
  cloud.read = read;
  await phone.sync();
  assert.ok(phone.me.completed.includes('typed-meanwhile'));
  assert.ok(phone.me.completed.includes('laptop'));
  assert.ok(cloud.peek().profiles[0].completed.includes('typed-meanwhile'));
});

test('lists without identities are not scrambled', () => {
  const merged = mergeStores({ points: [[0, 0]] }, { points: [[0, 0], [1, 1]] }, { points: [[0, 0], [2, 2]] });
  assert.deepEqual(merged.points, [[0, 0], [1, 1]]);
});

test('upgrading a synced device does not bring back something just unticked', async () => {
  const cloud = makeCloud();
  await device(cloud).sync();
  const upgraded = device(cloud);
  upgraded.memory.lastSynced = () => new Date(Date.now()).toISOString();
  const read = cloud.read;
  cloud.read = async () => ({ ...(await read()), stamp: '2020-01-01T00:00:00Z' });
  const write = cloud.write;
  cloud.write = (payload) => write(payload, '1');
  upgraded.edit((p) => { p.completed = []; });
  await upgraded.sync();
  assert.deepEqual(upgraded.me.completed, []);
  assert.deepEqual(cloud.peek().profiles[0].completed, []);
});
