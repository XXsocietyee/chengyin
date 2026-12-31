// frame 与实时题面分开挂载。只有实时题面才连接观察器、画布和页面生命周期。
const { forget, replaceCanvas } = require('../../core/lifetime.js');
module.exports = (d, own, loose) => {
  const field = { type: loose ? null : Object, value: null };
  d.properties = Object.assign({
    frame: Object, keep: Object,
    phase: { type: String, value: 'play' }, receipt: field, area: { ...field },
  }, own && {
    show: Boolean, look: { type: String, value: 'stardust' }, pal: { type: String, value: 'default' },
    reduced: Boolean, data: { ...field },
  }, own && own !== 'sorting' && { pet: { type: String, value: 'peng' } }, d.properties);
  for (const group of [d.observers, d.lifetimes, d.pageLifetimes]) {
    for (const k of Object.keys(group)) {
      if (k === 'created' || k === 'frame') continue;
      const run = group[k];
      group[k] = function (...args) {
        if (!this.data.frame) {
          if (this._canvasClosed) return;
          if (k === 'detached') { this._canvasClosed = true; if (this._switch) this._switch(); this._switch = null; forget(this); }
          return run.apply(this, args);
        }
        if (k === 'detached') this._goneFrame = true;
        if (k === 'attached' || k === 'ready' && !d.lifetimes.attached) {
          this.setData({ print: layout(this.data.frame) });
        }
      };
    }
  }
  // 题壳先收到成品图，节点还在树上时就停帧、取消贴图并释放。
  // 系统直接拆页仍走同一条清理路径，二次调用不会碰旧节点。
  d.methods.retireCanvas = function () {
    if (!this.data.frame) d.lifetimes.detached.call(this);
  };
  d.methods.flatCanvas = function (patch, open) {
    if (this._canvasClosed || this._switch) return;
    const cv = this._canvasNode;
    forget(this);
    if (!cv) return this.setData(patch, open);  // 旧节点没取到，没有原生画布等着还
    this._switch = replaceCanvas(cv,
      next => this.setData({ switching: true }, next),
      () => {
        this._switch = null;
        this.setData({ ...patch, switching: false }, () => { if (!this._canvasClosed) open(); });
      });
  };
  return d;
};

