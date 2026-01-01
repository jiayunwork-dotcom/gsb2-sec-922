import { ROUTES } from '../data/routes.js';

const select = document.getElementById('estate');
select.innerHTML = Object.entries(ROUTES)
  .map(([key, route]) => `<option value="${key}">${route.name}</option>`)
  .join('');
select.value = localStorage.getItem('estate') || 'east-garden';
select.addEventListener('change', () => localStorage.setItem('estate', select.value));

// 一周的表格和可复制的文字版按需加载。
document.getElementById('show-week').addEventListener('click', async () => {
  const { renderWeek, weekText } = await import('./week-table.js');
  const table = document.getElementById('week');
  table.innerHTML = renderWeek(select.value);
  table.hidden = false;
  const text = document.getElementById('week-text');
  text.textContent = weekText(select.value);
  text.hidden = false;
});
