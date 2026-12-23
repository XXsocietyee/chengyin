/* 画 demo.js 的每个状态，和原型同一状态并排。左：原型；右：组件真代码。L2-*.jpg 是总账逐条的对照。
   用法：node shots.js <原型分支的检出目录> [输出目录]。每套主题一个浏览器，四套同时画。 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { open } = require('./browser.js');

const proto = path.resolve(process.argv[2] || '../proto'), out = path.resolve(process.argv[3] || path.join(__dirname, 'shots'));
const site = path.join(proto, 'proto/run/site'), FONT = path.join(site, 'assets/fonts/mashan.woff2'), KAI = path.join(site, 'assets/fonts/wenkai-sub.woff2');
const E = 'pages/playrun/components/story-echo/', D = 'pages/playrun/components/story-side/';
const echo = require('../../../' + E + 'demo.js').states, T = '把门留着，等她自己来拿';
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };

function serve() {
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      const f = path.join(site, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
      if (!f.startsWith(site) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}
const wait = (p, ms) => p.waitForTimeout(ms);
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], PALS = ['default', 'red', 'yellow', 'blue', 'white'];
const MARKS = [[null, null], [1, false], [3, false], [6, false], [0, true]], MARK = ['没给', '错 1 次', '错 3 次', '错 6 次', '一次答对'];
/* 从整屏图里截一块：x y w h 是 390 宽时的像素 */
const crop = (src, x, y, w, h, k) => ({ src, x, y, w, h, k: k || 1 });
const b64 = (b) => 'data:image/png;base64,' + b.toString('base64');

