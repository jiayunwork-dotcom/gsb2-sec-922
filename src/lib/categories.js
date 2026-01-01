// 四类垃圾的展示信息，颜色与街道发的桶贴一致。

export const CATEGORIES = {
  recyclable: { label: '可回收物', color: '#1f5fa8', bin: '蓝色桶' },
  hazardous: { label: '有害垃圾', color: '#c0392b', bin: '红色桶' },
  kitchen: { label: '湿垃圾', color: '#6b4f2a', bin: '棕色桶' },
  residual: { label: '干垃圾', color: '#2d2d2d', bin: '黑色桶' },
};

export function categoryOf(key) {
  const category = CATEGORIES[key];
  if (!category) {
    throw new Error(`未知的分类：${key}`);
  }
  return category;
}
