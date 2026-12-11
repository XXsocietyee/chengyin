'use strict';
// 属性里进来的数组有时是 {0:…, 1:…} 这样的对象(父页面按点路径 setData、视图层回传 / 序列化过一次),`.length` 是 undefined,
// 声明成 type: Array 的属性还会被直接重置成 [](#298 选章弹窗 0 行、#314 人物表 / 线索 / 证据卡)。
// 这类属性一律声明 type: null,在 observer 里过这一道(scripts/_shot_guard.js 规则 5 静态盯着)。

/** 数组原样;{0:…,1:…} 按数字键顺序转成数组;其它一律空数组。 */
function toList(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return [];
  const keys = Object.keys(v).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b);
  return keys.map((k) => v[k]);
}

module.exports = { toList };
