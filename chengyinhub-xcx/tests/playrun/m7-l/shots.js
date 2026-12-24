/* 左网页、右小程序，同一毫秒。小程序是真的 pages/play 整页（借 #639 的 tests/playrun/m7-n 把整页装进浏览器），两边都走假时钟。
   node shots.js --m7n <m7-n 目录> --proto <原型仓库目录> [--look a,b] [--kind 圆满,遗憾] [--out 目录] [--said 一句话] [--raw]
   毫秒从哪里数：那句话 —— 网页 openChapter、小程序 story-ending 开始演；最后一屏 —— 两边最后几行进屏的那一刻。误差：网页一步 20，小程序一步 16。
   网页滑到底时第一句淡在顶栏底下，所以往回滚到第一句和小程序同高的地方再比，滚了多少印出来。 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const X = path.join(__dirname, '../../..'), N = path.resolve(arg('m7n', path.join(__dirname, '../m7-n'))), OUT = path.resolve(arg('out', path.join(__dirname, 'shots')));
const LOOKS = arg('look', 'stardust,paper,survival,cyber').split(','), KINDS = arg('kind', '圆满,遗憾').split(','), CN = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' };
/* 遗憾停在没写成的地方，写得短，走得也早 */
const SOLO = { 圆满: [500, 1000, 1500, 2200, 2900, 4000, 6300, 6700], 遗憾: [500, 1000, 1500, 2200, 2900, 4000, 5700, 6000] }, LAST = [100, 400, 900, 1600, 2600, 6000];
const SAID = arg('said', '');   // 换一句长的看断行
process.argv.push('--root', X);
/* m7-n/shoot.js 一引用就开拍，去掉最后那一段，只要它的假服务器 */
const src = fs.readFileSync(N + '/shoot.js', 'utf8'), m = new Module(N + '/shoot.js', null); m.filename = N + '/shoot.js'; m.paths = Module._nodeModulePaths(N);
m._compile(src.slice(0, src.lastIndexOf(';(async () =>')) + '\nmodule.exports = { build, launch, openPage, server, story, proto, pets, SITE }', m.filename);
const { build, launch, openPage, server, story, proto, pets, SITE } = m.exports;
const START = 15, MID = 14, NUM = { 圆满: [18], 遗憾: [5, 2] }, UP = [195, 610, 195, 330];

