/* 「说点别的」拍图：真组件（连同 run-ground）放进无头浏览器，宠物用 PET_ART 里的真图，两倍清晰度。键盘是照手机画的一块占位（浏览器里没有真键盘），回话是写死的假话，没有接 AI。
   PET_ART=<里面是 peng/idle.webp> OUT=<放图的目录> node test/chat-shot.js [名字里有这几个字的,…]
   名字：off-外观 / on-外观（同一时刻，关着和开着）、last-外观（那一排滑到最后）、type-外观-宠物[-宽]、think-、say-、own-，后面同 type；arr- 开头是到了站的 */
const { PET, CUR, document } = globalThis;
const fs = require('fs'), path = require('path'), http = require('http'), XCX = path.resolve(__dirname, '../../../../..'), T = path.join(XCX, 'tests/playrun/pet'), PROPS = path.join(XCX, '../tools/run-assets/pet-props'), { PET_ART, OUT } = process.env, ROOT = process.env.PET_XCX || XCX;
const LOOKS = ['paper', 'cyber', 'survival', 'stardust'], PETS = ['peng', 'douya', 'gudu', 'mashu', 'mian'], LONG = '今天风好大，我的毛都吹乱了。你走慢点，我好等你。', WIDE = /^(talk|walk|walkr|walks|sniff|cheer)$/;
const LEG = { thing: 'clock', part: 'hand', play: 'strike', carry: 'letter', stop: 3, m0: 400, got: true };
const KB = '<div style="position:absolute;left:0;right:0;bottom:0;height:KHpx;background:#d1d4da;z-index:99;box-sizing:border-box;padding:46px 4px 0;font:16px sans-serif;color:#111">' + ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map(r => '<div style="display:flex;justify-content:center;margin-bottom:10px">' + [...r].map(c => '<div style="flex:0 1 32px;height:40px;line-height:40px;margin:0 2.5px;text-align:center;background:#fff;border-radius:5px">' + c + '</div>').join('') + '</div>').join('') + '</div>';
const JOBS = [];
for (const look of LOOKS) { for (const k of ['off', 'on', 'last']) JOBS.push({ name: k + '-' + look, k, look, pet: 'peng' }); for (const k of ['type', 'think', 'say', 'own']) JOBS.push({ name: k + '-' + look + '-peng', k, look, pet: 'peng' }); }
for (const pet of PETS.slice(1)) for (const k of ['type', 'say']) JOBS.push({ name: k + '-paper-' + pet, k, look: 'paper', pet });
for (const k of ['type', 'say', 'on']) { JOBS.push({ name: k + '-paper-peng-320', k, look: 'paper', pet: 'peng', w: 320, h: 568 }, { name: 'arr-' + k + '-paper-peng-320', k, look: 'paper', pet: 'peng', w: 320, h: 568, arr: 1 }, { name: 'arr-' + k + '-paper-peng', k, look: 'paper', pet: 'peng', arr: 1 }); }
JOBS.push({ name: 'arr-off-paper-peng', k: 'off', look: 'paper', pet: 'peng', arr: 1 });
function page() {
  const F = {}, go = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(e => { const p = d + '/' + e.name; if (e.isDirectory()) go(p); else if (/\.(js|json|wxml|wxss|wxs)$/.test(p)) F[p] = fs.readFileSync(path.join(ROOT, p), 'utf8'); }); go('pages/playrun'); const esc = s => s.replace(/<\/(script)/gi, '<\\/$1'), lib = f => fs.readFileSync(path.join(T, 'lib', f), 'utf8'), mod = (n, f) => '(function(){var module={exports:{}},exports=module.exports;' + lib(f) + '\nwindow.' + n + '=module.exports})();';
  const vars = [...fs.readFileSync(path.join(ROOT, 'app.wxss'), 'utf8').matchAll(/(--cy-ease-[\w-]+)\s*:\s*([^;]+);/g)].map(m => m[1] + ':' + m[2]).join(';');
  return '<!doctype html><meta charset="utf-8"><style>:root{' + vars + '}*{animation-duration:.001s!important;animation-delay:0s!important;transition:none!important}body{margin:0}#phone{position:relative;overflow:hidden;font-family:"WenQuanYi Zen Hei",sans-serif}.rm__in{line-height:44px;white-space:nowrap;overflow:hidden}</style><div id="phone"></div>' + ['window.FILES=' + JSON.stringify(F), mod('CLK', 'clock.js'), mod('WX', 'wxml.js'), lib('web.js')].map(s => '<script>' + esc(s) + '</script>').join('');
}
const serve = html => new Promise(ok => { const s = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), send = f => { if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': 'image/webp' }); fs.createReadStream(f).pipe(r); }; if (u === '/mini') { r.writeHead(200, { 'content-type': 'text/html;charset=utf-8' }); return r.end(html); }
  let m = u.match(/^\/props\/(\w+\/[\w@-]+\.webp)$/); if (m) { const f = path.join(PROPS, m[1]); return send(fs.existsSync(f) ? f : f.replace('@600', '')); }   /* 大的那张信不在仓库里，借同一张小的 */ m = u.match(/^\/petimg\/(\w+)\/(\w+)@\w+\.webp$/); if (m) return send(m[1] === 'peng' && WIDE.test(m[2]) ? path.join(PET_ART, 'peng2', m[2] + '@stage.webp') : path.join(PET_ART, m[1], m[2] + '.webp')); r.writeHead(404); r.end();
}); s.listen(0, '127.0.0.1', () => ok(s)); });
async function one(br, base, o) {
  const p = await br.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2 }), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '/mini');
  const info = await p.evaluate(async ([o, LEG, LONG, KB]) => {
    let s = 7; Math.random = () => { s = s * 16807 % 2147483647; return .02 + .96 * s / 2147483647; }; const w = o.w || 390, h = o.h || 844, kb = o.w ? 253 : 336;
    PET.mount('pages/playrun/components/run-pet-mode/index', { show: true, pet: o.pet, look: o.look, pal: 'default', reduced: false, run: {}, data: { leg: Object.assign({}, LEG, o.arr ? { m: 0, arrived: true } : { m: 325 }), chat: o.k !== 'off', anchor: 1, seed: 7, art: { base: '/props/' } } }, { w, h, bg: PET.bg(o.look, 'default') });
    await PET.go(o.arr ? 5600 : 4400); const me = CUR.self, box = q => { const e = document.querySelector(q), b = document.getElementById('phone').getBoundingClientRect(), r = e && e.getBoundingClientRect(); return e ? [r.left - b.left, r.top - b.top, r.width, r.height].map(Math.round) : null; };
    if (o.k === 'last') { const r = document.querySelector('.rm__asks'); r.style.overflowX = 'scroll'; r.style.scrollbarWidth = 'none'; r.scrollLeft = 1e5; } else if (!/^o(ff|n)$/.test(o.k)) {
      me.chatOpen(); await PET.go(32); me.chatInput({ detail: { value: '今天风好大呀' } }); me.chatKeys({ detail: { height: kb } });
      if (o.k === 'type') { await PET.go(2400); document.querySelector('.rm__in').textContent = me.data.typed; document.getElementById('phone').insertAdjacentHTML('beforeend', KB.replace('KH', kb)); me.speak(['…'], { ms: 9000 }); await PET.go(64); }
      else { await PET.go(1600); let id; const f = me.fireAct; me.fireAct = function (t, q) { if (t === 'pet.chat') id = q.id; return f.call(this, t, q); }; me.chatSend(); await PET.go(600); if (o.k !== 'think') { me.heard(id, o.k === 'say' ? { ok: true, line: LONG, ai: true } : { ok: false, why: 'slow' }); await PET.go(1600); } }
    }
    const b = me.body(); return { pet: [b.x - b.w / 2, b.top, b.w, b.bottom - b.top].map(Math.round), top: box('.rm__top'), bub: box('.rg__say'), tag: box('.rg__tag'), bar: box('.rm__type'), sink: me.data.sink, line: (document.querySelector('.rg__say') || {}).textContent || '', errs: PET.errors.splice(0) };
  }, [o, LEG, LONG, KB]);
  fs.writeFileSync(path.join(OUT, o.name + '.png'), await p.locator('#phone').screenshot()); await p.close(); console.log(o.name, JSON.stringify({ ...info, errs: info.errs.concat(errs) }));
}
(async () => { fs.mkdirSync(OUT, { recursive: true }); const s = await serve(page()), base = 'http://127.0.0.1:' + s.address().port, br = await require('playwright').chromium.launch(), only = (process.argv[2] || '').split(','), todo = JOBS.filter(j => only.some(k => j.name.includes(k))); try { await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = todo.shift());) await one(br, base, j); })); } finally { await br.close(); s.close(); } })().catch(e => { console.error(e); process.exit(1); });
