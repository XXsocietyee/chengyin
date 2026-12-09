// 原型开场飞越事件时刻(虚拟时钟 + MutationObserver):node docs/handoff/proto-parity-1208/tools/proto-fly-events.js <gameIndex>;原型在 /tmp/claude-0/proto(git worktree add … origin/design/prototype-web)。见 docs/handoff/proto-parity-1208/GATES-motion.md
const { chromium } = require('playwright');
(async () => {
  const gi = Number(process.argv[2] || 4);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.clock.install({ time: new Date('2026-12-09T09:00:00Z') });
  await p.goto('file://' + (process.env.PROTO_DIR || '/tmp/claude-0/proto') + '/prototype/web/mp.html');
  await p.clock.runFor(3000);
  await p.evaluate((gi) => { OVR = { style: null, pal: null }; startGame(GAMES[gi]); }, gi);
  await p.clock.runFor(500);
  await p.evaluate(() => {
    window.EV = []; const T0 = performance.now(); const log = (k) => window.EV.push([+(performance.now() - T0).toFixed(1), k]);
    const mo = new MutationObserver((ms) => ms.forEach((m) => { const el = m.target; if (m.type === 'attributes' && m.attributeName === 'class') { const c = typeof el.className === 'string' ? el.className : ''; if (/op2__black|m3lv|vmop|m3__mk--flag|op2__popw/.test(c)) log(c.replace(/maplibregl\S*|mapboxgl\S*/g, '').trim()); } else if (m.type === 'characterData' || m.type === 'childList') { if (el.closest && el.closest('.m3lv') || (el.parentElement && el.parentElement.closest('.m3lv'))) log('lv=' + (document.querySelector('.m3lv b') || {}).textContent); } }));
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], characterData: true, childList: true });
    const raf = window.requestAnimationFrame; let first = true;
    showRoute(); log('showRoute');
    // MapLibre 'load'
    const iv = setInterval(() => { if (VM.cur && VM.cur.ready && !window.__ld) { window.__ld = 1; log('map ready'); } }, 4);
  });
  await p.clock.runFor(9000);
  const ev = await p.evaluate(() => window.EV);
  let prev = ''; ev.forEach(([t, k]) => { if (k !== prev) console.log(t, k); prev = k; });
  await b.close();
})();