async function mini(br, ctx, look, kind) {
  const srv = server(ctx.story, look, look === 'paper' ? 'yellow' : 'default', 'm7l' + look + kind + Math.random()), v = await openPage(br, { w: 390, h: 844, mounts: { '/page.html': ctx.html, '/fs': '/', '/site': path.join(ctx.proto, 'run/site'), '/pets': ctx.pets } }), { page } = v, png = {};
  const op = (n, q) => srv.op(n, q), roll = (at, n) => { srv.dice(n); op('roll', { at }); if (!srv.run()[at].final) op('accept', { at }); };
  srv.dice(START); op('start', { pet: 'peng' }); if (!srv.run().start.final) op('accept', { at: 'start' }); op('points', srv.run().suggest); srv.stop(3); roll('mid', MID); op('side', { seq: srv.run().side.tries, payload: JSON.stringify({ optionId: 'a' }) }); srv.stop(7);
  try {
    await page.exposeFunction('__srv', (r) => { const a = srv.answer(r), e = SAID && a && a.data && a.data.echo; if (e && e.length) e[e.length - 1].text = SAID; return a; }); await page.goto(SITE + '/page.html');
    await page.evaluate((q) => window.M7N.open(q), { look, pal: look === 'paper' ? 'yellow' : 'default', w: 390, h: 844, query: { topicId: '1' }, assets: { 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pets5-1/': SITE + '/pets/' } });
    const adv = (ms, s) => page.evaluate(([a, b]) => window.M7N.adv(a, b), [ms, s]), step = (o) => page.evaluate((x) => window.SHOT.live.step(x), o), ev = (f, a) => page.evaluate(f, a);
    const is = (c) => page.evaluate((x) => { const M = window.M7N, d = M.self.data, e = M.part('story-ending'); return !!new Function('M', 'd', 'e', 'return (' + x + ')')(M, d, e); }, c);
    const until = async (c, why, s = 128) => { for (let t = 0; t < 26000; t += s) { if (await is(c)) return; await adv(s, Math.min(s, 64)); } throw new Error('等不到 ' + why); };
    const calm = () => ev(() => { const p = window.M7N.self; if (p.data.chapterGate && p.data.chapterGate.show) p.setData({ chapterGate: { show: false } }); });
    await until('d.storyIntro.show && d.dice.ready', '出发页'); await step({ tap: '.st-intro__go' }); await adv(900); await calm(); await until("d.dice.scene === 'story' && d.chapterFull", '正文');
    srv.stop(8); await ev(() => window.M7N.self.loadData()); await adv(1500, 64); await calm();
    await ev(() => { const r = document.querySelector('#phone .chfull__scroll'), e = document.querySelector('#phone .sd-end') || r.lastElementChild; r.scrollTop += e.getBoundingClientRect().top - 420; r.dispatchEvent(new Event('scroll')); }); await adv(1300);
    if (!(await is("d.dice.scene === 'duel'"))) { await until("document.querySelector('#phone .sd__hit--end')", '结尾那颗'); await step({ tap: '.sd__hit--end' }); } await until("d.dice.scene === 'duel'", '掷骰'); await adv(2600);
    srv.dice(...NUM[kind]); await step({ drag: UP, ms: 240 });
    const got = "e && e._flow && e.data.at === 'solo'"; await until(`(M.part('run-duel') && M.part('run-duel').data.ask) || d.dice.scene === 'ending'`, '掷出来', 16);
    if (!(await is("d.dice.scene === 'ending'"))) await step({ tap: '.dz__quit' });
    await until(got, '那句话', 16); let at = 0;
    const shoot = async (k, t) => { await adv(t - at, 16); at = t; await ev(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); })); png[k + t] = await page.screenshot(); };
    const run = srv.run(), text = await ev(() => { const e = window.M7N.part('story-ending'); return e ? { said: e._m.said.text, take: e._m.take, lines: e._m.lines, solo: { fs: e._ink.l.fs, rows: e._ink.l.lines.map((l) => l.text), ms: e._ink.ms, stop: e._ink.stop } } : null; });
    if (run.ending.version !== (kind === '圆满' ? 'whole' : 'regret')) throw new Error('掷出来的不是' + kind);
    for (const t of SOLO[kind]) await shoot('S', t);
    /* 有结局章要讲的先讲；整段换掉又没有图的，直接就是最后一屏 */
    const last = "e && e.data.at === 'last'"; await until(`d.dice.scene === 'read' || (${last})`, '读结局', 16); if (!(await is(last))) { for (let i = 0; i < 160 && !(await is(last)); i++) await adv(16, 16); if (!(await is(last))) { await until('d.chapter.ending', '结局章'); await ev(() => window.M7N.self.onStoryDone()); } }
    await until(last, '最后一屏', 16); at = 0; for (const t of LAST) await shoot('L', t);
    const info = await ev(() => { const q = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10); }, p = document.querySelector('#phone'), row = [...p.querySelectorAll('.se__row')]; return { rows: row.map((e) => [e.textContent.trim(), ...q(e)]), die: q(p.querySelector('.se__die')), take: q(p.querySelector('.se__take')), tall: [p.querySelector('.se__last').scrollHeight, p.querySelector('.se').scrollHeight], err: window.M7N.err.slice(0, 3), fonts: window.M7N.fonts }; });
    return { png, run, text, info };
  } catch (e) { fs.writeFileSync(path.join(require('os').tmpdir(), `m7l-${look}-${kind}.png`), await page.screenshot()); throw e; } finally { await v.close(); }
}

async function web(br, ctx, look, kind, my) {
  const v = await openPage(br, { w: 1300, h: 950, mounts: { '/': path.join(ctx.proto, 'run/site') } }), { page } = v, png = {}, ok = kind === '圆满';
  try {
    await page.addInitScript({ path: path.join(__dirname, 'vclock.js') }); await page.goto(SITE + '/index.html'); await page.waitForFunction(() => typeof RP !== 'undefined' && typeof S !== 'undefined' && S); await page.waitForTimeout(300);
    const clip = await page.evaluate(async ([look, ok, my]) => {
      const tr = (f) => { try { f(); } catch (e) { /* 面板读不到已清掉的路线，不影响手机里的画面 */ } }, id = GAMES[0].id, tx = my.text.lines.join('\n').split('\n').join('');
      if (ok) RUNS[id].win = tx; else RUNS[id].bad['你送过了河'] = tx; THEME_REWARD[id].take = my.text.take;
      tr(() => RP.set(0, look, look === 'paper' ? 'yellow' : 'default')); tr(() => RP.go('fin', '')); await new Promise((r) => setTimeout(r, 500));
      const last = S.stops[S.stops.length - 1], j = last.n._jn; last.result = '你送过了河'; j.s[j.a].o[1][0] = my.text.said; S.run.end = my.run.end; S.ending = RUN.tail(GAMES[0].chapters.filter((x) => x.end)[1], ok); S.inEnding = true;
      V.start(); tr(() => openChapter()); window.rd_ = [...document.querySelectorAll('#ph .rd')].pop(); const q = document.querySelector('#ph').getBoundingClientRect(); return { x: q.x, y: q.y, width: q.width, height: q.height };
    }, [look, ok, my]);
    for (const t of SOLO[kind]) { await page.evaluate((x) => V.to(x), t); png['S' + t] = await page.screenshot({ clip }); }
    /* 手指碰一下，网页就不再自己往下带：最后几行还没进过屏，待会儿才好从进屏那一刻数 */
    await page.evaluate(() => { rd_.dispatchEvent(new Event('pointerdown')); return V.to(9000, 40); });
    const back = await page.evaluate((top) => { V.io = 1; window.t1 = V.t; rd_.dispatchEvent(new Event('pointerdown')); rd_.scrollTop = 1e6; const k = document.querySelector('#ph').getBoundingClientRect().top, l = rd_.querySelector('.ec-last .ln'), was = l.style.transform; l.style.transform = 'none'; const d = Math.max(0, Math.round(top - (l.getBoundingClientRect().top - k))); l.style.transform = was; rd_.scrollTop -= d; rd_.dispatchEvent(new Event('scroll')); return d; }, my.info.rows[0][2]);
    for (const t of LAST) { await page.evaluate((x) => V.to(t1 + x), t); png['L' + t] = await page.screenshot({ clip }); }
    const info = await page.evaluate(() => { const k = document.querySelector('#ph').getBoundingClientRect(), q = (e) => { const r = e.getBoundingClientRect(); return [r.left - k.left, r.top - k.top, r.width, r.height].map((v) => Math.round(v * 10) / 10); }; const rows = []; rd_.querySelectorAll('.ec-last .ln').forEach((l) => { const w = document.createTreeWalker(l, 4), g = document.createRange(); let n, y = -1e9; while ((n = w.nextNode())) { if (n.parentNode.closest('.dz-die')) continue; for (let i = 0; i < n.data.length; i++) { g.setStart(n, i); g.setEnd(n, i + 1); const r = g.getBoundingClientRect(); if (!r.width) continue; if (Math.abs(r.top - y) > 8) { rows.push([n.data[i], Math.round((r.left - k.left) * 10) / 10, Math.round((r.top - k.top) * 10) / 10]); y = r.top; } else rows[rows.length - 1][0] += n.data[i]; } } }); return { rows, die: q(rd_.querySelector('.ec-last .dz-die')), take: q(rd_.querySelector('.ec-go')), scroll: [rd_.scrollTop, rd_.scrollHeight] }; });
    return { png, info, back };
  } finally { await v.close(); }
}

