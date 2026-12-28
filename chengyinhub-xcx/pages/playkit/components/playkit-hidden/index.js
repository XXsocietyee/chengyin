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
const gkInline = require('../../utils/gk-inline.js');
const gkResult = require('../../utils/gk-result.js');
const { toList } = require('../../utils/kit-list.js');

/** 触点 → 相对底图的百分比坐标。用百分比不用像素:不同机型图的显示尺寸不一样,
 *  报像素过去服务端还得知道客户端画多大,那是把判定条件交给客户端。 */
function toPercent(touchX, touchY, rect) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  const x = ((touchX - rect.left) / rect.width) * 100;
  const y = ((touchY - rect.top) / rect.height) * 100;
  if (x < 0 || x > 100 || y < 0 || y > 100) return null;
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
}

/* 原型 KIT.hidden:没中的那一圈,点下去 700ms 整圈收走(setTimeout(() => ring.remove(), 700),不淡出)。
   线上要等服务端回执才知道中没中,所以钟从点下去那一刻算:回执来得早就等满 700ms,来得晚就立刻收。 */
const RING_DROP_MS = 700;
function ringDropDelay(tapAt, now) {
  const waited = Number(now) - Number(tapAt);
  if (!Number.isFinite(waited) || waited < 0) return RING_DROP_MS;
  return Math.max(0, RING_DROP_MS - waited);
}

/** 画框取照片自己的比例(2026-12-09 主车道拍板):照片铺满画框、不裁、不留边。
 *  横图 → 框变矮;竖过原型 3:4 的图 → 高度封顶在原型框高(宽的 133.333%),框收窄居中。
 *  padding-bottom 的百分比按父宽算,所以封顶时 padding 固定 133.333%,只收 width。
 *  点位仍量整张图(框 = 图),与编辑页同一把尺。 */
const FRAME_MAX_RATIO = 4 / 3;
function sceneBox(img) {
  if (!img || !(img.width > 0) || !(img.height > 0)) return '';
  const ratio = img.height / img.width;
  const pct = (v) => Number(v.toFixed(3));
  if (ratio <= FRAME_MAX_RATIO) return 'width:100%;padding-bottom:' + pct(ratio * 100) + '%;';
  return 'width:' + pct(FRAME_MAX_RATIO / ratio * 100) + '%;padding-bottom:' + pct(FRAME_MAX_RATIO * 100) + '%;';
}

/** 原型 tries === 3:第三次没点中给提示 */
const HINT_AT = 3;

/** 原型 gameApi:判对 = 彩色抖点波(台面 ring(false)),判错 = 红波(台面 nudge());波由台面画,这里只报一声 */
function stageWave(comp, bad) { gkResult.judge(comp, bad); }

