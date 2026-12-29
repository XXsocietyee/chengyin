// cy-playkit-estimate · 猜数字(2026-12-07 改照原型 web/src/world/games.js KIT.estimate:大数字 + 滑条 + 「就猜这个」)
//
// 是**滚筒**不是输入框。屏上只留三个数:中间那个是实的,上下两个是它的镜像 ——
// 翻过来、发虚、发淡。上一版我做成打字输入,那是另一个玩法:
// 打字要人先在心里有个数,滚轮是让人"滑到差不多"——后者才是估数。
//
// ★ 量程的来源与原型不同,这一处不得不改:
//   原型是本地 demo,拿 answer 的量级推上下限;而线上 **answer 是秘密,不下发**
//   (AdvancedGamePublicProjection#copyEstimate 剥掉 answer / tolerance / reveal)。
//   所以这里用服务端投影里的 min / max —— 那两个字段本来就是为这件事存在的。
//   拿答案推量程会把答案暗示出去,那正是投影要防的事。
//
// ★ 判定同样在服务端:客户端只报"我停在哪个数"。

const trace = require('../playkit-estimate/trace.js');
const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const { holdBackWhileDragging } = require('../../../../utils/native-back-guard.js');
const gkInline = require('../../utils/gk-inline.js');
const gkResult = require('../../utils/gk-result.js');

/** 滚筒的刻度。
 *  ★ 它是**滚轮**:中间是 500,上下就该是 499 和 501。跳着走的话那不叫滚轮,
 *  叫三个不相干的数摞在一起 —— 原型(playkit.html 的估数轮)一格永远是 1,
 *  量程再宽也靠拖动变速解决,不靠改刻度。
 *  我们的手势交给原生 picker-view,一两千个刻度它还撑得住,几万个会卡,
 *  所以只在超宽量程上才跳格;常见的 0–1000 一律一格一个数。 */
function stepFor(min, max) {
  const span = Math.max(0, num(max, 0) - num(min, 0));
  if (span <= 2000) return 1;
  if (span <= 20000) return 10;
  return Math.pow(10, String(Math.round(span)).length - 3);
}

function num(v, d) { const n = Number(v); return Number.isFinite(n) ? n : d; }

/** 刻度表。上限一定要落在表里,不然滑到底选不到量程上限。 */
function buildTicks(min, max) {
  const lo = num(min, 0);
  const hi = Math.max(lo, num(max, lo + 100));
  const step = stepFor(lo, hi);
  const out = [];
  for (let v = lo; v <= hi; v += step) out.push(v);
  if (out[out.length - 1] !== hi) out.push(hi);
  return out;
}

/** 数字去掉多余的小数尾巴:5.40 → 5.4,6.0 → 6。 */
function fmt(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return String(Math.round(n * 100) / 100);
}

/**
 * P-09 / P-10:交过之后的结果一行。服务端回执给 tier(HIT / CLOSE / MISS)、你的估数与真值;
 * 交之前三者都不在客户端。返回 null = 还没交。
 */
function resultLine(r) {
  const o = r || {};
  if (!o.submitted || !o.tier) return null;
  const unit = o.unit || '';
  const guess = fmt(o.guess);
  const answer = fmt(o.answer);
  const hasNums = guess !== '' && answer !== '';
  const diff = hasNums ? fmt(Math.abs(Number(o.guess) - Number(o.answer))) : '';
  const head = o.tier === 'HIT' ? '猜中了' : (o.tier === 'CLOSE' ? '差一点' : '差得有点远');
  const detail = !hasNums ? '' : (o.tier === 'HIT' && diff === '0'
    ? '正好 ' + answer + ' ' + unit
    : '你猜 ' + guess + ' ' + unit + ' · 实际 ' + answer + ' ' + unit + (diff !== '' && diff !== '0' ? ' · 差 ' + diff + ' ' + unit : ''));
  return { head, detail: detail.replace(/ +/g, ' ').trim(), reveal: String(o.reveal || '').trim(), miss: o.tier !== 'HIT' };
}

/**
 * 2026-11-24 业主:猜错可以接着猜。还没收摊(submitted=false)但已经交过(attempts>0)且没猜中 ⇒
 * 一行红字回执(服务端给的档位),滚筒与「就这个数」照常可用。真值此时不在客户端。
 */
