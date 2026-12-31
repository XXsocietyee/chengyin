/* 结算记录面板里的三颗骰子（可带写过的那句）。data = { dice: [die], said, font, inks }；没有写过的话就只有骰子。
 * 摆在哪、怎么画在 draw.js；手写字和骰子画成一张图挂上去，画不出来就用普通文字顶上，内容一样不少。 */
const draw = require('./draw.js');
const mini = require('../../core/die-mini.js');
const { skin } = require('../../skins/index.js');
const { stillScale, freeCanvas } = require('../../core/canvas.js');

/* w×h 的透明图，fn(ctx, {scale, off}) 来画 → 本地临时图 */
const { pending, invalidate } = require('../../core/lifetime.js');
function layer(owner, w, h, fn) {
  return new Promise((ok, no) => {
    const k = stillScale(w, h), make = (a, b) => wx.createOffscreenCanvas({ type: '2d', width: Math.max(1, a), height: Math.max(1, b) }), canvas = make(Math.round(w * k), Math.round(h * k)), ctx = canvas.getContext('2d');
    const finish = pending(owner, r => {
      freeCanvas(canvas);
      if (r && r.tempFilePath) ok(r.tempFilePath);
      else no(new Error('empty'));
    });
    try {
      ctx.scale(k, k);
      fn(ctx, { scale: k, off: make });
      wx.canvasToTempFilePath({ canvas, fileType: 'png', success: finish, fail: finish });
    } catch (_) { finish(); }
  });
}

Component({
  properties: {
    show: { type: Boolean, value: false },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    run: { type: null, value: null },
    reduced: { type: Boolean, value: false },
    data: { type: null, value: null },
    pet: { type: String, value: 'peng' },
    petName: { type: String, value: '' },
  },
  data: { dice: [], said: '', h: draw.DICE.h, art: '', bad: false },
  observers: { 'show, look, pal, data, petName'() { this._sync(); } },
  lifetimes: {
    attached() { this._live = true; this._sync(); },
    detached() { this._live = false; this._job = 0; invalidate(this); },
  },
  methods: {
    _sync() {
      const p = this.data;
      if (!this._live) return;
      if (!p.show) { this._key = ''; this._job = (this._job || 0) + 1; invalidate(this); return; }
      const plan = draw.layout(p.data, p.petName, p.pet), { h, said, dice } = plan;
      const key = JSON.stringify([plan, p.look, p.pal]);
      if (key === this._key) return;
      invalidate(this);
      this._key = key;
      const job = this._job = (this._job || 0) + 1;
      const box = (q) => 'left:' + (q.x - q.size / 2).toFixed(2) + 'px;top:' + (q.y - q.size / 2).toFixed(2) + 'px;width:' + q.size + 'px;height:' + q.size + 'px;line-height:' + q.size + 'px;font-size:' + (q.size * 0.36).toFixed(1) + 'px;';
      this.setData({ h, art: '', bad: false, said: said ? said.text : '', dice: dice.map((q, i) => ({ k: 'd' + i, css: box(q), say: mini.label(q.die), v: mini.value(q.die) === null ? '' : String(mini.value(q.die)) })) });
      const mine = () => this._live && job === this._job;
      const finish = () => { if (mine() && !this._told) { this._told = true; this.triggerEvent('done', {}); } };
      if (!h) { finish(); return; }
      layer(this, draw.W, h, (ctx, tools) => draw.paint(ctx, plan, skin(p.look, p.pal), p.pal, tools)).then((art) => { if (mine()) this.setData({ art }); }, () => { if (mine()) this.setData({ bad: true }); }).then(finish);
    },
  },
});
