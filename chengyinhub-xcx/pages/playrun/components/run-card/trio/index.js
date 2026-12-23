/* 结算记录面板里的三颗骰子：和纪念卡同一个 place、同一支画笔，不带卡片。
 * data = { dice: [die], said, font }；没有写过的话就只有骰子，照原型 .dz-trio 排成一行小的。 */
const draw = require('../draw.js');
const model = require('../model.js');
const share = require('../share.js');
const mini = require('../die-mini.js');
const skins = require('../face.js');

const DICE_H = 96;
const ROW = { size: 40, gap: 10 };
const row = (dice) => dice.map((die, i) => ({ die, x: 150 + (i - (dice.length - 1) / 2) * (ROW.size + ROW.gap), y: ROW.size / 2, size: ROW.size }));
const SAID_H = 124;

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
  data: { dice: [], said: '', h: DICE_H, art: '', bad: false },
  observers: { 'show, look, pal, data, petName'() { this._sync(); } },
  lifetimes: {
    attached() { this._live = true; this._sync(); },
    detached() { this._live = false; this._job = 0; },
  },
  methods: {
    _sync() {
      const p = this.data;
      if (!this._live) return;
      if (!p.show) { this._key = ''; return; }
      const d = model.normalize(p.data, { pal: p.pal, petName: p.petName, pet: p.pet });
      const key = JSON.stringify([d, p.look, p.pal]);
      if (key === this._key) return;
      this._key = key;
      const skin = draw.skinOf(skins.cardBase(p.look, p.pal), skins.dieBase(p.look, p.pal));
      const top = d.said ? SAID_H : 0;
      const dy = top + 48 - (draw.DICE.y + 41);
      const dice = d.said ? draw.place(d.dice).map((q) => Object.assign({}, q, { y: q.y + dy })) : row(d.dice);
      const h = top + (dice.length ? (d.said ? DICE_H : ROW.size) : 0);
      const job = this._job = (this._job || 0) + 1;
      const box = (q) => 'left:' + (q.x - q.size / 2).toFixed(2) + 'px;top:' + (q.y - q.size / 2).toFixed(2) + 'px;width:' + q.size + 'px;height:' + q.size + 'px;line-height:' + q.size + 'px;font-size:' + (q.size * 0.36).toFixed(1) + 'px;';
      this.setData({ h, art: '', bad: false, said: d.said ? d.said.text : '', dice: dice.map((q, i) => ({ k: 'd' + i, css: box(q), say: mini.label(q.die), v: mini.value(q.die) === null ? '' : String(mini.value(q.die)) })) });
      const mine = () => this._live && job === this._job;
      const finish = () => { if (mine() && !this._told) { this._told = true; this.triggerEvent('done', {}); } };
      if (!h) { finish(); return; }
      share.layer(300, h, share.SCALE, (ctx, tools) => {
        if (d.said) {
          const page = Object.assign({}, skin, { ink: skins.cardBase(p.look, p.pal).pageInk, mid: skins.cardBase(p.look, p.pal).bg });
          const words = draw.layout(ctx, Object.assign({}, d, { dice: [{}] }), page).words;
          words.y -= draw.WORDS.y - 2;
          draw.paintWords(ctx, { words, skin: page, pal: p.pal }, tools);
        }
        if (d.said) draw.paintDice(ctx, { dice, skin });
        else { const line = mini.palette(skins.dieBase(p.look, p.pal), 'line'); dice.forEach((q) => mini.paint(ctx, q, q.die, line)); }
      }).then((art) => { if (mine()) { this.setData({ art }); finish(); } }).catch(() => { if (mine()) { this.setData({ bad: true }); finish(); } });
    },
  },
});
