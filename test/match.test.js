import test from 'node:test';
import assert from 'node:assert/strict';
import { findItems, itemById, normalize } from '../src/lib/match.js';
import { categoryOf } from '../src/lib/categories.js';

test('查询词去空白、全角转半角、不分大小写', () => {
  assert.equal(normalize(' 充 电 宝 '), '充电宝');
  assert.equal(normalize('ＡＢＣ'), 'abc');
});

test('名称优先于别名，前缀优先于包含', () => {
  assert.deepEqual(findItems('电池').map((i) => i.id), ['it-007']);
  assert.deepEqual(findItems('移动电源').map((i) => i.id), ['it-026']);
  assert.deepEqual(findItems('瓶').map((i) => i.id), ['it-001', 'it-005']);
  assert.deepEqual(findItems('外卖盒').map((i) => i.id), ['it-022']);
});

test('空查询和查不到都返回空列表', () => {
  assert.deepEqual(findItems(''), []);
  assert.deepEqual(findItems('不存在的东西'), []);
});

test('按编号取物品，找不到时抛错', () => {
  assert.equal(itemById('it-019').category, 'residual');
  assert.throws(() => itemById('it-999'), /it-999/);
  assert.throws(() => categoryOf('metal'), /metal/);
});
