/* 截图从这儿进：把整个较量搬进普通浏览器，样子照 index.wxml 拼，样式就是 index.wxss 那一份。不进小程序 */
'use strict';
const { slip } = require('../engine/bubble.js'), parts = require('../parts.js'), { createStage } = require('../engine/stage.js'), { relay } = require('../engine/relay.js'), { art, flatArt } = require('../engine/art.js'), { dieLook } = require('../../../skins/index.js'), { tint, readable } = require('../engine/tint.js'), { fakeClock } = require('../../../core/clock.js'), { createServer, CASES } = require('../demo.js'), { ground } = require('./fake/ground.js');
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;'), at = s => String(s || '').replace(/"/g, "'");
/* o: {name 或 kind+case, look, pal, W, H, reduced, bg, icons, pen, flat, ground(place, o) → 真的地面} */
function mount(box, o) {
  require('../../../core/measure.js').readBig();
  const document = box.ownerDocument, W = o.W || 390, H = o.H || 844, c = Object.assign({}, CASES[o.name], o.case), v = createServer(c), clock0 = fakeClock(16), clock = relay(clock0), s = tint(o.look, o.pal), pic = art(o.look, s), view = {}, late = [];
  const warm = readable(s.d2, '#ff9c4a') === '#ff9c4a' ? '#ff9c4a' : '#c2500a', ink = { ink: s.ink, popc: s.popc, acc: s.acc, dn: readable(s.d2, s.dn), warm, dyn: s.dyn, dxn: s.dxn };
  box.innerHTML = `<div class="dz look-${o.look} ${o.reduced ? 'dz--reduced' : ''}" style="position:absolute;animation:none;${Object.keys(ink).map(k => `--${k}:${ink[k]}`).join(';')}"><div class="dz__lens"><div class="dz__ground"></div><canvas class="dz__cv"></canvas><div class="fl"></div></div><div class="ui"></div></div>`;
  const q = k => box.querySelector(k), cv = q('.dz__cv'), lens = q('.dz__lens'), fl = q('.fl'), ui = q('.ui'), g = o.ground ? o.ground(q('.dz__ground'), { W, H, look: o.look, pal: o.pal, reduced: !!o.reduced, clock }) : ground(W, H, q('.dz__ground').appendChild(document.createElement('div')));
  const stage = createStage({
    parts, canvas: o.nogl ? null : cv, clock, kind: c.kind, run: v.state(), look: o.look, pal: o.pal, reduced: !!o.reduced, W, H, safe: 0, top: 47, cap: { left: W - 97, bottom: 86 }, dpr: o.dpr || 2, crop: o.whole ? undefined : (top, h, then) => { cv.style.top = top + 'px'; cv.style.height = h + 'px'; then(); }, pet: g, hold: false, from: null,
    canvas2d: (w, h) => { if (o.pen === false) return null; const k = document.createElement('canvas'); k.width = w; k.height = h; return k; }, icons: b => (b.k === 'hp' ? pic.heart : b.k === 'deed' && o.icons && o.icons[b.stop] || (b.k === 'clue' ? '' : pic.paw)),
    set: p => { Object.keys(p).forEach(k => { const m = /^(\w+)\[(\d+)\]\.(\w+)$/.exec(k); if (m) view[m[1]][m[2]][m[3]] = p[k]; else view[k] = p[k]; }); }, feel() {}, flat: () => { view.flat = true; }, solid: () => { view.flat = false; }, done() {}, act: (t, p) => late.push([clock.now() + (o.ms || 200), v.act(t, p)])
  });
  const stone = c => { const q = flatArt(o.look || 'stardust', dieLook(o.look || 'stardust', o.pal || 'default')); return q[c] || q.cut; };
  const dot = (f, top) => { if (!f) return ''; const [cls, num, st] = f.split('|'); return `<div class="dz__dot ${cls} ${top || ''}" style="${st}"><img class="dz__d20" src="${top ? pic[cls || 'n'] : stone(cls)[0]}"><span class="dz__num" style="${top ? '' : 'color:' + stone(cls)[1]}">${num}</span></div>`; };
  function paint() {
    lens.style.cssText = view.lens || ''; fl.innerHTML = view.flat ? dot(view.flatB) + dot(view.flatA) : '';
    ui.innerHTML = (view.hand ? `<div class="dz__arrow" style="${view.arrowStyle || ''}"><div class="dz__up" style="animation:none"><img class="dz__upic" src="${pic.arrow}"></div></div>` : '') + (view.bubOn ? `<div class="dz__bub bub bub--${o.look}" style="${view.bubStyle}"><span class="dz__say">${esc(view.bubLines).replace(/\d+/g, '<b class="bub__n">$&</b>')}</span><div class="dz__tip bub__tip" style="left:${view.tip}"></div></div>` : '') + (view.trails || []).map(t => `<div class="dz__tr" style="animation:none;opacity:.4;left:${t.x}px;top:${t.y}px"></div>`).join('')
      + `<div class="dz__foot" style="bottom:0"><div class="dz__row ${at(view.rowCls)}" style="transition:none">${(view.row || []).map((b, i) => `<div class="dz__b is-${b.k} ${(view.used || [])[i] ? 'used' : ''}" style="${(view.fly || [])[i] || ''}">${b.k === 'clue' && !b.src ? `<div class="dz__slip" style="${slip(v.state().clue).box}"><span class="dz__sliptext" style="${slip(v.state().clue).ink}">${esc(slip(v.state().clue).text)}</span></div>` : `<img class="dz__ic" style="object-fit:contain" src="${b.src}">`}${b.n > 1 ? `<span class="dz__plus">+${b.n}</span>` : ''}</div>`).join('')}</div><div class="dz__act">${view.ask ? `<div class="dz__star2" style="animation:none"><div class="dz__stars n${view.ask}">${(view.askStars || []).map(() => `<img class="dz__star" src="${pic.star}">`).join('')}</div><span class="dz__word">再掷</span></div><div class="dz__quit"><span>认了</span></div>` : ''}</div></div>`;
  }
  const flush = () => new Promise(r => setTimeout(r, 3));
  const go = async ms => { for (let t = 0; t < ms; t += 16) { clock0.adv(16); for (const j of late.splice(0)) j[0] <= clock.now() ? stage.flow.receive(j[1]) : late.push(j); if (g.tick) g.tick(); await null; await null; await null; if (t % 48 === 0) await flush(); } await flush(); if (g.paint) g.paint(); paint(); };
  const until = async (st, max) => { for (let t = 0; t < (max || 20000) && ![].concat(st).includes(stage.flow.st); t += 16) await go(16); await go(16); return stage.flow.st; };
  stage.open(); stage.start(); return { stage, go, until, view, paint, server: v, cv, now: clock.now };
}
module.exports = { mount, CASES };
