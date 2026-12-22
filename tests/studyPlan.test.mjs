import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPlan, calendarFile, onBreak } from '../src/data/studyPlan.js';

const catalog = JSON.parse(fs.readFileSync(new URL('../public/catalog.json', import.meta.url)));
const settings = { startDate: '2026-12-22', endDate: '2027-04-30' };
const holiday = [{ from: '2027-01-10', to: '2027-01-19' }];
const itemsOf = (plan) => plan.days.flatMap((day) => [...day.morning, ...day.night]).map((item) => item.id);
const studyDays = (plan) => plan.days.filter((day) => day.type === 'learn').map((day) => itemsOf({ days: [day] }).join());

test('schedules each item once and finishes on the target date', () => {
  const plan = buildPlan(catalog, settings);
  const ids = itemsOf(plan);
  assert.equal(ids.length, new Set(ids).size);
  assert.equal(plan.endDate, settings.endDate);
});

test('leaves out the old interview problem lists', () => {
  const plan = buildPlan(catalog, settings);
  assert.ok(plan.days.every((day) => day.night.every((item) => !item.topicId.startsWith('problem-bank-'))));
});

test('a holiday moves work later without reshuffling it', () => {
  const plain = buildPlan(catalog, settings);
  const paused = buildPlan(catalog, { ...settings, breaks: holiday });
  assert.deepEqual(studyDays(paused), studyDays(plain));
  assert.equal(paused.endDate, '2027-05-10');
  assert.ok(paused.days.filter((day) => onBreak(holiday, day.date)).every((day) => day.type === 'off' && !day.morning.length && !day.night.length));
});

test('items already done are not planned again', () => {
  const first = itemsOf(buildPlan(catalog, settings))[0];
  assert.ok(!itemsOf(buildPlan(catalog, { ...settings, doneBefore: [first] })).includes(first));
});

test('the calendar file skips holiday dates', () => {
  const file = calendarFile({ ...settings, morningTime: '06:00', nightTime: '21:00', breaks: holiday });
  assert.match(file, /EXDATE:20270110T060000/);
});
