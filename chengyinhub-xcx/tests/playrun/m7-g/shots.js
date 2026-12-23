#!/usr/bin/env node
'use strict';
/* 真模板、真样式、真逻辑画进无头浏览器，和网页原型同一状态并排。左原型，右小程序。
 *   node shots.js --proto <原型 site 目录>      存进 shots/
 * 模板里的小程序标签换成 div / img；弹簧、玻璃折射这些靠 wxs 的不跑，直接是落定的样子。 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { tree } = require('./wxml-tree.js');
const { page, sheet, reward, tick, clone, mount, at } = require('./rig.js');
const { layer, HELP, RECEIPT } = require('./before.js');
const R = require(at('pages/playrun/components/panel-run/index.js'));
const SAMPLES = require(at('../contract/dice-run/samples.json'));
const { chromium } = require('playwright');
const OUT = path.join(__dirname, 'shots');
const W = 390;
const H = 844;
const LOOKS = { stardust: 'default', paper: 'yellow', survival: 'default', cyber: 'default' };
const cls = (k) => `look--${k} look-palette--${LOOKS[k]}`;

const css = (file, seen = new Set()) => {
  if (seen.has(file)) return '';
  seen.add(file);
  return fs.readFileSync(file, 'utf8').replace(/@import\s+["']([^"']+)["'];/g, (_, f) => css(f.startsWith('/') ? at(f.slice(1)) : path.resolve(path.dirname(file), f), seen));
};
const px = (s) => s.replace(/(-?[\d.]+)rpx/g, (_, n) => `${(n * W) / 750}px`);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const TAG = { text: 'span', image: 'img', view: 'div' };
function html(list, slots) {
  return list.map((t) => {
    if (typeof t === 'string') return esc(t);
    const [tag, a, ...kids] = t;
    if (tag === 'slot') return slots.slot || '';
    if (slots[tag]) return slots[tag](a, kids);
    const at1 = ` class="${esc(a.class || '')}" style="${esc(px(String(a.style || '')))}"`;
    return tag === 'image' ? `<img${at1} src="${esc(a.src)}">` : `<${TAG[tag] || 'div'}${at1}>${html(kids, slots)}</${TAG[tag] || 'div'}>`;
  }).join('');
}
const icon = (a) => { const c = mount('components/cy/icon/index.js', a); if (c.data.name !== a.name) throw new Error('图标没收到名字'); return `<div class="${a.class || ''}">${html(tree(at('components/cy/icon/index.wxml'), c.data), {})}</div>`; };
const trio = (a) => { const c = mount('pages/playrun/components/panel-run/_stub-trio/index.js', { show: true, look: a.look, pal: a.pal, data: a.data }); return `<div class="${a.class}">${html(c.tree(), {})}</div>`; };
// 壳：只摆到落定的样子
function shell(file, props, extra, slot) {
  const c = mount(file, props);
  Object.assign(c.data, extra, { _sky: false });
  return html(tree(at(file.replace(/\.js$/, '.wxml')), { ...c.data, press: {}, mo: {} }), { slot, 'cy-icon': icon, 'cy-back-guard': () => '' });
}
const SHEET = 'components/proto-pop/sheet/index.js';
const POP = 'components/proto-pop/index.js';
const slots = { 'cy-icon': icon, 'run-trio': trio, 'list-sheet': () => '', 'cy-option-sheet': () => '',
  'proto-sheet': (a, kids) => shell(SHEET, { ...a, show: true, out: false }, { _on: true, _ready: true }, html(kids, slots)),
  'proto-pop': (a, kids) => (a.show ? `<div class="${a.class || ''}">${shell(POP, a, { _on: true, _in: true }, html(kids, slots))}</div>` : '') };

const run = (name, more) => ({ ...clone(SAMPLES[name]), ...more });
const NAMES = ['没有签的那一件', '洇开的两个字', '断成四截的带子', '旧书店', '借来的磁带', '三个人的雨伞', '第七格抽屉', '最后一班船'];
const nodes = (done) => NAMES.map((name, i) => ({ nodeId: 9001 + i, name, done: i < done, puzzleScore: i < done ? 90 : null }));
function story(r, k, data, answer) {
  const p = Object.assign(page({ topicName: '最后一件失物', nodes: nodes(8), lookClass: cls(k), clueDrawer: { show: false }, evidence: { show: false }, scoreOv: { show: false }, companionInfo: { name: '看店的人' }, ...data }, answer),
    { _topicMeta: { totalMileage: '2.4' }, _runElapsedSeconds: () => 2400, _lifeEndingMeta: { code: 'e1', title: '等到开门' } });
  p.onDiceAct = () => {};
  p._applyRunPanels(r, R);
  return p;
}
const settle = async () => { for (let i = 0; i < 8; i += 1) await tick(); };
const END = { tally: { first: 6, wrong: 2, act: 8 } };
const recapHtml = (k, name, more) => html(sheet(story(run(name, { ...END, ...more }), k), 'recap', cls(k)).tree(), slots);
async function hintHtml(k, r, layers) {
  const p = story(r, k, { nodes: nodes(1), game: { nodeId: 9002 } }, (url) => (url.endsWith('/receipt') ? { code: 200, data: RECEIPT } : { code: 200, data: { ...HELP, direction: null, nodeId: '9002', layers } }));
  await p.loadHelpLadder(); p.openHelpPanel(); await settle();
  return html(tree(at('pages/play/play-help.wxml'), p.data), slots);
}
function charHtml(k) {
  const p = story(run('走故事', { stat: { hp: 4, sta: 7, luck: 2 }, tally: { first: 3, wrong: 1, act: 3 }, log: ['一次答对 +1', '走到旧书店 -1', '答错 -1', '一次答对 +1'].map((text) => ({ text })) }), k);
  p.openCharOverlay();
  return html(tree(at('pages/play/play-overlays.wxml'), p.data), slots);
}
const TWO = [layer(1, 'TEXT'), layer(2, 'TEXT'), layer(3, 'ANSWER', { costPoints: 40 })];
const PET = [layer(1, 'TEXT', { free: true, costPoints: 0, freeReason: 'DICE' }), ...TWO.slice(1)];

const DONE = 'S.score=720;S.right=6;S.stops.forEach(s=>{s.done=true});S.stamps=S.stops.map(s=>s.i);recapSheet()';
const LUCKY = clone(SAMPLES['路上落在幸运面'].mid);

// 名字：[小程序的画面, 原型里摆同一状态的语句]
const SEE = {
  recap: [(k) => recapHtml(k, '圆满'), DONE],
  'recap-lose': [(k) => recapHtml(k, '遗憾', { mid: LUCKY }), `Object.assign(S.run,{mid:{n:2,total:2,ok:true,lucky:true},end:{n:3,total:10,ok:false}});${DONE}`],
  record: [(k) => html(sheet(story(run('走故事', { tally: { first: 3, wrong: 1, act: 4 } }), k, { nodes: nodes(4) }), 'record', cls(k)).tree(), slots), 'S.right=3;S.wrong=1;S.stops.forEach((s,i)=>{s.done=i<4});record()'],
  reward: [(k) => { const c = reward(story(run('走故事'), k), { g: '桂', t: '获得 桂花糕', s: '体力 +2 · 已装进背包' }); c.data.rwOn = true; return html(c.tree(), slots); }, "rewardCard('cake',true)"],
  'hint-pet': [(k) => hintHtml(k, run('走故事', { gifts: [{ stop: 2, k: 'hint', n: 1 }], passes: { 2: 1 } }), PET), 'HINT(1)'],
  'hint-luck': [(k) => hintHtml(k, run('走故事'), TWO), 'HINT(0)'],
  char: [charHtml, "Object.assign(ST(),{hp:4,sta:7,luck:2,log:['一次答对 +1','走到旧书店 -1','答错 -1','一次答对 +1']});S.right=3;S.stops.slice(0,3).forEach(s=>{s.done=true});charCard()"],
};
const HINT = "window.HINT=(free)=>{const s=S.stops[1];S.hintFree=0;ST().luck=1;s.n.hints=[{type:'TEXT',text:'一'},{type:'TEXT',text:'二'},{type:'ANSWER',text:'三'}];s.hintLv=0;s._petFree=free;hintPop(s,null)}";
const ONLY = { stardust: ['recap', 'recap-lose', 'record', 'reward', 'hint-pet', 'hint-luck', 'char'], paper: ['recap', 'recap-lose', 'hint-luck', 'char'], survival: ['recap', 'hint-luck'], cyber: ['recap', 'hint-pet'] };

async function main() {
  const root = process.argv[process.argv.indexOf('--proto') + 1];
  const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
  const srv = http.createServer((q, s) => {
    const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(path.resolve(root)) || !fs.existsSync(f)) { s.statusCode = 404; s.end(); return; }
    s.setHeader('content-type', TYPE[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(s);
  }).listen(0, '127.0.0.1');
  await new Promise((r) => { srv.once('listening', r); });
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const style = px(['style/tokens.wxss', 'style/lib.wxss', 'pages/play/index.wxss', SHEET, POP, 'components/cy/icon/index.wxss', 'pages/playrun/components/panel-run/_stub-trio/index.wxss', 'pages/playkit/components/proto-sheets/index.wxss'].map((f) => css(at(f.replace(/\.js$/, '.wxss')))).join('\n').replace(/\bpage\b(?=\s*[{,])/g, 'body'));
  const mini = async (k, body) => {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route(/^https?:/, (r) => { const m = /\/items\/(\w+\.png)$/.exec(r.request().url()); return m ? r.fulfill({ path: at(`../assets/xfer-20261207/items/${m[1]}`) }) : r.abort(); });   // 道具图用仓库里那一份
    await p.setContent(`<!doctype html><meta charset="utf-8"><style>${style}</style><style>body{margin:0;font-family:-apple-system,"PingFang SC","WenQuanYi Zen Hei",sans-serif}img{display:block}*{transition:none!important;animation:none!important}.sh__b{overflow-y:auto;filter:none!important;opacity:1!important}</style><div class="play pk-lookhost ${cls(k)}" style="position:fixed;inset:0;background:var(--lk-bg)">${body}</div>`);
    const shot = await p.screenshot();
    await p.close();
    return shot;
  };
  const web = async (k, code) => {
    const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
    await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
    await p.waitForFunction(() => typeof RP !== 'undefined' && typeof S !== 'undefined' && S !== null);
    await p.waitForTimeout(1500);
    await p.evaluate(([l, c]) => { const i = GAMES.findIndex((g) => g.id === '9900001'); try { RP.set(Math.max(0, i), l, c); } catch (e) { /* 右边的控制栏少了几个主题会报错，画面已经摆好 */ } }, [k, LOOKS[k]]);
    await p.waitForTimeout(700);
    await p.evaluate(() => { try { RP.go('fin', ''); } catch (e) { /* 同上 */ } }); await p.waitForTimeout(2500);
    await p.evaluate((c) => { (0, eval)(c); }, HINT);
    await p.evaluate((c) => { (0, eval)(c); }, code); await p.waitForTimeout(1500);
    const shot = await p.locator('#ph').screenshot();
    await p.close();
    return shot;
  };
  const jobs = Object.entries(ONLY).flatMap(([k, list]) => list.map((name) => [k, name]));
  const one = async ([k, name]) => {
    const [make, code] = SEE[name];
    const [l, r] = [await web(k, code), await mini(k, await make(k))];
    const p = await b.newPage({ viewport: { width: W * 2 + 12, height: H } });
    await p.setContent(`<body style="margin:0;display:flex;gap:12px;background:#777">${[l, r].map((x) => `<img style="width:${W}px;height:${H}px" src="data:image/png;base64,${x.toString('base64')}">`).join('')}`);
    await p.screenshot({ path: path.join(OUT, `${name}-${k}.jpg`), type: 'jpeg', quality: 72 });
    await p.close();
  };
  while (jobs.length) await Promise.all(jobs.splice(0, 3).map(one));
  await b.close(); srv.close();
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(fs.readdirSync(OUT).map((f) => `${f} ${Math.round(fs.statSync(path.join(OUT, f)).size / 1024)}KB`).join('\n'));
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
