// 答对记号的皮肤(look_json.answer,编辑页「答对记号」:流星 / 印章 / 雨滴 / 电线;2026-12-08 kitsB · AUDIT AU-X1)。
//
// 真源是 pages/play/utils/theme-look.js 的 skinOf(look, 'answer') = look.answer || look.style。玩法包和游玩页不在同一个分包,
// 不能同步 require 那一份;玩家页根上的 lookClass 正是它的 lookClass(look) 写出来的,所以这里读那串类:
//   作者单独设了答对记号 → 有 look-answer--<skin>;没设 → 跟外观走(look--<style>)。两步合起来与 skinOf 同值。
// 永远按主题的 look_json,不认主题 id。
const SKINS = { stardust: true, paper: true, survival: true, cyber: true };

/** lookClass → { skin, explicit }。skin 与 themeLook.skinOf(look,'answer') 同值(小写);explicit = 作者单独设过。认不出 ⇒ skin ''。 */
function fromLookClass(lookClass) {
  const s = ' ' + String(lookClass || '') + ' ';
  const own = /\slook-answer--([a-z]+)\s/.exec(s);
  if (own && SKINS[own[1]]) return { skin: own[1], explicit: true };
  const style = /\slook--([a-z]+)\s/.exec(s);
  return { skin: style && SKINS[style[1]] ? style[1] : '', explicit: false };
}

/** 沿宿主往上找玩家页的 lookClass(最多六层:记号 → 玩法 → cy-playkit → 页面)。找不到(编辑页试玩 / 单测)⇒ 空皮肤。 */
function ofHost(comp) {
  let owner = comp;
  for (let i = 0; i < 6; i++) {
    owner = owner && typeof owner.selectOwnerComponent === 'function' ? owner.selectOwnerComponent() : null;
    if (!owner || !owner.data) break;
    if (typeof owner.data.lookClass === 'string') return fromLookClass(owner.data.lookClass);
  }
  return { skin: '', explicit: false };
}

module.exports = { fromLookClass, ofHost };