function retryLine(r) {
  const o = r || {};
  if (o.submitted || !(Number(o.attempts) > 0) || !o.tier || o.tier === 'HIT') return null;
  return { head: o.tier === 'CLOSE' ? '差一点' : '差得有点远', miss: true };
}

/** 失手次数(给台面的次数点用):猜中的那一次不算失手。 */
function usedTries(attempts, tier) {
  const n = Number(attempts) > 0 ? Math.floor(Number(attempts)) : 0;
  return tier === 'HIT' ? Math.max(0, n - 1) : n;
}

/** 原型的结果句:按档位一句 + 「答案是 X 单位」。档位与真值都来自服务端回执(交之前不在客户端)。 */
const TIER_WORD = { HIT: '几乎猜中！', CLOSE: '很接近。', MISS: '差得有点多。' };
function okLine(r) {
  const o = r || {};
  if (!o.tier) return '';
  const answer = fmt(o.answer);
  return (TIER_WORD[o.tier] || TIER_WORD.MISS) + (answer !== '' ? '答案是 ' + answer + (o.unit ? ' ' + o.unit : '') : '');
}

// 新仪表只用量程中点定位尺面，操作前不选数；旧滑条仍从下限开始。
function initialIndex(ticks, art) {
  return art ? nearestIndex(ticks, (Number(ticks[0]) + Number(ticks[ticks.length - 1])) / 2) : 0;
}

// L02-042
function nearestIndex(ticks, value) {
  const v = Number(value);
  if (!Array.isArray(ticks) || !ticks.length || !Number.isFinite(v)) return 0;
  let best = 0;
  ticks.forEach((t, k) => { if (Math.abs(Number(t) - v) < Math.abs(Number(ticks[best]) - v)) best = k; });
  return best;
}

/** 手指横坐标 → 最近的一格(真机 1219 R3:滑条手势自己接,不再靠透明原生 slider)。
 *  rect 是轨(.est__r)的 boundingClientRect;钮宽 thumbW:钮心在 left + thumbW/2 到 right - thumbW/2 之间走,
 *  和 wxml 里 left:calc((100% - 54rpx) * ratio) 同一把尺。轨外夹到两头。 */
function xToIndex(x, rect, lastIndex, thumbW) {
  const last = Math.max(0, Math.floor(Number(lastIndex) || 0));
  const w = rect ? Number(rect.width) : 0;
  const px = Number(x);
  if (!last || !(w > 0) || !Number.isFinite(px)) return 0;
  const tw = Math.max(0, Math.min(w, Number(thumbW) || 0));
  const travel = w - tw;
  if (!(travel > 0)) return 0;
  const r = (px - (Number(rect.left) || 0) - tw / 2) / travel;
  return Math.round(Math.max(0, Math.min(1, r)) * last);
}

function touchX(e) {
  const t = (e && ((e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]))) || null;
  if (!t) return NaN;
  return Number(t.clientX != null ? t.clientX : t.pageX);
}

