#!/usr/bin/env node
'use strict';
// 左边原型、右边新做的，同一状态拼一张。八种题共用。
//
//   git worktree add ../proto origin/proto/dice-run     # 放在仓库旁边，或用 --proto / DICE_PROTO 指过去
//   node tests/playrun/m5-10/side.js pages/playrun/components/q-order --scene wrong --at 1800 --look all --out a.jpg
//
// 原型那边走到哪一步，写在 demo.js 的 scene 里（命令行同名参数优先）：
//   wrong: { at:[1800], mount(env){…}, proto:{ kind:'order', play:false, at:3200 } }
//   kind  原型的题名（choice choice-dot image spell order match sorting story），不写就按目录名猜
//   play  true 有根手指把它答对，false 答错，不写 = 只打开不动
//   at    毫秒，从题能动那一刻算起；写成 {1800:3200} 可以按新的时刻一一对应；不写就用同一个时刻
//   from  'enter' = 从故事的字开始变那一刻算（看进题动画用），默认 'play'
//   js    打开以后在原型网页里跑的一句，例如 "JN.test.spell.put('海',0)"
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { LOOKS, PALS } = require('../../../pages/playrun/core/look.js');

const REPO = path.resolve(__dirname, '../../../..');
const KIND = {
  'q-spell': 'spell', 'q-order': 'order', 'q-match': 'match', 'q-image': 'image',
  'q-sorting': 'sorting', 'q-story': 'story', 'q-choice': 'choice', 'q-dot': 'choice-dot',
};

function args(argv) {
  const o = { looks: LOOKS, pals: ['default'], pet: 'peng', w: 390, h: 844, max: 200, cols: 2 };
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    const next = () => argv[(i += 1)];
    if (k === '--look') o.looks = next() === 'all' ? LOOKS : argv[i].split(',');
    else if (k === '--pal') o.pals = next() === 'all' ? PALS : argv[i].split(',');
    else if (k === '--scene') o.scene = next();
    else if (k === '--at') o.at = next().split(',').map(Number);
    else if (k === '--kind') o.kind = next();
    else if (k === '--play') o.play = next();
    else if (k === '--proto-at') o.protoAt = next().split(',').map(Number);
    else if (k === '--from') o.from = next();
    else if (k === '--proto-js') o.js = next();
    else if (k === '--proto') o.proto = next();
    else if (k === '--pet') o.pet = next();
    else if (k === '--size') [o.w, o.h] = next().split('x').map(Number);
    else if (k === '--reduced') o.reduced = true;
    else if (k === '--cols') o.cols = Number(next());
    else if (k === '--max') o.max = Number(next());
    else if (k === '--out') o.out = next();
    else if (k.startsWith('--')) throw new Error(`不认识的参数 ${k}`);
    else o.dir = path.resolve(k);
  }
  if (!o.dir) throw new Error('要给一个组件目录，例如 pages/playrun/components/q-order');
  if (!o.out) throw new Error('要给 --out 图片名.jpg');
  return o;
}

function loadChromium() {
  for (const name of ['playwright', 'playwright-core']) {
    try {
      return require(name).chromium;
    } catch (e) {
      if (e.code !== 'MODULE_NOT_FOUND') throw e;
    }
  }
  throw new Error('没有 playwright。先跑：npm i --no-save playwright && npx playwright install chromium');
}

