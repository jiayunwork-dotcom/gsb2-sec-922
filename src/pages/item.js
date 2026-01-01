import { itemById } from '../lib/match.js';
import { categoryOf } from '../lib/categories.js';

const id = new URLSearchParams(location.search).get('id');
const item = itemById(id);
const category = categoryOf(item.category);

document.title = `${item.name} - 垃圾分类小助手`;
document.getElementById('item').innerHTML = `
  <h1>${item.name}</h1>
  <p>属于<strong style="color:${category.color}">${category.label}</strong>，投到${category.bin}。</p>
`;

// 投放提示和下一次收运时间按需加载，大多数人只看分类结果。
document.getElementById('show-tips').addEventListener('click', async () => {
  const { renderTips } = await import('./tips.js');
  const section = document.getElementById('tips');
  section.innerHTML = renderTips(item, localStorage.getItem('estate') || 'east-garden', new Date());
  section.hidden = false;
});
