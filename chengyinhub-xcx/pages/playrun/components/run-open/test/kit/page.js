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

// 这里只拍停住的样子：渲染层那几句（wxs、手势组件）拿掉，手指直接交给组件
const plain = s => s.replace(/<wxs [^>]*>|<\/?pan-gesture-handler[^>]*>| (change:)?grip="[^"]*"/g, '').replace(/\{\{drag\.(\w)(\w*)\}\}/g, (_, a, b) => 'on' + a.toUpperCase() + b);

// 浏览器里那一半：假的小程序和替身。它只在浏览器里跑，放在 browser.txt 里原样塞进页面
const half = () => fs.readFileSync(path.join(__dirname, 'browser.txt'), 'utf8');
function build() {
  const f = (c, x) => path.join(ROOT, c, 'index.' + x);
  const js = bundle([...NAMES.map(n => f(n, 'js')), path.join(ROOT, 'run-open/engine/tone.js'), path.join(ROOT, 'run-open/test/kit/duel.js'), path.join(ROOT, 'run-open/test/kit/ground.js')]);
  return `<!doctype html><meta charset="utf-8"><style>${fs.readFileSync(path.join(__dirname, 'stand-in.txt'), 'utf8')}${NAMES.map(n => css(f(n, 'wxss'))).join('\n')}</style><div id="s"><div id="pet"></div><div class="die" id="rv"></div><div class="die" id="me"></div><div id="bub" hidden></div></div><script>${half()}
inPage();
${js};window.R=R;window.CACHE=Cc;window.T={${NAMES.map(n => `${JSON.stringify(n)}:${compile(plain(fs.readFileSync(f(n, 'wxml'), 'utf8')))}`).join(',\n')}};</script>`;
}
module.exports = { build, compile };
