'use strict';
// 章末溶解(原型 mp.html「Chapter end: the words dissolve into the theme's particles」dissolveText + .chveil)。
// 玩家进下一章时、章节门出来之前:屏上看得见的几行逆着入场离开 —— 逐行错开 45ms 上提 18px、失焦 5px、淡出
// (opacity .55s / transform .7s / filter .55s),底色幕在 .35s 后用 .6s 升起,落到本外观自己的底色;
// 同时字散成本外观的粒子:星尘 = 星点、纸本 = 墨点、末世 = 本章天气(雨丝 / 雪 / 沙)、城市 = 霓虹碎条。
// 整段 650 + min(行数, 10) × 45 + 250ms 后换章(原型 setTimeout(done, …)),再揭幕(或被章节门盖住)。
// 减弱动态:不错开、不上提、不失焦、没有粒子,只一次平淡出。全部时长经 utils/motion-scale.js(慢放)。
// 行的动作在视图层(utils/wxs/chapter-dissolve.wxs),幕与粒子在 components/chapter-dissolve。
const { ms } = require('../../../utils/motion-scale.js');
const motion = require('../../../utils/motion.js');

const LINE_STEP = 45, LINE_CAP = 10, OUT = 650, TAIL = 250;
const LINE_OPACITY = 550, LINE_MOVE = 700;
const VEIL = 600, VEIL_DELAY = 350, LIFT = 300, FRAME = 40;
const FADE = 240;            // 减弱动态的平淡出
const DOT_IN = 220, DOT_OUT = 450;

/** 本外观散成什么粒子。没配风格的老主题(legacy)只上提 + 落幕,和原型逐字一致,不加粒子。 */
function kindFor(look, wfxKind) {
  if (!look || look.legacy || !look.style) return '';
  switch (String(look.style).toUpperCase()) {
    case 'STARDUST': return 'star';
    case 'PAPER': return 'ink';
    case 'CYBER': return 'neon';
    case 'SURVIVAL': {
      const w = String(wfxKind || '');
      return w === 'rain' || w === 'pour' || w === 'snow' ? w : 'sand';
    }
    default: return '';
  }
}

function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }; }
const span = (r, lo, hi) => lo + r() * (hi - lo);

/* 每种粒子:数量、大小(px)、位移(px)、旋转、缩放、峰值不透明度、飞行时长(ms) */
const SPEC = {
  star: { n: 28, w: [2, 5], h: 0, dx: [-26, 26], dy: [-150, -50], r: [0, 0], sx: [0.3, 0.8], sy: 0, o: [0.55, 1], t: [900, 1300] },
  ink: { n: 22, w: [3, 9], h: 0, dx: [-14, 14], dy: [10, 60], r: [-40, 40], sx: [1.6, 2.8], sy: 0, o: [0.35, 0.75], t: [1000, 1400] },
  rain: { n: 30, w: [1, 1], h: [14, 30], dx: [20, 40], dy: [180, 300], r: [9, 9], sx: [1, 1], sy: [1, 1], o: [0.3, 0.6], t: [600, 900] },
  pour: { n: 40, w: [1, 1], h: [20, 46], dx: [60, 110], dy: [200, 320], r: [27, 27], sx: [1, 1], sy: [1, 1], o: [0.3, 0.65], t: [500, 800] },
  snow: { n: 30, w: [2, 6], h: 0, dx: [-30, 30], dy: [60, 150], r: [0, 0], sx: [0.6, 1], sy: 0, o: [0.5, 0.95], t: [1100, 1500] },
  sand: { n: 34, w: [1, 3], h: 0, dx: [90, 220], dy: [-30, 20], r: [0, 90], sx: [0.6, 1], sy: 0, o: [0.4, 0.8], t: [800, 1200] },
  neon: { n: 18, w: [18, 70], h: [2, 3], dx: [-160, 160], dy: [-8, 8], r: [0, 0], sx: [0.05, 0.3], sy: [1, 1], o: [0.6, 1], t: [600, 1000] },
};
const SEED = { star: 7, ink: 11, rain: 17, pour: 19, snow: 23, sand: 29, neon: 31 };
const fx = (v, d) => +v.toFixed(d);

