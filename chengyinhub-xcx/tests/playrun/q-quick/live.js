'use strict';
// 浏览器里按真的时间跑真的外壳和题组件（别的截图用假时钟，量快慢要真的）。measure.js 打包它，挂到 window.LIVE。
const { open, KITS } = require('../m5-0/stage.js');
const { SEND } = require('./hands.js');
const { colors } = require('../../../pages/playrun/components/q-kit/colors.js');

// 每次现取：frames.js 要在外面包一层，数我们自己跑了多久
const real = { raf: (f) => window.requestAnimationFrame(f), caf: window.cancelAnimationFrame.bind(window), now: () => performance.now() };
const clock = { now: real.now, raf: (f) => real.raf(() => f(real.now())), caf: real.caf, wait: (ms) => new Promise((r) => { window.setTimeout(r, ms); }) };

/** o = { name, look, reduced, net: 毫秒 | 'off' | null 手动 } */
function start(root, o) {
  const env = { root, W: root.clientWidth, H: root.clientHeight, dpr: 2, clock, look: o.look, pal: 'default', pet: 'peng', reduced: !!o.reduced };
  const P = open(env, Object.assign({ name: o.name, walk: true }, o.more)); let told = 0;
  if (o.net != null) (function serve() {
    const mine = P.acts.length; if (mine > told) { told = mine; window.setTimeout(() => { if (o.net === 'off') P.fail(); else P.judge(); }, o.net === 'off' ? 60 : o.net); }
    clock.raf(serve);
  }());
  return P;
}

// 微信自己画的「按下样子」：浏览器里补上
function hover(P) {
  P.s && document.addEventListener('touchstart', (e) => {
    for (let x = e.target; x && x.classList; x = x.parentNode) { const c = x._n && x._n.at['hover-class']; if (c && c !== 'none') { const w = Number(x._n.at['hover-start-time'] == null ? 50 : x._n.at['hover-start-time']), id = window.setTimeout(() => x.classList.add(c), w); const end = () => { window.clearTimeout(id); window.setTimeout(() => x.classList.remove(c), 80); document.removeEventListener('touchend', end, true); }; document.addEventListener('touchend', end, true); return; } }
  }, true);
}

/** 屏上每个能按的，正中间按下去拿到的是不是它自己。回被挡住的 [名字, 谁挡的] */
function blocked(root) {
  const see = (e) => { let a = 1; for (let x = e; x && x !== root.parentNode; x = x.parentNode) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden') return 0; a *= Number(c.opacity); } return a; };
  const live = (e) => { for (let x = e; x && x !== root; x = x.parentNode) { const p = getComputedStyle(x).pointerEvents; if (p !== 'auto') return p !== 'none'; } return true; };
  const out = [], all = [...root.querySelectorAll('[data-s]')].filter((e) => e._n && e._n.on && e._n.on.tap && !e.classList.contains('rs__shade')), box = root.getBoundingClientRect();
  all.forEach((e) => {
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, name = (e.getAttribute('aria-label') || e.textContent || e.className).trim().slice(0, 16);
    if (r.width < 2 || r.height < 2 || y < box.top || y > box.bottom || !live(e) || (see(e) < 0.05 && !e.closest('.qs__kid') && !/key|pick|hit/.test(e.className))) return;
    const top = document.elementFromPoint(x, y); if (!top || !(e.contains(top) || top.contains(e) && top.closest('.qs__kid'))) out.push([name, top ? top.className || top.tagName : '空']);
  });
  return { n: all.length, out };
}
/** 答一次交出去，等到真的发了 */
async function send(P, name) {
  const t = (p) => ({ identifier: 1, clientX: p[0], clientY: p[1], pageX: p[0], pageY: p[1] }), ev = (p, up) => ({ touches: up ? [] : [t(p)], changedTouches: [t(p)], currentTarget: { dataset: {} } });
  const go = (ms) => new Promise((r) => { const end = real.now() + ms, f = () => (real.now() >= end ? r() : real.raf(f)); f(); }), n = P.acts.length;
  await SEND[name]({ kid: P.kid, go, dn: (p) => P.kid().onDown(ev(p)), mv: (p) => P.kid().onMove(ev(p)), up: (p) => P.kid().onUp(ev(p, true)) });
  for (let i = 0; i < 400 && P.acts.length === n; i += 1) await go(16);
  return P.acts.length > n;
}
module.exports = { send, start, hover, blocked, KITS, clock, bg: (look) => colors(look, 'default', true).bg };
