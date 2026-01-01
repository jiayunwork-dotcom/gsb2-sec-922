import { categoryOf } from '../lib/categories.js';
import { nextPickup, routeOf } from '../lib/week.js';

// 投放提示：物品自己的提示，加上所在小区下一次收运这一类的时间。

function beijingClock(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type).value;
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday')) + 1;
  return { day, time: `${get('hour')}:${get('minute')}` };
}

export function renderTips(item, estateKey, now) {
  const category = categoryOf(item.category);
  const route = routeOf(estateKey);
  const { day, time } = beijingClock(now);
  const next = nextPickup(estateKey, item.category, day, time);
  const when = next ? `${next.weekday} ${next.time}` : '暂无常规收运，请联系物业';
  return `
    <p>${item.tip}</p>
    <p>${route.name}下一次收运${category.label}：${when}</p>
  `;
}
