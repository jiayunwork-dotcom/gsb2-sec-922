import { ROUTES } from '../data/routes.js';

// 把一个小区的收运安排展开成一周的时间表，按星期、再按到达时间排序。

const WEEKDAY_NAMES = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

export function weekdayName(day) {
  if (!Number.isInteger(day) || day < 1 || day > 7) {
    throw new RangeError(`星期只能是 1 到 7：${day}`);
  }
  return WEEKDAY_NAMES[day - 1];
}

export function routeOf(key, routes = ROUTES) {
  const route = routes[key];
  if (!route) {
    throw new Error(`没有这个小区：${key}`);
  }
  return route;
}

export function weekTable(key, routes = ROUTES) {
  const route = routeOf(key, routes);
  const rows = [];
  for (const stop of route.stops) {
    for (const day of stop.weekdays) {
      rows.push({ day, weekday: weekdayName(day), time: stop.time, category: stop.category });
    }
  }
  return rows.sort((a, b) => a.day - b.day || a.time.localeCompare(b.time));
}

// 某个时刻之后的下一次收运；now 用北京时间的星期几（1-7）和 "HH:MM"。
export function nextPickup(key, category, day, time, routes = ROUTES) {
  const rows = weekTable(key, routes).filter((row) => row.category === category);
  if (rows.length === 0) {
    return null;
  }
  const later = rows.find((row) => row.day > day || (row.day === day && row.time > time));
  return later || rows[0];
}