function siteDir(o) {
  const root = path.resolve(o.proto || process.env.DICE_PROTO || path.join(REPO, '../proto'));
  const hit = ['proto/run/site', 'run/site', '.'].map((p) => path.join(root, p)).find((p) => fs.existsSync(path.join(p, 'q.js')));
  if (!hit) throw new Error(`在 ${root} 没找到原型。先 git worktree add ../proto origin/proto/dice-run`);
  return hit;
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
function serve(dir) {
  const srv = http.createServer((q, r) => {
    const f = path.join(dir, path.normalize(decodeURIComponent(q.url.split('?')[0])));
    if (!f.startsWith(dir) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    return fs.createReadStream(f).pipe(r);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

// 在原型网页里走到那一刻。用它自己的虚拟时间，停得住
async function protoTo(q) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const quiet = (fn) => { try { fn(); } catch (_) { /* 看稿面板缺了真实路线会报错，不影响题 */ } };
  JN.fast = true;
  JN.hold = true;
  const old = JN.X();
  quiet(() => RP.set(0, q.look, q.pal));
  quiet(() => RP.q(q.kind));
  const until = async (f, name) => {
    for (let i = 0; i < 200; i += 1) {
      if (f()) return;
      await wait(25);
    }
    throw new Error(`原型没走到：${name}`);
  };
  await until(() => JN.X() && JN.X() !== old && JN.X().kind.id === q.kind, '打开题');
  await wait(60);
  if (q.from !== 'enter') {
    for (let i = 0; i < 400 && JN.X().ph !== 'play'; i += 1) {
      JN.adv(0.033);
      if (i % 20 === 0) await wait(0);
    }
    await wait(20);
  }
  if (q.js) await (0, eval)(q.js);
  if (q.play == null) {
    for (let t = 0; t < q.ms; t += 100) {
      JN.adv(Math.min(100, q.ms - t) / 1000);
      await wait(2);
    }
  } else {
    // 有手指的时候手指走的是真时间，虚拟时间跟着它一起走
    QUIZ.play(q.play);
    const t0 = performance.now();
    let at = 0;
    while (at < q.ms) {
      await new Promise((r) => requestAnimationFrame(r));
      const t = Math.min(q.ms, performance.now() - t0);
      if (t - at >= 16.5) {
        JN.adv((t - at) / 1000);
        at = t;
      } else if (t >= q.ms) break;
    }
  }
  await wait(60);
}

const lay = (cells, cols, W) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#8a8a8a;width:${W}px}
#s{display:grid;grid-template-columns:repeat(${cols},auto);gap:14px;padding:14px;width:max-content}
.c{display:flex;gap:3px}.c img{display:block;height:844px}</style><div id="s">${cells.map((c) => `<div class="c"><img src="${c[0]}"><img src="${c[1]}"></div>`).join('')}</div>`;

async function main() {
  const o = args(process.argv.slice(2));
  const demo = require(path.join(o.dir, 'demo.js'));
  const scene = o.scene || Object.keys(demo.scenes)[0];
  const def = demo.scenes[scene];
  if (!def) throw new Error(`demo.js 里没有 ${scene}，有的是 ${Object.keys(demo.scenes).join(' ')}`);
  const p = def.proto || {};
  const at = o.at || def.at || [0];
  const kind = o.kind || p.kind || KIND[path.basename(o.dir)];
  if (!kind) throw new Error('不知道对着原型哪种题，加 --kind');
  const play = o.play == null ? p.play : o.play === 'true';
  const protoMs = (ms, i) => {
    if (o.protoAt) return o.protoAt[Math.min(i, o.protoAt.length - 1)];
    if (p.at && typeof p.at === 'object') return p.at[ms] == null ? ms : p.at[ms];
    return p.at == null ? ms : p.at;
  };
  const jobs = [];
  o.looks.forEach((look) => o.pals.forEach((pal) => at.forEach((ms, i) => jobs.push({ look, pal, ms, protoMs: protoMs(ms, i) }))));

  const srv = await serve(siteDir(o));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'side-'));
  const html = path.join(tmp, 'page.html');
  fs.writeFileSync(html, buildPage(o.dir).html);
  const errors = new Set();
  let browser;
  try {
    browser = await loadChromium().launch({
      executablePath: process.env.DICE_SHOT_BROWSER || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
    const cells = new Array(jobs.length);
    const png = async (loc) => `data:image/png;base64,${(await loc.screenshot()).toString('base64')}`;
    const one = async (j, n) => {
      const left = await browser.newPage({ viewport: { width: 1400, height: 900 } });
      await left.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
      await left.waitForFunction(() => window.JN && window.RP && document.querySelector('#ph .scr'));
      await left.waitForTimeout(400);
      await left.evaluate(protoTo, { look: j.look, pal: j.pal, kind, play, ms: j.protoMs, from: o.from || p.from, js: o.js || p.js });
      const a = await png(left.locator('#ph'));
      await left.close();
      const right = await browser.newPage({ viewport: { width: o.w, height: o.h } });
      right.on('pageerror', (e) => errors.add(e.message));
      right.on('console', (m) => m.type() === 'error' && errors.add(m.text()));
      await right.goto(`file://${html}`);
      await right.evaluate((q) => window.SHOT.open(q), { scene, look: j.look, pal: j.pal, pet: o.pet, reduced: o.reduced, w: o.w, h: o.h });
      await right.evaluate((t) => window.SHOT.to(t), j.ms);
      const b = await png(right.locator('#phone'));
      await right.close();
      cells[n] = [a, b];
    };
    let next = 0;
    const lane = async () => {
      while (next < jobs.length) {
        const n = next;
        next += 1;
        await one(jobs[n], n);
      }
    };
    await Promise.all([lane(), lane()]);
    // 拼图，超过 --max KB 就先降画质再缩小
    let buf;
    for (const [scale, quality] of [[1, 86], [1, 72], [0.75, 80], [0.6, 78], [0.5, 74], [0.4, 70]]) {
      const pg = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: scale });
      await pg.setContent(lay(cells, Math.min(o.cols, cells.length), 4000));
      buf = await pg.locator('#s').screenshot({ type: 'jpeg', quality });
      await pg.close();
      if (buf.length <= o.max * 1024) break;
    }
    fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true });
    fs.writeFileSync(o.out, buf);
    console.log(`${o.out}  ${Math.round(buf.length / 1024)} KB  左原型右新的，顺序：${jobs.map((j) => `${j.look}/${j.pal}@${j.ms}`).join(' ')}`);
  } finally {
    if (browser) await browser.close();
    srv.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (errors.size) {
    console.error(`新做的网页报错 ${errors.size} 条：\n${[...errors].join('\n')}`);
    process.exitCode = 1;
  }
}

module.exports = { loadChromium, serve, siteDir };

if (require.main === module) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
