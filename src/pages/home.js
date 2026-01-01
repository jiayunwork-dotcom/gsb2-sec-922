import { categoryOf } from '../lib/categories.js';

const form = document.getElementById('search');
const input = document.getElementById('query');
const list = document.getElementById('results');
const hint = document.getElementById('hint');

const worker = new Worker(new URL('../workers/search.worker.js', import.meta.url), { type: 'module' });
let latest = 0;

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderResult(result) {
  const category = categoryOf(result.category);
  return `<li>
    <a href="./item.html?id=${encodeURIComponent(result.id)}">${escapeHtml(result.name)}</a>
    <span class="badge" style="background:${category.color}">${category.label}</span>
  </li>`;
}

// 只显示最后一次查询的结果，先发出去的慢结果直接丢掉。
worker.addEventListener('message', (event) => {
  const { seq, results } = event.data;
  if (seq !== latest) {
    return;
  }
  list.innerHTML = results.map(renderResult).join('');
  hint.textContent = results.length ? '' : '没找到，可以换个叫法试试，或者按干垃圾投放后咨询志愿者。';
});

function ask(query) {
  latest += 1;
  worker.postMessage({ seq: latest, query });
}

input.addEventListener('input', () => ask(input.value));
form.addEventListener('submit', (event) => {
  event.preventDefault();
  ask(input.value);
});

const initial = new URLSearchParams(location.search).get('q');
if (initial) {
  input.value = initial;
  ask(initial);
}
