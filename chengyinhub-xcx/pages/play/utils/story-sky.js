'use strict';
// Skyline 下阅读面「背景跟着字走 + 手机倾斜的景深」(Skyline 迁移 WP-A,2026-12-20)。
// WebView 仍由 story-lines.wxs 在视图层做(bindscroll + 每帧 requestAnimationFrame + 同步 getBoundingClientRect);
// Skyline 把 WXS 移到 AppService,询问页面信息变异步,逐帧写样式也绕一趟线程 —— 官方给的替代是 worklet:
//   scroll-view 的 worklet:onscrollupdate 在 UI 线程写共享变量,applyAnimatedStyle 的 updater 跟着它重算 transform。
// 文档:https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/introduction.html(WXS 询问页面信息变异步 → worklet)
//       https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/worklet.html(shared / applyAnimatedStyle / timing)
//       https://developers.weixin.qq.com/miniprogram/dev/component/scroll-view.html(worklet:onscrollupdate)
//       https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/migration/(this.renderer 判断实际渲染后端)
// 公式与 story-lines.wxs surfaces / place 相同:位移 = 跟字滚的 -o(o = scrollTop × data-k,data-loop=1 首尾相接,否则走到头停住)
// + 手机倾斜 gx·data-tx / gy·data-ty。减弱动态、构建期关掉 bgfx 时不做(同 WXS)。
// 字后漂浮物(WXS frame / stepDots 每帧 rAF)同理:一个匀速走的共享时钟,每颗 applyAnimatedStyle 按终速算位置(不另加关键帧)。
const PF = require('./perf-flags.js');
const { rowId } = require('./story-rows.js');
const FOR_SRC = require('./for-src.js');
// Skyline:scroll-view type="list"「只会渲染在屏节点」(component/scroll-view.html),给还没渲染的列表项量 boundingClientRect 不回调
// (开发者工具 Skyline 实测:selectAll('.st-line') 永不返回 → _settleStory 卡住、一行都不显形 = 真机「只有第一段」);
// WXS 的 bindscroll 也不进 onChapterScroll(实测 0 次)。改为:IntersectionObserver 记住在屏的行,只按 id 量它们;
// 滚动由 worklet:onscrollupdate 经 runOnJS 交回逻辑层(Skyline 介绍页:WXS 的替代是 worklet)
const runOnJS = typeof wx !== 'undefined' && wx.worklet ? wx.worklet.runOnJS : null;
const LINE_SEL = '.st-line';

// 背景各层(index.wxml 里的 id):move = 带 .pw-move(跟字滚),否则只吃倾斜(.pw-tilt)
const LAYERS = [['pw-bg', 0], ['pw-city', 1], ['pw-cityv', 1], ['pw-sheet', 1], ['pw-glass', 1]];
// 两条收边跟原图共用一次量出的几何、同一组共享变量。不重复量窄条。
function layerTargets(id) {
  return (id === 'pw-bg' || id === 'pw-sheet' || id === 'pw-city')
    ? ['#' + id, '#edge-top-' + id, '#edge-bottom-' + id] : ['#' + id];
}
function hasBand(d, id) {
  if (!d.sky || !d.dice || !d.dice.on || d.carol) return false;
  if (id === 'pw-city') return !!d.lookCity;
  if (id === 'pw-sheet') return !!(d.lookSheet && d.worldBg && !d.worldFit);
  return !!(id === 'pw-bg' && d.worldBg && d.lookWorld && (!d.lookSheet || d.worldFit));
}
const TILT_EASE_MS = 450;   // WXS 每帧往目标插 0.06(约 280ms 的指数收敛);这里用一段 ease-out 走过去

