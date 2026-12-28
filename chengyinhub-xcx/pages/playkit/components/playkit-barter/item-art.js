// 交换物和已取得的物证只按公开的图、图标与名称绘制。
const kinds = [
  ['key', /钥匙|锁匙/], ['umbrella', /伞/], ['tape', /磁带|录音带|卡带|带子/], ['glove', /手套/],
  ['cup', /杯|茶|咖啡/], ['ticket', /票|券|收据/], ['photo', /照片|相片|相纸/],
  ['letter', /信封|信件|书信|明信片|来信/], ['book', /书|本子|册|日记/],
  ['clock', /手表|怀表|钟/], ['bag', /背包|提包|袋/],
];

module.exports = function itemArt(item) {
  const src = item.imageUrl || item.image;
  if (typeof src === 'string' && src.trim()) return { src };
  const name = item.name || item.label || '';
  const match = kinds.find(([id]) => id === item.icon) || kinds.find(([, re]) => re.test(name));
  return match ? { kind: match[0] } : { glyph: Array.from(name)[0] || '' };
};
