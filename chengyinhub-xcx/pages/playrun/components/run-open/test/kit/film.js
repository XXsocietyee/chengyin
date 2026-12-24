/* 连续并排图：左边网页原型，右边整套真的组件（run-stage 带着 run-duel、run-open、run-points、run-ground 和宠物图），两边同一组点数、从同一步起走同样多的毫秒。
   node run-open/test/kit/film.js --proto <原型目录> --pets <pet-art 目录> --out <目录> <清单.json>；再用 film-sheet.py 拼成并排图。
   清单一条一段戏：{out, look, pal, n, none 本来就没线索, v 右边那颗怎么扔（好让两边落在差不多的地方）, W, H, reduced, pet, only:'web'|'mini', step:每格毫秒, plan:[['until',步],['snap',名,张数,每格毫秒],['go',毫秒],['cast'],['pin'] 落定后把骰子挪到网页停的地方,['keep'],['add',哪样],['drag',第几个把手,差几格],['leave']]}
   步：lead 大字出来 → wait 能掷 → roll → sum 落定 → after 演后面的 → read 纸条到手 → points 分点 → free 分好了 → gone */
'use strict';
const fs = require('fs'), path = require('path'), { argv, env } = require('process'), KIT = __dirname, PLAY = path.join(KIT, '../../../..'), SHOT = path.join(PLAY, '../../scripts/dice-shot');
const { buildPage } = require(path.join(SHOT, 'page.js')), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js')), { PET_BASE, FONT_BASE } = require('../../../../skins/assets-manifest.js'), PIN = require('../../../run-duel/test/pin.js');
const arg = k => { const i = argv.indexOf('--' + k); return i < 0 ? '' : argv[i + 1]; }, list = JSON.parse(fs.readFileSync(argv[argv.length - 1], 'utf8')), out = path.resolve(arg('out')), pets = path.resolve(arg('pets')), site = path.resolve(arg('proto'), 'proto/run/site');
const SEED = 'let sd=7;Math.random=()=>(sd=sd*48271%2147483647)/2147483647;', VT = `const ga=document.getAnimations.bind(document);document.getAnimations=()=>ga().filter(a=>a.timeline instanceof DocumentTimeline);${fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);${SEED}`;
const ORDER = ['', 'lead', 'wait', 'roll', 'sum', 'after', 'read', 'points', 'free', 'gone'];

async function act(side, q, tag) {
  const marks = [], t0 = {}; let t = 0; await side.settle();   // 新冒出来的动画先钉在假时间上，不然拍照那一两秒它自己走完了
  const step = async (ms, frame) => { await side.go(ms, frame); t += ms; };
  const until = async s => { for (let i = 0; i < 900; i++) { const now = await side.st(); if (ORDER.indexOf(now) >= ORDER.indexOf(s)) { t0[s] = t; return; } await step(16); } throw new Error(`${tag}：没走到 ${s}，停在 ${await side.st()}`); };
  for (const [k, a, b, c] of q.plan) {
    if (k === 'until') await until(a); else if (k === 'go') await step(a);
    else if (k === 'snap') for (let i = 0; i < b; i++) { if (i) await step(c || q.step || 96); await side.shot(path.join(out, `${q.out}~${a}~${String(i).padStart(2, '0')}~${tag}.png`)); marks.push({ s: a, i, ms: i * (c || q.step || 96), at: t, ...(await side.where()) }); }
    else { await side[k](a, b); await side.settle(); }
  }
  fs.writeFileSync(path.join(out, `${q.out}~${tag}.json`), JSON.stringify({ t0, marks }));
}
/* 两边量同样的几样：选择器不同，其余一样 */
const measure = ([root, m]) => { const p = document.querySelector(root).getBoundingClientRect(), o = {}; Object.keys(m).forEach(k => { const e = [...document.querySelectorAll(m[k])].filter(x => x.getClientRects().length); if (!e.length) return; o[k] = e.slice(0, 24).map(x => { const r = x.getBoundingClientRect(), s = getComputedStyle(x); return [r.left - p.left, r.top - p.top, r.width, r.height].map(v => Math.round(v * 10) / 10).concat(s.visibility === 'hidden' ? 'hidden' : s.opacity, k === 'sp' || k === 'cell' ? [] : (x.childElementCount ? '' : x.textContent)); }); }); return o; };
const WEB = { lead: '#ph .dz__lead i', paper: '#ph .dz__paper', btn: '#ph .dz__act .pri', num: '#ph .dz__nums b', name: '#ph .dz__nums span', cell: '#ph .dz__bar i', knob: '#ph .dz__bar button', sp: '#ph .dz__sp', tr: '#ph .dz__tr', bub: '#ph .dz .pm__bub:not(.off)' };
const MINI = { lead: '.ro__c', paper: '.ro__paper,.rp__paper', btn: '.ro__btn,.rp__btn', num: '.rp__n', name: '.rp__k', cell: '.rp__i', knob: '.rp__h', sp: '.ro__sp', tr: '.ro__tr', bub: '.dz__bub:not(.off)', fold: '.ro__fold,.rp__fold' };