// Skyline 下 mask-image 抠不出 SVG 数据 URI 的形(开发者工具 Skyline 实测:背包 / 返回钮整块填色成方块;真机同)。
// 属性表 mask-image 只写「不支持多张图片」(skyline/wxss.html),实测单张 SVG 也不生效;单张 background-image 的 SVG 正常。
// 所以 Skyline 下图标改成「预先上色的 SVG 当背景图」:颜色 = 当前外观的 --lk-ink(look-tokens.wxss 同值),由根节点 style 下发 CSS 变量。
const INK = {
  stardust: { default: 'F2F2F0', blue: 'F2F4EF', red: 'FFF4F5', yellow: 'FFFBEF', white: '111318', xmas: 'F4F6FC' },
  paper: { default: 'EEE6D2', blue: '2A1E12', red: '2A2420', yellow: '2E2416', white: '1F1C18' },
  survival: { default: 'E4E7E9', blue: 'EAF0E6', red: 'F3E3E0', yellow: 'FFF2DC', white: '14202B' },
  cyber: { default: 'ECEBE4', blue: 'EEF2F6', red: 'FFF1EC', yellow: 'FFEBDD', white: 'FFFFFF' },
};
const ICO = {   // 与 play-topbar.wxss .ptb-bag / cy-back.wxss --cyb-m 同一组路径
  bag: "<path d='M6 9h12l-1 11H7L6 9z' fill='none' stroke='C' stroke-width='1.9' stroke-linejoin='round'/><path d='M9 9V7a3 3 0 016 0v2' fill='none' stroke='C' stroke-width='1.9'/>",
  back: "<path d='M15 5l-7 7 7 7' fill='none' stroke='C' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/>",
};
const PALE = /(?=.*\blook-dice\b)(?=.*\blook--paper\b)(?=.*\blook-palette--default\b)/;   // 开了掷骰的深纸:圆钮是米白底(index.wxss),图标用墨色 --lk-bg
/** 外观类名 → 字色(无外观 = 返回钮回落色 #F2F2F0) */
function inkOf(lookClass) {
  const s = /\blook--(stardust|paper|survival|cyber)\b/.exec(lookClass || ''), p = /\blook-palette--([a-z]+)\b/.exec(lookClass || '');
  const t = s && INK[s[1]];
  return (t && (t[p ? p[1] : 'default'] || t.default)) || 'F2F2F0';
}
function svgUrl(paths, hex) {
  return 'url("data:image/svg+xml,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>" + paths.replace(/'C'/g, "'#" + hex + "'") + '</svg>') + '")';
}
/** 根节点 style 追加的一段:--sky-bag / --sky-back(index.wxss .play--sky 下的图标规则读它们) */
function icoVars(lookClass) {
  const hex = PALE.test(lookClass) ? '1C1A18' : inkOf(lookClass);
  return '--sky-bag:' + svgUrl(ICO.bag, hex) + ';--sky-back:' + svgUrl(ICO.back, hex) + ';';
}

function skyOn(page) {
  return !!(page && page.renderer === 'skyline' && typeof wx !== 'undefined' && wx.worklet && typeof page.applyAnimatedStyle === 'function');
}

const gone = (page) => page._playLeft || page._playDisposed;
const inactive = (page) => gone(page) || page._themeHidden;

function cancel(value) {
  if (!value) return;
  try { wx.worklet.cancelAnimation(value); } catch (e) { /* 老基础库没有 */ }
}

// 屏外节点的查询可能一直不回。原生端只拿到这个转发函数，断开时放掉页面闭包。
function relay(job, id) {
  return (result) => { if (job.receive) job.receive(result, id); };
}
function detach(job) {
  if (!job) return;
  job.receive = null;
  clearTimeout(job.timer);
}

// 只解除本次绑定。节点重挂、退页后才收到的 styleId 也要交还，不能清掉新绑定。
function unbindStyle(page, sel) {
  const slots = page._skyStyles, slot = slots && slots[sel];
  if (!slot) return;
  delete slots[sel];
  clearTimeout(slot.timer);
  cancel(slot.motion);
  slot.clear();
}
function bindStyle(page, sel, updater, options, motion) {
  if (gone(page)) return;
  unbindStyle(page, sel);
  const slots = page._skyStyles || (page._skyStyles = {});
  const slot = slots[sel] = { motion, clear() {
    if (slot.id == null || !page.clearAnimatedStyle) return;
    try { page.clearAnimatedStyle(sel, [slot.id], () => {}); } catch (e) { /* 节点已换 */ }
  } };
  page.applyAnimatedStyle(sel, updater, options || {}, (res) => {
    slot.id = res && res.styleId;
    if (slots[sel] !== slot) slot.clear();
  });
  return slot;
}

