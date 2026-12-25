// r17 #12 多槽指认:slotList = 追加陈述槽(怎么 / 为什么),确认层里逐槽选一项(改选不耗机会),全选才能确认,
// 交 accuse {suspectId, slots};没配槽 = 原 submit {optionId}。closeLine = 服务端「≤N 处错」那一句。
// cy-playkit-accusation · 指认结案(施工清单 UG-03 / UG-04,§27.9;l-kits 2026-11-10 照 proto/game gp-kit-accuse 改版)
//
// 五步固定:看线索板(便签可点开)→ 翻页看嫌疑人(一次一张,只显示服务端给的已获证词)→ 「指认 X」
// → 居中弹窗二次确认后才交原 SUBMIT_QA 的 optionId → 结论只读服务端 accusation.result,整屏点阵 ✓ / ✗。
// ★ 正确人物、结局文案、留痕码都不在确认前的回包里;本组件不判对错、不推断「提前」。
// ★ readyForBase 不是成功:有限次数答错耗尽时它也为 true —— 这里根本不读它。
// ★ 便签只画服务端回读的已获得线索(view.clues);没有就没有便签,不编占位。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const gkResult = require('../../utils/gk-result.js');
const { lookKey } = require('../../utils/sky-style.js');
const { toList, keyed } = require('../../utils/kit-list.js');
const kitImg = require('../../utils/kit-img.js');   // r17-L21(c5 P2-1)
const { motionScale } = require('../../../../utils/motion-scale.js');
const { FRESH_MS, openCmd, closeCmd } = require('../../../../components/proto-pop/origin.js');

const CF_OUT_MS = 360;   // 原型 moregames.js popup() close:liquidClose + 360ms 后移除
const FLIP_MS = 480;    // = --cy-motion-flip(MOTION.md §2.1);减少动态效果时 10ms
const OK_AFTER_MS = 1100;   // 原型 end(true):setTimeout(() => api.ok(…), rm() ? 0 : 1100)
/* 便签在板上的位置与倾斜(原型三张:左上 / 中下 / 右上;再多的循环错开,最多画 6 张)。
   真机 1219(K7):左边距按板宽的百分比(右侧槽 ≤ 62%,便签最宽 34%),原来按固定 rpx,第 3 / 6 张在 375px 卡里被切掉右半 */
const PIN_SLOTS = [[6, 36, -4], [40, 120, 3], [62, 32, -2], [17, 136, 4], [50, 48, -3], [60, 130, 2]];
const MAX_PINS = 6;

function withInitials(suspects) {
  return toList(suspects).map((s) => Object.assign({}, s, { initial: Array.from(String(s.name || ''))[0] || '' },
    s.avatar ? { avatar: kitImg.fit(s.avatar, 'card'), raw: s.avatar } : {}));   // r17-L21(c5 P2-1):嫌疑人头像出卡片宽缩略图
}

/** 二次确认文案:必须写明「这是最终指认」(UG-03)。r2 起由本屏自己的确认层展示,不再走系统弹窗。 */
function confirmContent(name) {
  return '这是最终指认：' + (name || '所选人物');
}

/** 结论 → 记号:结案 = 成功(✓),失败 = 失败(✗),结算确认中 = 调查中(不画记号,只有一行字)。 */
function animKind(outcome, pending) {
  if (outcome === 'SOLVED' || outcome === 'EARLY') return 'success';
  if (outcome === 'FAILED') return 'fail';
  return pending ? 'wait' : '';
}

/** 已获得线索 → 板上的便签(位置 / 倾斜按槽位循环)。 */
function pinsOf(clues) {
  return toList(clues).slice(0, MAX_PINS).map((c, i) => {
    const slot = PIN_SLOTS[i % PIN_SLOTS.length];
    return { id: c.id || String(i), name: c.name || '线索', text: c.text || '', img: c.img || '', x: slot[0], y: slot[1], rot: slot[2] };
  });
}

/* r17 L11 自检:确认层陈述槽区的高度(rpx)。面板 max-height 80%,其余固定件(头像 / 标题 / 副标题 / 两个按钮 / 内边距)约 560rpx,
   槽区给剩下的,至少 220rpx(一个槽 + 一行胶囊),最多 640rpx;measured = 实测内容高(rpx),0 = 还没量,按条数估 */
