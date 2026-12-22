'use strict';
// r17-L21(c5 P2-2):整表重发改成按下标的路径更新。站点完成后 nodes / 本章段落往往只变一两项,原来每次整表过桥(正文闪一下、点按卡一下)。
// 只在长度相同、变化项不超过一半时才拆成 key[i];否则照旧整表发。逐项先比引用,再比 JSON(同内容新对象不发)。
// 返回可直接 Object.assign 进 setData 的补丁;什么都没变时返回 {}(调用方照常带其它字段)。
function listPatch(key, prev, next) {
  if (!Array.isArray(prev) || !Array.isArray(next) || prev.length !== next.length || !next.length) return { [key]: next };
  const out = {}; let n = 0;
  for (let i = 0; i < next.length; i += 1) {
    if (prev[i] === next[i]) continue;
    let same = false;
    try { same = JSON.stringify(prev[i]) === JSON.stringify(next[i]); } catch (e) { same = false; }
    if (same) continue;
    n += 1;
    if (n * 2 > next.length) return { [key]: next };
    out[key + '[' + i + ']'] = next[i];
  }
  return out;
}

module.exports = { listPatch };