function runDots(c) { const W = wx.worklet, s = Number(c.value) || 0; c.value = W.timing(s + 1e6, { duration: 1e9, easing: W.Easing.linear }); }
function stopDots(page) {
  cancel(page._skyClock);
  if (page._skyClock) page._skyAt = page._skyClock.value;   // 换外观或切回前台时接着走
  page._skyClock = null;
  page._skyDotsKey = '';
  for (let i = 0; i < page._skyDotCount; i += 1) unbindStyle(page, '#wfx-' + i);
  page._skyDotCount = 0;
}

/** r17-L20(c4 P1-3):Skyline 没有 this.animate(WebView 专用),原来几处转场直接一帧跳过去。改走 worklet
 *  (worklet.html:shared + timing + applyAnimatedStyle,在 UI 线程跑),时长 / 曲线与 WebView 那一路相同;
 *  走完 clearAnimatedStyle 放开,下次重挂(节点被 wx:if 重建也不留旧绑定)。不支持就返回 false,调用方当作「直接出现」(与减弱动态同)。 */
function skyTween(page, sel, mk, ms) {
  if (!skyOn(page) || gone(page)) return false;
  const W = wx.worklet;
  try {
    const p = W.shared(0);
    const slot = bindStyle(page, sel, mk(p), { immediate: true }, p);
    p.value = W.timing(1, { duration: ms, easing: W.Easing.out(W.Easing.quad) });
    slot.timer = setTimeout(() => { if (page._skyStyles[sel] === slot) unbindStyle(page, sel); }, ms + 60);
    return true;
  } catch (e) { return false; }
}
/** 交叉淡入(故事流从整屏玩法回来):opacity 0→1 */
function skyFade(page, sel, ms) {
  return skyTween(page, sel, (p) => () => { 'worklet'; return { opacity: p.value }; }, ms);
}

/** 漂浮物终速 px/s 与斜率(story-lines.wxs stepDots:星尘 10+26z、圣诞 6+10z、雪 18+60z、雨 380+520z、雷暴 620+1000z;雨 x 每下落 1 走 -0.16、雷暴 -0.5) */
function dotSpec(kind, z) {
  z = Number(z) || 0;
  if (kind === 'star') return { v: 10 + z * 26, sx: 0, rot: '' };
  if (kind === 'xmas') return { v: 6 + z * 10, sx: 0, rot: '' };
  if (kind === 'snow') return { v: 18 + z * 60, sx: 0, rot: '' };
  if (kind === 'rain') return { v: 380 + z * 520, sx: -0.16, rot: ' rotate(9deg)' };
  if (kind === 'pour') return { v: 620 + z * 1000, sx: -0.5, rot: ' rotate(27deg)' };
  return null;
}
/** 一颗:从初始高度 y0 匀速落,出了下沿从上沿 -16px 回来(同 WXS);雨丝按斜率横移 */
function dotUpdater(clock, H, y0, v, sx, rot) {
  return () => {
    'worklet';
    const span = H + 32;
    const y = (((y0 + 16 + v * clock.value) % span) + span) % span - 16;
    return { top: '0px', transform: 'translate3d(' + (sx * (y + 16)).toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) translate(-50%,-50%)' + rot };
  };
}

/** updater 工厂:常量在这里定住(worklet 捕获的是序列化副本),共享变量跨线程同步 */
function layerUpdater(top, gx, gy, k, loop, span, tx, ty) {
  return () => {
    'worklet';
    let o = 0;
    if (span > 0) {
      const d = top.value * k;
      o = loop ? ((d % span) + span) % span : Math.min(Math.max(d, 0), span);
    }
    return { transform: 'translate3d(' + (gx.value * tx).toFixed(1) + 'px,' + (gy.value * ty - o).toFixed(1) + 'px,0)' };
  };
}

const fadeUpdater = (v) => () => { 'worklet'; return { opacity: v.value }; };
const curlUpdater = (v) => () => { 'worklet'; return { opacity: v.value, transform: 'scaleY(' + (0.35 + 0.65 * v.value).toFixed(3) + ')' }; };

