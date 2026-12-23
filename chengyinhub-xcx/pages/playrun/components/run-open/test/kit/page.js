// 把四个组件真正的 index.js / wxml / wxss 装进普通浏览器，好截图对着原型看。
// wxml 在 node 里翻成一段普通脚本写进页面；宠物和骰子是替身色块（真的归别组）。
// 出图：node run-open/test/kit/shot.js <放哪儿>
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..');

function expr(s, scope) {          // {{a.b ? 'x' : ''}} → 作用域里取值
  return s.replace(/'[^']*'|\b[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g, m => m[0] === "'" || /^(true|false|null)$/.test(m) ? m : scope.includes(m.split('.')[0]) ? m : 'D.' + m);
}
function text(s, scope) {
  const out = []; let i = 0;
  s.replace(/\{\{([\s\S]*?)\}\}/g, (m, e, at) => { if (at > i) out.push(JSON.stringify(s.slice(i, at))); out.push('(' + expr(e.trim(), scope) + ')'); i = at + m.length; });
  if (i < s.length) out.push(JSON.stringify(s.slice(i)));
  return out.length === 1 ? out[0] : out.length ? "''+" + out.map(o => `S(${o})`).join('+') : "''";
}
function compile(src) {
  src = src.replace(/<!--[\s\S]*?-->/g, '');
  const re = /<\/?([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g, root = { kids: [] }, st = [root]; let m;
  while ((m = re.exec(src))) {
    if (m[4]) { const t = m[4].trim(); if (t) st[st.length - 1].kids.push({ text: t }); continue; }
    if (m[0][1] === '/') { st.pop(); continue; }
    const n = { tag: m[1], at: {}, kids: [] }; m[2].replace(/([\w:-]+)(?:="([^"]*)")?/g, (_, k, v) => { n.at[k] = v || ''; });
    st[st.length - 1].kids.push(n); if (!m[3]) st.push(n);
  }
  const gen = (n, sc) => {
    if (n.text) return `[document.createTextNode(S(${text(n.text, sc)}))]`;
    const a = { ...n.at }, wif = a['wx:if'], list = a['wx:for'], it = a['wx:for-item'] || 'item'; ['wx:if', 'wx:for', 'wx:for-item', 'wx:key'].forEach(k => delete a[k]);
    const s2 = list ? sc.concat(it, 'index') : sc, attrs = Object.keys(a).map(k => `${JSON.stringify(k)}:${text(a[k], s2)}`).join(',');
    let c = `[E(${JSON.stringify(n.tag)},{${attrs}},[${n.kids.map(k => '...' + gen(k, s2)).join(',')}])]`;
    if (wif) c = `(${text(wif, s2)})?${c}:[]`;
    return list ? `(${text(list, sc)}||[]).flatMap((${it},index)=>(${c}))` : `(${c})`;
  };
  return `D=>[${root.kids.map(k => '...' + gen(k, [])).join(',')}]`;
}
function bundle(files) {
  const mods = {}; const add = f => { if (mods[f]) return; mods[f] = 1; const s = fs.readFileSync(f, 'utf8'); mods[f] = s.replace(/require\('(\.[^']+)'\)/g, (_, r) => { let q = path.join(path.dirname(f), r); if (!q.endsWith('.js')) q += '.js'; add(q); return `$req(${JSON.stringify(path.relative(ROOT, q))})`; }); };
  files.forEach(add);
  return 'const M={' + Object.keys(mods).map(f => `${JSON.stringify(path.relative(ROOT, f))}:(module,exports,$req)=>{${mods[f]}\n}`).join(',\n') + '},Cc={};function R(k){if(!Cc[k]){const m=Cc[k]={exports:{}};M[k](m,m.exports,R)}return Cc[k].exports}';
}
const css = f => fs.readFileSync(f, 'utf8').replace(/env\(safe-area-inset-bottom\)/g, '0px').replace(/([\d.]+)rpx/g, (_, n) => `calc(${n} * 100vw / 750)`);
const NAMES = ['run-open', 'run-points', 'run-ball', 'run-feel'];

/* 浏览器里那一半：假的小程序，加上替身（宠物是色块，骰子是圆） */
function inPage() {
  const S = v => (v == null || v === false ? '' : String(v)), $ = q => document.getElementById(q);
  window.S = S;
  window.E = (t, a, k) => {
    const e = document.createElement(t === 'image' ? 'img' : t);
    for (const n in a) {
      const v = a[n];
      if (/^(bind|catch)/.test(n)) e.addEventListener({ tap: 'click', touchstart: 'pointerdown', touchmove: 'pointermove', touchend: 'pointerup', touchcancel: 'pointercancel' }[n.replace(/^(bind|catch)/, '')], x => { const c = e.closest('[data-c]').C, p = { clientX: x.clientX, clientY: x.clientY }; c[v]({ touches: x.type === 'pointerup' ? [] : [p], changedTouches: [p], currentTarget: { dataset: { k: e.getAttribute('data-k') } } }); });
      else e.setAttribute(n, S(v));
    }
    if (t === 'canvas') { e.requestAnimationFrame = f => requestAnimationFrame(f); e.cancelAnimationFrame = i => cancelAnimationFrame(i); }
    k.forEach(c => e.append(c)); return e;
  };
  window.Behavior = d => d; window.Component = d => { window.DEF = d; };
  window.wx = { getWindowInfo: () => ({ windowWidth: innerWidth, windowHeight: innerHeight, pixelRatio: 2 }), getMenuButtonBoundingClientRect: () => ({ left: innerWidth - 94, top: 51, width: 87, height: 32 }), createOffscreenCanvas: o => Object.assign(document.createElement('canvas'), { width: o.width, height: o.height }) };
  const cls = e => (e.getAttribute ? (e.getAttribute('class') || '').split(' ')[0] : ''), same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && cls(a) === cls(b);
  const morph = (p, ks) => { ks.forEach((n, i) => { if (n.nodeName === 'CANVAS') { const was = [...p.childNodes].find(q => q.nodeName === 'CANVAS'); if (was && was !== p.childNodes[i]) p.insertBefore(was, p.childNodes[i] || null); } const o = p.childNodes[i]; if (!o) return p.append(n); if (!same(o, n)) return o.nodeName === 'CANVAS' ? p.insertBefore(n, o) : o.replaceWith(n); if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; } [...o.attributes].forEach(a => { if (!n.hasAttribute(a.name) && !(o.nodeName === 'CANVAS' && /^(width|height)$/.test(a.name))) o.removeAttribute(a.name); }); [...n.attributes].forEach(a => { if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value); }); morph(o, [...n.childNodes]); }); while (p.childNodes.length > ks.length) p.lastChild.remove(); };
  window.make = (name, props, on) => {
    delete window.CACHE[name + '/index.js']; window.R(name + '/index.js'); const d = window.DEF, B = d.behaviors || [], P = Object.assign({}, ...B.map(b => b.properties), d.properties), el = document.createElement('div'), c = Object.assign({ data: JSON.parse(JSON.stringify(d.data || {})), ev: [] }, ...B.map(b => b.methods), d.methods);
    el.setAttribute('data-c', name); el.C = c; $('s').append(el); for (const k in P) c.data[k] = k in props ? props[k] : P[k].value;
    const paint = () => morph(el, window.T[name](c.data)), fire = ks => { for (const k in d.observers) { const a = k.split(',').map(s => s.trim()); if (a.some(x => ks.includes(x))) d.observers[k].apply(c, a.map(x => c.data[x])); } };
    c.setData = (q, cb) => { Object.assign(c.data, q); paint(); fire(Object.keys(q)); if (cb) cb(); };
    c.triggerEvent = (n, v) => { c.ev.push([n, v]); if (on) on(n, v, c); };
    c.createSelectorQuery = () => { const j = []; let s = ''; const q = { select: x => { s = x; return q; }, fields: f => { const e = el.querySelector(s); j.push(e ? { node: f.node ? e : undefined, width: e.offsetWidth, height: e.offsetHeight } : null); return q; }, boundingClientRect: f => { const e = el.querySelector(s), r = e && e.getBoundingClientRect(); j.push(r); if (f) f(r); return q; }, exec: f => { if (f) f(j); } }; return q; };
    fire(Object.keys(P)); d.lifetimes.attached.call(c); paint(); c.off = () => { d.lifetimes.detached.call(c); el.remove(); }; return c;
  };
  /* o：{look, pal, reduced, scene:'duel'|'ball'|'quiz', first:[名字, 属性], bg} */
  window.go = o => {
    const W = innerWidth, H = innerHeight, sk = window.R('run-open/engine/tone.js').skin(o.look, o.pal), base = { show: true, look: o.look, pal: o.pal, reduced: !!o.reduced, pet: 'mian', petName: '' }, X = (window.X = { c: {} });
    const ball = o.scene === 'ball', bub = $('bub'); let hush = 0; $('s').style.background = o.bg || sk.bg; $('s').style.color = sk.ink;
    const say = (t, ms) => { bub.textContent = t; bub.hidden = !t; clearTimeout(hush); if (ms && ms < 1e5) hush = setTimeout(() => { bub.hidden = true; }, ms); };
    if (o.scene === 'quiz') return void (X.c[o.first[0]] = window.make(o.first[0], { ...base, ...o.first[1] }));
    if (ball) {
      const k = Math.min(W / 390, H / 720), pet = { x: W - 78 * k, top: H - 146 * k, bottom: H - 18 * k, w: 120 * k, h: 128 * k }, p = $('pet'); p.style.cssText = `left:${pet.x - pet.w / 2}px;top:${pet.top}px;width:${pet.w}px;height:${pet.h}px`; bub.style.cssText = `right:${32 * k}px;bottom:${176 * k}px`; [$('me'), $('rv')].forEach(e => { e.style.display = 'none'; });
      X.c.ball = window.make('run-ball', { ...base, ...o.first[1] }, (n, v) => { if (n === 'cue' && v.who === 'pet') { if (v.do === 'say') say(v.args[0], v.args[1].ms); if (v.do === 'hush') say(''); if (v.do === 'act') p.textContent = v.args[0]; } }); return;
    }
    const run = o.first[1].run, G = window.R('run-open/test/kit/ground.js')[o.look][o.pal], duel = window.R('run-open/test/kit/duel.js').createDuel({ W, H, n: run.start ? run.start.n : 20 }); let l = performance.now();
    if (!run.start) Object.assign(duel.die, { d: duel.view.near, x: 0 }); X.duel = duel; $('s').style.background = `linear-gradient(${sk.bg} 28%,${G[1]} 42%,${G[1]})`;
    const draw = () => {
      const t = performance.now(); duel.step(o.reduced ? 1e4 : t - l); l = t; const g = duel.geo(), p = g.pet;
      $('pet').style.cssText = `left:${p.x - p.w / 2}px;top:${p.t}px;width:${p.w}px;height:${p.h}px`; $('pet').textContent = duel.pet.act;
      [['me', g.die, duel.die.face, '#3c7d55'], ['rv', g.rival, '11', '#4a4d55']].forEach(([k, q, n, c]) => { $(k).style.cssText = `left:${q.x - q.r}px;top:${q.y - q.r}px;width:${q.r * 2}px;height:${q.r * 2}px;background:${c};font-size:${q.r * 0.7}px`; $(k).textContent = n; });
      bub.style.cssText = `left:${Math.max(110, p.x)}px;top:${p.t - 10}px;transform:translate(-50%,-100%)`; requestAnimationFrame(draw);
    }; draw();
    const on = (n, v, c) => { if (n === 'cue') { duel.cue(v.who, v.do, v.args); if (v.do === 'say') say(v.args[0], v.args[1].ms); } if (n === 'done' && c === X.c['run-open']) { c.off(); X.c['run-points'] = window.make('run-points', { ...base, run, geo: duel.geo() }, on); } };
    X.c[o.first[0]] = window.make(o.first[0], { ...base, geo: duel.geo(), ...o.first[1] }, on);
  };
}
function build() {
  const f = (c, x) => path.join(ROOT, c, 'index.' + x);
  const js = bundle([...NAMES.map(n => f(n, 'js')), path.join(ROOT, 'run-open/engine/tone.js'), path.join(ROOT, 'run-open/test/kit/duel.js'), path.join(ROOT, 'run-open/test/kit/ground.js')]);
  return `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000;font-family:-apple-system,"PingFang SC","Noto Sans SC","Noto Sans CJK SC",sans-serif}view{display:block;box-sizing:content-box}#s{position:relative;overflow:hidden;width:100vw;height:100vh}
#pet{position:absolute;background:#e8641c;border-radius:34% 34% 18% 18%;color:#fff;font:600 13px/1 sans-serif;display:grid;place-items:center}#pet:empty{display:none}#bub{position:absolute;background:#fff;color:#111;font-size:16px;line-height:1.5;font-weight:500;padding:11px 16px;border-radius:22px;width:max-content;max-width:min(270px,calc(100vw - 100px))}.die{position:absolute;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#fff}.die:empty{display:none}
${NAMES.map(n => css(f(n, 'wxss'))).join('\n')}</style><div id="s"><div id="pet"></div><div class="die" id="rv"></div><div class="die" id="me"></div><div id="bub" hidden></div></div><script>(${inPage})();
${js};window.R=R;window.CACHE=Cc;window.T={${NAMES.map(n => `${JSON.stringify(n)}:${compile(fs.readFileSync(f(n, 'wxml'), 'utf8'))}`).join(',\n')}};</script>`;
}
module.exports = { build, compile };
