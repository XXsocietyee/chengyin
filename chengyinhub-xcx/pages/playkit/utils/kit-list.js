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

/** 真机 Q107c(z49 vConsole「Some keys are not unique while list updates: ""」):wx:key 只认 item 的属性名或 *this,
 *  写 wx:key="index" 取的是 item.index,元素上没有就全是 ""。按位置渲染的对象列表用这一道:每项浅拷一份、带位次 _k,WXML 写 wx:key="_k"。 */
function keyed(v) {
  return toList(v).map((x, _k) => Object.assign({}, x && typeof x === 'object' ? x : { v: x }, { _k }));
}

module.exports = { toList, keyed };
