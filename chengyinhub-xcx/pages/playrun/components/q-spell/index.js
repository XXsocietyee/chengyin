// 选字。只做接线：画面和手都在 draw.js，状态在 model.js。接口见 ../q-shell/API.md
const { Clock } = require('../q-kit/clock.js');
const { toList } = require('../q-shell/contract.js');
const { pick, dead } = require('../q-kit/pick.js');
const { edge } = require('../q-kit/touch.js');
const { hold, brush } = require('../../core/fonts.js');
const { Play } = require('./draw.js');
const sky = require('./sky.js')(typeof wx !== 'undefined' && wx.worklet);

const norm = (d) => (d ? Object.assign({}, d, { slots: toList(d.slots), pool: toList(d.pool) }) : null);
const spot = (e) => (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || { clientX: 0, clientY: 0 };

// 只给真机对照：diceOff 写 flat，不用显卡画布，走本来就有的普通画布那条路
const flat2d = () => { const g = (typeof getApp === 'function' && (getApp() || {}).globalData) || {}; if (String(g.diceOff || '').split(',').indexOf('flat') < 0) return false; const h = g.offHit = g.offHit || {}; h.flat = (h.flat || 0) + 1; return true; };
Component({
  properties: {
    keep: { type: Object, value: null },   // 上次没做完做到哪，save() 给的那份
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    dice: { type: Boolean, value: true },   // 这一局开没开掷骰，颜色跟着变
    pet: { type: String, value: 'peng' },
    reduced: { type: Boolean, value: false },
    data: { type: null, value: null },
    phase: { type: String, value: 'play' },
    receipt: { type: null, value: null },
    area: { type: null, value: null },
    squeeze: { type: null, value: { k: 1, y: 0 } },   // 匾缩到几成、贴着哪条底边
  },
  data: { brush: '', webgl: true, box: '', canvas: '', tray: '', pad: '', ghost: null, tiles: [], gaps: [], locked: false, said: '', grip: '' },
  observers: {
    'show, look, pal, dice, reduced, area, data': function () { this.open(); },
    'phase, receipt': function (phase, receipt) { if (this.play) this.play.apply(phase, receipt); },
  },
  lifetimes: {
    attached() { if (flat2d()) this.setData({ webgl: false }); },
    ready() { this.live = true; this.open(); },
    detached() { this.live = false; this.close(); },
  },
  pageLifetimes: {
    // 切出去：松手。画面停在原样，回来接着摸
    hide() { this.onCancel(); this.onTileCancel(); },
  },
  methods: edge(edge({
    open() {
      const d = this.data, a = d.area, data = norm(d.data);
      if (!this.live) return;
      if (!d.show || !data || !data.slots.length || !a || !a.w) { this.close(); return; }
      const key = [d.look, d.pal, d.dice, d.reduced, a.w, a.h, a.top, a.bottom, d.webgl, hold(JSON.stringify([data.q, data.pool]), d.look, () => this.open())].join();
      if (this.play && key === this.key && this.play.sync(data)) return;
      if (this.key === key && this.opening && JSON.stringify(data) === this.asked) return;
      const keep = !this.play && this.opening && this.asked === JSON.stringify(data) ? this.keep : this.play && this.play.model.same(data) ? this.play.snapshot() : !this.play && !this.asked && d.keep ? Object.assign({}, d.keep, { picks: Object.assign({}, data.done && data.done.picks, d.keep.picks) }) : null;
      this.close();
      this.key = key;
      this.asked = JSON.stringify(data);
      this.keep = keep;
      const mine = (this.opening = {});
      // 手机上没有大小的画布取不到节点：先铺满，画起来再收到该在的地方
      const box = `width:${a.w}px;height:${a.h}px;`;
      this.setData({ box, canvas: this.data.canvas || `left:0;top:0;${box}`, said: '', brush: brush() }, () => {
        pick(this, d.webgl ? '#gl' : '#flat').then((r) => {
          if (this.opening !== mine) return;
          this.opening = null;
          if (r) this.start(r.canvas, data, a, keep);
        }).catch(() => dead(this));
        this.measure();
      });
    },
    measure() {
      this.createSelectorQuery().select('.qs').boundingClientRect((r) => { this.at = r || { left: 0, top: 0 }; }).exec();
    },
    start(canvas, data, area, keep) {
      const d = this.data;
      let play = null;
      try {
        play = Play({ canvas, webgl: d.webgl, data, area, keep, look: d.look, pal: d.pal, dice: d.dice, reduced: d.reduced, clock: Clock({ canvas, reduced: d.reduced }), out: this.outlet() });
      } catch (e) {
        if (!d.webgl) throw e;
      }
      // 拿不到 webgl、着色器没编过：换成二维画布再来一次，题照样能做完
      if (!play || !play.ok) {
        if (play) play.free();
        if (d.webgl) this.setData({ webgl: false }, () => this.open());
        return;
      }
      this.play = play;
      this.measure();
      const { B } = play.state();
      this.setData({ canvas: `left:${B.x}px;top:${B.y}px;width:${B.W}px;height:${B.H}px;` });
      play.apply(this.data.phase, this.data.receipt);
    },
    close() {
      this.opening = null;
      this.key = '';
      if (this.play) this.play.free(!this.live);
      this.play = null;
    },
    // 一帧里的几次改动合成一次 setData
    outlet() {
      let patch = null;
      return {
        set: (p) => {
          if (patch) { Object.assign(patch, p); return; }
          patch = Object.assign({}, p);
          Promise.resolve().then(() => { const q = patch; patch = null; if (this.live) this._send(q); });
        },
        // 拿着的那块字挪到哪。null = 刚拿起来。普通页面由 drag.wxs 自己挪，这里不用管
        hand: (x, y, z) => { if (this.live && sky.ok(this)) { if (x == null) sky.rest(this); else sky.to(this, x, y, z); } },
        fire: (name, detail) => { if (this.live) this.triggerEvent(name, detail); },
      };
    },
    _send(q) {
      const all = () => {
        if ('box' in q) this.setData({ box: q.box }); if ('canvas' in q) this.setData({ canvas: q.canvas }); if ('tray' in q) this.setData({ tray: q.tray });
        if ('tiles' in q) this.setData({ tiles: q.tiles }); if ('gaps' in q) this.setData({ gaps: q.gaps }); if ('ghost' in q) { const g = q.ghost && this.hand && !sky.ok(this) ? this.hand : ''; if (g !== this.data.grip) this.setData({ grip: g }); this.setData({ ghost: q.ghost }, () => { if (this.live && this.hand && this.data.ghost && sky.ok(this)) sky.bind(this); }); }
        if ('locked' in q) this.setData({ locked: q.locked }); if ('pad' in q) this.setData({ pad: q.pad }); if ('said' in q) this.setData({ said: q.said });
      };
      if (this.groupSetData) this.groupSetData(all); else all();
    },
    // 没做完就关：刮开的、填上的留着，填错还没掉的不留；正在等结果的不留，服务器回来了算它的
    save() {
      const s = this.play && this.play.snapshot(); if (!s || s.wait) return null;
      const picks = Object.assign({}, s.picks); s.bad.forEach((i) => { delete picks[i]; });
      return { picks, wet: s.wet.filter((i) => s.bad.indexOf(i) < 0), said: s.said && !s.bad.length, bad: [], off: false, wait: false, hurt: false, seen: null };
    },
    demo() { if (this.play) this.play.demo(); },
    skip() { if (this.play) this.play.skip(); },

    pt(e) { const t = spot(e), o = this.at || { left: 0, top: 0 }; return [t.clientX - o.left, t.clientY - o.top]; },
    onDown(e) { return !!this.play && !!this.play.board.down(...this.un(this.pt(e))); },
    // 匾正缩着：手指的位置换回没缩的时候
    un([x, y]) { const s = this.data.squeeze || {}, k = s.k || 1, c = ((this.data.area || {}).w || 0) / 2; return k === 1 ? [x, y] : [c + (x - c) / k, s.y + (y - s.y) / k]; },
    onMove(e) { if (this.play) this.play.board.move(...this.pt(e)); },
    onUp() { this.handled = Date.now(); if (this.play) this.play.board.up(); },
    onCancel() { if (this.play) this.play.board.cancel(); },
    // 读屏双击只来 tap，没有触摸；手指点的已经在 onUp 里做过
    onGap(e) { if (this.play && Date.now() - (this.handled || 0) > 500) this.play.tapGap(e.currentTarget.dataset.k); },
    onTileDown(e) { const t = spot(e); this.hand = `${t.clientX},${t.clientY}`; return !!this.play && !!this.play.tiles.down(e.currentTarget.dataset.k, ...this.pt(e)); },
    onTileMove(e) { if (this.play) this.play.tiles.move(...this.pt(e)); },
    onTileUp(e) { this.handled = Date.now(); this.hand = ''; if (this.play) this.play.tiles.up(...this.pt(e)); },
    onTileCancel() { this.hand = ''; if (this.play) this.play.tiles.cancel(); },
    onTile(e) { if (this.play && Date.now() - (this.handled || 0) > 500) this.play.tiles.tap(e.currentTarget.dataset.k, true); },
  }, ['onDown', 'onMove', 'onUp', 'onCancel'], ['onGap', 'onTile']), ['onTileDown', 'onTileMove', 'onTileUp', 'onTileCancel']),
});
