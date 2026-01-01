import { categoryOf } from '../lib/categories.js';
import { routeOf, weekTable } from '../lib/week.js';

// 一周收运表：表格给页面用，文字版方便志愿者复制到楼道群。

export function renderWeek(estateKey) {
  const rows = weekTable(estateKey)
    .map((row) => `<tr><td>${row.weekday}</td><td>${row.time}</td><td>${categoryOf(row.category).label}</td></tr>`)
    .join('');
  return `<thead><tr><th>星期</th><th>时间</th><th>分类</th></tr></thead><tbody>${rows}</tbody>`;
}

export function weekText(estateKey) {
  const route = routeOf(estateKey);
  const byDay = new Map();
  for (const row of weekTable(estateKey)) {
    const line = `${row.time} ${categoryOf(row.category).label}`;
    byDay.set(row.weekday, [...(byDay.get(row.weekday) || []), line]);
  }
  const lines = [...byDay].map(([weekday, items]) => `${weekday}：${items.join('，')}`);
  return [`【${route.name}收运时间】`, ...lines].join('\n');
}
