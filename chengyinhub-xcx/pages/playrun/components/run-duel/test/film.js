/* 连续截图：左边网页原型，右边真的小程序组件（真的 index.wxml、run-ground、宠物图），两边从同一刻起一格一格走假时间。
   node test/film.js --proto <原型目录> --pets <宠物图目录> --out <目录> <清单.json>
   宠物图目录：<宠物>/<动作>@stage.webp，格子 360×381。清单一条一段戏：
   {out, look, pal, kind, n:[点数…], stat:{hp,sta,luck}, deeds:[站号], side, clue, say, W, H, reduced, only:'mini'|'web', step:每格毫秒, plan:[['wait'],['snap',名,张数],['cast'],['until','sum'],['pin'],['go',毫秒],['again'],['accept'],['grab',dx,dy]]} */
'use strict';
const fs = require('fs'), path = require('path'), { argv, env } = require('process'), SHOT = path.join(__dirname, '../../../../../scripts/dice-shot'), { buildPage } = require(path.join(SHOT, 'page.js')), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js')), { PET_BASE } = require('../../../skins/assets-manifest.js'), PIN = require('./pin.js');
const arg = k => { const i = argv.indexOf('--' + k); return i < 0 ? '' : argv[i + 1]; }, list = JSON.parse(fs.readFileSync(argv[argv.length - 1], 'utf8')), out = arg('out'), pets = arg('pets'), site = path.join(arg('proto'), 'proto/run/site');
const VT = `const ga=document.getAnimations.bind(document);document.getAnimations=()=>ga().filter(a=>a.timeline instanceof DocumentTimeline);${fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);let sd=7;Math.random=()=>(sd=sd*48271%2147483647)/2147483647;`;
/* 整场戏照清单走：side 给 go(ms) st() cast() again() accept() grab() shot(文件) */
async function act(side, q, tag) {
  const until = async s => { for (let i = 0; i < 700; i++) { if ([].concat(s).includes(await side.st())) return; await side.go(16, 1); } throw new Error(`${q.out} ${tag}：没走到 ${s}，停在 ${await side.st()}`); }, marks = [];
  for (const [k, a, b, gap] of q.plan) {
    if (k === 'wait') { await until('wait'); if (side.ready) await side.ready(); } else if (k === 'until') await until(a); else if (k === 'go') await side.go(a);
    else if (k === 'snap') for (let i = 0; i < b; i++) { if (i) await side.go(gap || q.step || 96); const w = await side.where(); if (!w) break; await side.shot(path.join(out, `${q.out}~${a}~${String(i).padStart(2, '0')}~${tag}.png`)); marks.push(Object.assign({ s: a, i, ms: i * (gap || q.step || 96) }, w)); }   // 网页掷完就把这一层拆了，那以后没得拍
    else await side[k](a, b);
  }
  fs.writeFileSync(path.join(out, `${q.out}~${tag}.json`), JSON.stringify(marks));
}
const icons = { 1: 'o-radio', 2: 'o-safe', 3: 'o-frame', 4: 'o-mailbox' };
async function web(browser, q, keep) {
  const { page, errors, close } = await openPage(browser, { w: 1440, h: Math.max(1000, (q.H || 844) + 120), scale: q.scale || 1, mounts: { '/': site } });
  try {
    await page.addInitScript(VT); await page.goto(SITE + '/index.html'); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50 });
    const go = ms => page.evaluate(async ([n]) => { await window.__vt.adv(n, n > 600 ? 48 : 16); }, [ms]); await page.evaluate(() => { while (GAMES.length < 5) GAMES.push(GAMES[0]); }); await go(64);
    await page.evaluate(q => {
      const D = DICE.open; window.__dice = q.n.slice(); if (q.reduced) document.querySelector('#ph').classList.add('reduced');
      if (q.W) { const p = document.querySelector('#ph'); for (const [k, v] of [['width', q.W], ['height', q.H]]) p.style.setProperty(k, v + 'px', 'important'); }   // 网页那台手机本来固定 390×844
      DICE.open = o => { if (q.stat) Object.assign(ST(), q.stat); const pic = k => PLAY3.pic(k[0], k.slice(2)); if (q.kind !== 'first') { const b = Array.from({ length: ST().hp }, () => ({ k: 'hp', n: 1 })); (q.deeds || []).forEach((s, i) => b.push({ k: 'pic', n: 1, src: pic(q.icons[s]) })); if (q.kind === 'mid' && q.clue !== false) b.push({ k: 'clue', n: 2, src: pic('c-letter') }); if (q.kind === 'end' && q.side) b.push({ k: 'side', n: 2, src: pic('c-letter') }); o.bonus = b; } if (q.say) o[q.kind === 'end' ? 'sayEnd' : 'say'] = q.say; DICE.force = window.__dice.shift(); const r = D(o); DICE.force = window.__first = q.n[0]; window.__me = DICE.cur; window.__opt = o; return r; };
      RP.set(0, q.look, q.pal || 'default'); RP.go(q.kind === 'first' ? 'start' : q.kind, '');
    }, Object.assign({ icons }, q));
    if (q.kind === 'mid') { await go(1100); await page.evaluate(() => document.querySelector('#ph .dz-dot').click()); } else for (let i = 0; i < 80 && !(await page.evaluate(() => !!window.__me)); i++) await go(48);
    const ph = page.locator('#ph'), side = {
      go, st: () => page.evaluate(() => window.__me.st),
      where: () => page.evaluate(() => { const m = window.__me; if (!document.querySelector('#ph .dz .pm__bub') || !m.g3) return null; const b = m.g3.petBox() || {}, r = q => q && [q.x, q.y, q.r].map(v => Math.round(v * 10) / 10), e = document.querySelector('#ph .dz .pm__bub'), z = e.getBoundingClientRect(), p = document.querySelector('#ph').getBoundingClientRect(); return { pet: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10) / 10 : v])), act: m.a.state, die: m.die ? r(m.die.at()) : null, foe: m.rival && r(m.rival.at()), bub: e.classList.contains('off') ? null : [z.left - p.left, z.top - p.top, z.width, z.height].map(Math.round) }; }), shot: file => page.evaluate(() => window.__vt.paint()).then(() => ph.screenshot({ path: file })),
      cast: () => PIN.web.mark(page).then(() => page.evaluate(() => { DICE.force = window.__first; window.__me.cast(); })), pin: async () => { keep.pins = (keep.pins || []).concat(await PIN.web.read(page)); }, again: () => page.evaluate(n => { window.__first = n; window.__me.again(); }, q.n[1]), accept: () => page.evaluate(() => document.querySelector('#ph .dz__quit').click())
    };
    const o = await page.evaluate(() => ({ from: window.__opt.from || null, say: window.__opt.say, clue: RUN.R().clue })); keep.from = o.from; keep.say = o.say; keep.clue = o.clue; keep.icons = await page.evaluate(m => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, PLAY3.pic(v[0], v.slice(2))])), Object.assign({ L: 'c-letter' }, icons));
    /* 背景：把掷骰这一层藏起来，拍一张故事自己的底，给右边垫着 */
    keep.bg = async () => { const f = path.join(out, `${q.out}~bg.jpg`); await page.addStyleTag({ content: '.nodz .dz,.nodz .dz__dot{opacity:0!important;transition:none!important}' }); await page.evaluate(() => document.querySelector('#ph').classList.add('nodz')); await ph.screenshot({ path: f, type: 'jpeg', quality: 92 }); await page.evaluate(() => { const c = document.querySelector('#ph').classList, d = document.querySelector('#ph .dz'); if (d) d.style.transition = 'none'; c.remove('nodz'); if (d) { void getComputedStyle(d).opacity; d.style.transition = ''; } }); return f; };   // 藏起来再放出来不能再淡入一遍
    side.ready = async () => { if (!keep.bgFile) keep.bgFile = await keep.bg(); };   // 轮到你扔的时候拍：故事的字已经藏好了，掷完再拍会透出来
    keep.box = await ph.boundingBox(); await act(side, q, 'w'); if (errors.length) console.log(q.out, '网页报错', errors[0]);
    await side.ready();
  } finally { await close(); }
}
let html = '';
async function mini(browser, q, keep) {
  html = html || buildPage(path.join(__dirname, '..'), true).html.replace('bottom: tall ? 34 : 0', 'bottom: Object.__film ? 0 : tall ? 34 : 0').replace('(api && api.getFileSystemManager && api.getFileSystemManager()) || null', 'null'/* 不先存到手机里，宠物图直接用地址 */).replace('const stage = this._s = createStage(', 'const stage = this._s = Object.__stage = createStage(').replace(/module\.exports = \{ createServer, CASES[^\n]*/g, m => `${m} if (Object.__film) { scenes.film = one(Object.__film, {}); Object.__reply = reply; }`);
  const { page, errors, close } = await openPage(browser, { w: q.W || 390, h: q.H || 844, scale: q.scale || 1, mounts: { '/page.html': html, '/fs': '/', '/site': site, '/out': path.resolve(out) } });
  if (env.LOG) page.on('console', m => console.log(q.out, m.text().slice(0, 600)));
  try {
    await page.route(u => u.href.startsWith(PET_BASE.replace(/\d+\/$/, '')), r => { const name = new URL(r.request().url()).pathname.split('/').slice(-2).join('/'), f = [name, name.replace('@stage', '')].map(n => path.join(pets, n)).find(n => fs.existsSync(n)) || ''; return fs.existsSync(f) ? r.fulfill({ contentType: 'image/webp', body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });
    if (!env.BLIND) await page.addInitScript(PIN.OPEN_PIC); await page.goto(SITE + '/page.html');   // BLIND=1：量不到像素的手机，用缩好的小轮廓
    const at = p => (p ? (/^data:|^http/.test(p) ? p : `${SITE}/site/${p}`) : ''), ic = keep.icons || {}, c = { kind: q.kind, dice: q.n, stat: q.stat, deeds: q.deeds || [], clue: q.clue, sideDone: !!q.side, from: q.from === undefined ? keep.from : q.from, icons: { deed: Object.fromEntries((q.deeds || []).map(s => [s, at(ic[s])])), side: at(ic.L) }, say: q.say || (q.kind === 'end' ? undefined : keep.say), clueText: keep.clue };
    await page.evaluate(async ([c, q]) => {
      Object.__film = c; DEMO.scenes.film = DEMO.one(c, {}); await SHOT.open({ scene: 'film', look: q.look, pal: q.pal || 'default', pet: q.pet || 'peng', reduced: !!q.reduced, w: q.W || 390, h: q.H || 844, force: ['pet'] });
    }, [c, q]);
    if (keep.bgFile) await page.evaluate(u => { const b = document.getElementById('phone'); b.style.background = `url(${u}) 0 0/100% 100%`; }, `${SITE}/out/${path.basename(keep.bgFile)}`);
    let pinned = 0; const step = s => page.evaluate(s => SHOT.live.step(s), s), srv = () => page.evaluate(() => SHOT.live.step({ server: (r, a) => Object.__reply(r, a) })), side = {
      ready: () => page.evaluate(() => Object.__stage.cue('guide', 'open')),   // 这里没有开局那两行大字，替它说一声读完了
      go: ms => page.evaluate(n => SHOT.vt.adv(n, n > 600 ? 32 : 16), ms), st: () => page.evaluate(() => { const s = Object.__stage && Object.__stage.flow.st; return s === 'net' ? 'roll' : s; }),
      where: () => page.evaluate(() => { const s = Object.__stage, r = q => [q.x, q.y, q.r].map(v => Math.round(v * 10) / 10), b = s.pet.box(), u = s.ui.bub; return { pet: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v * 10) / 10])), die: r(s.die.at()), foe: r(s.rival.at()), bub: u.on ? [u.x - u.w / 2, u.y, u.w, u.h].map(Math.round) : null }; }), shot: async file => { await page.evaluate(() => SHOT.live.ready()); await page.locator('#phone').screenshot({ path: file }); },
      cast: async () => { await step({ call: ['onCast'] }); await srv(); }, pin: () => page.evaluate(`(${PIN.put})(Object.__stage, ${JSON.stringify((keep.pins || [])[pinned++])})`), again: () => step({ call: ['onAgain'] }), accept: async () => { await step({ call: ['onAccept'] }); await srv(); },
      grab: (dx, dy) => page.evaluate(async ([dx, dy]) => { const s = Object.__stage, p = s.die.at(); s.hand.down({ x: p.x, y: p.y }); for (let i = 1; i <= 12; i++) { s.hand.move({ x: p.x + dx * i / 12, y: p.y + dy * i / 12 }); await SHOT.vt.adv(32); } }, [dx, dy])
    };
    await act(side, q, 'm'); const rep = await page.evaluate(() => SHOT.report()); [...rep.errors, ...errors].slice(0, 3).forEach(e => console.log(q.out, '小程序报错', String(e).slice(0, 300)));
    fs.writeFileSync(path.join(out, q.out + '~log.json'), JSON.stringify(rep.events));
  } finally { await close(); }
}
(async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await launch(); let bad = 0;
  const one = async () => { for (let q = list.shift(); q; q = list.shift()) { const t = Date.now(), keep = {}, book = path.join(out, (q.like || q.out) + '~keep.json'); try { if (q.only !== 'mini') { await web(b, q, keep); fs.writeFileSync(book, JSON.stringify(keep)); } else if (fs.existsSync(book)) Object.assign(keep, JSON.parse(fs.readFileSync(book))); if (q.only !== 'web') await mini(b, q, keep); console.log(q.out, '好', Math.round((Date.now() - t) / 1000) + 's'); } catch (e) { bad++; console.log(q.out, e.message.slice(0, 500)); } } };
  await Promise.all(Array.from({ length: +env.LANES || 3 }, one)); await b.close(); if (bad) process.exitCode = 1;
})();
