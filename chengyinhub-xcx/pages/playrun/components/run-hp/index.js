/* 一颗实心的图形，加「HP 4/5」。k：hp 心、luck 星、sta 闪电。平时心轻轻跳，只剩 1 跳得快，星慢慢转一点再回来，闪电隔一会儿闪一下；n 变小裂一道再合上，变大胀一下、亮一下（星再转半圈），数字跟着翻。
   n、max、name 照抄外面给的，自己不算。bump 变了：已经满了，只胀一下。calm：不用再催了，照平时那样跳。
   bg、ink：摆在别的底色上时给（#rrggbb），不给就是主题的。大小见 size.js。 */
const { css } = require('../run-points/engine/solid.js');
const { SHAPE } = require('../run-points/engine/glyph.js');
const { dress } = require('../run-points/engine/dress.js');
const { skin, contrast } = require('../../skins/index.js');
const { statName, KEYS } = require('../../core/hp.js');
const hex = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
const block = (k, d, c) => { const S = SHAPE[k], b = 23 * S.s / 14.5; return `background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='${S.x - b / 2} ${S.y - b / 2} ${b} ${b}'%3E%3Cpath d='${d}' fill='${c.replace('#', '%23')}'/%3E%3C/svg%3E")`; };
/* 裂开的那一道：一整块，填的是背后的底色，看着就是豁开了。亮的那一下：整颗，不带外圈 */
const GAP = 'M10.6 6 13.6 6 12.9 9.6 14.9 12 12.6 14.6 13.4 17.2 12 21 11.2 17.4 9.9 14.9 12.1 12.1 10.3 9.9z';
const lit = (k) => block(k, SHAPE[k].d.map((q) => q[0] + q.slice(1).join(' ')).join(''), k === 'hp' ? '#fff4ef' : k === 'luck' ? '#effff6' : '#fffbe8'); /* ds-ok 亮光 */

Component({
  options: { virtualHost: true },
  properties: {
    k: { type: String, value: 'hp' },   // sta：恢复球补体力时，同一个样子换成闪电
    n: { type: Number, value: 0 },
    max: { type: Number, value: 0 },
    name: { type: String, value: '' },
    look: { type: String, value: 'stardust' },
    pal: { type: String, value: 'default' },
    bg: { type: String, value: '' },
    ink: { type: String, value: '' },
    bump: { type: Number, value: 0 },
    calm: { type: Boolean, value: false },
    dim: { type: Boolean, value: false },   // 一点都没有时压暗
    reduced: { type: Boolean, value: false },
  },
  data: { word: 'HP', color: '', pic: '', lit: '', gap: '', now: [], away: false },
  observers: {
    'k, look, pal, bg, ink'() { this._paint(); },
    'k, name'(k, v) { if (KEYS[k]) this.setData({ word: statName(k, { [KEYS[k]]: v }) }); },
    /* 换成另一样了：直接摆好，不演 */
    'k, n'(k, n) { if (!this._on || !KEYS[k]) return; if (k !== this._k) this._turn(''); else if (n !== this._n) this._turn(n < this._n ? 'lose' : 'gain'); },
    bump() { if (this._on) this._turn('gain'); },
  },
  lifetimes: { attached() { this._on = true; this._paint(); this._turn(''); }, detached() { this._on = false; } },
  pageLifetimes: { hide() { this.setData({ away: true }); }, show() { this.setData({ away: false }); } },
  methods: {
    _paint() {
      const { k, look, pal, bg, ink } = this.data, s = skin(look, pal); if (!KEYS[k]) return;   // 收起那一下外面的数据先没了
      const far = (c) => (contrast('#000000', c) > contrast('#ffffff', c) ? '#000000' : '#ffffff'); /* ds-ok 量深浅 */
      const back = hex(bg) ? bg : hex(ink) && ink !== s.ink ? far(ink) : s.bg, light = back === s.bg ? dress(look, pal).light : far(back) === '#000000'; /* ds-ok 只给了字色：底是它的反面 */
      this.setData({ color: hex(ink) ? ink : s.ink, pic: css(k, s.look, light), lit: lit(k), gap: block(k, GAP, back) });
    },
    /* 换一个 key，那一颗重新挂上，动作从头来；连掉几颗也一颗一颗看得清 */
    _turn(did) {
      const n = this.data.n, was = did && this._n !== n ? this._n : n; this._n = n; this._k = this.data.k; this._id = (this._id || 0) + 1;
      this.setData({ now: [{ id: this._id, did, n, a: did === 'gain' ? was : n, b: did === 'gain' ? n : was }] });
    },
  },
});