const SLOT_FIXED_RPX = 560, SLOT_MIN_RPX = 220, SLOT_MAX_RPX = 640;
function winSize() {
  try { const i = typeof wx !== 'undefined' && (typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : wx.getSystemInfoSync()); if (i && i.windowWidth > 0 && i.windowHeight > 0) return i; } catch (e) { /* 按 375×667 */ }
  return { windowWidth: 375, windowHeight: 667 };
}
function winWidth() { return winSize().windowWidth; }
function slotCapRpx(info) {
  const w = info || winSize();
  const cap = Math.floor(w.windowHeight * 750 / w.windowWidth * 0.8 - 76 - SLOT_FIXED_RPX);
  return Math.max(SLOT_MIN_RPX, Math.min(SLOT_MAX_RPX, cap));
}
function slotBoxRpx(slots, measured, cap) {
  const list = toList(slots);
  if (!list.length) return 0;
  const est = list.reduce((n, s) => n + 70 + Math.ceil(toList(s.options).length / 3) * 72, 0);
  return Math.min(cap, Math.ceil(measured > 0 ? measured : est));
}
/* .ac-probe 读出的外观 → 挂到页面根的弹窗变量;缺一项返回 ''(留在卡里) */
const PROBE_FIELDS = ['backgroundColor', 'color', 'borderTopColor', 'borderBottomColor', 'borderTopLeftRadius', 'fontFamily'];
function portalVars(box) {
  const v = (k) => String((box && box[k]) || '').replace(/[;\x22{}]/g, (c) => (c === '"' ? "'" : '')).trim();
  const bg = v('backgroundColor'), ink = v('color'), mute = v('borderTopColor'), base = v('borderBottomColor'), r = v('borderTopLeftRadius'), font = v('fontFamily');
  if (!bg || !ink || !mute || !base || !r || /^(transparent|rgba\(0, 0, 0, 0\))$/.test(bg)) return '';
  return '--lk-pop:' + bg + ';--lk-ink:' + ink + ';--gk-ink:' + ink + ';--ink:' + ink + ';--lk-mute:' + mute + ';--gk-mute:' + mute + ';--sub:' + mute
    + ';--lk-bg:' + base + ';--gk-btn-r:' + r + (font ? ';font-family:' + font : '');
}