async function web(browser, q, keep) {
  const { page, errors, close } = await openPage(browser, { w: 1440, h: Math.max(1000, (q.H || 844) + 120), scale: q.scale || 1, mounts: { '/': site } });
  try {
    await page.addInitScript(VT); await page.goto(SITE + '/index.html'); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50 });
    const go = (ms, f) => page.evaluate(([n, k]) => window.__vt.adv(n, k || (n > 600 ? 48 : 16)), [ms, f]); await go(64);
    if (q.W || q.H) await page.addStyleTag({ content: `#ph{width:${q.W || 390}px!important;height:${q.H || 844}px!important}` });
    await page.evaluate(q => {
      const D = DICE.open; if (q.reduced) document.querySelector('#ph').classList.add('reduced'); if (q.clue) RUN.R().clue = q.clue; if (q.none) RUN.R().clue = '';
      DICE.open = o => { if (window.__opt) return D(o); const f = o.after; window.__opt = o; o.after = (r, x) => { window.__x = x; window.__after = 1; return f(r, x); }; const r = D(o); window.__me = DICE.cur; r.then(() => { window.__gone = 1; }); return r; };
      RP.set(0, q.look, q.pal || 'default'); RP.go('start', '');
    }, q);
    const ph = page.locator('#ph'), side = {
      settle: () => page.evaluate(() => window.__vt.settle()),
      go, st: () => page.evaluate(() => { const m = window.__me; if (!m) return ''; if (window.__gone) return 'gone'; const has = s => document.querySelector('#ph ' + s); if (has('.dz__pts')) { const h = document.querySelector('#ph .dz__bar button'); return h && h.style.opacity !== '0' ? 'free' : 'points'; } if (has('.dz__paper.mine')) return 'read'; if (window.__after) return 'after'; return m.st === 'in' ? 'lead' : m.st === 'show' || m.st === 'done' ? 'sum' : m.st; }),
      where: async () => ({ ...(await page.evaluate(measure, ['#ph', WEB])), ...(await page.evaluate(() => { const m = window.__me, r = v => v && [v.x, v.y, v.r].map(n => Math.round(n * 10) / 10), b = m.g3.petBox() || {}; return { die: m.die ? r(m.die.at()) : null, foe: m.rival ? r(m.rival.at()) : null, pet: Object.fromEntries(Object.entries(b).filter(e => typeof e[1] === 'number').map(([k, v]) => [k, Math.round(v * 10) / 10])), act: m.a.state, hot: m.hot && m.hot() }; })) }),
      shot: f => page.evaluate(() => window.__vt.paint()).then(() => ph.screenshot({ path: f })),
      cast: () => page.evaluate(n => { DICE.force = n; window.__me.cast(); }, q.n), keep: () => page.evaluate(() => document.querySelector('#ph .dz__act .pri').click()), leave: () => page.evaluate(() => document.querySelector('#ph .dz__act .pri').click()), add: async () => {}, hurry: () => page.evaluate(() => {}),
      drag: (j, n) => page.evaluate(async ([j, n]) => { const bar = document.querySelector('#ph .dz__bar'), h = bar.querySelectorAll('button')[j].getBoundingClientRect(), u = bar.querySelector('i').getBoundingClientRect().width + 2, x = h.left + h.width / 2, y = h.top + 20, ev = (t, d) => bar.dispatchEvent(new PointerEvent(t, { clientX: x + d, clientY: y, pointerId: 1, bubbles: true })); ev('pointerdown', 0); for (let i = 1; i <= 8; i++) { ev('pointermove', n * u * i / 8); await window.__vt.adv(32); } ev('pointerup', n * u); }, [j, n])
    };
    for (let i = 0; i < 80 && !(await page.evaluate(() => !!window.__me)); i++) await go(16);
    Object.assign(keep, await page.evaluate(() => ({ clue: RUN.R().clue, say: window.__opt.say, need: window.__opt.need, lead: window.__opt.lead })));
    /* 背景：把掷骰这一层藏起来拍一张，给右边垫着。扔之前就拍，扔完翻到下一屏就不对了 */
    side.pin = async () => { keep.pin = await PIN.web.read(page); }; const back = async () => { await page.evaluate(() => { const s = document.createElement('style'); s.id = 'nodz'; s.textContent = '.dz,.dz__dot{opacity:0!important;transition:none!important}'; document.head.append(s); }); keep.bg = `${q.out}~bg.png`; await ph.screenshot({ path: path.join(out, keep.bg) }); await page.evaluate(() => document.getElementById('nodz').remove()); }, cast = side.cast;
    side.cast = async () => { if (!keep.bg) await back(); await PIN.web.mark(page); return cast(); };
    await act(side, q, 'w'); if (errors.length) console.log(q.out, '网页报错', errors[0]);
    if (!keep.bg) await back();
  } finally { await close(); }
}

