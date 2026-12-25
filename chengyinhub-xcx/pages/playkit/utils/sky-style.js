// 手机（Skyline）上带着 computedStyle 问节点，从第 2 次进页起要等满 1 秒才回：微信自己的，空白页也一样（12-24 红米）。
// 这里是不用问就知道的答案。认不准的（普通页面、圣诞、老主题、换过霓虹色的城市）回 null，照旧去问。
const { lookClassOfHost } = require('./gk-look-host.js');

/* 外观 → 配色 → [墨色, 底色上的字, 强调色]，抄自 style/gk-looks.wxss 的 --gk-ink / --gk-on / --gk-hi；改那边要改这里，tests/unit/sky-style.test.js 逐格对 */
const GK = {   // ds-ok 与 gk-looks.wxss 同值
  stardust: { default: ['#F2F2F0', '#0B0B0F', '#FFFFFF'], blue: ['#F2F4EF', '#0B0B0F', '#FFFFFF'], red: ['#FFF4F5', '#0B0B0F', '#FFFFFF'], yellow: ['#FFFBEF', '#0B0B0F', '#FFFFFF'], white: ['#111318', '#FFFFFF', '#111318'] },
  paper: { default: ['#2B241C', '#FFF8EC', '#A3301F'], blue: ['#2A1E12', '#FFF8EC', '#5F1C14'], red: ['#2A2420', '#FFF8EC', '#B02C24'], yellow: ['#2E2416', '#FFF8EC', '#8A2B1C'], white: ['#1F1C18', '#FFF8EC', '#B0302A'] },
  survival: { default: ['#E4E7E9', '#150C04', '#A99BFF'], blue: ['#EAF0E6', '#150C04', '#F2CF63'], red: ['#F3E3E0', '#150C04', '#7FE6C4'], yellow: ['#FFF2DC', '#150C04', '#8FD3FF'], white: ['#14202B', '#FFFFFF', '#17697A'] },
  cyber: { default: ['#ECEBE4', '#0B0B0F', '#F3E600'], blue: ['#EEF2F6', '#0B0B0F', '#9FD0FF'], red: ['#FFF1EC', '#0B0B0F', '#FF9E7A'], yellow: ['#FFEBDD', '#0B0B0F', '#FFB347'], white: ['#FFFFFF', '#0B0B0F', '#FF6473'] },
};
const GK_DICE = { survival: { default: ['#150C04', '#FF8A3D'], blue: ['#150C04', '#FFB35C'], white: ['#150C04', '#D4561E'] } };   // ds-ok 开了掷骰的末世：[字, 强调色]
/* [墨色, 底色, 强调色]，抄自 pages/play/utils/look-colors.js（另一个分包，取不到）；同一份测试逐格对 */
const LK = {   // ds-ok 与 look-colors.js 同值
  stardust: { default: ['#F2F2F0', '#0A0A0A', '#E9E2D0'], blue: ['#F2F4EF', '#0E1914', '#DCE8D2'], red: ['#FFF4F5', '#2A0E12', '#FFB8AC'], yellow: ['#FFFBEF', '#2A2208', '#F2D58A'], white: ['#111318', '#F5F6F8', '#111318'] },
  paper: { default: ['#EEE6D2', '#1C1A18', '#D9A93F'], blue: ['#2A1E12', '#B08C62', '#521811'], red: ['#2A2420', '#F2EAD8', '#B02C24'], yellow: ['#2E2416', '#E4D0A6', '#8A2B1C'], white: ['#1F1C18', '#F4F0E6', '#B0302A'] },
  survival: { default: ['#E4E7E9', '#0E1012', '#A99BFF'], blue: ['#EAF0E6', '#111A14', '#F2CF63'], red: ['#F3E3E0', '#1C0A0A', '#7FE6C4'], yellow: ['#FFF2DC', '#2A1D0C', '#8FD3FF'], white: ['#14202B', '#E3E9EE', '#185F6D'] },
  cyber: { default: ['#ECEBE4', '#0B0B0F', '#F3E600'], blue: ['#EEF2F6', '#1C2128', '#9FD0FF'], red: ['#FFF1EC', '#2A2442', '#FF9E7A'], yellow: ['#FFEBDD', '#2A1712', '#FFB347'], white: ['#FFFFFF', '#1A2230', '#FF7481'] },
};
const LK_DICE = { survival: { default: [0, '#FF8A3D'], blue: [0, '#FFB35C'], white: [0, '#D4561E'] }, paper: { blue: ['#D2B286', '#8E2A1E'] } };   // ds-ok 开了掷骰的：[底色, 强调色]，0 = 不变

const pick = (s, k) => { const m = new RegExp('\\s' + k + '--([a-z0-9_]+)\\s').exec(s); return m ? m[1] : ''; };
/** lookClass → 画布要的三样颜色，键名同 computedStyle 读回来的；认不准给 null。lk = 读 --lk-* 的那种（检定），不给就是读 --gk-* 的（硬币、骰子） */
function paletteOf(lookClass, lk) {
  const s = ' ' + String(lookClass || '') + ' ', st = pick(s, 'look'), pal = pick(s, 'look-palette'), dice = /\slook-dice\s/.test(s), neon = pick(s, 'look-neon');
  if (lk && (!pal || (st === 'cyber' && pal === 'default' && neon && neon !== 'yellow_cyan'))) return null;   // 没选配色的跟章节走；霓虹色只换 --lk-a
  const c = ((lk ? LK : GK)[st] || {})[pal || 'default'], d = dice && ((lk ? LK_DICE : GK_DICE)[st] || {})[pal || 'default'];
  return c ? { color: c[0], borderTopColor: (d && d[0]) || c[1], outlineColor: d ? d[1] : c[2] } : null;
}
/** 这个组件在手机上、又不是圣诞：回玩家页的 lookClass；别的回 '' */
function skyLook(comp) {
  if (!comp || comp.renderer !== 'skyline') return '';
  const s = lookClassOfHost(comp);
  return /(^|\s)look--(stardust|paper|survival|cyber)(\s|$)/.test(s) && !/look-palette--xmas/.test(s) ? s : '';
}
const palette = (comp, lk) => { const s = skyLook(comp); return s ? paletteOf(s, lk) : null; };
/** 外观换没换：主题的和这一章的类名拼在一起。不在手机上、是圣诞的回 '' */
function lookKey(comp) {
  const s = skyLook(comp); if (!s) return '';
  let up = comp, at = '';
  for (let i = 0; i < 5 && up && !at; i++) { up = typeof up.selectOwnerComponent === 'function' ? up.selectOwnerComponent() : null; at = (up && up.data && up.data.chapter || {}).atmosphereClass || ''; }
  return s + '|' + at;
}
/** 玩法是不是嵌在故事流里（.gk 的 position 只由这个定）：读分发器 cy-playkit 的 inline；读不到给 null */
function inlineOf(comp) {
  if (!skyLook(comp)) return null;
  const up = typeof comp.selectOwnerComponent === 'function' ? comp.selectOwnerComponent() : null;
  return up && up.data && up.data.kit && typeof up.data.inline === 'boolean' ? up.data.inline : null;
}

module.exports = { GK, GK_DICE, LK, LK_DICE, paletteOf, skyLook, lookKey, palette, inlineOf };