/** 原型 gameApi:判对 = 彩色抖点波(台面 ring(false)),判错 = 红波(台面 nudge());波由台面画,这里只报一声 */
function stageWave(comp, bad) { gkResult.judge(comp, bad); }

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    art: String,
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    unit: { type: String, value: '' },
    min: { type: Number, value: 0 },
    max: { type: Number, value: 1000 },
    limitSeconds: { type: Number, value: 0 },
    maxTries: { type: Number, value: 0 },
    // 2026-11-24 可重猜:服务端已记下的作答次数;submitted 现在是「收摊了」(猜中或次数用完)
    attempts: { type: Number, value: 0 },
    // P-09:交过之后服务端回执才带这几样;交之前 submitted=false,其余为空
    submitted: { type: Boolean, value: false },
    tier: { type: String, value: '' },
    guess: { type: Number, value: 0 },
    answer: { type: Number, value: 0 },
    reveal: { type: String, value: '' },
    failureSeq: { type: Number, value: 0 },
    // 真机 1219 R2:站点作者写的失败回复(服务端 lastFeedback);有就替掉「差一点 / 差得有点远」
    feedback: { type: String, value: '' },
    hintOn: { type: Boolean, value: false },
  },
  data: {
    ratio: 0,
    curText: '0',
    locked: false,
    submitting: false,
    moved: false,   // 拖过滑条才让交(K-R2-1)
    result: null,
    used: 0,
    gres: null,
    gkWon: '',
    gkFlash: false,
    idleRest: false,
  },
  lifetimes: {
    attached() { this.onIdleWake(); },
    detached() { clearTimeout(this._idleT); this._idleT = null; this._endDrag(); gkResult.clearTimers(this); clearTimeout(this._sendT); },
  },
  pageLifetimes: {
    hide() { clearTimeout(this._idleT); this._idleT = null; if (!this.data.idleRest) this.setData({ idleRest: true }); },
    show() { this.onIdleWake(); },
  },
  observers: {
    // 台面可在量程之后才传入外观。只补画当前档位，不重开本局。
    art(value) {
      if (value && this.data.show && this._ticks && !this.data.scale) {
        const blank = !this.data.moved && !this.data.result && !this._retry;
        this._paint(blank ? initialIndex(this._ticks, true) : this._index, blank);
      }
    },
    failureSeq: function (value) {
      if (this.data.art && (!this._pending || value === this._failure)) return;
      if (!value || this.data.locked) return;
      this._pending = false; clearTimeout(this._sendT);
      if (this.data.submitting) this.setData({ submitting: false });
      gkResult.bad(this, '没交上，再点一次', { stay: true });   // 被拒的原因写在玩法面板上,故事流里那块面板是藏着的
    },
    'submitted, tier, guess, answer, reveal, unit, attempts': function (submitted, tier, guess, answer, reveal, unit, attempts) {
      const result = resultLine({ submitted, tier, guess, answer, reveal, unit });
      const retry = retryLine({ submitted, tier, attempts });
      // 只认本机刚交上去的那一次回执(重进页面带着旧回执不再震)
      if (this.data.art && this._pending && Number(attempts) === (this._seenAttempts || 0) && !result) return;
      const fresh = !!this._pending && Number(attempts) > (this._seenAttempts || 0);
      if (fresh) { this._pending = false; clearTimeout(this._sendT); }
      this._seenAttempts = Number(attempts) > 0 ? Number(attempts) : 0;
      // 第十二轮 k7 N2:服务端把这一局重开了(回执从「交过」回到「没交」)⇒ 解锁,「就猜这个」重新能交
      const reset = !result && !!this.data.result;
      this._retry = retry;
      this.setData({ used: usedTries(attempts, tier), submitting: false, result, locked: !!result || (!reset && this.data.locked) });
      // 原型 api.ok / api.bad 每次追加一块新的 .gres:先收掉上一块,行的入场与 ✓ / ✗ 的点阵才会再演一遍(连错 / 错后对)
      if (fresh && this.data.gres) this.setData({ gres: null });
      if (this.data.art && fresh && (retry || result?.miss)) {
        this._missed?.add(this._index);
        this.setData({ moved: false });
        this._paint(this._index);
      }
      if (this.data.art && result?.miss) {
        gkResult.bad(this, this.data.feedback || result.head, { silent: !fresh, stay: true });
      } else if (result) { gkResult.ok(this, okLine({ tier, answer, unit }), { silent: !fresh, won: '猜 ' + fmt(guess) + (unit || '') }); if (fresh) stageWave(this, false); }   // 原型 result '猜 ' + r.value + d.unit
      else if (fresh && retry) { gkResult.bad(this, this.data.feedback || retry.head, { stay: true }); stageWave(this, true); }
      else if (reset) gkResult.reset(this);
      // L02-042
      if (result && this._ticks) this._paint(nearestIndex(this._ticks, guess));
    },
    'show, min, max': function (show, min, max) {
      if (!show && this.data.art) { this._pending = false; clearTimeout(this._sendT); this._endDrag(); }
      if (!show) { this._lastX = this._beforeDrag = null; this._begunSig = null; this._rect = null; if (this.data.submitting) this.setData({ submitting: false }); return; }
      const ticks = buildTicks(min, max);
      const sig = min + ':' + max;
      if (this.data.art && this._begunSig !== sig) {
        this._missed = new Set();
        if (this._retry) this._missed.add(nearestIndex(ticks, this.data.guess));
        this._paintSig = null;
        this._pending = false;
        clearTimeout(this._sendT);
      }
      if (this.data.art && this._pending) return;
      /* 真机 1219 R2(K-R2-1):页面每回写一次 kit,这条观察器都会再跑(同值也跑)。以前每次都把滑钮拽回开局 / 上次的数,
         页面回写得勤(回执、提示面板、failureSeq)时滑条像是冻住了。同一量程只在第一次摆位,之后留在玩家拖到的地方。 */
      // 轨的位置每次打开重量一次(第一下按下时量:开场动画还在走的时候量出来是歪的),量过就缓存
      if (this._paintSig !== sig) this._rect = null;
      const keep = this._paintSig === sig && !!this._ticks && !this.data.result;
      this._paintSig = sig;
      this._ticks = ticks;
      this._lastIndex = Math.max(0, ticks.length - 1);   // 只给轨上手势换算用,不渲染(U4)
      this.setData({ locked: !!this.data.result, submitting: false });
      if (!keep) {
        const back = !!(this.data.result || this._retry);
        this._paint(back ? nearestIndex(ticks, this.data.guess) : initialIndex(ticks, this.data.art), !back);
        const moved = !this.data.art && back;
        if (moved !== this.data.moved) this.setData({ moved });
      }
      // L02-036
      if (this._begunSig === sig) return;
      this._begunSig = sig;
      const stage = this.selectComponent('#cy-play-stage');
      if (stage) stage.begin();
    },
  },
  methods: {
    onIdleWake() {
      clearTimeout(this._idleT);
      if (this.data.idleRest) this.setData({ idleRest: false });
      this._idleT = setTimeout(() => { this._idleT = null; if (!this.data.idleRest) this.setData({ idleRest: true }); }, 12000);
    },
    _resultLine: resultLine,   // 纯算法出口,供单测(没人读的几个已撤:z37 体积棘轮)
    _xToIndex: xToIndex,

    /** 大数字 + 滑钮位置一起跟着当前格走。 */
    _paint(i, blank = false) {
      const t = this._ticks || [];
      const last = Math.max(0, t.length - 1);
      const k = Math.max(0, Math.min(last, Number(i) || 0));
      this._index = k;
      if (this.data.art) {
        if (!this.data.wave) this.setData({ wave: trace(626, 250, 64) });
        const scale = [];
        // 只移动表盘，刻度与读数共用实际档位，短量程也铺开。
        const span = Math.max(1, Math.min(last, 40));
        const digits = Math.max(fmt(t[0]).length, fmt(t[last]).length);
        const major = Math.ceil(span / (digits > 5 ? 2 : 4));
        for (let j = Math.max(0, k - 20); j <= Math.min(last, k + 20); j++) {
          const left = 50 + (j - k) * 100 / span;
          if (left < 0 || left > 100) continue;
          const label = left >= 12 && left <= 88 && !((j - k) % major) && (j === k || digits <= 8) ? fmt(t[j]) : '';
          scale.push({ j, left, label: blank && j === k ? '' : label, miss: this._missed?.has(j) || false });
        }
        this.setData({ scale, ratio: last ? Number((k / last).toFixed(4)) : 0, curText: blank ? '' : fmt(t[k]) });
        return;
      }
      this.setData({ ratio: last > 0 ? Number((k / last).toFixed(4)) : 0, curText: String(t[k] == null ? '' : t[k]) });
    },

    onSlide(e) {
      const i = Number(e.detail && e.detail.value) || 0;
      if (this.data.art && this._pending) return;
      if (i === this._index && !(this.data.art && this.data.curText === '')) return;
      // L02-042
      if (this.data.locked) { this._paint(this._index); return; }
      this._paint(i);
      if (!this.data.moved) this.setData({ moved: true });
    },

    onNudge(e) {
      if (this.data.locked || !this._ticks) return;
      const d = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.d) || 0;
      const k = Math.max(0, Math.min(this._ticks.length - 1, (this._index || 0) + d));
      this.onSlide({ detail: { value: k } });
    },

    /** 量一次轨和钮(boundingClientRect),缓存到 this._rect;量回来再把这一下手势补上 */
    _measure() {
      if (this._measuring) return;
      this._measuring = true;
      this.createSelectorQuery().select('.est__r').boundingClientRect().select('.est__thumb').boundingClientRect().exec((res) => {
        this._measuring = false;
        const r = res && res[0];
        if (!r || !(r.width > 0)) return;
        this._rect = { left: r.left, width: r.width };
        this._thumbW = (res[1] && res[1].width) || 0;
        if (Number.isFinite(this._lastX)) this._slideTo(this._lastX);
      });
    },
    _slideTo(x) {
      if (this.data.locked || !this._rect || !Number.isFinite(x)) return;
      if (this.data.art) {
        const i = this._origin + Math.round((this._startX - x) * 40 / this._rect.width);
        this.onSlide({ detail: { value: Math.max(0, Math.min(this._lastIndex, i)) } });
        return;
      }
      this.onSlide({ detail: { value: xToIndex(x, this._rect, this._lastIndex, this._thumbW) } });
    },
    // 按在轨上 = 跳到那一格;横拖跟手;松手落在最后一格。locked(交过)一律不接
    onTrackStart(e) {
      if (this.data.locked || !this._ticks) return;
      this._drag = true; holdBackWhileDragging(true);   // 真机 z36 Q76:从左缘起手的拖动别被安卓认成返回把玩法关掉(utils/native-back-guard.js)
      this._lastX = touchX(e);
      this._beforeDrag = { index: this._index, blank: this.data.curText === '', moved: this.data.moved };
      if (this.data.art) { this._origin = this._index; this._startX = this._lastX; }
      if (this._rect) this._slideTo(this._lastX); else this._measure();
    },
    onTrackMove(e) {
      if (!this._drag || this.data.locked || !this._ticks) return;
      this._lastX = touchX(e);
      this._slideTo(this._lastX);
    },
    _endDrag() { if (this._drag) { this._drag = false; holdBackWhileDragging(false); } },
    onTrackEnd(e) {
      this._endDrag();
      const before = this._beforeDrag;
      this._beforeDrag = null;
      if (!before || this.data.locked || !this._ticks) return;
      if (e.type === 'touchcancel') {
        this._lastX = null;   // 量尺可能还没回来
        this._paint(before.index, before.blank);
        if (before.moved !== this.data.moved) this.setData({ moved: before.moved });
        return;
      }
      const x = touchX(e);
      if (Number.isFinite(x)) this._lastX = x;
      this._slideTo(this._lastX);
    },

    onSubmit() {
      if (this.data.locked || this.data.submitting || !this.data.moved) return;
      if (this.data.art && (!this.data.show || this._pending)) return;
      this._failure = this.data.failureSeq;
      const guess = (this._ticks || [])[this._index];
      if (guess == null) return;
      this._pending = true;
      this.setData({ submitting: true });
      // 回执一直不来(网络悬着 / 玩法面板进了待确认而故事流里看不见)就把按钮还给玩家;重复提交由 cy-advanced-game 挡
      clearTimeout(this._sendT);
      if (!this.data.art) this._sendT = setTimeout(() => { this._sendT = null; this._pending = false; if (this.data.submitting) this.setData({ submitting: false }); }, 10000);
      this.triggerEvent('submit', { guess });
    },
    /* 真机 z31(爷爷的画):故事流刚滚过(惯性还没停)时第一下「就猜这个」被系统拿去停滚动,tap 不派发,要点第二下。
       在外层 capture 阶段自己认一次「按下抬起没挪动」= 点了这颗钮;正常的 tap 随后再来时 onSubmit 已在 submitting,不会交两次 */
    // 真机 z37 Q77g:挂在钮自己身上(capture),不再看 e.target.dataset —— Skyline 上 target 可能是钮里的文字节点,认不出就一直落空
    onGoDown(e) {
      const t = e && e.touches && e.touches[0];
      this._goTouch = t ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
    },
    onGoUp(e) {
      const d = this._goTouch, t = e && e.changedTouches && e.changedTouches[0];
      this._goTouch = null;
      if (!d || !t || Date.now() - d.at > 700 || Math.abs(t.clientX - d.x) > 12 || Math.abs(t.clientY - d.y) > 12) return;
      this.onSubmit();
    },
    onHint() { this.triggerEvent('hint'); },

    onVerdict(e) { this.triggerEvent('verdict', e.detail); },
    // 「继续」与退出同一个出口:宿主收起玩法;故事流里已可继续就接着走(pages/play closePlayKit)
    onClose() { this.triggerEvent('close'); },
  },
});