/* 外面那层壳：故事页的位置。只是把总控挂上去、接上假服务器 */
let html = '';
function shell() {
  const dir = path.join(out, '.shell'); fs.mkdirSync(dir, { recursive: true }); const host = path.relative(dir, path.join(PLAY, 'components/run-stage/test/demo-host.js')).split(path.sep).join('/'), w = (n, t) => fs.writeFileSync(path.join(dir, n), t);
  w('index.json', JSON.stringify({ component: true, usingComponents: { 'run-stage': '/pages/playrun/components/run-stage/index' } }));
  w('index.wxml', '<run-stage id="stage" look="{{look}}" pal="{{pal}}" pet="{{pet}}" />'); w('index.wxss', '');
  w('index.js', `const { createHost } = require('./${host}');
Component({ properties: { show: Boolean, look: String, pal: String, pet: String, reduced: Boolean, run: Object }, methods: { begin() { const c = Object.__film, h = createHost({ stops: 4, dice: [c.n] }), put = r => { const v = r.data; if (v) { v.say = Object.assign({}, v.say, { lead: c.lead, start: c.say }); if (v.clue) v.clue = c.clue; } return r; }; Object.__host = h; if (c.reduced) wx.setStorageSync('play_reduced_motion', true); const s = Object.__stage = this.selectComponent('#stage'), set = s.setData; if (c.none) s.setData = function (v, f) { if (v.d && v.d['run-open']) v.d['run-open'].hasClue = false; return set.call(this, v, f); }; s.start({ topicId: 4, send: (a, b, d) => h.send(a, b, d).then(put) }); } } });`);
  w('demo.js', `module.exports = { scenes: { film: { component: true, at: [0], props: {}, wx: { onError() {}, offError() {}, getNetworkType: o => o && o.success && o.success({ networkType: 'wifi' }), loadFontFace() {}, getFileSystemManager: () => ({ access(o) { o.fail && o.fail({}); } }), downloadFile() {} } } } };`);
  return buildPage(dir).html.replace('bottom: tall ? 34 : 0', 'bottom: Object.__safe ? 34 : 0');   // 网页原型底下没有安全区，比的时候右边也不留；清单写 safe:true 才留
}
async function mini(browser, q, keep) {
  html = html || shell(); const W = q.W || 390, H = q.H || 844;
  const { page, errors, close } = await openPage(browser, { w: W, h: H, scale: q.scale || 1, mounts: { '/page.html': html, '/fs': '/', '/out': out } });
  try {
    const file = (r, f, type) => (fs.existsSync(f) ? r.fulfill({ contentType: type, body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' } }) : r.abort());
    await page.route(PET_BASE + '**', r => file(r, path.join(pets, new URL(r.request().url()).pathname.split('/').slice(-2).join('/').replace(/@\w+/, '')), 'image/webp'));
    await page.addInitScript(SEED + PIN.OPEN_PIC); await page.goto(SITE + '/page.html');
    if (keep.fonts !== false) await page.addStyleTag({ content: `@font-face{font-family:"CyWenKai";src:url("${FONT_BASE}fonts-1/lxgw-wenkai.woff2")}` });
    await page.route(FONT_BASE + 'fonts**', r => file(r, path.join(site, 'assets/fonts', /wenkai/.test(r.request().url()) ? 'wenkai-sub.woff2' : 'none'), 'font/woff2'));
    await page.evaluate(async ([c, q]) => { Object.__film = c; Object.__safe = !!q.safe; await SHOT.open({ scene: 'film', look: q.look, pal: q.pal || 'default', pet: q.pet || 'peng', reduced: !!q.reduced, w: q.W || 390, h: q.H || 844, force: ['pet'] }); SHOT.live.step({ call: ['begin'] }); }, [{ n: q.n, clue: q.clue || keep.clue, lead: keep.lead || '跟我摇骰子\n决定你的点数', say: keep.say || '掷到 11，我给你看样东西。', reduced: !!q.reduced, none: !!q.none }, q]);
    if (keep.bg) await page.evaluate(u => { document.getElementById('phone').style.background = `url(${u}) 0 0/100% 100%`; }, `${SITE}/out/${keep.bg}`);
    const side = {
      settle: () => page.evaluate(() => SHOT.vt.settle()),
      go: (ms, f) => page.evaluate(([n, k]) => SHOT.vt.adv(n, k || (n > 600 ? 32 : 16)), [ms, f]),
      st: () => page.evaluate(() => { const s = Object.__stage, v = s && s._v; if (!v) return ''; const c = n => s.selectComponent('#' + n), o = c('run-open'), p = c('run-points'), d = c('run-duel'), f = d && d._s && d._s.flow.st; if (v.scene === 'story') return 'gone'; if (p && p._flow && p._flow.state) return p._flow.state === 'pour' ? 'points' : 'free'; if (v.scene === 'open' && v.step === 'after') return o && o._flow && o._flow.state === 'read' ? 'read' : 'after'; if (f === 'net') return 'roll'; if (f === 'show' || f === 'done') return 'sum'; if (f === 'in' || !f) return o && o.data.mode === 'lead' ? 'lead' : ''; return f; }),
      where: async () => ({ ...(await page.evaluate(measure, ['#phone', MINI])), ...(await page.evaluate(() => { const d = Object.__stage.selectComponent('#run-duel'), s = d && d._s; if (!s) return {}; const r = v => v && [v.x, v.y, v.r].map(n => Math.round(n * 10) / 10), b = s.pet.box(); const a = d.selectComponent('#pet')._s, z = a && a.st; return { act: z && z.name + (z.prev ? '<' + z.prev.name + ' ' + z.mix.toFixed(2) : ''), die: r(s.die.at()), foe: r(s.rival.at()), pet: Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v * 10) / 10])) }; })) }),
      shot: async f => { await page.evaluate(() => SHOT.live.ready()); await page.locator('#phone').screenshot({ path: f }); },
      cast: () => page.evaluate(v => { const d = Object.__stage.selectComponent('#run-duel'); if (v) d._s.flow.cast(v); else d.onCast(); }, q.v), pin: () => page.evaluate(`(${PIN.put})(Object.__stage.selectComponent('#run-duel')._s, ${JSON.stringify(keep.pin)})`), keep: () => page.evaluate(() => { Object.__stage.selectComponent('#run-open').onKeep(); }), leave: () => page.evaluate(() => { Object.__stage.selectComponent('#run-points').onGo(); }), add: k => page.evaluate(k => { Object.__stage.selectComponent('#run-points').onAdd({ currentTarget: { dataset: { k } } }); }, k),
      drag: (j, n) => page.evaluate(async ([j, n]) => { const c = Object.__stage.selectComponent('#run-points'), b = document.querySelector('.rp__bar').getBoundingClientRect(), u = document.querySelector('.rp__i').getBoundingClientRect().width + 2, h = document.querySelectorAll('.rp__h')[j].getBoundingClientRect(), x = h.left + h.width / 2, e = d => ({ touches: [{ clientX: x + d, clientY: b.top + 20 }] }); c.onDown(e(0)); for (let i = 1; i <= 8; i++) { c.onMove(e(n * u * i / 8)); await SHOT.vt.adv(32); } c.onUp(); }, [j, n])
    };
    let broke = null; await act(side, q, 'm').catch(e => { broke = e; }); const rep = await page.evaluate(() => SHOT.report()); [...new Set([...rep.errors, ...rep.warn, ...errors])].slice(0, 4).forEach(e => console.log(q.out, '小程序', String(e).slice(0, 300))); if (broke) throw broke;
  } finally { await close(); }
}
(async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await launch(); let bad = 0;
  const one = async () => { for (let q = list.shift(); q; q = list.shift()) { const t = Date.now(), keep = {}, book = path.join(out, (q.like || q.out) + '~keep.json'); try { if (q.only !== 'mini') { await web(b, q, keep); fs.writeFileSync(book, JSON.stringify(keep)); } else if (fs.existsSync(book)) Object.assign(keep, JSON.parse(fs.readFileSync(book))); if (q.only !== 'web') await mini(b, q, keep); console.log(q.out, '好', Math.round((Date.now() - t) / 1000) + 's'); } catch (e) { bad++; console.log(q.out, e.message.slice(0, 600)); } } };
  await Promise.all(Array.from({ length: +env.LANES || 3 }, one)); await b.close(); if (bad) process.exitCode = 1;
})();