async function protoShots(b, url, look) {
  const p = await b.browser.newPage({ viewport: { width: 1300, height: 920 } }), o = {};
  await p.goto(url); await wait(p, 1500);
  const go = async (step, ms) => { await p.evaluate(([l, s]) => { try { RP.set(0, l, 'default'); } catch (_) { /* 看稿面板缺别的路线，不影响手机里 */ } try { RP.go(s, ''); } catch (_) { /* 同上 */ } }, [look, step]); await wait(p, ms); }; /* global RP, ECHO, DOT, S, SCR, ph, h */
  const phone = async () => b64(await (await p.$('#ph')).screenshot());
  await go('side', 2200); o.idle = await phone();
  o.ink = await p.evaluate(async (t) => {
    const r = [], add = (c) => r.push(c.toDataURL());
    const cv = document.createElement('canvas'); ph().append(cv); cv.style.display = 'none';
    const live = ECHO.INK.live(cv, { t }, { fs: 40, w: 300 }), t0 = performance.now(); let t1 = 0;
    while (performance.now() - t0 < 6000) { await new Promise((f) => setTimeout(f, 16)); if (cv.width > 310 && !t1) t1 = performance.now(); if (t1 && performance.now() - t1 > 1300) { add(cv); break; } }
    live.skip(); await live.p; cv.remove();
    add(await ECHO.INK.img({ t }, { fs: 40, w: 300 })); add(await ECHO.INK.img({ t }, { fs: 40, w: 300, cut: 1 }));
    return r;
  }, T);
  /* 做完的站：用原型自己的 settle，喂同样的内容 */
  /* 圆记号：网页的缺口数是全局的，这里临时换成要看的数再画，画完放回去 */
  o.face = await p.evaluate((ms) => {
    const w = S.wrong, st = S.stops, r = ms.map(([n, c]) => { S.wrong = n || 0; S.stops = c ? [{ n: { _jn: { k: 'x' } }, done: true }] : []; return DOT.face(4.5).toDataURL(); });
    S.wrong = w; S.stops = st; return r;
  }, MARKS);
  await p.evaluate((E1) => {
    const rd = SCR.querySelector('.rd__in'); rd.replaceChildren(); rd.style.paddingTop = '0'; SCR.querySelector('.rd').style.cssText += ';mask-image:none;-webkit-mask-image:none';
    [...SCR.children].forEach((e) => { if (!e.contains(rd)) e.style.visibility = 'hidden'; });
    document.querySelectorAll('#ph .pet,#ph .buddy,#ph .sb,#ph .cap').forEach((e) => { e.style.visibility = 'hidden'; });
    Object.keys(E1).forEach((k, i) => {
      const d = E1[k].data, el = h('div', { class: 'nx done' }, h('div', { class: 'nx__b' }, h('div', { class: 'nx__r' })));
      const st = { i: 100 + i, done: true, result: d.answer || '', n: { name: d.station, _jn: { k: 'x' } } };
      if (k === 'image') st.n._jn = { k: 'image', im: ['assets/sample/tape-a.jpg'], a: 0 };
      if (d.said) { const s = {}; d.said.forEach((q, j) => { s['a' + j] = { t: '', b: '', o: [[q.text, 'a' + (j + 1)]] }; }); s['a' + d.said.length] = { t: '', b: '', e: 1, o: [] }; st.n._jn = { k: 'story', a: 'a0', s }; ECHO.put(st, d.said.map((q) => ({ t: q.text, b: (q.after || []).join('\n'), fs: q.fs, ls: q.lines, dw: q.dwell }))); }
      const w = S.wrong, all = S.stops; S.wrong = d.misses || 0; S.stops = d.clean ? [{ n: { _jn: { k: 'x' } }, done: true }] : []; rd.append(el); ECHO.settle(el, st); S.wrong = w; S.stops = all; if (i === 0) el.style.setProperty('margin-top', '-70px', 'important');
    });
    SCR.querySelector('.rd').scrollTop = 0;
  }, echo);
  await wait(p, 2500);
  await p.setViewportSize({ width: 1300, height: 1380 });
  await p.evaluate(() => { document.querySelector('#ph').style.height = '1240px'; SCR.querySelector('.rd').style.height = '1240px'; }); await wait(p, 300);
  o.echo = await phone();
  o.box = await p.evaluate(() => { const a = ph().getBoundingClientRect(); return [...SCR.querySelectorAll('.rd__in > .nx')].map((e) => { const r = e.querySelector('.nx__r').getBoundingClientRect(); return [r.top - a.top, r.height]; }); });
  await p.setViewportSize({ width: 1300, height: 920 }); await p.evaluate(() => { document.querySelector('#ph').style.height = ''; });
  /* 支线做完 */
  await p.evaluate(([l]) => { try { RP.set(0, l, 'default'); } catch (_) { /* 同上 */ } try { RP.go('side', ''); } catch (_) { /* 同上 */ } S.run.side = 1; S.run.res = '写上名字'; ECHO.put({ i: -1 }, [{ t: '在墨点旁边写上「阿蓬」', b: '它把纸条看了三遍，然后坐得端端正正。', fs: 26 }]); openChapter(); }, [look]); /* global openChapter */
  await wait(p, 900);
  await p.evaluate(() => { const rd = SCR.querySelector('.rd'), e = rd.querySelector('.nx[data-i="-1"]'), k = rd.getBoundingClientRect().height / rd.clientHeight; rd.scrollTop += (e.getBoundingClientRect().top - rd.getBoundingClientRect().top) / k - 160; }); await wait(p, 1500);
  o.done = await phone();
  /* 一章的尽头：停在到底前一点点，看名字升到位 */
  /* 滑到底以后底下的垫高会收一次，收完再停 */
  const low = async () => { for (let i = 0; i < 2; i++) { await p.evaluate(() => { const rd = SCR.querySelector('.rd'); rd.scrollTop = rd.scrollHeight - rd.clientHeight - 8; }); await wait(p, 500); } return phone(); };
  o.next = await low();
  await p.evaluate(() => { S.stops.forEach((s) => { s.done = true; s.result = s.result || '已完成'; }); S.ci = S.route.length - 1; openChapter(); }); await wait(p, 2200); o.end = await low();
  await p.evaluate(() => { S.inEnding = true; S.ending = S.g.chapters.find((c) => c.end); S.run.end = { n: 13, total: 21, ok: true }; openChapter(); }); await wait(p, 1500); o.fin = await low();
  /* 五种配色的「已完成」 */
  o.pal = [];
  for (const q of PALS) {
    await p.evaluate(([l, c]) => { try { RP.set(0, l, c); } catch (_) { /* 同上 */ } try { RP.go('side', ''); } catch (_) { /* 同上 */ } }, [look, q]); await wait(p, 500);
    await p.evaluate(() => {
      [...SCR.children].forEach((e) => { if (!e.querySelector('.rd__in,canvas') && !e.matches('.rd,canvas')) e.style.visibility = 'hidden'; }); document.querySelectorAll('#ph .pet,#ph .buddy,#ph .sb,#ph .cap').forEach((e) => { e.style.visibility = 'hidden'; });
      const rd = SCR.querySelector('.rd__in'), el = h('div', { class: 'nx done' }, h('div', { class: 'nx__b' }, h('div', { class: 'nx__r' }))); rd.replaceChildren(el); rd.style.paddingTop = '300px'; ECHO.settle(el, { i: 100, done: true, result: '渡口', n: { name: '', _jn: { k: 'x' } } }); SCR.querySelector('.rd').scrollTop = 0;
    }); await wait(p, 700);
    const y = await p.evaluate(() => SCR.querySelector('.nx .nx__r').getBoundingClientRect().top - ph().getBoundingClientRect().top);
    o.pal.push([await phone(), y]);
  }
  await p.close();
  return o;
}