/** 粒子:固定伪随机(同一外观每次一样),落在正文所在的那片屏上;delay 铺在逐行错开的窗口里。 */
function dotsFor(kind, lines) {
  const s = SPEC[kind];
  if (!s) return [];
  const r = rng(SEED[kind]), win = Math.min(lines, LINE_CAP) * LINE_STEP + 200, out = [];
  for (let i = 0; i < s.n; i++) {
    const w = span(r, s.w[0], s.w[1]), h = s.h ? span(r, s.h[0], s.h[1]) : w;
    const sx = span(r, s.sx[0], s.sx[1]), sy = s.sy ? span(r, s.sy[0], s.sy[1]) : sx;
    const d = ms(Math.round(r() * win)), t = ms(Math.round(span(r, s.t[0], s.t[1])));
    out.push({ i, b: i % 2, st: 'left:' + fx(span(r, 8, 92), 2) + '%;top:' + fx(span(r, 22, 78), 2) + '%;width:' + fx(w, 1) + 'px;height:' + fx(h, 1) + 'px;'
      + '--dx:' + fx(span(r, s.dx[0], s.dx[1]), 1) + 'px;--dy:' + fx(span(r, s.dy[0], s.dy[1]), 1) + 'px;--r:' + fx(span(r, s.r[0], s.r[1]), 1) + 'deg;'
      + '--sx:' + fx(sx, 2) + ';--sy:' + fx(sy, 2) + ';--o:' + fx(span(r, s.o[0], s.o[1]), 2) + ';--d:' + d + 'ms;--t:' + t + 'ms' });
  }
  return out;
}

/** 一次溶解的全部时刻(ms,已按慢放倍数放大)。lines = 屏上看得见的行数。 */
function plan(opts) {
  const o = opts || {};
  const lines = Math.max(0, Math.min(Number(o.lines) || 0, LINE_CAP));
  if (o.reduced) {
    const f = ms(FADE);
    return { reduced: true, kind: '', dots: [], pre: ms(FRAME), lineStep: 0, lineOpacity: f, lineMove: 0,
      veilMs: f, veilDelay: 0, dotIn: 0, dotOut: 0, fadeAt: 0, total: f + ms(FRAME), lift: f };
  }
  const kind = kindFor(o.look, o.wfxKind);
  const total = ms(OUT + lines * LINE_STEP + TAIL);
  return { reduced: false, kind, dots: dotsFor(kind, lines), pre: ms(FRAME), lineStep: ms(LINE_STEP), lineOpacity: ms(LINE_OPACITY), lineMove: ms(LINE_MOVE),
    veilMs: ms(VEIL), veilDelay: ms(VEIL_DELAY), dotIn: ms(DOT_IN), dotOut: ms(DOT_OUT), fadeAt: Math.max(0, total - ms(DOT_OUT + 50)), total, lift: ms(LIFT) };
}

/** 屏上看得见的行数(章名 / 路线 / 段落,与 wxs 同一组选择器)。 */
function countVisible(page, cb) {
  const q = page && page.createSelectorQuery ? page.createSelectorQuery() : null;
  if (!q) { cb(LINE_CAP); return; }
  if (page._sky && page._skySeen) { cb(Math.min(LINE_CAP, Object.keys(page._skySeen).length)); return; }   // Skyline:列表项按需渲染,量不在屏的项不回调;用在屏行数(story-sky.js)
  q.select('.chfull__scroll').boundingClientRect().selectAll('.chh, .ch-route, .chfull__para').boundingClientRect().exec((res) => {
    const box = res && res[0], list = (res && res[1]) || [];
    if (!box) { cb(0); return; }
    cb(list.filter(r => r && r.height && r.bottom > box.top && r.top < box.bottom).length);
  });
}

