/* 每个状态的样子。图是 test/stub/sheets.js 现画的替身；只有这里可以造点数。 */
const {createFlat} = require('./engine/flat'), {makeFilm, restFilm} = require('./engine/film'), sheets = require('./test/stub/sheets');

/* 假装下载：late 毫秒后到，fail 里的下不来 */
const made = new Map();
function feed(cv, env, o) {
  const make = (w, h) => Object.assign(env.root.ownerDocument.createElement('canvas'), {width: w, height: h});
  cv.createImage = () => { const im = {set src(name) { const k = [env.look, env.pal, name].join(), end = () => { if (o.fail && o.fail.test(name)) return im.onerror(); if (!made.has(k)) made.set(k, sheets.draw(make, env.look, env.pal, name)); im.width = made.get(k).width; im.height = made.get(k).height; im.onload(); }; im.of = () => made.get(k); o.late ? env.clock.wait(o.late).then(ok => ok && end()) : Promise.resolve().then(end); }}; return im; };
  const g = cv.getContext('2d'), raw = g.drawImage.bind(g); g.drawImage = (im, ...a) => raw(im.of ? im.of() : im, ...a);
  return (w, h) => { const c = make(w, h), q = c.getContext('2d'), r = q.drawImage.bind(q); q.drawImage = (im, ...a) => r(im.of ? im.of() : im, ...a); return c; };
}
function mount(run, o = {}) {
  return async env => {
    const {W, H} = env, cv = env.canvas(W, H, 0, 0), S = createFlat({canvas: cv, W, H, dpr: env.dpr, look: env.look, pal: env.pal, reduced: o.reduced || env.reduced, clock: env.clock, canvas2d: feed(cv, env, o), film: o.none ? null : {manifest: sheets.manifest(env.look, env.pal), base: ''}});
    let s = 7; const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, V = S.view, F = V.dist(V.Y(.4)) - 5;
    const die = makeFilm(S, {luck: o.luck || 0, random}), rival = restFilm(S, {n: o.need || 16, d: F, x: W * F / V.f * .25, scale: 1.34});
    S.start(); for (let i = 0; i < 8; i++) await null; run(die, env.clock, rival);
    return {free: () => { die.free(); rival.free(); S.free(); }};
  };
}
const roll = (n, wait, then) => (die, clock) => clock.wait(900).then(() => { die.throw([.5, -1.6]); return clock.wait(wait); }).then(() => die.land(n)).then(() => then && clock.wait(300).then(() => then(die)));
const scenes = {
  站着: {at: [1200], mount: mount(() => {})},
  三颗幸运: {at: [1200], mount: mount(() => {}, {luck: 3})},
  满五颗: {at: [1200], mount: mount(() => {}, {luck: 5})},
  拎着: {at: [1500], mount: mount((d, c) => c.wait(900).then(() => { d.grab(); let i = 0; const f = () => { if (i++ > 60) return; d.spin(6, 2); d.carry({x: 240, y: 520}); c.raf(f); }; f(); }))},
  滚: {at: [900, 1000, 1200, 1500, 1900, 2300, 2700, 3000, 3200, 3500, 4200], mount: mount(roll(17, 600))},
  等很久: {at: [4000, 6000, 8000], mount: mount(d => { d.throw([.2, -1]); })},
  过了: {at: [5000], mount: mount(roll(17, 300, d => d.glow(true)))},
  没过: {at: [5000], mount: mount(roll(4, 300, d => d.glow(false)))},
  掷出20: {at: [5000], mount: mount(roll(20, 300, d => d.glow('crit')))},
  合计27: {at: [5000], mount: mount(roll(17, 300, d => d.face('27').then(() => d.glow(true))))},
  图还没来: {at: [1000, 1500, 3500], mount: mount(roll(13, 900), {late: 60000})},
  下载失败: {at: [1500, 3500], mount: mount(roll(13, 900), {fail: /./})},
  落定那张失败: {at: [1500, 4000], mount: mount(roll(13, 900), {fail: /^land/})},
  没有图: {at: [1200, 3500], mount: mount(roll(8, 500), {none: true, luck: 2})},
  减弱动态: {at: [800, 1700], mount: mount(roll(12, 300), {reduced: true})}
};
module.exports = {scenes, mount, feed};