Component({
  behaviors: [reducedMotionBehavior, gkInline],
  properties: {
    art: String,
    hintOn: { type: Boolean, value: false },
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    imageUrl: { type: String, value: '' },
    targets: { type: null, value: [] },      // 只有 id + label,没有坐标
    total: { type: Number, value: 0 },
    limitSeconds: { type: Number, value: 0 },
    maxTries: { type: Number, value: 0 },
    used: { type: Number, value: 0 },  // L02-005
    hint: { type: String, value: '' },  // 作者写的提示(服务端 hiddenObject.hint);第三次没点中才给
    failureSeq: { type: Number, value: 0 },
  },
  data: { torch: null, rings: [], foundCount: 0, scene: '', submitting: false, won: false, gres: null },
  pageLifetimes: {
    hide() {
      if (!this._frame) return;
      // 旧量框回调失效，已点好的位置只允许同一局、同一张图恢复。
      this._frame = {};
      this._tap = this._beamRect = null;
      if (this._spot) this._spot.turn = this._frame;
    },
    show() {
      const s = this._spot;
      if (!s || s.turn !== this._frame) return;
      wx.nextTick(() => {
        if (s !== this._spot || s.turn !== this._frame || !this.data.show) return;
        const focus = this.selectOwnerComponent?.()?._focusKit;
        if (focus && focus.id === s.focus.id) s.focus = focus;
        else {
          this._spot = null;
          this.setData({ spot: null });
        }
      });
    },
  },
  lifetimes: { detached() { this._frame = null; gkResult.clearTimers(this); this._clearRingTimers(); } },
  observers: {
    'show, imageUrl, art'() {
      if (!this.data.art && !this._frame) return;
      const activeImage = this.data.show && this.data.art && this.data.imageUrl;
      if (activeImage && activeImage === this._sceneImage && this._frame) return;
      this._sceneImage = activeImage;
      this._spot = this._pendingRing = null;
      this._tap = null;
      this._frame = this.data.art ? {} : null;
      if (this.data.spot) this.setData({ spot: null });
      this._beamRect = null;
      if (this.data.torch) this.setData({ torch: null });
    },
    failureSeq: function (value) {
      if (!value || !this.data.submitting || (this.data.art && value === this._failure)) return;
      this._dropPending();
      this.setData({ submitting: false });
    },
    'show, targets': function (show) {
      if (!show) { this._begun = false; this._served = null; if (this.data.submitting) this.setData({ submitting: false }); return; }
      /* 编辑页试玩没有服务端:命中由作者本机按自己的配置判,写回 targets(found + 点的位置)。
         带着这样的 target 就照它画绿圈、计数,不重开一局;全找到就是「找到了」。正式游玩下发的 targets 不带这些字段。 */
      const found = toList(this.data.targets).filter(t => t && t.found && Number.isFinite(t.x) && Number.isFinite(t.y));
      if (found.length) {
        const rings = found.map(t => ({ id: 'f' + t.id, x: t.x, y: t.y, ok: true }));
        this.setData({ rings, foundCount: rings.length, submitting: false });
        if (rings.length >= this.data.total) this._win();
        return;
      }
      const served = toList(this.data.targets).filter(t => t && t.found).length;
      const before = this._served;
      this._served = served;
      if (!this._begun) {
        this._begun = true;
        if (this.data.art) this._seenUsed = this.data.used;
        this.setData({ rings: [], foundCount: served, submitting: false, won: false, gres: null });
        const stage = this.selectComponent('#cy-play-stage');
        if (stage) stage.begin();
        this._fitFrame();
        // 重进 / 重载时已经全找到:✓「找到了」+ 继续照样摆着(静默,不震不扫),和猜数字 / 猜图的回看一致
        if (this.data.total > 0 && served >= this.data.total) this._win();
        return;
      }
      if (served === this.data.foundCount) {
        if (this.data.art) return;
        if (this.data.submitting) this.setData({ submitting: false });
        return;
      }
      // 找到了一个:刚点的那一圈转绿留下
      this._keepPending();
      this.setData({ foundCount: served, submitting: false });
      if (before != null && served > before) {
        if (served >= this.data.total) { this._win(); stageWave(this, false); }
      }
    },
    used(value) {
      const now = Number(value) || 0;
      const seen = this._seenUsed;
      this._seenUsed = now;
      if (seen == null || now <= seen || !this.data.show) {
        if (!this.data.art && this.data.submitting && this.data.show) this.setData({ submitting: false });
        return;
      }
      // 没点中(服务端记了一次失手):那一圈散掉。原型第三次没中给一句红字提示(api.bad('提示：…'))——
      // 位置是保密的,这里不编,用作者写的提示;作者没写就不出这一句
      this._dropPending();
      if (this.data.submitting) this.setData({ submitting: false });
      // 作者没写提示也照原型 api.bad 那一下:✗ + 重震 + 红波(只是不出那一句)
      if (seen < HINT_AT && now >= HINT_AT) gkResult.bad(this, this.data.hint ? '提示：' + this.data.hint : '', { stay: true });
      else if (this.data.art) stageWave(this, true);
    },
    imageUrl() { this._imgSize = null; this.setData({ scene: '' }); },
  },
  methods: {
    _toPercent: toPercent,      // 纯算法出口,供单测
    _sceneBox: sceneBox,
    _ringDropDelay: ringDropDelay,
    onImgLoad(e) {
      const d = (e && e.detail) || {};
      this._imgSize = d.width > 0 && d.height > 0 ? { width: d.width, height: d.height } : null;
      this._fitFrame();
    },
    _fitFrame() {
      const scene = sceneBox(this._imgSize);
      if (scene && scene !== this.data.scene) this.setData({ scene });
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
    /** 等判的那一圈 → 点下去满 700ms 整圈收走(原型 setTimeout(() => ring.remove(), 700),不淡出) */
    _dropPending() {
      const id = this._pendingRing; this._pendingRing = null;
      if (!id) return;
      this._ringTimers = this._ringTimers || [];
      this._ringTimers.push(setTimeout(() => {
        this.setData({ rings: (this.data.rings || []).filter(r => r.id !== id) });
      }, ringDropDelay(this._pendingAt, Date.now())));
    },

    beam(e) {
      const t = e.touches && e.touches[0];
      if (!this.data.art || !this.data.imageUrl || !t || this.data.won) return;
      const turn = this._frame;
      const light = r => {
        if (turn !== this._frame || !this.data.show || !r) return;
        this._beamRect = r;
        const p = toPercent(t.clientX, t.clientY, r);
        if (p) this.setData({ torch: { x: p.x, y: p.y, ox: (p.x - 50) / 100 * r.width, oy: (p.y - 50) / 100 * r.height } });
      };
      if (e.type === 'touchstart') this.createSelectorQuery().select('.hd__frame').boundingClientRect(light).exec();
      else light(this._beamRect);
    },
    onTapScene(e) {
      const turn = this._frame;
      const owner = turn && this.selectOwnerComponent?.();
      const focus = owner && owner._focusKit;
      if (this.data.submitting || this.data.won || (turn && !this.data.imageUrl)) return;
      const tap = this._tap = {};
      const previous = this._spot;
      if (turn) this._spot = null;
      const q = wx.createSelectorQuery().in(this);
      q.select('.hd__frame').boundingClientRect((rect) => {
        if ((turn && this._tap !== tap) || this.data.submitting || (!turn && this._frame) || (turn && (turn !== this._frame || !focus || owner._focusKit !== focus || !this.data.show || this.data.won))) return;
        const t = (e.touches && e.touches[0]) || e.detail || {};
        const p = toPercent(t.clientX != null ? t.clientX : t.x,
                            t.clientY != null ? t.clientY : t.y, rect);
        /* 量不到图的位置(组件还没布局完)或点在图外的留白:这一下不算,轻震一下表示「收到了,但不算」 */
        if (!p) {
          if (turn && this.data.spot) this.setData({ spot: null });
          return;
        }
        if (turn) {
          const same = previous && previous.p.x === p.x && previous.p.y === p.y;
          this._spot = same ? null : { p, turn, focus };
          this.setData({ torch: p, spot: same ? null : p });
          return;
        }
        this._submitPoint(p);
      }).exec();
    },
    onConfirm() {
      const s = this._spot, d = this.data;
      if (!s || s.turn !== this._frame || this.selectOwnerComponent?.()?._focusKit !== s.focus ||
          !d.show || !d.imageUrl || d.submitting || d.won || (d.maxTries && d.used >= d.maxTries)) return;
      this._spot = this._tap = null;
      this._failure = d.failureSeq;
      this.setData({ spot: null });
      this._submitPoint(s.p);
    },
    _submitPoint(p) {
        this._seq = (this._seq || 0) + 1;
        const id = 'r' + this._seq;
        this._pendingRing = id;
        this._pendingAt = Date.now();
        const pop = !this.data.reducedMotion;
        const ring = { id, x: p.x, y: p.y, ok: false };
        if (pop) ring.pop = true;
        this.setData({ submitting: true, rings: (this.data.rings || []).concat([ring]) });
        if (pop) this._armRing(id);
        this.triggerEvent('submit', p);
    },

    onVerdict(e) { this.triggerEvent('verdict', e.detail); },
    // 「继续」与退出同一个出口:宿主收起玩法
    onHint() { this.triggerEvent('hint'); },
    onClose() { if (this._frame) this._frame = {}; this.triggerEvent('close'); },
  },
});
