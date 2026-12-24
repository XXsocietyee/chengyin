/* 宠物的话有多宽：真的拿画布量，不按字数估。量过的记住；数字按加粗的量（和 num.wxs 一样切），所以量的就是画出来的。
   量不了（没有画布、字体没认出来）才估，往宽里估。big() 是微信里字调大了几倍（1～1.3），所有气泡用这一个数。 */
const FONT = '-apple-system, "PingFang SC", sans-serif', BOLD = 800, MOST = 1.3;
let ctx, face = FONT, big = 1, memo = new Map(), ems = new Map();
const put = (c, font) => { memo = new Map(); ems = new Map(); ctx = null; if (c && c.measureText) for (const f of [font || FONT, 'sans-serif']) { c.font = `600 100px ${f}`; const w = +(c.measureText('国') || {}).width; if (w > 80 && w < 130) { ctx = c; face = f; break; } } return !!ctx; };
const open = () => { if (ctx !== undefined) return; let c = null; try { c = wx.createOffscreenCanvas({ type: '2d', width: 8, height: 8 }).getContext('2d'); } catch (e) { c = null; } put(c); };
/* 估：真机上最宽的那几款字体也装得下 */
const guess = c => (c.length > 1 ? 1.3 : c === ' ' ? 0.34 : /[ilj.,;:!'|]/.test(c) ? 0.36 : /[mwMW@%]/.test(c) ? 0.98 : /[A-Z]/.test(c) ? 0.76 : /[\x21-\x7e]/.test(c) ? 0.66 : 1);
const raw = (t, size, weight) => { ctx.font = `${weight} ${size}px ${face}`; return ctx.measureText(t).width; };
/* 一个字几个字宽，断行用 */
function em(c) { let w = ems.get(c); if (w === undefined) { open(); w = ctx ? raw(c, 100, /\d/.test(c) ? BOLD : 600) / 100 : guess(c); ems.set(c, w); } return w; }
const len = t => { let n = 0; for (const c of t) n += em(c); return n; };
/* 一行多宽，px */
function width(t, size, weight) {
  const k = `${weight}|${size}|${t}`; let w = memo.get(k); if (w !== undefined) return w; open(); w = 0;
  if (ctx) for (const s of String(t).match(/\d+|\D+/g) || []) w += raw(s, size, /\d/.test(s) ? BOLD : weight); else w = len(t) * size;
  if (memo.size > 400) memo.clear(); memo.set(k, w); return w;
}
/* 框里放字的那一块：最宽一行，多留 2 */
const widest = (lines, size, weight) => Math.ceil(Math.max(...lines.map(l => width(l, size, weight)))) + 2;
const setBig = k => { big = Math.max(1, Math.min(MOST, +k || 1)); };
const readBig = () => { try { setBig((+wx.getAppBaseInfo().fontSizeSetting || 16) / 16); } catch (e) { setBig(1); } return big; };
module.exports = { FONT, len, width, widest, setBig, readBig, big: () => big, usePen: put };
