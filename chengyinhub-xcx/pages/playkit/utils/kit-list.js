'use strict';
// 属性里进来的数组有时是 {0:…, 1:…} 这样的对象(视图层回传 / 序列化过一次),`.length` 是 undefined,
// WXML 里的 `.length` 判断就整块不出(本项目视图层的已知坑)。玩法组件先过这一道,计数在 JS 里算好再给 WXML。

/** 数组原样;{0:…,1:…} 按数字键顺序转成数组;其它一律空数组。 */
function toList(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return [];
  const keys = Object.keys(v).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
  return keys.map((k) => v[k]);
}

module.exports = { toList };