async function ourShots(b, look) {
  const p = b.page, o = {};
  o.bg = await p.evaluate((l) => window.load('pages/playrun/components/story-echo/ink.js').tone(l, 'default').bg, look);
  o.ink = await p.evaluate(([l, t, font]) => {
    const I = window.load('pages/playrun/components/story-echo/ink.js'), off = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), g0 = off(1, 1).getContext('2d');
    return [{ p: 0 }, { p: 0.5 }, { p: 1 }, { p: 1, cut: true }, { p: 0.22 }].map((x) => { const L = I.layout(I.measurer(g0, font), { text: t }, { fs: 40, width: 300 }), c = off((L.w + 36) * 2, (L.h + 36) * 2), g = c.getContext('2d'); g.scale(2, 2); g.translate(18, 18); I.paint(g, L, Object.assign({ look: l, pal: 'default', font, own: true, off }, x)); return c.toDataURL(); });
  }, [look, T, b.font]);
  o.half = o.ink.pop();
  const put = async (dir, names, h, gap) => {
    await p.setViewportSize({ width: 390, height: h });
    await p.evaluate(([d, ns, l, font, g]) => {
      (window.MM || []).forEach((m) => m.kill());
      const P = document.getElementById('page'); P.className = 'play look--' + l + ' look-palette--default'; P.innerHTML = '<div style="height:' + g + 'px"></div>'; scrollTo(0, 0);
      const S0 = window.load(d + 'demo.js').states;
      window.MM = ns.map((n) => { const e = document.createElement('div'); P.append(e); return window.mount(d.split('/').slice(-2)[0], e, Object.assign({}, S0[n], { look: l, font })); });
    }, [dir, names, look, b.font, gap]);
    await wait(p, 800);
  };
  const snap = async () => b64(await p.screenshot());
  await put(E, Object.keys(echo), look === 'paper' ? 1360 : 1240, 24); o.echo = await snap();
  o.box = await p.evaluate(() => [...document.querySelectorAll('.ec')].map((e) => { const r = e.getBoundingClientRect(); return [r.top, r.height]; }));
  await put(E, ['empty'], 200, 24);
  o.face = [];
  for (const [misses, clean] of MARKS) { await p.evaluate((d) => window.MM[0].set({ data: Object.assign({}, window.MM[0].c.data.data, d) }), { misses, clean }); await wait(p, 200); o.face.push(await p.evaluate(() => document.querySelector('.ec__face').src)); }
  await put(D, ['idle'], 844, 150); o.idle = await snap();
  await put(D, ['fresh'], 844, 150); await wait(p, 700); o.fresh = await snap();
  await put(D, ['opening'], 844, 150); o.opening = await snap();
  await put(D, ['done'], 844, 150); o.done = await snap();
  o.pal = [];
  for (const q of PALS) { await put(E, ['text'], 200, 60); await p.evaluate(([l, c]) => { document.getElementById('page').className = 'play look--' + l + ' look-palette--' + c; window.MM[0].set({ pal: c, data: { kind: 'text', answer: '渡口' } }); }, [look, q]); await wait(p, 300); o.pal.push([await snap(), 60]); }
  await put(D, ['next'], 844, 150); await p.evaluate(() => window.MM[0].set({ data: { way: { kind: 'end', title: '' } } })); await wait(p, 200); o.gone = await snap();
  for (const k of ['next', 'fin']) { await put(D, [k], 844, 900); await p.evaluate(() => scrollTo(0, document.body.scrollHeight - innerHeight - 8)); await wait(p, 400); o[k] = await snap(); }
  return o;
}