const { holdSubmit, releaseSubmit } = require('../../utils/submit-hold.js');
const { stripLeadingHandMark } = require('../../utils/hand-mark.js');

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    hintOn: { type: Boolean, value: false },
    inline: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    boardImg: { type: String, value: '' },
    boardAlt: { type: String, value: '' },
    intro: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    suspectList: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    clues: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    outcome: { type: String, value: '' },
    outcomeLabel: { type: String, value: '' },
    pending: { type: Boolean, value: false },
    wrongAttempt: { type: Boolean, value: false },
    retryNote: { type: String, value: '' },
    screen: { type: null, value: [] },   /* type:null:页面按点路径更新 playKit.kit.* 时 Array 型属性会被重置成 [](#298 / #314 / 守卫 sweep-1211);读的地方都过 toList */
    slotList: { type: null, value: [] },
    closeLine: { type: String, value: '' },
    teamVote: { type: Boolean, value: false },   // r17 L15:组队领队可把嫌疑人发给全队投票
    teamPick: { type: String, value: '' },   // r17 L15:全队投票结果(嫌疑人 id);只把卡翻到那一位,结案仍由本人确认后交服务端判
  },
  data: { screenList: [], introList: [], suspects: [], susCount: 0, pins: [], pinCount: 0, cur: 0, outIdx: -1, inIdx: -1, confirmOpen: false, confirmText: '', cfOn: false, cfOut: false, cfCmd: '', cfMs: 1, cfVars: '', clueOpen: -1, illus: '', endOn: false, retryShown: '', errOn: true, slots: [], slotCount: 0, slotsReady: true, slH: 0 },
  observers: {
    screen(v) { this.setData({ screenList: keyed(v) }); },   // 真机 Q107c:_k 作 wx:key   /* 渲染用归一后的副本 screenList(不写回被监听的 screen:那是自触发 observer) */
    intro(v) { this.setData({ introList: keyed(v) }); },   /* 渲染用归一后的副本 introList(不写回被监听的 intro:那是自触发 observer) */
    // 指错(还能再指):那一行字升上来的同时台面过一次红色点阵波(原型 judge → badQuiet → api.bad)
    // FEEDBACK 1210-B:每一次指错那一行都重新升上来(原型 judge():摘 is-show → 回流 → 再挂),不是第一次升、之后就停着
    wrongAttempt(value) {
      if (!value || !this._submitted) return;
      this._submitted = false;
      gkResult.judge(this, true);
      this._clearErr();
      if (this.data.reducedMotion) { if (!this.data.errOn) this.setData({ errOn: true }); return; }
      this.setData({ errOn: false });
      this._errT = setTimeout(() => { this._errT = null; this.setData({ errOn: true }); }, 34);
    },
    slotList() { this._slots(this._picks || {}); },
    retryNote(value) {
      const retryShown = stripLeadingHandMark(value);
      if (retryShown !== this.data.retryShown) this.setData({ retryShown });
    },
    'outcome, pending, show': function (outcome, pending, show) {
      releaseSubmit(this);
      const illus = animKind(outcome, pending);
      // 结局整屏和 WXML 同一个条件(有结果且不是 WRONG,或确认中):原来只认已知结果种类,其余结果整屏挂上却不淡入 = 一片空白(2026-12-09 verdict 2)
      const ending = !!show && ((!!outcome && outcome !== 'WRONG') || !!pending);
      this.setData({ illus });
      this._clearEnd();
      // 刚交完的这一次才画判定波(原型 end():对 → api.ok 的彩色点阵波,错 → 红);重进旧结局不画
      // FEEDBACK 1210-B:结案 → 原型 end(true) 1100ms 后才 api.ok(…, true)([15,40,25] + 彩色点阵波,减少动态 0ms);
      // 指认失败 → 原型 end(false) 只 vibrate(60),不扫红波、不闪红圈
      if (this._submitted && show && (illus === 'success' || illus === 'fail')) {
        this._submitted = false;
        if (illus === 'success') {
          this._clearOk();
          this._okT = setTimeout(() => { this._okT = null; if (this.data.show) gkResult.judge(this, false); }, this.data.reducedMotion ? 0 : OK_AFTER_MS);
        } else gkResult.hapticBad(this);
      }
      if (!ending) { this.setData({ endOn: false }); return; }
      // 结果整屏:先落起点样式,两帧后再加 is-on 让标题 / 结局段 / 按钮依次升上来(减少动态效果直接终态)
      if (this.data.reducedMotion) { this.setData({ endOn: true }); return; }
      this._endT = setTimeout(() => { this._endT = null; this.setData({ endOn: true }); }, 34);
    },
    'teamPick, suspects': function (pick, list) {
      const i = pick ? toList(list).findIndex((x) => String(x.id) === pick) : -1;
      if (i >= 0 && i !== this.data.cur && !this._flipT) this.setData({ cur: i });
    },
    clues: function (clues) { clues = toList(clues); const pins = pinsOf(clues); this.setData({ pins, pinCount: pins.length }); },
    'show, suspectList': function (show, list) { list = toList(list);
      if (!show) { this._clearFlip(); this._clearPop(); this.setData({ confirmOpen: false, cfOn: false, cfOut: false, cfCmd: '', clueOpen: -1, outIdx: -1, inIdx: -1 }); return; }
      const suspects = withInitials(list);
      const cur = Math.min(this.data.cur, Math.max(0, suspects.length - 1));
      // WXML 不读 .length:几位嫌疑人在这里算好(属性数组也可能以 {0:…} 进来,先拉平)
      this.setData({ suspects, cur, susCount: suspects.length }, () => this._probe());
    },
  },
  lifetimes: { detached() { this._clearFlip(); this._clearEnd(); this._clearPop(); this._clearOk(); this._clearErr(); releaseSubmit(this); } },
  methods: {
    /** r17-L21:列表缩略图出错 → 这一张换回原图一次 */
    onKitImgErr(e) {
      const i = Number(((e && e.currentTarget && e.currentTarget.dataset) || {}).i); const list = this.data.suspects || []; const it = list[i];
      const next = it && kitImg.fallback(it.avatar, it.raw);
      if (next) this.setData({ suspects: list.map((row, j) => (j === i ? Object.assign({}, row, { avatar: next }) : row)) });
    },
    _animKind: animKind,
    _portalVars: portalVars,
    _pinsOf: pinsOf,
    _clearFlip() { if (this._flipT) { clearTimeout(this._flipT); this._flipT = null; } },
    _clearEnd() { if (this._endT) { clearTimeout(this._endT); this._endT = null; } },
    _clearPop() { if (this._popT) { clearTimeout(this._popT); this._popT = null; } if (this._outT) { clearTimeout(this._outT); this._outT = null; } },
    _clearOk() { if (this._okT) { clearTimeout(this._okT); this._okT = null; } },
    _clearErr() { if (this._errT) { clearTimeout(this._errT); this._errT = null; } },
    /** 确认 / 线索弹窗开着(收回途中不算:原型 close 时 cfOpen 当场置假) */
    _cfLive() { return !!(this.data.confirmOpen || this.data.clueOpen >= 0) && !this.data.cfOut; },
    /** press.wxs data-origin:按下的控件矩形 = 弹窗长出的起点(原型 LAST_PRESS) */
    onPressOrigin(r) { if (r && r.width > 0) this._pressAt = { left: r.left, top: r.top, width: r.width, height: r.height, at: Date.now() }; },
    _origin() { const o = this._pressAt; return o && Date.now() - o.at < FRESH_MS ? { left: o.left, top: o.top, width: o.width, height: o.height } : null; },
    /** 翻到下一位:当前这张绕竖轴翻出去、下一张翻进来;翻完才换「指认 X」。 */
    onFlipNext() { this._flipBy(1); },
    /** 2026-12-07 业主规则「按钮,不要滑动」:D-56 的左右滑翻页去掉,换成卡组底部的 上一位 / 下一位 两颗箭头。 */
    onFlipPrev() { this._flipBy(-1); },
    _flipBy(step) {
      const n = this.data.suspects.length;
      if (n < 2 || this._flipT || this._cfLive()) return;
      const cur = this.data.cur;
      const next = (cur + step + n) % n;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });
      this.setData({ outIdx: cur, inIdx: next });
      this._flipT = setTimeout(() => {
        this._flipT = null;
        this.setData({ cur: next, outIdx: -1, inIdx: -1 });
      }, this.data.reducedMotion ? 10 : FLIP_MS);
    },
    /** 弹窗两帧后加 is-on:起点样式先落地,过渡才看得见。
        字段写死成字面量,不拼 patch:动态 setData 门禁核不出写了哪些顶层字段。 */
    _popIn() {
      this._clearPop();
      if (this.data.reducedMotion) { this.setData({ cfOn: true, cfOut: false, cfCmd: '' }); return; }
      const from = this._origin();
      const seq = (this._cfSeq = (this._cfSeq || 0) + 1);
      this.setData({ cfOn: false, cfOut: false, cfMs: motionScale() });
      // 原型 popup():面板从刚按下的控件长出来(liquidOpen,spring2 k260 c19),遮罩 .3s 变暗 —— 同一个 morph.wxs popCmd
      this._popT = setTimeout(() => { this._popT = null; this.setData({ cfOn: true, cfCmd: openCmd(seq, from) }); }, 34);
    },
    /** 收:遮罩 .3s 淡、面板缩回起点(liquidClose k700 c52,opacity .16s 延 .06s),360ms 后卸载;减少动态直接卸 */
    _popOut() {
      this._clearPop();
      if (this.data.reducedMotion) { this.setData({ confirmOpen: false, clueOpen: -1, cfOn: false, cfOut: false, cfCmd: '' }); return; }
      this.setData({ cfOn: false, cfOut: true, cfCmd: closeCmd(this._cfSeq || 0) });
      this._outT = setTimeout(() => { this._outT = null; this.setData({ confirmOpen: false, clueOpen: -1, cfOut: false, cfCmd: '' }); }, CF_OUT_MS * (this.data.cfMs || 1));
    },
    /** 手机上问一次外观要等 1 秒：题一露出来就先问好存着，点开弹窗直接用。还没回就等那一次；外观换了、没读到的重问 */
    _probe() {
      const key = this.data.inline && this.data.show && this.createSelectorQuery ? lookKey(this) : '';
      if (!key) return null;
      if (this._pv && this._pv.key === key) return this._pv;
      const p = this._pv = { key, done: false, vars: '', wait: [] };
      this.createSelectorQuery().select('.ac-probe').fields({ computedStyle: PROBE_FIELDS }, (box) => {
        p.done = true; p.vars = portalVars(box);
        if (!p.vars && this._pv === p) this._pv = null;
        p.wait.splice(0).forEach((f) => f(p.vars));
      }).exec();
      return p;
    },
    _withVars(open) {
      if (!this.data.inline) { open(''); return; }
      const p = this._probe();
      if (p) { if (p.done) open(p.vars); else p.wait.push(open); return; }
      const q = this.createSelectorQuery && this.createSelectorQuery();
      if (!q) { open(''); return; }
      q.select('.ac-probe').fields({ computedStyle: PROBE_FIELDS }, (box) => open(portalVars(box))).exec();
    },
    onOpenClue(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (!this.data.pins[i] || this._cfLive()) return;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });
      this._withVars((cfVars) => {
        if (this._cfLive()) return;
        this._clearPop();
        this.setData({ cfVars, confirmOpen: false, cfOut: false, clueOpen: i });
        this._popIn();
      });
    },
    onCloseClue() { if (this.data.clueOpen >= 0 && !this.data.cfOut) this._popOut(); },
    /** 线索图读不出来:只撤这一张图,文字照旧 —— 不显示破图(与 UG-02 选项图同一规则)。 */
    onClueImgError(e) {
      const i = Number(e.currentTarget.dataset.i);
      if (!(this.data.pins[i] && this.data.pins[i].img)) return;
      this.setData({ ['pins[' + i + '].img']: '' });
    },
    /** 「指认 X」:先开居中确认弹窗;弹窗里再确认才交原 SUBMIT_QA。 */
    onConfirm() {
      const pick = this.data.suspects[this.data.cur];
      if (!pick || this._cfLive() || this._flipT) return;
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });
      this._withVars((cfVars) => {
        if (this._cfLive()) return;
        this._clearPop();
        this.setData({ cfVars, confirmOpen: true, cfOut: false, clueOpen: -1, confirmText: confirmContent(pick.name), slH: slotBoxRpx(this.data.slots, 0, slotCapRpx()) }, () => this._fitSlots());
        this._popIn();
      });
    },
    onConfirmCancel() { if (this.data.confirmOpen && !this.data.cfOut) this._popOut(); },
    _slots(picks) {
      const l = toList(this.properties.slotList);
      this._picks = picks;   // 选中的槽位只在提交时读,不进渲染(死数据字段门禁)
      this.setData({ slotCount: l.length, slotsReady: l.every((s) => !!picks[s.id]),
        slots: l.map((s) => ({ id: s.id, label: s.label, options: toList(s.options).map((o) => ({ id: o.id, label: o.label, on: picks[s.id] === o.id })) })) });
    },
    /** 陈述槽区定高:先按条数估一个(首帧不空),渲染后量 .ac-sl__in 的真实高度,再与小屏可用高度取小 */
    _fitSlots() {
      if (!this.data.slotCount || !this.createSelectorQuery) return;
      const q = this.createSelectorQuery();
      q.select('.ac-sl__in').boundingClientRect((r) => {
        if (!r || !(r.height > 0) || !this.data.confirmOpen) return;
        const h = slotBoxRpx(this.data.slots, r.height * 750 / winWidth(), slotCapRpx());
        if (h !== this.data.slH) this.setData({ slH: h });
      }).exec();
    },
    onPickSlot(e) { const d = e.currentTarget.dataset; this._slots(Object.assign({}, this._picks, { [d.slot]: d.option })); },
    onConfirmGo() {
      const pick = this.data.suspects[this.data.cur];
      if (!pick || !this.data.confirmOpen || this.data.cfOut) return;
      const n = this.data.slotCount;
      if (n && !this.data.slotsReady || !holdSubmit(this)) return;
      this._popOut();   // 原型 确认指认:close(); vibrate(20); judge(p) —— 收回与提交同时起
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
      this._submitted = true;
      this.triggerEvent(n ? 'accuse' : 'submit', n ? { suspectId: pick.id, slots: this._picks || {} } : { optionId: pick.id });
    },
    onTeamVote() {
      const options = this.data.suspects.map((x) => ({ id: String(x.id), label: Array.from(String(x.name || '')).slice(0, 24).join('') }));
      if (options.length > 1) this.triggerEvent('teamvote', { options });
    },
    noop() {},
    onHint() { this.triggerEvent('hint'); },
    onClose() { this.triggerEvent('close'); },
  },
});
