/* 结算面板里的三颗骰子和写过的那句：摆在哪、怎么画。宽 300，不碰 wx。 */
const mini = require('../../core/die-mini.js');
const { petOf } = require('../../core/pet.js');
const INK = require('../story-echo/ink.js');

const W = 300;
const SAID = { x: 23, w: 254, h: 120, fit: 116, room: 124 };
const DICE = { h: 96, big: 88, small: 60 };
const ROW = { size: 40, gap: 10 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* 三颗骰子落在哪、转多少度，由这一局的点数定。同样的点数永远同样的样子。最险的那颗最大 */
function place(list) {
  const dice = (list || []).filter(Boolean).slice(0, 3);
  const n = dice.length;
  const v = dice.map((d) => mini.value(d) || 0);
  const sum = v.reduce((s, x) => s * 7 + x, 3);
  const near = dice.map((d, i) => (mini.value(d) !== null && Number.isFinite(+d.need) && d.need !== null ? Math.abs(v[i] - d.need) : Infinity));
  const top = near.indexOf(Math.min.apply(null, near));
  return dice.map((die, i) => {
    const k = ((v[i] * 37 + sum * 11 + i * 53) % 100) / 100;
    const k2 = ((v[i] * 71 + sum * 3 + i * 29) % 100) / 100;
    return {
      die,
      x: 10 + clamp((280 / n) * (i + 0.5) + (k - 0.5) * (n > 2 ? 20 : 60), 44, 240),
      y: DICE.h / 2 + (k2 - 0.5) * 14,
      rot: (k * 2 - 1) * 24,
      size: i === top ? DICE.big : DICE.small,
      top: i === top,
    };
  });
}

/* 没写过话就排成一行小的，照原型 .dz-trio */
const row = (dice) => dice.map((die, i) => ({ die, x: W / 2 + (i - (dice.length - 1) / 2) * (ROW.size + ROW.gap), y: ROW.size / 2, size: ROW.size }));

/* 写过的那句：{pet} 换成名字；本机记着当时怎么写的就带上，对不上就只有字 */
function saidOf({ said, inks, pet: own }, petName, pet) {
  const q = typeof said === 'string' ? { text: said } : said;
  const name = petName || (own && own.name) || petOf((own && own.id) || pet).name;
  const text = q ? String(q.text == null ? '' : q.text).trim().replace(/\{pet\}/g, String(name || '').trim()) : '';
  if (!text) return null;
  const k = inks && inks[q.stop];
  return { ...q, text, ...(k && k.text === text ? { fs: k.fs, lines: k.lines, dwell: k.dwell } : null) };
}

function layout(data, petName, pet) {
  const d = data || {}, list = (Array.isArray(d.dice) ? d.dice : []).filter(Boolean).slice(0, 3), said = saidOf(d, petName, pet);
  const dice = said ? place(list).map((q) => ({ ...q, y: q.y + SAID.room })) : row(list);
  return { said, dice, font: String(d.font || ''), h: (said ? SAID.room : 0) + (dice.length ? (said ? DICE.h : ROW.size) : 0) };
}

/* 能放下的最大字号；小一点（不低于 85%）就能少一行的，宁可少一行，免得把词拆开 */
function bestFs(measure, said, o) {
  const top = INK.fit(measure, said, o);
  const rows = (fs) => INK.layout(measure, said, { fs, width: o.width }).lines.length;
  const n = rows(top);
  for (let fs = top - 1; fs >= Math.max(o.min, top * 0.85); fs -= 1) if (rows(fs) < n) return fs;
  return top;
}

/* skin 是 skins/index.js 的那一份，pal 是外面给的配色名，tools { scale, off } 见 index.js */
function paint(ctx, plan, skin, pal, tools) {
  const { said, dice, font } = plan;
  if (said) {
    const measure = INK.measurer(ctx, font, skin.look), l = INK.layout(measure, said, { fs: bestFs(measure, said, { width: SAID.w, height: SAID.fit, max: 46, min: 14 }), width: SAID.w });
    ctx.save();
    ctx.translate(SAID.x, 2 + (SAID.h - l.h) / 2);
    INK.paint(ctx, l, { look: skin.look, pal, colors: { ink: skin.ink, bg: skin.bg }, p: 1, font, off: tools.off, scale: tools.scale });
    ctx.restore();
  }
  const colors = mini.palette(skin.die, said ? 'card' : 'line');
  dice.slice().sort((a, b) => a.size - b.size).forEach((d) => mini.paint(ctx, d, d.die, colors));
}

module.exports = { W, SAID, DICE, place, row, saidOf, layout, paint };