const methods = {
  /** onLoad:记下实际渲染后端(Skyline 灰度 / 低版本回退 WebView 都看 this.renderer) */
  _skyBoot() {
    const sky = skyOn(this);
    this._sky = sky;
    if (sky) { this.setData({ sky: true, skyIco: icoVars(this.data.lookClass) }); this._skyDiag(); }
  },
  /** 开发版 Skyline:setData 写入 undefined 的键、3 秒 >90 次的最勤键进 Storage sky-diag;
   *  真机 vConsole 在 Skyline 下没有 Storage 面板 → 写入后 wx:for 数据源(for-src.js 固定清单)不是数组的,每条打一次 [sky-diag] for-undefined + 路径 */
  _skyDiag() {
    let env = 'release';
    try { env = wx.getAccountInfoSync().miniProgram.envVersion; } catch (e) { /* 正式版 */ }
    if ((env !== 'develop' && env !== 'trial') || this._skyDiagOn) return;
    const session = typeof getApp === 'function' && getApp()?.getSession?.();
    const epoch = session && session.getPlayDraftEpoch?.();
    this._skyDiagOn = true;
    const orig = this.setData, rec = { undef: [], hot: null };
    let n = 0, keys = {}, t0 = Date.now();
    const save = () => {
      if (session && session.getPlayDraftEpoch?.() !== epoch) return;
      try { wx.setStorageSync('sky-diag', rec); } catch (e) { /* 诊断 */ }
    };
    const page = this, seen = {};
    const forCheck = (roots) => {
      for (const src of FOR_SRC) {
        if (seen[src] || !roots[src.split('.')[0]]) continue;
        let v = page.data;
        for (const p of src.split('.')) v = v == null ? undefined : v[p];
        if (!Array.isArray(v)) { seen[src] = 1; console.info('[sky-diag] for-undefined', src); }
      }
    };
    this.setData = function (d, cb) {
      const roots = {};
      for (const k in d) {
        roots[k.split(/[.[]/)[0]] = 1;
        const kk = k.replace(/\[\d+\]/g, '[]');
        if (d[k] === undefined && rec.undef.indexOf(kk) < 0) { rec.undef.push(kk); save(); console.warn('[sky-diag] undefined'); }
        keys[kk] = (keys[kk] || 0) + 1;
      }
      if (++n > 90 && !rec.hot) { rec.hot = Object.entries(keys).sort((x, y) => y[1] - x[1]).slice(0, 8); save(); console.warn('[sky-diag] busy'); }
      if (Date.now() - t0 > 3000) { n = 0; keys = {}; t0 = Date.now(); }
      return orig.call(this, d, function () { forCheck(roots); if (cb) cb.apply(this, arguments); });
    };
  },
  /** 外观换了(play-look _applyLook 设完 lookClass 后):图标颜色跟着换 */
  _skyIco() {
    if (!this._sky) return;
    const v = icoVars(this.data.lookClass);
    if (v !== this.data.skyIco) this.setData({ skyIco: v });
  },
  /** worklet:onscrollupdate —— UI 线程上直接写共享变量,不回逻辑层 */
  skyScroll(e) {
    'worklet';
    if (this._skyTop) this._skyTop.value = e.detail.scrollTop;
    if (runOnJS) runOnJS(this._skyScrollJS.bind(this))(e.detail.scrollTop, e.detail.scrollHeight);
  },
  /** 逻辑层:等同 WebView 下 story-lines.wxs 转进来的 onChapterScroll */
  _skyScrollJS(top, h) {
    if (inactive(this) || !this.data.chapterFull) return;
    if (this._tailBare) h = this._tailBare(h);
    this.onChapterScroll({ detail: { scrollTop: top || 0, scrollHeight: h } });
    if (this._dicePicMoved) this._dicePicMoved();
    // 真机 z32 Q65:快滑两屏左右的段一直空白,要等别的东西逼一次重绘 —— 列表项按需渲染 + 快滑时观察器漏报。滑停 160ms 后按当前位置补量一圈行
    if (this._skyScrollProbeT) clearTimeout(this._skyScrollProbeT);
    this._skyScrollProbeT = setTimeout(() => { this._skyScrollProbeT = 0; this._skyProbe(top || 0, h || 0); }, 160);
  },
  /** 记住视口里有哪些 .st-line(列表项进出视口时回调);行变了就落定一次 */
  _skyWatch() {
    if (this._inkResume) this._inkResume();
    if (!this._sky || inactive(this) || typeof this.createIntersectionObserver !== 'function') return;
    this._skyUnwatch();
    this._skySeen = {};
    const io = this._skyIO = this.createIntersectionObserver({ observeAll: true, thresholds: [0] });
    const observer = this._skyObserver = { receive: (res) => {
      if (!res || !res.id || io !== this._skyIO || inactive(this)) return;
      if (res.intersectionRatio > 0) this._skySeen[res.id] = 1; else delete this._skySeen[res.id];
      if (this._inkIdle && (!Object.keys(this._skySeen).length || res.intersectionRatio > 0)) this._inkResume();
      clearTimeout(this._skyWatchT);
      this._skyWatchT = setTimeout(() => { if (!inactive(this)) this._settleStory(); }, 60);
    } };
    io.relativeToViewport({ top: 300, bottom: 300 }).observe(LINE_SEL, relay(observer));
    // 真机 z29 Q58:首次进章正文空白、开过一次玩法才出字 —— 观察器挂上时行还在章节入场的「居中定格」(位移 / 其余块藏着),
    // 入场结束(chEnter 清空)只动 transform 不改布局,观察器不再回调,_skySeen 一直是空的;开玩法时 measureChapter 重挂才出字。
    // 兜底:挂上后 450ms 与入场兜底时长(2.6s)之后各补量一次 —— 门 / 入场还在就跳过;否则从第一段没显形的行起逐行单独量
    // (每行一条查询:没渲染的行不回调,也不拖住别的行),在屏的记进 _skySeen 再落定。
    this._skyProbeT = setTimeout(() => this._skyProbe(), 450);
    this._skyProbeT2 = setTimeout(() => this._skyProbe(), 2800);
  },
  _skyUnwatch() {
    if (this._skyWatchT) { clearTimeout(this._skyWatchT); this._skyWatchT = 0; }
    if (this._skyProbeT) { clearTimeout(this._skyProbeT); this._skyProbeT = 0; }
    if (this._skyProbeT2) { clearTimeout(this._skyProbeT2); this._skyProbeT2 = 0; }
    if (this._skyScrollProbeT) { clearTimeout(this._skyScrollProbeT); this._skyScrollProbeT = 0; }
    const io = this._skyIO;
    this._skyIO = null;
    detach(this._skyObserver);
    if (io) { try { io.disconnect(); } catch (e) { /* 已断开 */ } }
    if (this._skyProbes) { this._skyProbes.forEach(detach); this._skyProbes.clear(); }
    if (inactive(this)) detach(this._skyMeasure);
    if (this._themeHidden && !gone(this)) {
      if (this._inkPause) this._inkPause();
      stopDots(this);
      for (const axis of [this._skyGx, this._skyGy]) {
        if (axis) { cancel(axis); axis.value = 0; }
      }
    }
  },
  /** 观察器之外补量在屏行(见 _skyWatch 注释;滑停时也补,见 _skyScrollJS);只在 Skyline 故事流、门与入场都收起时。
   *  top / h(滑停时传入)= 当前滚动位置:按滚动比例与观察器登记的最远一行两个锚各量一圈(见下);不传 = 从第一段没显形的行起量 12 行 */
  _skyProbe(top, h) {
    const d = this.data || {};
    const io = this._skyIO, stale = () => inactive(this) || io !== this._skyIO;
    if (!this._sky || stale() || !d.chapterFull || (d.chapterGate && d.chapterGate.show) || d.chEnter) return;
    const lines = d.chapterParas || [];
    const seen = this._skySeen || (this._skySeen = {});
    const pick = [];
    const add = (a, b) => { for (let i = Math.max(0, a); i < Math.min(lines.length, b); i += 1) if (pick.indexOf(i) < 0) pick.push(i); };
    if (top != null && h > 0) {
      // 两个锚:滚动比例(正文前有上一章 / 大图时会偏几行)与观察器登记过的最远一行(快滑时登记可能是旧的),各量一圈,合起来最多 40 行
      add(Math.round(lines.length * top / h) - 12, Math.round(lines.length * top / h) + 12);
      let far = -1;
      lines.forEach((ln, i) => { if (seen[rowId(ln, i, true)]) far = i; });
      if (far >= 0) add(far - 4, far + 12);
    } else {
      const from = lines.findIndex((ln) => ln && !ln.in);
      if (from < 0) return;
      add(from, from + 12);
    }
    const ids = pick.slice(0, 40).map((i) => rowId(lines[i], i, true));
    if (!ids.length) return;
    const probes = this._skyProbes || (this._skyProbes = new Set()), job = {};
    let added = 0, left = ids.length;
    const done = () => {
      detach(job); probes.delete(job);
      if (added && !stale()) { if (this._inkIdle) this._inkResume(); this._settleStory(); }
    };
    // 快滑后只用最新的补量。滚动框本身也可能永不回调。
    if (d.dice?.on && !d.carol) { probes.forEach(detach); probes.clear(); }
    probes.add(job);
    if (d.dice?.on && !d.carol) job.timer = setTimeout(done, 300);
    job.receive = (r) => {
      clearTimeout(job.timer);
      const box = r && r[0];
      if (!box || !box.height || stale()) { done(); return; }
      job.receive = (q, id) => {
        const rc = q && q[0];
        if (rc && rc.height && rc.bottom > box.top && rc.top < box.top + box.height) { seen[id] = 1; added += 1; }
        if (--left === 0) done();
      };
      job.timer = setTimeout(done, 300);   // 行没渲染、永不回调:按已量到的落定
      ids.forEach((id) => this.createSelectorQuery().select('#' + id).boundingClientRect().exec(relay(job, id)));
    };
    this.createSelectorQuery().select('.chfull__scroll').boundingClientRect().exec(relay(job));
  },
  /** _settleStory 用:Skyline 下只量在屏的行(按文档顺序,alignRows 按 id 对回下标);WebView 返回 null = 照旧 selectAll */
  _skyLineIds(lines, chapterFull) {
    if (!this._sky) return null;
    if (!this._skyIO) { this._skyWatch(); return []; }
    const seen = this._skySeen || {}, out = [];
    (lines || []).forEach((ln, i) => { const id = rowId(ln, i, chapterFull); if (seen[id] && out.indexOf(id) < 0) out.push(id); });
    return out;
  },
  /** 量一次各背景层与滚动框的高度,给每层挂 applyAnimatedStyle。外观 / 章节换了、量过的高度变了才重挂。 */
  _skyBind() {
    if (!this._sky || inactive(this) || this.data.reducedMotion || PF.has('bgfx') || !this.data.chapterFull) return;
    const W = wx.worklet;
    if (!this._skyTop) { this._skyTop = W.shared(0); this._skyGx = W.shared(0); this._skyGy = W.shared(0); this._skyBound = {}; }
    const bound = this._skyBound, q = this.createSelectorQuery();
    q.select('.chfull__scroll').boundingClientRect();
    LAYERS.forEach(([id]) => q.select('#' + id).fields({ id: true, dataset: true, size: true }));
    detach(this._skyMeasure);
    const job = this._skyMeasure = { receive: (res) => {
      detach(job);
      const box = res && res[0];
      if (!box || !box.height || inactive(this) || bound !== this._skyBound) return;
      LAYERS.forEach(([id, move], n) => {
        const r = res[n + 1];
        if (!r) { layerTargets(id).forEach(sel => unbindStyle(this, sel)); delete bound[id]; return; }
        const ds = r.dataset || {};
        const span = move ? Math.max(0, (r.height || 0) - box.height) : 0;
        const k = ds.k ? Number(ds.k) : 1, loop = Number(ds.loop) === 1, tx = Number(ds.tx) || 0, ty = Number(ds.ty) || 0;
        const strips = hasBand(this.data, id);
        const key = [span, k, loop, tx, ty, strips].join(',');
        if (this._skyBound[id] === key) return;
        this._skyBound[id] = key;
        const update = layerUpdater(this._skyTop, this._skyGx, this._skyGy, k, loop, span, tx, ty);
        layerTargets(id).forEach((sel, i) => {
          if (!i || strips) bindStyle(this, sel, update);
          else unbindStyle(this, sel);
        });
      });
    } };
    q.exec(relay(job));
    this._skyDots();
  },
  /** 字后漂浮物:wfxKind / wfxDots 换了(play-look 设完回调)或量完一次时调用。同一种天气只挂一次。 */
  _skyDots() {
    if (!this._sky || inactive(this)) return;
    const kind = this.data.wfxKind || '', dots = this.data.wfxDots || [];
    // 同 index.wxml .wfx 的 wx:if:节点不在就不挂
    if (this.data.reducedMotion || PF.has('wfx') || !kind || !dots.length || !this.data.chapterFull || (this.data.wfxOff && kind !== 'star')) { stopDots(this); return; }
    if (this._skyDotsKey === kind + ':' + dots.length) return;
    stopDots(this);
    this._skyDotCount = dots.length;
    const W = wx.worklet;
    if (!this._skyClock) { this._skyClock = W.shared(this._skyAt || 0); if (!(this.data.dice && this.data.dice.calm)) runDots(this._skyClock); }   // 秒
    const win = (wx.getWindowInfo && wx.getWindowInfo()) || {}, H = win.windowHeight || 844;
    this._skyDotsKey = kind + ':' + dots.length;
    dots.forEach((d, i) => {
      const sp = dotSpec(kind, d.z);
      if (sp) bindStyle(this, '#wfx-' + i, dotUpdater(this._skyClock, H, (Number(d.y) || 0) / 100 * H, sp.v, sp.sx, sp.rot));
    });
  },
  /** 没人碰(dice-run.js _airWake):钟停在这一刻。钟只要在走,整页每一帧都要重铺,放着也发烫 */
  _skyRest(on) {
    const c = this._skyClock;
    if (!c || inactive(this)) return;
    if (on) c.value = Number(c.value) || 0; else runDots(c);
  },
  /** 页面走了、外观换了:漂浮物的钟一走 11 天,不停的话界面线程还在每帧改已经拆掉的节点 */
  _skyOff() {
    stopDots(this);
    if (!gone(this)) return;
    if (this._skyUnwatch) this._skyUnwatch();
    Object.keys(this._skyStyles || {}).forEach((sel) => unbindStyle(this, sel));
    cancel(this._skyGx); cancel(this._skyGy);
    this._skyTop = this._skyGx = this._skyGy = this._skyCurl = this._skyBound = this._skySeen = null;
  },
  /** 外观换了:层节点重建,下次 _skyBind 全部重挂 */
  _skyReset() {
    detach(this._skyMeasure);
    if (this._skyBound) { LAYERS.forEach(([id]) => layerTargets(id).forEach(sel => unbindStyle(this, sel))); this._skyBound = {}; }
    stopDots(this);
  },
  /** 纸本卷边:_paperTick 每拍算好的三个数。Skyline 写共享变量,界面那边自己画;返回 false = 不是 Skyline,照旧 setData。节点会重建,每次开始滑重挂一次 */
  _skyPaper(b, t, lift) {
    if (!this._sky || gone(this) || typeof this.applyAnimatedStyle !== 'function') return false;
    const { shared } = wx.worklet;
    const g = this._skyCurl || (this._skyCurl = { b: shared(0), t: shared(0), lift: shared(0), on: false });
    if (!b && !t && !lift) { g.on = false; g.b.value = g.t.value = g.lift.value = 0; return true; }
    if (!g.on) {
      g.on = true;
      bindStyle(this, '.plift', fadeUpdater(g.lift));
      bindStyle(this, '.pcurl--t', curlUpdater(g.t));
      bindStyle(this, '.pcurl--b', curlUpdater(g.b));
    }
    g.b.value = b; g.t.value = t; g.lift.value = lift;
    return true;
  },
  /** tilt.js 每次写目标 "x,y"(已按 0.1 取整)时调用;空 / 减弱动态 = 归零 */
  _skyTilt(s) {
    if (!this._sky || gone(this) || !this._skyGx) return;
    const a = String(s || '').split(',');
    const x = a.length < 2 ? 0 : Math.max(-1, Math.min(1, Number(a[0]) || 0));
    const y = a.length < 2 ? 0 : Math.max(-1, Math.min(1, Number(a[1]) || 0));
    if (this.data.reducedMotion) { this._skyGx.value = x; this._skyGy.value = y; return; }
    const { timing, Easing } = wx.worklet;
    this._skyGx.value = timing(x, { duration: TILT_EASE_MS, easing: Easing.out(Easing.quad) });
    this._skyGy.value = timing(y, { duration: TILT_EASE_MS, easing: Easing.out(Easing.quad) });
  },
};

module.exports = { methods, data: { sky: false, skyIco: '' }, LAYERS, skyOn, skyFade, bindStyle, unbindStyle, layerUpdater, dotSpec, dotUpdater, inkOf, icoVars, LINE_SEL };
