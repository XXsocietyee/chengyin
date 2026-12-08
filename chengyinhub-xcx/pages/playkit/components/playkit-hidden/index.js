// cy-playkit-hidden · 找东西(原型真源:模板编辑页 v2 · playkit hidden)
//
// ★ 热区的 x / y / r **一个都不下发**。这是本玩法唯一的防线 —— 坐标到了客户端,
// 抓包就知道东西藏在哪,题当场作废。所以命中判定必须在服务端:
// 组件只报「玩家点在图上的百分比坐标」。
//
// 下发 label 是有意的:玩家要知道自己在找什么(底部那排待找清单)。
//
// 商家配置时不填坐标、不填判定半径 —— 点哪儿就是哪儿,半径由系统定。
// 让商家调半径等于让他调难度,而他没有手感依据。

const reducedMotionBehavior = require('../../../../behaviors/reduced-motion.js');
const motion = require('../../../../utils/motion.js');
const gkResult = require('../../utils/gk-result.js');

/** 触点 → 相对底图的百分比坐标。用百分比不用像素:不同机型图的显示尺寸不一样,
 *  报像素过去服务端还得知道客户端画多大,那是把判定条件交给客户端。 */
function toPercent(touchX, touchY, rect) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  const x = ((touchX - rect.left) / rect.width) * 100;
  const y = ((touchY - rect.top) / rect.height) * 100;
  if (x < 0 || x > 100 || y < 0 || y > 100) return null;
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
}

/* 原型 KIT.hidden:没中那一圈 700ms 后收掉(淡出走 .hd__ring--gone 的 opacity 过渡) */
const RING_FADE_MS = 200;
const RING_DROP_MS = 700;

/** 台面里按底图原比例收一个不裁的画框,给百分比(台面开场有缩放动画,量出来的像素会变,比例不会)。 */
function containFrame(box, img) {
  if (!box || !(box.width > 0) || !(box.height > 0) || !img || !(img.width > 0) || !(img.height > 0)) return '';
  const s = Math.min(box.width / img.width, box.height / img.height);
  const w = (img.width * s / box.width) * 100;
  const h = (img.height * s / box.height) * 100;
  const pct = (v) => Number(v.toFixed(3));
  return 'left:' + pct((100 - w) / 2) + '%;top:' + pct((100 - h) / 2) + '%;width:' + pct(w) + '%;height:' + pct(h) + '%;';
}

/** 原型 gameApi:判对 = 彩色抖点波(台面 ring(false)),判错 = 红波(台面 nudge());波由台面画,这里只报一声 */
function stageWave(comp, bad) {
  const stage = typeof comp.selectComponent === 'function' ? comp.selectComponent('#cy-play-stage') : null;
  if (!stage) return;
  if (bad) { if (stage.nudge) stage.nudge(); } else if (stage.ring) stage.ring(false);
}