async function sheet(b, name, cols, w, h) {
  const p = await b.browser.newPage({ viewport: { width: 100, height: 100 } });
  await p.setContent('<style>body{margin:0;background:#77797d;display:inline-flex;gap:10px;padding:10px;font:14px sans-serif;color:#fff}figure{margin:0}figcaption{padding:0 0 6px}img{display:block}</style>' + cols.map((c) => '<figure><figcaption>' + c[0] + '</figcaption>' + c[1].map((s) => s ? '<img src="' + s + '" style="width:' + w + 'px;' + (h ? 'height:' + h + 'px;' : '') + (c[2] ? 'background:' + c[2] : '') + '">' : '<div style="width:' + w + 'px;height:' + h + 'px"></div>').join('') + '</figure>').join(''));
  await wait(p, 200);
  const z = await p.evaluate(() => [document.body.scrollWidth, document.body.scrollHeight]); await p.setViewportSize({ width: z[0], height: z[1] });
  for (let q = 82; q > 30; q -= 10) { const j = await p.screenshot({ type: 'jpeg', quality: q, fullPage: true }); if (j.length < 195 * 1024) { fs.writeFileSync(path.join(out, name + '.jpg'), j); break; } }
  await p.close();
}

/* 总账逐条：每行一套主题，左原型右小程序。格子可以是整张图，也可以是截下来的一块 */
async function ledger(b, name, heads, rows) {
  const p = await b.browser.newPage({ viewport: { width: 100, height: 100 } });
  const cell = (c) => (!c ? '<td></td>' : typeof c === 'string' ? '<td class="t">' + c + '</td>' : Array.isArray(c) ? '<td>' + c.map(pic).join('') + '</td>' : '<td>' + pic(c) + '</td>');
  const pic = (c) => '<i style="width:' + c.w * c.k + 'px;height:' + c.h * c.k + 'px;background:' + (c.bg || '#000') + '"><img src="' + c.src + '" style="' + (c.fit ? 'width:' + c.w * c.k + 'px' : 'width:' + (c.full || 390) * c.k + 'px;margin:' + -c.y * c.k + 'px 0 0 ' + -c.x * c.k + 'px') + '"></i>';
  await p.setContent('<style>body{margin:0;background:#77797d;display:inline-block;padding:10px;font:14px sans-serif;color:#fff}td,th{padding:4px;vertical-align:top;text-align:left;white-space:nowrap}th{font-weight:400}i{display:inline-block;overflow:hidden;margin-right:4px}img{display:block}.t{vertical-align:middle}</style><table><tr>' + heads.map((t) => '<th>' + t + '</th>').join('') + '</tr>' + rows.map((r) => '<tr>' + r.map(cell).join('') + '</tr>').join('') + '</table>');
  await wait(p, 300);
  const z = await p.evaluate(() => [document.body.scrollWidth, document.body.scrollHeight]); await p.setViewportSize({ width: z[0], height: z[1] });
  for (let q = 86; q > 30; q -= 8) { const j = await p.screenshot({ type: 'jpeg', quality: q, fullPage: true }); if (j.length < 195 * 1024) { fs.writeFileSync(path.join(out, name + '.jpg'), j); break; } }
  await p.close();
}
async function ledgers(b, all) {
  const L = LOOKS.filter((l) => all[l]), at = (o, k, pad) => { const i = Object.keys(echo).indexOf(k), q = o.box[i]; return crop(o.echo, 0, Math.max(0, q[0] - 10), 390, pad || q[1] + 24); };
  const dots = (o) => o.face.map((src) => ({ src, w: 45, h: 45, k: 1.6, fit: 1, bg: o.bg }));
  await ledger(b, 'L2-021-圆记号', ['', '网页（' + ['素圆', ...MARK.slice(1)].join(' / ') + '）', '小程序（' + MARK.join(' / ') + '）'], L.map((l) => [l, dots(Object.assign({ bg: all[l][1].bg }, all[l][0])), dots(all[l][1])]));
  const die = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, '../m7-e/shots/end-idle.jpg')).toString('base64');
  await ledger(b, 'L2-030-尽头不画骰子', ['', '网页', '小程序 story-side：不画', '小程序 story-die 的 end（取自 m7-e/shots）'], L.map((l) => [l, crop(all[l][0].end, 0, 320, 390, 190, 0.8), crop(all[l][1].gone, 0, 320, 390, 190, 0.8), { src: die, x: 483, y: 66 + LOOKS.indexOf(l) * 198, w: 390, h: 190, k: 0.8, full: 892 }]));
  await ledger(b, 'L2-022-写过的话', ['', '网页：长句、英文', '小程序', '网页：写到一半', '小程序'], L.map((l) => { const [a, o] = all[l], one = (src) => ({ src, w: 336, h: 150, k: 0.7, fit: 1, bg: o.bg }); return [l, [at(a, 'long'), at(a, 'english')].map((c) => Object.assign(c, { k: 0.7 })), [at(o, 'long'), at(o, 'english')].map((c) => Object.assign(c, { k: 0.7 })), one(a.ink[0]), one(o.half)]; }));
  await ledger(b, 'L2-020-选图题', ['', '网页', '小程序'], L.map((l) => [l, at(all[l][0], 'image', 140), at(all[l][1], 'image', 140)]));
  await ledger(b, 'L2-029-章名行', ['', '网页', '小程序'], L.map((l) => [l, crop(all[l][0].next, 0, 370, 390, 110), crop(all[l][1].next, 0, 370, 390, 110)]));
  await ledger(b, 'L2-087-收下那行', LOOKS.flatMap((l) => [l + ' 网页', '小程序']), [LOOKS.flatMap((l) => (all[l] ? [crop(all[l][0].fin, 0, 0, 390, 844, 0.42), crop(all[l][1].fin, 0, 0, 390, 844, 0.42)] : [null, null]))]);
  await ledger(b, '对比度-已完成', ['', ...PALS.flatMap((q) => [q + ' 网页', '小程序'])], L.map((l) => [l, ...PALS.flatMap((q, i) => [all[l][0].pal[i], all[l][1].pal[i]].map((c) => crop(c[0], 14, Math.max(0, c[1] - 8), 110, 46, 1.2)))]));
}

