import { findItems } from '../lib/match.js';

// 物品查询放在 Worker 里，输入时不卡页面。页面发 { seq, query }，这里回 { seq, results }。

self.addEventListener('message', (event) => {
  const { seq, query } = event.data || {};
  const results = findItems(query).map((item) => ({ id: item.id, name: item.name, category: item.category }));
  self.postMessage({ seq, results });
});
