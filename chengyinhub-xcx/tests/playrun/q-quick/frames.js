#!/usr/bin/env node
'use strict';
// 每种题拖一遍，处理器降到四分之一速度，最长一格多少毫秒：node tests/playrun/q-quick/frames.js [小程序目录] [题,题]
// 两个数：格 = 两次画之间隔多久（含软件显卡，浏览器里没有真显卡，偏大）；算 = 这一格里我们自己的代码跑了多久。浏览器量的，不是真机。
const { launch } = require('../../../scripts/dice-shot/browser.js'), { page } = require('./page.js'), { LOOKS, ONE } = require('./hands.js');
const root = process.argv[2] ? require('path').resolve(process.argv[2]) : undefined, only = process.argv[3] ? process.argv[3].split(',') : Object.keys(LOOKS);   // ALL=1 四套都量

// 在页里跑：每一格先挪一下手指再画，挪 60 格
const run = async (name) => {
  const kid = P.kid(), raf = (f) => window.requestAnimationFrame(f), key = (re) => [...document.querySelectorAll('.qs__kid [aria-label]')].map((e) => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.height > 8 && re.test(e.getAttribute('aria-label')))[0];
  const c = ([, r]) => [r.left + r.width / 2, r.top + r.height / 2], TAU = Math.PI * 2;
  const path = {
    choice: () => { const a = c(key(/./)); return (u) => [195, a[1] - 40 + Math.sin(u * TAU) * 60 + 60 * u]; },
    'choice-dot': () => { const s = kid.scene.g; return (u) => { const q = -0.6 + u * 2.4; return [195 + Math.sin(q) * s.r * 0.9, 610 - Math.cos(q) * s.r * 0.9]; }; },
    image: () => { const a = c(key(/第 2 张/)); return (u) => [a[0] + Math.cos(u * TAU * 0.8) * 86, a[1] + Math.sin(u * TAU * 0.8) * 86]; },
    spell: () => { const a = c(key(/放进空里/)); return (u) => [a[0] + u * 120, a[1] - u * 300]; },
    'spell-rub': () => { const a = c(key(/第 1 个空/)); return (u) => [a[0] + Math.sin(u * 20) * 60 + u * 100, a[1] - 60 + u * 120]; },
    order: () => { const a = c(key(/第 1 条/)); return (u) => [195, a[1] + Math.sin(u * Math.PI) * 260]; },
    'order-run': () => { const t = kid.data.toolKey; return (u) => [t.x + 40, t.y + 30 + u * 380]; },
    sorting: () => { const b = kid.data.box; return (u) => [195 + Math.sin(u * 14) * 70, b.y + 50 + u * (b.h - 60)]; },
    match: () => { const a = c(key(/^(?!第).*/)); return (u) => [a[0] - u * 40, a[1] + Math.sin(u * Math.PI) * 260]; },
    story: () => { const a = key(/./)[1]; return (u) => [a.left + 60 + u * (a.width - 120), a.top + a.height / 2]; },
  }[name]();
  const [x0, y0] = path(0), el = document.elementFromPoint(x0, y0), fire = (type, p) => { const t = new Touch({ identifier: 7, target: el, clientX: p[0], clientY: p[1], pageX: p[0], pageY: p[1] }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })); };
  const N = 60, sets = [], proto = Object.getPrototypeOf(P.s), was = proto.setData; let moving = false; proto.setData = function (x, cb) { if (moving) sets.push(Object.keys(x).join()); return was.call(this, x, cb); };
  // 自己的代码跑多久：把每个 rAF 回调包起来加总
  let work = 0; const orig = window.requestAnimationFrame; window.requestAnimationFrame = (f) => orig.call(window, (t) => { const a = performance.now(); f(t); work += performance.now() - a; });
  fire('touchstart', [x0, y0]); await new Promise(orig.bind(window));
  const gap = [], js = []; let last = performance.now(); moving = true;
  await new Promise((done) => { let i = 0; const f = () => { const now = performance.now(); if (i) { gap.push(now - last); js.push(work); } last = now; work = 0; i += 1; if (i > N) { done(); return; } const a = performance.now(); fire('touchmove', path(i / N)); work += performance.now() - a; orig.call(window, f); }; orig.call(window, f); });
  moving = false; fire('touchend', path(1)); window.requestAnimationFrame = orig; proto.setData = was;
  const top = (l) => Math.max(...l), mid = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1];
  return { gap: top(gap), gapMid: mid(gap), js: top(js), jsMid: mid(js), over: gap.filter((x) => x > 50).length, sets: sets.length, what: [...new Set(sets)].slice(0, 3).join(' ; ') };
};

(async () => {
  const b = await launch(), out = [];
  for (const name of only) for (const look of process.env.ALL ? LOOKS[name] : [ONE[name]]) for (const way of name === 'spell' ? ['spell', 'spell-rub'] : name === 'order' ? ['order', 'order-run'] : [name]) {
    const q = await page(b, { root, name, look, w: 390, h: 844 });
    await q.p.waitForTimeout(3000); await q.cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await q.p.waitForTimeout(400);
    const r = await q.p.evaluate(`(${run})(${JSON.stringify(way)})`).catch((e) => ({ err: e.message.split('\n')[0] }));
    out.push([way, look, r]); if (!process.env.JSON) console.log(way, look, r.err || `格 最长 ${r.gap.toFixed(0)} 中间 ${r.gapMid.toFixed(0)}  算 最长 ${r.js.toFixed(0)} 中间 ${r.jsMid.toFixed(1)}  超 50 的 ${r.over}  setData ${r.sets} ${r.what}`, q.bad.slice(0, 1).join());
    await q.close();
  }
  if (process.env.JSON) console.log(JSON.stringify(out));
  await b.close();
})();
