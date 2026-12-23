/* 地面和宠物的替身：一个色块加动作名。方法照 run-pet/API.md。合并时整个换成 ../run-ground */
const done = v => Promise.resolve(v);
Component({
  properties: { pet: { type: String, value: 'peng' }, show: { type: Boolean, value: false }, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' }, reduced: { type: Boolean, value: false }, mode: { type: String, value: 'duel' }, data: { type: Object, value: null } },
  data: { s: '', name: 'idle' },
  methods: {
    put(p) { const w = wx.getWindowInfo(), W = w.windowWidth, H = w.windowHeight, a = 200 + (H - 350) * .1, b = 200 + (H - 350) * .96, y = a + (b - a) * p.near, h = 530 * p.near, x = W / 2 * (1 + p.x); this._p = p; this._b = { x, top: y - h, bottom: y, w: h * .94, h }; const s = `left:${Math.round(x - h * .47)}px;top:${Math.round(y - h)}px;width:${Math.round(h * .94)}px;height:${Math.round(h)}px`; if (s !== this.data.s) this.setData({ s }); },
    act(n) { if (n !== this.data.name) this.setData({ name: n }); }, pose(n) { this.act(n); }, to(p) { this.put(p); return done(true); }, at() { return this._p || { x: -.1, near: .35 }; }, box() { return this._b || { x: 0, top: 0, bottom: 0, w: 0, h: 0 }; },
    shade() {}, say() {}, hush() {}, hop() {}, squash() {}, lean() {}, enter() { return done(true); }, leave() { return done(true); }, stop() {}
  }
});
