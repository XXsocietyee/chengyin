'use strict';
// 开一个浏览器页，把 live.js 打包放进去。root：哪一棵树（比改前改后用）
const path = require('path');
const HERE = path.resolve(__dirname, '../../..');
async function page(browser, o) {
  const xcx = o.root || HERE, { bundle } = require(path.join(HERE, 'scripts/dice-shot/bundle.js'));
  const c = await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, deviceScaleFactor: o.scale || 1, hasTouch: true, isMobile: true }), p = await c.newPage(), bad = [];
  p.on('pageerror', (e) => bad.push(e.message));
  await p.setContent(`<!doctype html><meta name=viewport content="width=device-width"><style>html,body{margin:0;background:${{ paper: '#e9dfc8', stardust: '#fff', survival: '#b9b1a3', cyber: '#0b0c12' }[o.look]}}#phone{position:relative;width:${o.w || 390}px;height:${o.h || 844}px;overflow:hidden}</style><div id=phone></div>`);
  js[xcx] = js[xcx] || bundle(path.join(xcx, 'tests/playrun/q-quick/live.js'), 'LIVE'); await p.addScriptTag({ content: js[xcx] });
  await p.evaluate((q) => { window.P = LIVE.start(document.getElementById('phone'), q); LIVE.hover(window.P); }, { name: o.name, look: o.look, reduced: o.reduced, net: o.net, more: o.more });
  const cdp = await c.newCDPSession(p);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  return { p, cdp, bad, down: (x, y) => send('touchStart', [{ x, y }]), move: (x, y) => send('touchMove', [{ x, y }]), up: () => send('touchEnd', []), close: () => c.close() };
}
const js = {};
module.exports = { page, HERE };
