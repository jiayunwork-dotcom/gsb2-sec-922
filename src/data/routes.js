// 各小区的收运安排：weekday 用 1-7 表示周一到周日，time 是清运车到达时间（北京时间）。
// 节假日调整由街道另行通知，这里只放常规安排。

export const ROUTES = {
  'east-garden': {
    name: '东园小区',
    stops: [
      { category: 'kitchen', weekdays: [1, 2, 3, 4, 5, 6, 7], time: '07:30' },
      { category: 'residual', weekdays: [1, 3, 5], time: '19:00' },
      { category: 'recyclable', weekdays: [2, 6], time: '09:00' },
      { category: 'hazardous', weekdays: [6], time: '10:00' },
    ],
  },
  'river-court': {
    name: '滨河苑',
    stops: [
      { category: 'kitchen', weekdays: [1, 2, 3, 4, 5, 6, 7], time: '08:00' },
      { category: 'residual', weekdays: [2, 4, 6], time: '18:30' },
      { category: 'recyclable', weekdays: [3], time: '14:00' },
      { category: 'hazardous', weekdays: [7], time: '09:30' },
    ],
  },
  'north-lane': {
    name: '北巷新村',
    stops: [
      { category: 'kitchen', weekdays: [1, 2, 3, 4, 5, 6], time: '07:00' },
      { category: 'residual', weekdays: [1, 4], time: '20:00' },
      { category: 'recyclable', weekdays: [5], time: '15:30' },
      { category: 'hazardous', weekdays: [6], time: '15:30' },
    ],
  },
};
