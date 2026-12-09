// 跑法:NODE_PATH=<有 playwright 的 node_modules> node render.js  —— 打开 render-harness.html,把 window.OUT 落成 PNG
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--allow-file-access-from-files', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ deviceScaleFactor: 2 });
  const three = process.env.THREE_LOCAL;
  if (three) await p.route('**/three.min.js', (r) => r.fulfill({ path: three, contentType: 'application/javascript' }));
  p.on('console', (m) => console.log('[page]', m.text()));
  p.on('pageerror', (e) => console.log('[err]', e.message));
  await p.goto('file://' + path.join(__dirname, 'render-harness.html'));
  await p.waitForFunction(() => document.title === 'DONE' || document.title.startsWith('ERR'), null, { timeout: 120000 });
  console.log(await p.title());
  const out = await p.evaluate(() => window.OUT);
  for (const [k, v] of Object.entries(out)) {
    if (!v) { console.log('MISSING', k); continue; }
    const f = path.join(process.env.OUT_DIR || __dirname, k + '.raw.png');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, Buffer.from(v.split(',')[1], 'base64'));
    console.log('wrote', f);
  }
  await b.close();
})();
