/* 摸一件：花 1 点幸运，它刨出一样来。扣几点、摸到什么都听服务器：发 act {type:'touch', payload:{stop}}，回来的 run.touched 里有了这一站才演，数字演完才换。
   能不能摸只看 run.canTouch。没成：外面让 data.touchFail 加一，或者 run.canTouch 变成 false，或者等满 WAIT；星飞回原处，再点还是这一站，服务器只扣一次。
   this.pk 是正在摸的这一次 {stop, n 手里原来几点, st: fly 星在飞 / dig 在刨 / back 星回去 / pop 弹出来了, t 这一段从几时起, got, bad} */
const { stamp, css } = require('../run-points/engine/solid.js'), { dress } = require('../run-points/engine/dress.js'), { skin } = require('../../skins/index.js'), LENS = require('../run-ground/lens.js');
const WAIT = 10000, FLY = 380, BEAT = 230, POP = 520, KEEP = 4000, SHOW = 900, GONE = 300, FULL = .63;   // FULL：小图里图形占多大，四边是影子
const ITEM = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/items/';   // 和背包同一套图（pages/play/utils/item-art.js，那边在别的分包，引不到）
const list = a => (Array.isArray(a) ? a : []), same = (a, b) => String(a) === String(b);
const now = run => (run && run.road && run.road.now) || 0, luck = run => (run && run.stat && run.stat.luck) || 0;
const found = (run, stop) => list(run && run.touched).find(q => q && same(q.stop, stop)) || null;
const can = run => !!(run && run.canTouch === true && now(run) && !found(run, now(run)));
/* 摸到的那件：图和背包一样，作者配了就用作者的 */
const itemOf = (run, g) => { const q = list(run.items).find(i => i && i.from === 'touch' && same(i.stop, g.stop)) || {}; return { src: q.img || (g.id ? ITEM + g.id + '.png' : ''), name: q.name || '' }; };
const smooth = u => u * u * (3 - 2 * u), part = (T, ms) => Math.max(0, Math.min(1, T / ms));
const methods = {
  /* 托盘里那颗：能摸才有。正在摸的时候只剩淡的一颗，数字不动；摸完换成服务器的数，停一下收起 */
  pluckStar() {
    const p = this.pk, run = this.data.run, was = this.data.star, put = star => { if (JSON.stringify(star) !== JSON.stringify(this.data.star)) this.setData({ star }); };
    if (p || can(run)) { if (this.pkOff) this.pkOff(); this.pkOff = null; if (!was) this._tied &= 3; return put({ n: p ? p.n : luck(run), out: !!p }); }
    if (!was) return; put({ n: luck(run), out: true, bye: !!was.bye }); if (this.pkOff) return;
    const k = this.k, off = k.after(SHOW, () => { this.setData({ 'star.bye': true }); this.pkOff = k.after(GONE, () => { this.pkOff = null; this.setData({ star: null }); }); }); this.pkOff = off;
  },
  pluckPaint() { const { look, pal } = this.data; this.pluckFree(); this.setData({ starPic: css('luck', this.ground, dress(look, pal).light) }); },
  pluckFree() { const c = this.pkc || {}; Object.keys(c).forEach(k => { c[k].width = c[k].height = 1; }); this.pkc = {}; },
  pluckPic(id) {
    const { look, pal } = this.data, q = this.pkIt || {}; if (id === 'next') return { r: 1, o: { img: this.sp.die('+2', skin(look, pal).die) } };
    if (id === 'item') return { r: 1, o: q.src && this.ready([q.src]) || !q.name ? { src: q.src } : { img: this.sp.tag(q.name, this.ground) } };   // 图没到先写名字
    return { r: 1, o: { img: this.pkc[id] || (this.pkc[id] = stamp((width, height) => wx.createOffscreenCanvas({ type: '2d', width, height }), id, this.ground, dress(look, pal).light, 192)) } };
  },
  /* 星落在哪、东西落在哪：家门口那双脚的旁边，css px */
  pluckAt() { const c = this.cam(), h = this.data.home.pos, H = c.tall * h.near, x = c.w / 2 * (1 + h.x), y = c.hor + (c.foot - c.hor) * h.near; return { H, y, x: x + H * .4, to: x + H * .56, s: Math.max(44, H * .32) }; },
  /* p 是松手的地方，at 是它在托盘里的地方 */
  pluckGo(p, at) { const run = this.data.run; if (this.pk || !can(run) || this.air || this.touch) return; const stop = this.pw = now(run), q = this.pluckOn({ stop, n: luck(run), st: 'fly', x: p.x, y: p.y, at }); this.fireFeel('press'); this.k.after(WAIT, () => { q.bad = 1; }); this.fireAct('touch', { stop }); },
  /* 手上别的事先放下，和喂饼干一样：球收回来，举着的收下，刨到一半的等会儿再刨 */
  pluckOn(q) {
    if (this.calls) this.calls(); if (this.data.held) this.take(); if (this.digging) (this.todo = this.todo || []).unshift({ k: 'dig' });
    this.job++; this.playing = 1; this.digging = 2; this.slept = 0; q.t = this.k.now(); this.pk = q; this.pluckStar(); this.pluckRun(q); return q;
  },
  async pluckRun(p) {
    const k = this.k, still = this.data.reduced, live = () => this.k === k && this.pk === p, home = () => this.data.home.pos, turn = st => { p.st = st; p.t = k.now(); };
    if (p.st === 'fly') { const go = this.reach(home(), 24, live); await k.wait(still ? 0 : FLY); await go; }
    while (live()) {
      turn('dig');
      for (let i = 0; live() && (i < 3 || !p.got && !p.bad); i++) {
        if (k.now() >= (this.eating || 0)) { if (this.off(home()) > 1.6) await this.reach(home(), 24, live); if (!live()) return; this.playing = 1; const a = this.pluckAt(); this.tell('act', 'sniff'); this.tell('squash', -1.4); this.tell('puff', { x: a.x / this.w * 2 - 1, near: home().near, n: 3, up: .02 }); if (i < 3) this.fireFeel('tick'); }
        if (still && i === 3) this.speak(['…']); if (!await k.wait(BEAT)) return;
      }
      if (!live()) return; if (p.got) break; turn('back'); this.tell('act', 'idle'); await k.wait(still ? 0 : FLY); if (live() && !p.got) return this.pluckEnd();
    }
    if (!live()) return; if (!/^(sta|hp|next|item)$/.test(p.got.got)) return this.pluckEnd(); turn('pop'); const a = this.pluckAt(), s = Math.max(66, a.s);
    this.tell('puff', { x: a.x / this.w * 2 - 1, near: home().near, n: 6, up: .02 }); this.tell('act', 'cheer', 1600); this.tell('hop', 2); this.say('dig'); this.fireFeel('hit');
    this.setData({ got: 'transform:translate3d(' + Math.round(a.to - s / 2) + 'px,' + Math.round(a.y - a.s / 2 - s / 2) + 'px,0);width:' + Math.round(s) + 'px;height:' + Math.round(s) + 'px' }); k.after((still ? 0 : POP) + KEEP, () => { if (live()) this.pluckTake(); });
  },
  /* 收下：飞走，数字这时才换 */
  pluckTake() {
    const p = this.pk; if (!p || p.st !== 'pop') return; const a = this.pluckAt(), c = this.cam();
    this.fly = { img: 't:' + p.got.got, t: this.k.now(), x: a.to, y: a.y - a.s / 2, s: p.got.got === 'item' ? a.s : a.s / FULL, d: LENS.toLand(this.view(), this.data.home.pos).d, to: [c.w * .67, c.h * .17] }; this.tell('act', 'poke', 700); this.fireFeel('hit'); this.busyTill = this.k.now() + 700; this.pluckEnd();
  },
  /* 这一次了了。quiet：接着有别的事，不去管排着的 */
  pluckEnd(quiet) { if (!this.pk) return; this.pk = null; this.digging = this.playing = 0; this.out = 1; this.last = this.k.now(); this.setData({ got: '' }); this.pluckStar(); if (!quiet) this.next(); },
  /* 服务器给了新的一份 */
  pluckSee(run) {
    const p = this.pk, stop = p ? p.stop : this.pw, g = stop == null ? null : found(run, stop);
    if (g && !(p && p.got)) {
      this.pw = null; this.pkIt = itemOf(run, g); if (p) p.got = g; if (this.bg) this.pluckEnd();
      else if (!p && !this.gs && /road|arrive/.test(this.data.face) && same(now(run), stop) && !this.air && !this.touch) this.pluckOn({ stop, n: (this.data.star || { n: luck(run) }).n, st: 'dig', got: g });   // 以为没成，其实成了：接着演
    } else if (p && !p.got && run && run.canTouch === false) p.bad = 1;
    this.pluckStar();
  },
  pluckFail(n) { if (n !== this.pf && this.pk) this.pk.bad = 1; this.pf = n; },
  pluckDraw(small, near) {
    const p = this.pk; if (!p) return; const T = this.k.now() - p.t, still = this.data.reduced, a = this.pluckAt(), z = a.s / FULL, y = a.y - a.s / 2;
    if (p.st === 'fly' || p.st === 'back') { const back = p.st === 'back', o = back ? p.at || a : p, u = still ? 1 : part(T, FLY), e = smooth(back ? 1 - u : u); return small('pk', 't:luck', o.x + (a.x - o.x) * e, o.y + (y - o.y) * e - Math.sin(u * Math.PI) * a.H * .5, z * (.75 + .25 * e), 1.15, { rot: (back ? -1 : 1) * u * 6.283 }); }
    if (p.st === 'dig') { const u = still ? 0 : part(T - BEAT, BEAT); if (u < 1 && p.x != null) small('pk', 't:luck', a.x, y + a.s * .5 * u, z * (1 - u), near); return; }
    /* 从土里弹出来，翻个身落下，再颠一下 */
    const u = still ? 1 : part(T, POP), w = still ? 1 : part(T - POP, 240), g = p.got.got; small('pk', 't:' + g, a.x + (a.to - a.x) * u, y + a.s * .4 * (1 - part(T, 160)) * (still ? 0 : 1) - Math.sin(u * Math.PI) * a.H * .75 - Math.sin(w * Math.PI) * a.H * .07, (g === 'item' ? a.s : z) * (still ? 1 : .35 + .65 * part(T, 220)), near, { rot: (1 - u) * -3.1416, shadow: u < 1 ? 0 : 1 });
  }
};
module.exports = { WAIT, FLY, BEAT, POP, KEEP, SHOW, GONE, ITEM, can, found, itemOf, behavior: typeof Behavior === 'undefined' ? null : Behavior({ methods }) };