async function one(url, look) {
  const b = await open({ w: 390, h: 844, font: FONT, kai: KAI });
  try {
    const [a, o] = await Promise.all([protoShots(b, url, look), ourShots(b, look)]);
    await sheet(b, 'ink-' + look, [['原型：正在写 / 写完 / 没写成', [null, ...a.ink], o.bg], ['ink.js：0 / 0.5 / 1 / 没写完', o.ink, o.bg]], 276, 150);
    await sheet(b, 'echo-' + look, [['原型', [a.echo]], ['story-echo', [o.echo]]], 390);
    await sheet(b, 'side-' + look, [['原型 idle', [a.idle]], ['idle', [o.idle]], ['fresh（播完）', [o.fresh]], ['opening', [o.opening]], ['原型 做完', [a.done]], ['done', [o.done]]], 300);
    await sheet(b, 'way-' + look, [['原型 next', [a.next]], ['next', [o.next]], ['原型 fin', [a.fin]], ['fin', [o.fin]]], 300);
    if (b.errors.length) console.log(look, b.errors);
    return [a, o];
  } finally { await b.browser.close(); }
}
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const s = await serve(), url = 'http://127.0.0.1:' + s.address().port + '/', looks = process.env.LOOK ? [process.env.LOOK] : LOOKS;
  const all = {};
  try { await Promise.all(looks.map(async (l) => { all[l] = await one(url, l); })); } finally { s.close(); }
  const b = await open({}); try { await ledgers(b, all); } finally { await b.browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
