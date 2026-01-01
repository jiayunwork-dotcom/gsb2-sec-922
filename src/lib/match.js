import { ITEMS } from '../data/items.js';

// 物品查询的匹配与排序，搜索 Worker 和单测共用。
// 排序：名称完全相同 > 名称前缀 > 名称包含 > 别名完全相同 > 别名包含；同档按名称长度、再按编号。

const RANK = { exact: 0, prefix: 1, contains: 2, aliasExact: 3, aliasContains: 4 };

export function normalize(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function rankOf(item, query) {
  const name = normalize(item.name);
  if (name === query) return RANK.exact;
  if (name.startsWith(query)) return RANK.prefix;
  if (name.includes(query)) return RANK.contains;
  const aliases = item.aliases.map(normalize);
  if (aliases.includes(query)) return RANK.aliasExact;
  if (aliases.some((alias) => alias.includes(query))) return RANK.aliasContains;
  return null;
}

export function findItems(rawQuery, items = ITEMS, limit = 10) {
  const query = normalize(rawQuery);
  if (!query) {
    return [];
  }
  return items
    .map((item) => ({ item, rank: rankOf(item, query) }))
    .filter((entry) => entry.rank !== null)
    .sort((a, b) => a.rank - b.rank || a.item.name.length - b.item.name.length || a.item.id.localeCompare(b.item.id))
    .slice(0, limit)
    .map((entry) => entry.item);
}

export function itemById(id, items = ITEMS) {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) {
    throw new Error(`没有编号为 ${id} 的物品`);
  }
  return item;
}
