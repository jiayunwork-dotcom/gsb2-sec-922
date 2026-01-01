import test from 'node:test';
import assert from 'node:assert/strict';
import { nextPickup, weekTable, weekdayName } from '../src/lib/week.js';
import { weekText } from '../src/pages/week-table.js';

test('一周表按星期、再按时间排序', () => {
  const rows = weekTable('north-lane');
  assert.deepEqual(rows.slice(0, 2).map((r) => `${r.day} ${r.time} ${r.category}`), ['1 07:00 kitchen', '1 20:00 residual']);
  assert.equal(rows.length, 6 + 2 + 1 + 1);
});

test('下一次收运跨过周末回到下周', () => {
  assert.deepEqual(nextPickup('river-court', 'hazardous', 7, '10:00'), { day: 7, weekday: '周日', time: '09:30', category: 'hazardous' });
  assert.equal(nextPickup('east-garden', 'residual', 5, '19:00').weekday, '周一');
  assert.equal(nextPickup('east-garden', 'residual', 5, '18:59').weekday, '周五');
});

test('非法输入', () => {
  assert.throws(() => weekdayName(0), RangeError);
  assert.throws(() => weekTable('nowhere'), /nowhere/);
});

test('文字版按星期合并', () => {
  const text = weekText('river-court').split('\n');
  assert.equal(text[0], '【滨河苑收运时间】');
  assert.equal(text[2], '周二：08:00 湿垃圾，18:30 干垃圾');
});
