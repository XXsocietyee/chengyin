'use strict';
// 开一个浏览器页，把 live.js 打包放进去。root：哪一棵树（比改前改后用）
const fs = require('fs'), path = require('path');
const HERE = path.resolve(__dirname, '../../..');
async function page(browser, o) {
  const xcx = o.root || HERE, { bundle } = require(path.join(HERE, 'scripts/dice-shot/bundle.js'));
  const c = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: o.scale || 1, hasTouch: true, isMobile: true }), p = await c.newPage(), bad = [];
  p.on('pageerror', (e) => bad.push(e.message));
  await p.setContent(`<!doctype html><meta name=viewport content="width=device-width"><style>html,body{margin:0;background:${{ paper: '#e9dfc8', stardust: '#fff', survival: '#b9b1a3', cyber: '#0b0c12' }[o.look]}}#phone{position:relative;width:${o.w || 390}px;height:${o.h || 844}px;overflow:hidden}</style><div id=phone></div>`);
  const k = xcx + (o.stage ? '+' : ''); js[k] = js[k] || pack(xcx, o.stage, bundle); await p.addScriptTag({ content: js[k] });
  await p.evaluate(async (q) => { window.P = await LIVE.start(document.getElementById('phone'), q); LIVE.hover(window.P); }, { name: o.name, look: o.look, reduced: o.reduced, net: o.net, more: o.more, hp: o.hp });
  const cdp = await c.newCDPSession(p);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  return { p, cdp, bad, down: (x, y) => send('touchStart', [{ x, y }]), move: (x, y) => send('touchMove', [{ x, y }]), up: () => send('touchEnd', []), cancel: () => send('touchCancel', []), close: () => c.close() };
}
const js = {};
// stage：外面再套真的 run-stage。它的 wxml、wxss 收在 cmp-run/src.gen.js 里，那份不进仓库：没有就现做一份，打完包删掉
function pack(xcx, stage, bundle) {
  const T = path.join(xcx, 'tests/playrun'), gen = path.join(T, 'cmp-run/src.gen.js'), had = !stage || fs.existsSync(gen);
  if (stage) fs.writeFileSync(gen, require('../m5-0/gen.js').make('pages/playrun/components/run-stage', '../../../', 'cmp-run/cmp.js'));
  try { return bundle(path.join(T, 'q-quick', stage ? 'live-stage.js' : 'live.js'), 'LIVE'); } finally { if (!had) fs.unlinkSync(gen); }
}
module.exports = { page, HERE };
