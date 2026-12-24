/* 选字的缺口偏向和纸本的水：node proto/run/test/spell.js [site 目录]。需要 playwright */
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const site = path.resolve(process.argv[2] || path.join(__dirname, '../site')), srv = http.createServer((q, w) => fs.readFile(path.join(site, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { w.writeHead(e ? 404 : 200, {'content-type': {js: 'text/javascript', css: 'text/css', webp: 'image/webp'}[q.url.split('?')[0].split('.').pop()] || 'text/html'}); w.end(b); }));
const WANT = [['渡', 0, [.08, -.08]], ['口', 0, [.1, .1]], ['信', 0, [-.08, -.1]], ['号', 0, [-.1, .1]], ['A', 0, [-.08, -.1]], ['A', 1, [-.1, .1]]];
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const br = await chromium.launch(), p = await (await br.newContext({viewport: {width: 1100, height: 900}})).newPage(); let fail = 0; const say = (ok, t, v) => { ok || fail++; console.log(ok ? '对' : '不对', t, JSON.stringify(v)); };
  await p.route('**/*', r => /^(http:\/\/127\.0\.0\.1|data:)/.test(r.request().url()) ? r.continue() : r.abort()); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => { try { return !!QUIZ && !!BUDDY; } catch (e) { return false; } });
  /* 规则里的例子：查表，再把同一个字现算一遍 */
  const t = await p.evaluate(async W => { const Q = JN.test.spell; if (!Q.look) return null; await document.fonts.load('40px Rub', W.map(w => w[0]).join('')); const has = document.fonts.check('40px Rub'); return {has, r: W.map(([c, tall]) => { const w = 160, h = tall ? 280 : 160; return [Q.look(c, tall), Q.reckon(JN.glyph(c, w, h, 0), w, h)]; })}; }, WANT);
  if (!t) say(false, '没有查表的函数', null); else { console.log('字体 Rub 有没有装上：', t.has); WANT.forEach(([c, tall, o], i) => { say('' + t.r[i][0] === '' + o, `${c}${tall ? '（英文数字匾）' : ''} 查表`, t.r[i][0]); say('' + t.r[i][1] === '' + o, `${c}${tall ? '（英文数字匾）' : ''} 现算`, t.r[i][1]); }); }
  /* 真开一题：四套主题缺的那几个字偏向相同，缺哪几个字照面板填的 */
  const o = await p.evaluate(async () => { const sl = ms => new Promise(r => setTimeout(r, ms)), out = {}; for (const look of ['survival', 'paper', 'stardust', 'cyber']) { QUIZ.open('spell', look, 0, null, JN.kinds.spell.make({q: '把缺的字补回去。', text: '渡口信号', miss: [0, 1, 2, 3], more: '', rtl: false})); for (let i = 0; i < 300 && !(JN.X() && JN.X().ph === 'play' && JN.test.spell.G()); i++) await sl(40); out[look] = JN.test.spell.G().vs.map(v => v.i + ':' + v.o); } return out; });
  for (const k in o) say('' + o[k] === '0:0.08,-0.08,1:0.1,0.1,2:-0.08,-0.1,3:-0.1,0.1', '渡口信号四个都缺 ' + k, o[k]);
  /* 纸本 100×100 格：从左上角擦到右下角、只擦中间，各走 1000 步 */
  const m = await p.evaluate(() => { const run = (mat, a, b) => { const x = {...JN.X(), mat, now: () => 0}, m = JN.Mat(x, {w: 400, h: 400, board: [40, 40, 320, 320], sheet: [0, 0, 400, 400]}); m.dirty = false; m.line(a, a, b, b, true); m.dirty = false; let on, stop = -1; const sum = z => z.reduce((s, v) => s + v, 0); for (let i = 0; i < 1000; i++) { on = m.step(1 / 60, i / 60); if (!on && stop < 0) stop = i; m.dirty = false; if (i === 60) var q60 = sum(m.Q); } return {on: !!on, stop, max: Math.max(...m.Q), 水60步: +q60.toFixed(4), 显: +sum(m.R).toFixed(4)}; }; return {角: run('paper', 0, 400), 中: run('paper', 170, 230), 星尘: run('stardust', 0, 400)}; });
  say(!m.角.on && m.角.max < .03, '纸本从左上角擦到右下角，会干', m.角); console.log('留着和改前比：', JSON.stringify({中: m.中, 星尘: m.星尘}));
  console.log(fail ? `不对的 ${fail} 条` : '全对'); await br.close(); srv.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
