// 下一站的卡：平时是左上角的罗盘，要走了自己长成一张卡，正文读到底飞下来落在最后一句后面。三个地方是同一个节点，不会同时两张。
// 什么时候出、收、落由故事页说（pages/play/utils/dice-next.js），这里只画、只走动、只说点了哪个。
const base = require('../../core/base-behavior.js');
const { skinVars } = require('../../skins/index.js');
const { palOf, lookOf } = require('../../core/look.js');
const L = require('./look.js'), M = require('./move.js');

const TIDY = 700;   // 弹簧停稳要多久
Component({
  behaviors: [base],
  data: { m: null, vars: '', art: {}, dial: {}, go: null, z: null, roll: '', away: false, st: {}, pin: '', press: '' },
  pageLifetimes: { hide() { this.setData({ away: true }); }, show() { this.setData({ away: false }); } },
  observers: { 'show, look, pal, reduced, data': function () { this._sync(); } },
  lifetimes: {
    ready() {
      this._up = true;
      this._sky = this.renderer === 'skyline';
      this._sync();
    },
    detached() { this._up = false; clearTimeout(this._t); clearTimeout(this._u); clearTimeout(this._p); this._host = null; },
  },
  methods: {
    /** 页面接线：host 页面（普通页面跟着滚动要用） */
    link(o) { this._host = o.host; },
    /** 正文里那张在屏上哪儿。停在最底时手机不回页面那头的查询，组件自己问才有 */
    spot(cb) { this.createSelectorQuery().select('.nc-root').boundingClientRect((r) => cb(r && r.width ? r : null)).exec(); },
    _sync() {
      if (!this._up) return;
      const p = this.properties, d = p.show && p.data && p.data.name ? p.data : null;
      if (!d) { if (this.data.m) this.setData({ m: null, go: null }); this._was = null; return; }
      const look = lookOf(p.look), pal = palOf(p.pal), s = L.size(d.w, d.s === 'noloc'), key = [look, pal, s.w, s.h].join(), more = { m: Object.assign({}, d, s, { ox: d.box ? 0 : d.x, oy: d.box ? 0 : d.y, mins: d.min ? d.min + ' 分钟' : '' }) };
      if (key !== this._key) {
        this._key = key;
        Object.assign(more, { vars: skinVars(look, pal) + ';' + L.vars(L.tint(look, pal)), dial: L.dial(look, pal), z: { w: s.w, h: s.h, ds: s.ds, pad: s.pad, rad: ['paper', 'cyber'].includes(look) ? 3 : L.RAD[look], two: d.s === 'noloc', thin: look === 'stardust' } });   // 撕边、切角画在图里，里面那层只要不露出方角
      }
      if (more.vars) L.art(look, pal, s.w, s.h).then((art) => { if (this._up && this._key === key) this.setData({ art }); });
      const was = this._was, z = more.z || this.data.z, go = this._go(was, d, z); this._was = { mode: d.mode, id: d.id, x: d.x, y: d.y, needle: d.needle, key: this._key, seat: d.seat, flow: d.flow };
      if (go && !this._sky) more.go = go;
      if (!this._sky && go && go.roll !== undefined) this._rollWeb(go);
      if (go && this._sky) Object.assign(more, this._pose(go, d));
      if (more.vars) this.setData({ vars: more.vars, dial: more.dial, z: more.z });
      if (more.st) this.setData({ m: more.m, st: more.st, pin: more.pin === undefined ? this.data.pin : more.pin });
      else if (more.go) this.setData({ m: more.m, go: more.go });
      else this.setData({ m: more.m });
    },
    /** Skyline：终点直接写在节点上，路上交给样式过渡，停稳以后每一层再直接定到终点。中间那层底色只垫到停稳 */
    _pose(go, d) {
      const how = go.P ? d.mode : '', out = { st: M.pose(go.to, go.z, how, !!go.P) };
      clearTimeout(this._u);
      if (go.P) this._u = setTimeout(() => { if (this._up && this.data.m) this.setData({ st: M.pose(go.to, go.z, '', false) }); }, d.mode === 'dial' ? 260 : TIDY);
      if (go.turn !== null) { this._deg = M.near(this._deg || 0, go.turn); out.pin = M.pin(this._deg, !!go.P || go.swing); }
      return out;
    },
    /** 这一次要怎么走。没变就是 null，直接到位的不带弹簧。罗盘站在哪写在节点上，这里的数都从它算起：一个数都没送到，罗盘也在原地 */
    _go(was, d, z) {
      const to = M.goal({ mode: d.mode, x: 0, y: 0, w: z.w, h: z.h, seat: d.seat && Object.assign({}, d.seat, { x: d.seat.x - d.x, y: d.seat.y - d.y }) }), first = !was || was.id !== d.id && d.mode === 'dial' && was.mode === 'dial', still = this.properties.reduced;
      const moved = !was || was.mode !== d.mode || !!was.flow !== !!d.flow, same = was && !moved && was.x === d.x && was.y === d.y && was.needle === d.needle && was.key === this._key && was.id === d.id && JSON.stringify(was.seat) === JSON.stringify(d.seat);
      if (same) return null;
      const o = { n: this._n = (this._n || 0) + 1, sky: !!this._sky, z, to, turn: d.needle === null || d.needle === undefined ? null : d.needle, push: 0, P: null, swing: !still && !!was };
      if (moved && was && !still && !d.flow && !was.flow) { o.P = d.mode === 'open' ? M.OPEN : d.mode === 'end' ? M.FLY : M.SHUT; o.push = d.mode === 'dial' ? -160 : 260; } else if (first && !still && was) o.swing = true;
      if (d.mode === 'end') { o.roll = 1; o.s0 = d.seat ? d.seat.s : 0; } else if (was && was.mode === 'end' && was.seat) { o.roll = 0; o.shift = was.seat.s - (d.top || 0); }
      if (moved && was && !d.flow) { clearTimeout(this._t); this._t = setTimeout(() => { if (this._up) this.fireAct('next-set', { mode: d.mode }); }, still ? 0 : TIDY); }
      return o;
    },
    /** 普通页面：落进正文以后交给系统的滚动时间线，滚动不经过这里 */
    _rollWeb(o) {
      const h = this._host, sel = '#' + this.id + ' >>> .nc-roll', d = this.properties.data;
      if (!h || !this.id || !h.animate) return;
      if (h.clearAnimation) h.clearAnimation(sel);
      if (!o.roll) return;
      const end = Math.max(o.s0 + 1, d.seat.max || 0);
      h.animate(sel, [{ translateY: o.s0, ease: 'linear' }, { translateY: o.s0 - end, ease: 'linear' }], 1000, { scrollSource: '.chfull__scroll', orientation: 'vertical', timeRange: 1000, startScrollOffset: 0, endScrollOffset: end });
    },
    _say(type) { const m = this.data.m; if (!m || m.off) return; this.fireFeel('press'); this.fireAct(type, { id: m.id }); },
    /** 屏上这一点落在哪一颗。离按钮边 6 以内也算按着；这一颗马上变成按着的样子 */
    _at(x, y, cb) {
      if (!this._up || !this.data.m || this.data.m.off) return;
      this.createSelectorQuery().select('.nc__go').boundingClientRect().select('.nc__me').boundingClientRect().select('.nc__dial').boundingClientRect().exec((r) => {
        const m = this.data.m, on = (b) => !!b && b.width > 0 && x >= b.left - 6 && x <= b.right + 6 && y >= b.top - 6 && y <= b.bottom + 6;
        if (!this._up || !m || !r) return;
        const k = m.mode === 'dial' ? 'dial' : on(r[0]) ? 'go' : on(r[1]) ? 'me' : on(r[2]) ? 'dial' : '';
        if (k) { this.setData({ press: k }); clearTimeout(this._p); this._p = setTimeout(() => { if (this._up) this.setData({ press: '' }); }, 160); }
        if (cb) cb(k, m);
      });
    },
    /** 外面替手指说按在哪、点在哪：手机上手指到不了卡里 */
    down(x, y) { this._at(x, y); },
    hit(x, y) { this._at(x, y, (k, m) => { if (k === 'me' || k === 'go' && m.s === 'near') this.here(); else if (k === 'go') this.go(); else if (k) this.face(); else this.card(); }); },
    touch() { this.fireAct('next-touch', {}); },
    noop() {},
    face() { this._say(this.data.m && this.data.m.mode !== 'dial' && this.data.m.s === 'near' ? 'next-here' : 'next-dial'); },
    card() { const m = this.data.m; if (m && m.mode !== 'dial' && m.s === 'near') this._say('next-here'); },
    go() { const m = this.data.m; if (m && m.mode !== 'dial') this._say('next-go'); },
    here() { const m = this.data.m; if (m && m.mode !== 'dial') this._say('next-here'); },
  },
});
