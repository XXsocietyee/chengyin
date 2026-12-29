#!/usr/bin/env node
'use strict';
/* 左网页右小程序，四套主题各一对，存进 shots/。
 *   git worktree add /tmp/proto origin/proto/dice-run
 *   node shots.js --proto /tmp/proto/proto/run/site [--only 物品,任务]
 * host/ 是截图用的小故事页：真的 theme-backpack.wxml、proto-bag、list-sheet。文件名带 .txt，免得被当成产品页面扫描；
 * 这里在临时目录里拼成能画的样子，截图工具没做的几个旧组件属性也只在临时那一份里补。 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const XCX = path.join(__dirname, '../../..');
const HOST = path.join(__dirname, 'host');
const OUT = path.join(__dirname, 'shots');
const opt = (k) => { const i = process.argv.indexOf(k); return i < 0 ? '' : process.argv[i + 1]; };

const ZOOM = Number(opt('--zoom')) || 1;
const LOOKS = [['stardust', 'default'], ['paper', 'yellow'], ['survival', 'default'], ['cyber', 'default']].filter(([l]) => !opt('--look') || opt('--look').split(',').includes(l));

function tool() {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'm7f-tool-'));
  const root = path.join(top, 'chengyinhub-xcx');
  const host = path.join(root, 'tests/playrun/m7-f/host');
  const shotDir = path.join(root, 'scripts/dice-shot');
  fs.mkdirSync(path.join(host, 'none'), { recursive: true });
  fs.cpSync(path.join(XCX, 'scripts/dice-shot'), shotDir, { recursive: true });
  ['pages', 'components', 'utils', 'style', 'behaviors', 'subpackagePass'].forEach((x) => fs.symlinkSync(path.join(XCX, x), path.join(root, x)));
  fs.symlinkSync(path.join(XCX, '../contract'), path.join(top, 'contract'));
  fs.copyFileSync(path.join(__dirname, 'story.js'), path.join(host, '../story.js'));
  fs.readdirSync(HOST).forEach((f) => fs.copyFileSync(path.join(HOST, f), path.join(host, f.replace(/\.txt$/, ''))));
  // 费用、奖励那几张卡和圣诞树这里用不到，换成空组件
  fs.writeFileSync(path.join(host, 'none/index.json'), '{ "component": true }');
  fs.writeFileSync(path.join(host, 'none/index.wxml'), '<view />');
  fs.writeFileSync(path.join(host, 'none/index.js'), 'Component({ properties: { show: { type: Boolean, value: false } } });');
  const patch = (f, a, b) => { const p = path.join(shotDir, f); const s = fs.readFileSync(p, 'utf8'); if (!s.includes(a)) throw new Error(`截图工具变了，${f} 里找不到 ${a}`); fs.writeFileSync(p, s.replace(a, b)); };
  patch('wxml.js', "'tap-gesture-handler'", "'tap-gesture-handler', 'page-container'");
  patch('runtime.js', 'const SILENT = /^(hover-.*', 'const SILENT = /^(hover-.*|max-lines|overflow|show|duration|overlay|custom-style');
  patch('runtime.js', "renderer: 'webview'", "renderer: 'skyline'");   // 玩家页走 Skyline：截图台已经按它丢掉遮罩、多层底，组件也要知道
  return { host, ...require(path.join(shotDir, 'shot.js')) };
}

// 原型里摆成和 demo.js 同一个状态，再打开那张面板
const WEB = {
  物品: { bag: 'items', items: 5, stat: [4, 6, 3], done: 3 },
  满了: { bag: 'items', items: 6, wait: 1, stat: [1, 6, 3], done: 7 },
  详情: { bag: 'items', items: 5, stat: [4, 10, 3], done: 3, tap: '.bag2__slot.has' },
  背包线索: { bag: 'clues', stat: [4, 7, 2], done: 3, photos: [0, 1, 3, 4], clue: 1 },
  任务: { bag: 'tasks', stat: [4, 10, 3], done: 2 },
  归零: { bag: 'tasks', stat: [0, 10, 3], done: 2 },
  本局线索: { open: 'cluesList', done: 3, clue: 1 },
  证据卡: { open: 'evidence', photos: [0, 1, 3, 4], done: 6 },
  没有照片: { open: 'evidence', photos: [], done: 1 },
  结算: { open: 'recapSheet', stat: [5, 6, 3], done: 8 },
  结算遗憾: { open: 'recapSheet', stat: [5, 6, 3], done: 8, lose: true },
  获得: { give: 1, done: 2 },
};
async function web(browser, site, name, look, pal, file, srcs) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, deviceScaleFactor: 1 });
  const { launchSite } = web;
  await page.goto(`${launchSite}/index.html`);
  await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded');
  await page.evaluate(([l, p]) => { while (GAMES.length < 5) GAMES.push(GAMES[0]); RP.set(0, l, p); RP.go('side', ''); }, [look, pal]);
  await page.waitForTimeout(1200);
  await page.evaluate(([w, pics]) => {
    const said = ['圈对了 · 第 3 张', '渡口', '末班船', '全部连上', '分清 4 条', '她以为带子没送到', '带子里的那句话'];
    S.stops.forEach((s, i) => { s.done = i < w.done; s.result = said[i]; });
    S.stamps = S.stops.map((_, i) => i).filter((i) => i < w.done);
    S.ci = S.stops[2].ci;
    const s = ST();
    if (w.stat) [s.hp, s.sta, s.luck] = w.stat;
    s.items = REWARD_ORDER.concat('cake').slice(0, w.items || 0).map((id, i) => ({ id, from: S.stops[i].n.name.slice(0, 8) }));
    s.pending = w.wait ? [{ id: 'charm', from: '' }] : [];
    S.photos = (w.photos || []).map((i, k) => ({ src: pics[k], name: S.stops[i].n.name }));
    S.clues = w.clue ? [{ id: 'peng', t: RUN.R().clue, who: '阿蓬', av: '蓬', time: '线索' }] : [];
    if (w.bag) openBag(w.bag);
    if (w.open === 'cluesList') cluesList();
    if (w.open === 'evidence') evidence();
    if (w.lose) Object.assign(S.run, { mid: { n: 2, total: 2, ok: true, lucky: true }, end: { n: 3, total: 10, ok: false } });
    if (w.open === 'recapSheet') { S.score = 720; S.right = 6; recapSheet(); }
    if (w.give) itemGive('cake', '');
  }, [WEB[name], srcs]);
  await page.waitForTimeout(1500);
  if (WEB[name].tap) { await page.locator(`#ph ${WEB[name].tap}`).first().click(); await page.waitForTimeout(900); }
  await page.locator('#ph').screenshot({ path: file });
  await page.close();
}

async function main() {
  const { shoot, host } = tool();
  const site = path.resolve(opt('--proto'));
  const { chromium } = require('playwright');
  const server = require('node:http').createServer((q, r) => { const f = path.join(site, decodeURI(q.url.split('?')[0])); if (!f.startsWith(site) || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return; } r.setHeader('content-type', { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' }[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
  web.launchSite = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm7f-'));
  fs.mkdirSync(OUT, { recursive: true });
  const { scenes } = require('./host/demo.js');
  const srcs = scenes.证据卡.props.nodes.filter((n) => n.picUrl).map((n) => n.picUrl);
  const only = opt('--only') ? opt('--only').split(',') : Object.keys(scenes);
  const mine = {};
  const problems = new Set();
  await Promise.all(LOOKS.map(async ([look, pal]) => {
    const r = await shoot(browser, { dir: host, looks: [look], pals: [pal], pet: 'peng', force: [], w: 390, h: 844, loose: true, scenes: only, out: path.join(tmp, look) });
    r.shots.forEach((s) => { (mine[s.scene] = mine[s.scene] || {})[look] = mine[s.scene][look] || s.file; });
    // 页面样式被当成组件样式查，报的是原来就有的写法；这里只留组件自己的和跑起来的错
    r.errors.filter((e) => !/Skyline|(tokens|theme-backpack)\.wxss:/.test(e)).forEach((e) => problems.add(e));
  }));
  const jobs = only.flatMap((name) => LOOKS.map(([look, pal]) => async () => { const f = path.join(tmp, `web-${name}-${look}.png`); await web(browser, site, name, look, pal, f, srcs); }));
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()(); }));
  const url = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
  for (const name of only) {
    const page = await browser.newPage({ viewport: { width: 1640 * ZOOM * LOOKS.length / 4, height: 460 * ZOOM } });
    await page.setContent(`<style>body{margin:0;background:#555;display:flex;gap:4px;padding:4px}img{width:${200 * ZOOM}px;height:${433 * ZOOM}px;object-fit:cover;object-position:bottom}img:nth-child(2n){margin-right:6px}</style>${LOOKS.map(([l]) => `<img src="${url(path.join(tmp, `web-${name}-${l}.png`))}"><img src="${url(mine[name][l])}">`).join('')}`);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
    await page.close();
  }
  await browser.close();
  server.close();
  console.log(`${only.length} 张，在 ${OUT}`);
  if (problems.size) { console.log([...problems].join('\n')); process.exitCode = 1; }
}
main().catch((e) => { console.error(e); process.exit(1); });