// 只取各题排版，不创建画布、状态机、时钟或操作对象。长度只参与排版，正文按原文自然换行。
function layout(f) {
  const { width: W, look, rows } = f;
  const bottom = Math.max(260, f.height - 110);
  const area = { w: W, h: bottom, top: 0, bottom };
  const dice = !!f.dice;
  const C = require('./colors.js').colors(look, f.pal, dice);
  const labels = rows.map(r => r.text);
  const measure = (s, z) => Array.from(s).reduce((w, ch) => w + (ch < '\u2000' ? .56 : 1), 0) * z;
  const width = (font, s) => measure(s, Number(font.match(/([\d.]+)px/)[1]));
  switch (f.type) {
    case 'choice': {
      const { layout, roomy } = require('../q-choice/engine/type.js');
      const base = layout(labels, bottom, W, measure, dice);
      const g = roomy(labels, bottom, W, measure, base) || base;
      const ink = require('../q-choice/engine/draw.js').palette(look, f.pal, dice);
      return { z: g.z, board: ink.board, lamp: ink.lamp, heights: g.rows.map(r => r.need) };
    }
    case 'choice-dot': {
      // 原收尾是已选文字和右侧句号，按 390 宽折算。
      const { LX, fit, opt } = require('../q-dot/engine/type.js');
      const S = require('./pack.js').pack(C, look);
      S.mc = { measureText(t) { return { width: width(this.font, t) }; } };
      const text = rows.filter(r => r.on).map(r => r.text).join('、');
      const k = W / 390, w = 390 - 26 - 100 - LX - 18;
      const one = fit(S, text, w, 58, 46, 32);
      const end = one.L.length < 2 && one.w <= w ? one : opt(S, text, w, 132, 46, 14);
      const height = Math.max(108, end.h) * k;
      return { text, height, top: Math.max(0, bottom * .415 - height / 2), left: LX * k, w: w * k,
        size: end.z * k, line: end.lh * k, font: S.ff, weight: S.w, ink: S.ink, hot: S.hot, dot: 100 * k };
    }
    case 'story': {
      const { pad, penX } = require('../q-story/engine/model.js');
      return { ...pad(W, dice), pen: penX(W, dice), ink: C.ink, acc: C.acc };
    }
    case 'spell': {
      const b = require('../q-spell/model.js').board(labels, area, bottom, look, 2, 0);
      const w = b.co * b.cw / 2;
      const abc = labels.every(t => /^[A-Za-z\u00c0-\u024f]+$/.test(t));
      const ink = look === 'cyber' ? C.neon : look === 'stardust' ? '#f6f4ee' : C.k;
      const shot = f.shot;
      const k = shot && Math.min(1, (W - 24) / shot.w, bottom / shot.h);
      return {
        answer: labels.join(''),
        photo: shot ? 'width:' + shot.w * k + 'px;height:' + shot.h * k + 'px' : '',
        corners: require('../q-spell/style.js').paper(C, b.sheet[2] / 2, b.sheet[3] / 2),
        board: 'width:' + b.sheet[2] / 2 + 'px;min-height:' + b.sheet[3] / 2 + 'px;color:' + ink + ';background-color:' + C.bg,
        line: 'width:' + w + 'px;font-size:' + b.ch * (abc ? .35 : .45) + 'px;line-height:' + b.ch / 2 + 'px;' +
          (abc ? 'font-family:' + require('../q-spell/style.js').SANS + ';' : '') + (f.rtl ? 'flex-direction:row-reverse;' : ''),
        cell: 'width:' + b.cw / 2 + 'px',
      };
    }
    case 'order': {
      const g = require('../q-order/layout.js').layout(labels, area, look, C.face, width, dice, true);
      return { z: g.fs, gap: g.tx, h: g.h, line: g.lh };
    }
    case 'match': {
      const n = rows.length + f.extra.length;
      const g = require('../q-match/engine/model.js').layout(n, W, 0, bottom, { N: rows.length, mid: bottom * .55 });
      return { h: g.H, w: g.sw, lead: g.lead };
    }
    case 'sorting': {
      const bins = [], items = [], placement = Object.create(null);
      for (const r of rows) {
        bins.push({ id: r.id, label: r.text });
        for (const x of r.items) {
          placement[x.id] = r.id;
          items.push({ id: x.id, label: x.text });
        }
      }
      const { sheet, strips } = require('../q-sorting/layout.js');
      if (bins.length === 2) {
        // 两组保留原纸上的行序，按成功时归属向左右分开。
        const byId = new Map(items.map(x => [x.id, x]));
        const L = sheet({ measure: width, W, H: bottom, face: C.face, look, dice, names: labels,
          items: f.sequence.map(id => byId.get(id)), top: W < require('./break.js').SMALL ? 10 : 10.5, bot: bottom - 20, fold: bottom });
        const gap = { paper: 9, survival: 5 }[look] || 0;
        const lines = L.rows.map(r => {
          const left = placement[r.id] === bins[0].id;
          const shift = Math.max(0, Math.min(62, W / 2 - L.sl - (L.edge || 17) - r.w / 2));
          return { id: r.id, text: r.t, x: (left ? -1 : 1) * (shift + gap), h: r.y1 - r.y0 };
        });
        return { lines, top: L.top, head: L.nm.px, pitch: L.nm.pitch, height: L.hh, size: L.s,
          side: L.sl, gap: L.gap, line: L.lh || 1.4, inset: L.edge || 17 };
      }
      const { L } = strips({
        W, face: C.face, look, bins, items, placement, measure: width, top: 0, sigs: [], now: 0,
      });
      return { side: L.sl, size: L.s, head: L.hs };
    }
    case 'table': {
      const g = require('../q-table/engine/layout.js').layout({ columns: f.columns, rows, rules: [], W, top: 0, bottom, measure, dice });
      return { cw: g.cw, z: g.z, hz: g.hz, left: g.cx[0], heights: g.rows.map(r => r.h) };
    }
    default: return {};
  }
}
