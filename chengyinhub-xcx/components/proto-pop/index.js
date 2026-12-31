'use strict';
/* proto-pop:游玩页的居中弹窗(xfer-20261207 POP 车道,原型 world.css .popw/.pop + popskin.css 每外观一种材质 + spring.js 长出 / 收回)。
 *
 *   <proto-pop show="{{x.show}}" look="{{lookClass}}" kicker="切换章节" title="跳到哪一章？" body="…"
 *              acts="{{[{ text: '好的', value: 1 }, { text: '取消', value: 0, ghost: true }]}}"
 *              reduced-motion="{{reducedMotion}}" bind:action="onX" bind:close="onXClose">可选插槽内容</proto-pop>
 *
 * 材质按 look 换结构(星尘液态玻璃 / 纸本毛边纸 / 末世天气玻璃 / 城市交通卡),随配色变的值读页面 look-tokens.wxss 的 --lkp-*。
 * 关:点遮罩 / ✕ 发 close;按钮发 action(detail.value)。宿主把 show 置 false 后本组件先跑收回动画再卸载。 */
const reducedMotionBehavior = require('../../behaviors/reduced-motion.js');
const { motionScale } = require('../../utils/motion-scale.js');
const { tearUrl, rough, lookKind, lookPal, isDice } = require('./deckle.js');
const { pressOrigin, openCmd, closeCmd, pressOriginBehavior } = require('./origin.js');

const OUT_MS = 250;   /* 原型 pop() close:250ms 后移除 */
const IN_FALLBACK_MS = 400;

Component({
  behaviors: [reducedMotionBehavior, pressOriginBehavior],
  options: { multipleSlots: false },
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: '' },
    kicker: { type: String, value: '' },
    title: { type: String, value: '' },
    body: { type: String, value: '' },
    acts: { type: null, value: [] },   /* type:null:Array 型属性经父页面路径 setData(chapterPick.acts)进来被置成 [],选章弹窗不出章节行(业主 12-10 截图;DevTools 回读 _acts 0→3) */
    closable: { type: Boolean, value: true },
    list: { type: Boolean, value: false },   /* 原型 pop--list */
    modal: { type: Boolean, value: false },          /* 原型 o.modal:点遮罩不关 */
    origin: { type: Object, value: null },           /* 显式起点(px 矩形);不给就取刚按下的控件 */
    backGuard: { type: Boolean, value: true },
    hosted: { type: Boolean, value: false },          /* Skyline:宿主已是铺满的 fixed 层 */       /* 宿主页的 page-container 已覆盖时传 false:页面不换返回守卫(真机换守卫会卡死点按) */
  },
  data: { _on: false, _in: false, _out: false, _ms: 1, _cmd: '', _kind: 'base', _pal: 'default', _tear: '', _rough: [], _acts: [], _has: false },   /* _acts/_has:嵌套数组可能以类数组对象进来、视图层不读 .length(#148,同 list-sheet) */
  observers: {
    acts(v) { const a = Array.isArray(v) ? v : Object.values(v || {}); this.setData({ _acts: a, _has: a.length > 0 }); },
    /* z50 Q108d:同值 setData 也触发观察器,原来每次重跑 _open 把卡藏回去;只认真的开 / 关 */
    show(v) { if (!this._attached || !!v === !!this._shown) return; this._shown = !!v; if (v) this._open(); else this._close(); },
    look(v) { this.setData({ _kind: lookKind(v), _pal: lookPal(v), _dice: isDice(v) }); },
  },
  lifetimes: {
    attached() { this._attached = true; this._shown = !!this.data.show; if (this.data.show) this._open(); },
    detached() { this._attached = false; this._shown = false; this._seq = (this._seq || 0) + 1; if (this._outTimer) clearTimeout(this._outTimer); this._outTimer = null; if (this._inTimer) clearTimeout(this._inTimer); this._inTimer = null; },
  },
  methods: {
    noop() {},
    _open() {
      if (this._outTimer) { clearTimeout(this._outTimer); this._outTimer = null; }
      if (this._inTimer) { clearTimeout(this._inTimer); this._inTimer = null; }
      const seq = this._seq = (this._seq || 0) + 1;
      // Skyline 和减弱动态不跑形变，首笔就显示整张卡。测量只为补纸边。
      const direct = !!(this.data.hosted || this.data._sky || this.data.reducedMotion);
      const kind = lookKind(this.data.look);
      const acts = this.data._acts || [];
      const seed = this._seed || (this._seed = 1 + Math.floor(Math.random() * 1e9));
      this.setData({ _on: true, _in: direct, _out: false, _cmd: '', _tear: '', _ms: motionScale(), _kind: kind, _pal: lookPal(this.data.look), _dice: isDice(this.data.look), _rough: kind === 'paper' ? acts.map((a, i) => rough(seed + i + 1)) : [] }, () => {
        if (seq !== this._seq || !this.data._on || this.data._out || (direct && kind !== 'paper')) return;
        const from = !direct && (this.data.origin || pressOrigin(this));
        const show = (r) => {
          if (seq !== this._seq || !this.data._on || this.data._out) return;
          if (direct) {
            if (r && r.width) this.setData({ _tear: tearUrl(r.width, r.height, seed) });
            return;
          }
          if (this.data._in) return;
          if (this._inTimer) { clearTimeout(this._inTimer); this._inTimer = null; }
          this.setData({ _in: true, _cmd: openCmd(seq, from), _tear: kind === 'paper' && r && r.width ? tearUrl(r.width, r.height, seed) : '' });
        };
        if (!direct) this._inTimer = setTimeout(() => { this._inTimer = null; show(null); }, IN_FALLBACK_MS * (this.data._ms || 1));
        this.createSelectorQuery().select('.pp').boundingClientRect(show).exec();
      });
    },
    _close() {
      if (!this.data._on || this._outTimer) return;
      const seq = this._seq;
      this.setData({ _in: false, _out: true, _cmd: closeCmd(seq) });
      if (this.data.reducedMotion) { this.setData({ _on: false, _out: false }); return; }
      this._outTimer = setTimeout(() => { this._outTimer = null; if (seq === this._seq && !this.data.show) this.setData({ _on: false, _out: false }); }, OUT_MS * this.data._ms);
    },
    /* 只认点在遮罩本身(原型 e.target === w),弹窗面上的点按不关 */
    onMask(e) { if (this.data.modal || (e && e.target && e.target.id !== 'ppMask')) return; this.triggerEvent('close', {}); },
    onBack() { this.triggerEvent('close', { back: true }); },
    onX() { this.triggerEvent('close', {}); },   /* 原型不震动 */
    onAct(e) {
      const i = Number(e.currentTarget.dataset.i);
      const a = (this.data._acts || [])[i];
      if (!a || a.disabled) return;
      this.triggerEvent('action', { value: a.value, index: i });
    },
  },
});