Component({
  behaviors: [reducedMotionBehavior],
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    imageUrl: { type: String, value: '' },
    targets: { type: Array, value: [] },      // 只有 id + label,没有坐标
    total: { type: Number, value: 0 },
    limitSeconds: { type: Number, value: 0 },
    maxTries: { type: Number, value: 0 },
    used: { type: Number, value: 0 },  // L02-005
    failureSeq: { type: Number, value: 0 },
  },
  data: { rings: [], foundCount: 0, frame: '', submitting: false, won: false, gres: null },
  lifetimes: { detached() { gkResult.clearTimers(this); this._clearRingTimers(); } },
  observers: {
    failureSeq: function (value) {
      if (!value || !this.data.submitting) return;
      this._dropPending();
      this.setData({ submitting: false });
    },
    'show, targets': function (show) {
      if (!show) { this._begun = false; this._served = null; if (this.data.submitting) this.setData({ submitting: false }); return; }
      /* 编辑页试玩没有服务端:命中由作者本机按自己的配置判,写回 targets(found + 点的位置)。
         带着这样的 target 就照它画绿圈、计数,不重开一局;全找到就是「找到了」。正式游玩下发的 targets 不带这些字段。 */
      const found = (this.data.targets || []).filter(t => t && t.found && Number.isFinite(t.x) && Number.isFinite(t.y));
      if (found.length) {
        const rings = found.map(t => ({ id: 'f' + t.id, x: t.x, y: t.y, ok: true, gone: false }));
        this.setData({ rings, foundCount: rings.length, submitting: false });
        motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
        if (rings.length >= this.data.total) this._win();
        return;
      }
      const served = (this.data.targets || []).filter(t => t && t.found).length;
      const before = this._served;
      this._served = served;
      if (!this._begun) {
        this._begun = true;
        this.setData({ rings: [], foundCount: served, submitting: false, won: false, gres: null });
        const stage = this.selectComponent('#cy-play-stage');
        if (stage) stage.begin();
        this._fitFrame();
        return;
      }
      if (served === this.data.foundCount) {
        if (this.data.submitting) this.setData({ submitting: false });
        return;
      }
      // 找到了一个:刚点的那一圈转绿留下
      this._keepPending();
      this.setData({ foundCount: served, submitting: false });
      if (before != null && served > before) {
        motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'medium' });
        if (served >= this.data.total) { this._win(); stageWave(this, false); }
      }
    },
    used(value) {
      const now = Number(value) || 0;
      const seen = this._seenUsed;
      this._seenUsed = now;
      if (seen == null || now <= seen || !this.data.show) {
        if (this.data.submitting && this.data.show) this.setData({ submitting: false });
        return;
      }
      // 没点中(服务端记了一次失手):那一圈散掉。原型第三次没中才给提示 —— 提示是演示内容,正式玩法不编位置提示,只轻震一下
      this._dropPending();
      if (this.data.submitting) this.setData({ submitting: false });
      motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });
    },
    imageUrl() { this._imgSize = null; this.setData({ frame: '' }); },
  },
  methods: {
    _toPercent: toPercent,      // 纯算法出口,供单测
    _containFrame: containFrame,
    onImgLoad(e) {
      const d = (e && e.detail) || {};
      this._imgSize = d.width > 0 && d.height > 0 ? { width: d.width, height: d.height } : null;
      this._fitFrame();
    },
    _fitFrame() {
      if (!this._imgSize) return;
      wx.createSelectorQuery().in(this).select('.hd__scene').boundingClientRect((rect) => {
        const frame = containFrame(rect, this._imgSize);
        if (frame && frame !== this.data.frame) this.setData({ frame });
      }).exec();
    },
    _win() {
      if (this.data.won) return;
      this.setData({ won: true });
      gkResult.ok(this, '找到了', { silent: true });
    },
    _clearRingTimers() { (this._ringTimers || []).forEach(clearTimeout); this._ringTimers = []; },
    /** 新圈先以 1.8 倍、全透明挂上,下一帧再缩回(原型 ringIn)。减动效不走这一下。 */
    _armRing(id) {
      const fire = () => {
        const rings = this.data.rings || [];
        if (!rings.some((r) => r.id === id && r.pop)) return;
        this.setData({ rings: rings.map((r) => (r.id === id ? Object.assign({}, r, { pop: false }) : r)) });
      };
      if (wx.nextTick) wx.nextTick(fire);
      else setTimeout(fire, 16);
    },
    /** 等判的那一圈 → 转绿留下 */
    _keepPending() {
      const id = this._pendingRing; this._pendingRing = null;
      if (!id) return;
      this.setData({ rings: (this.data.rings || []).map(r => r.id === id ? Object.assign({}, r, { ok: true }) : r) });
    },
    /** 等判的那一圈 → 淡掉再收走(原型 setTimeout(() => ring.remove(), 700)) */
    _dropPending() {
      const id = this._pendingRing; this._pendingRing = null;
      if (!id) return;
      this._ringTimers = this._ringTimers || [];
      this._ringTimers.push(setTimeout(() => {
        this.setData({ rings: (this.data.rings || []).map(r => r.id === id ? Object.assign({}, r, { gone: true }) : r) });
      }, RING_FADE_MS));
      this._ringTimers.push(setTimeout(() => {
        this.setData({ rings: (this.data.rings || []).filter(r => r.id !== id) });
      }, RING_DROP_MS));
    },

    onTapScene(e) {
      if (this.data.submitting || this.data.won) return;
      const q = wx.createSelectorQuery().in(this);
      q.select('.hd__frame').boundingClientRect((rect) => {
        if (this.data.submitting) return;
        const t = (e.touches && e.touches[0]) || e.detail || {};
        const p = toPercent(t.clientX != null ? t.clientX : t.x,
                            t.clientY != null ? t.clientY : t.y, rect);
        /* 量不到图的位置(组件还没布局完)或点在图外的留白:这一下不算,轻震一下表示「收到了,但不算」 */
        if (!p) {
          motion.haptic({ reducedMotion: this.data.reducedMotion, type: 'light' });
          return;
        }
        this._seq = (this._seq || 0) + 1;
        const id = 'r' + this._seq;
        this._pendingRing = id;
        const pop = !this.data.reducedMotion;
        const ring = { id, x: p.x, y: p.y, ok: false, gone: false };
        if (pop) ring.pop = true;
        this.setData({ submitting: true, rings: (this.data.rings || []).concat([ring]) });
        if (pop) this._armRing(id);
        this.triggerEvent('submit', p);
      }).exec();
    },

    onVerdict(e) { this.triggerEvent('verdict', e.detail); },
    // 「继续」与退出同一个出口:宿主收起玩法
    onClose() { this.triggerEvent('close'); },
  },
});