async function sheet(br, file, cols, note) {
  const p = await br.newPage({ viewport: { width: 200, height: 200 } }), w = 216;
  await p.setContent(`<body style="margin:0;background:#555;color:#fff;font:13px sans-serif"><div id=a style="display:inline-block;padding:8px"><div style="padding:0 0 6px">${note}</div><div style="display:grid;grid-template-columns:repeat(4,${w * 2 + 8}px);gap:10px 14px">${cols.map(([t, a, b]) => `<div><div style="padding-bottom:4px">第 ${t} 毫秒 · 左网页 右小程序</div><img style="width:${w}px" src="data:image/png;base64,${a.toString('base64')}"> <img style="width:${w}px" src="data:image/png;base64,${b.toString('base64')}"></div>`).join('')}</div></div>`);
  await p.waitForFunction(() => [...document.images].every((i) => i.complete)); for (let q = 80; q > 14; q -= 6) { await p.locator('#a').screenshot({ path: file, type: 'jpeg', quality: q }); if (fs.statSync(file).size <= 98e3) break; } await p.close();
}

(async () => {
  const ctx = { proto: proto(arg('proto')) }; ctx.story = story(ctx.proto); fs.mkdirSync(OUT, { recursive: true });
  const br = await launch(); ctx.html = build().html; ctx.pets = await pets(ctx.proto, br); let bad = 0;
  let jobs = [];
  const lane = async () => { for (;;) { const j = jobs.shift(); if (!j) return; const [l, k] = j; try {
    const my = await mini(br, ctx, l, k), its = await web(br, ctx, l, k, { run: my.run, text: my.text, info: my.info });
    if (process.argv.includes('--raw')) [['web', its.png], ['mini', my.png]].forEach(([w, o]) => Object.entries(o).forEach(([t, b]) => fs.writeFileSync(path.join(OUT, `raw-${l}-${k}-${t}-${w}.png`), b)));
    await sheet(br, path.join(OUT, `那句话-${SAID ? '长句-' : ''}${k}-${l}.jpg`), SOLO[k].map((t) => [t, its.png['S' + t], my.png['S' + t]]), `${CN[l]} · ${k} · 写的那句话`);
    if (!SAID) await sheet(br, path.join(OUT, `最后一屏-${k}-${l}.jpg`), LAST.map((t) => [t, its.png['L' + t], my.png['L' + t]]), `${CN[l]} · ${k} · 最后一屏（网页从底往回滚了 ${its.back} 像素，让第一句露出来）`);
    console.log(l, k, JSON.stringify({ solo: my.text.solo, back: its.back, web: its.info, mini: my.info }));
  } catch (e) { bad++; console.log(l, k, '没拍成', e.message.slice(0, 600)); } } };
  for (const k of KINDS) { jobs = LOOKS.map((l) => [l, k]); await Promise.all([lane(), lane(), lane()]); }   // 假服务器的骰子是排队出的，两种结局一起拍会串
  await br.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