/** 正在溶解(防连点:换章前第二下不能落到别的分支)。 */
function busy(page) { return !!(page && page._chDissolve); }

/** 溶解 → swap()(换到下一章)→ 揭幕。没有溶解层时直接换章。返回是否接手了这一下。 */
function run(page, swap) {
  const go = typeof swap === 'function' ? swap : () => {};
  if (busy(page)) return false;
  if (typeof page._dissolveSeen === 'function' && page._dissolveSeen()) { page._lookQuiet = true; try { go(); } finally { page._lookQuiet = false; } return true; }   // STORY-FLOW 1211:溶解与随后的换章转场只第一次放
  const layer = page && page.selectComponent ? page.selectComponent('#chDissolve') : null;
  // 不在故事流里(没有字可散)或没有溶解层:直接换章
  if (!layer || typeof layer.play !== 'function' || !page.data || !page.data.chapterFull) { go(); return true; }
  page._chDissolve = true;
  countVisible(page, (n) => {
    const p = plan({ look: page._look, wfxKind: page.data.wfxKind, reduced: !!page.data.reducedMotion, lines: n });
    page.setData({ chDissolve: { on: 1, rm: p.reduced ? 1 : 0, step: p.lineStep, op: p.lineOpacity, tr: p.lineMove } });
    layer.play(p);
    if (!p.reduced) motion.haptic({ type: 'light', reducedMotion: false });   // 原型 vibrate([8, 30, 8])
    page._fxTimers = (page._fxTimers || []).concat(setTimeout(() => finish(page, layer, go), p.total));
  });
  return true;
}

/** 换章后接着盖上来的那一层(章节门 .cf 淡入 .32s / 章间骑行)完全盖住之前,幕不揭 —— 否则旧正文会从淡入中的门底下透出来。 */
const COVER_IN = 400;
function coveredNext(page) {
  const d = page.data || {};
  return !!((d.chapterGate && d.chapterGate.show) || (d.routeFly && d.routeFly.show) || d.chRide);
}

/** 换章;新一章铺好(两轮 setData 回调,排在 openChapterFull 之后)再还原行样式、揭幕。
 *  顺序:溶解 → 幕 → 换章 → 骑行路线卡 / 章节门盖上来 → 揭幕(此后才轮到章节门收起时的外观转场 _withLookTransition)。
 *  页面已关或已卸载就只收幕,不换章。 */
function finish(page, layer, swap) {
  const done = () => { page._chDissolve = false; if (!page._playDisposed) page.setData({ chDissolve: null }); };
  if (page._playDisposed || !page.data.chapterFull) { done(); layer.lift(); return; }
  swap();
  page.setData({}, () => page.setData({}, () => {
    done();
    if (txBusy(page)) { liftAfterTx(page, layer); return; }
    if (!coveredNext(page)) { layer.lift(); return; }
    page._fxTimers = (page._fxTimers || []).concat(setTimeout(() => layer.lift(), ms(COVER_IN)));
  }));
}

/** 换章接的是外观转场(_withLookTransition):转场先盖住、再换章。它换完之前不揭幕 —— 否则旧正文会在幕与转场之间露一下(业主 12-10 走查)。 */
function txBusy(page) {
  const tx = page && page.selectComponent ? page.selectComponent('#lookTx') : null;
  return !!(tx && tx._pending);
}
function liftAfterTx(page, layer) {
  const tick = () => {
    if (page._playDisposed || !txBusy(page)) { layer.lift(); return; }
    // r17-L21(c5 P2-3):等转场的 50ms 轮询原来每拍往 _fxTimers 追加一个句柄(整局只增不减);改成替换上一拍自己的那个
    const t = setTimeout(tick, 50); const list = page._fxTimers || []; const at = list.indexOf(page._liftTick);
    if (at >= 0) list[at] = t; else list.push(t);
    page._fxTimers = list; page._liftTick = t;
  };
  tick();
}

module.exports = { kindFor, dotsFor, plan, run, busy, finish, LINE_CAP, SPEC };
