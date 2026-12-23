// 把两个组件真正的 index.js / wxml / wxss 装进普通浏览器，好截图对着原型看。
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
  const mods = {}; const add = f => { if (mods[f]) return; mods[f] = 1; const s = fs.readFileSync(f, 'utf8'); mods[f] = s.replace(/require\('(\.[^']+)'\)/g, (_, r) => { let q = path.join(path.dirname(f), r); if (!q.endsWith('.js')) q += '.js'; add(q); return `R(${JSON.stringify(path.relative(ROOT, q))})`; }); };
  files.forEach(add);
  return 'const M={' + Object.keys(mods).map(f => `${JSON.stringify(path.relative(ROOT, f))}:(module,exports,R)=>{${mods[f]}\n}`).join(',\n') + '},Cc={};function R(k){if(!Cc[k]){const m=Cc[k]={exports:{}};M[k](m,m.exports,R)}return Cc[k].exports}';
}
const css = f => fs.readFileSync(f, 'utf8').replace(/env\(safe-area-inset-bottom\)/g, '0px');

function build() {
  const f = c => path.join(ROOT, c, 'index.js');
  return `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#000;font-family:-apple-system,"PingFang SC","Noto Sans SC","Noto Sans CJK SC",sans-serif}view{display:block;box-sizing:content-box}#s{position:relative;overflow:hidden;width:100vw;height:100vh}
#pet{position:absolute;background:#e8641c;border-radius:34% 34% 18% 18%;color:#fff;font:600 13px/1 sans-serif;display:grid;place-items:center}#bub{position:absolute;background:#fff;color:#111;font:500 16px/1.5 inherit;font-family:inherit;padding:11px 16px;border-radius:22px;transform:translate(-50%,-100%);white-space:nowrap}.die{position:absolute;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#fff}
${css(path.join(ROOT, 'run-open/index.wxss'))}${css(path.join(ROOT, 'run-points/index.wxss'))}</style><div id="s"><div id="pet"></div><div class="die" id="rv"></div><div class="die" id="me"></div><div id="bub" hidden></div><div id="o"></div><div id="p"></div></div><script>
const S=v=>v==null||v===false?'':String(v);
const E=(t,a,k)=>{const e=document.createElement(t);for(const n in a){const v=a[n];if(/^(bind|catch)/.test(n))e.addEventListener(({tap:'click',touchstart:'pointerdown',touchmove:'pointermove',touchend:'pointerup',touchcancel:'pointercancel'})[n.replace(/^(bind|catch)/,'')]||n,x=>window.CUR[v]({touches:[{clientX:x.clientX}],currentTarget:{dataset:{k:e.getAttribute('data-k')}}}));else e.setAttribute(n,S(v))}k.forEach(c=>e.append(c));return e};
const defs=[];window.Component=d=>defs.push(d);window.wx={getWindowInfo:()=>({windowWidth:innerWidth,windowHeight:innerHeight})};
${bundle([f('run-open'), f('run-points'), path.join(ROOT, 'run-open/demo.js'), path.join(ROOT, 'run-open/stub/duel.js'), path.join(ROOT, 'run-open/test/kit/ground.js')])}
R('run-open/index.js');R('run-points/index.js');
const T=[${compile(fs.readFileSync(path.join(ROOT, 'run-open/index.wxml'), 'utf8'))},${compile(fs.readFileSync(path.join(ROOT, 'run-points/index.wxml'), 'utf8'))}];
const cls=e=>e.getAttribute?(e.getAttribute('class')||'').split(' ')[0]:'',same=(a,b)=>a.nodeType===b.nodeType&&a.nodeName===b.nodeName&&cls(a)===cls(b);
const morph=(p,ks)=>{ks.forEach((n,i)=>{const o=p.childNodes[i];if(!o)return p.append(n);if(!same(o,n))return o.replaceWith(n);if(o.nodeType===3){if(o.data!==n.data)o.data=n.data;return}[...o.attributes].forEach(a=>{if(!n.hasAttribute(a.name))o.removeAttribute(a.name)});[...n.attributes].forEach(a=>{if(o.getAttribute(a.name)!==a.value)o.setAttribute(a.name,a.value)});morph(o,[...n.childNodes])});while(p.childNodes.length>ks.length)p.lastChild.remove()};
function make(i,el,props){const d=defs[i],c={data:{...d.data},ev:[]};for(const k in d.properties)c.data[k]=k in props?props[k]:d.properties[k].value;Object.assign(c,d.methods);
 const paint=()=>{morph(el,T[i](c.data))},fire=ks=>{for(const k in d.observers){const a=k.split(',').map(s=>s.trim());if(a.some(x=>ks.includes(x)))d.observers[k].apply(c,a.map(x=>c.data[x]))}};
 el.addEventListener('pointerdown',()=>{window.CUR=c},true);el.addEventListener('pointermove',()=>{window.CUR=c},true);el.addEventListener('pointerup',()=>{window.CUR=c},true);el.addEventListener('click',()=>{window.CUR=c},true);
 c.setData=q=>{Object.assign(c.data,q);paint();fire(Object.keys(q))};c.triggerEvent=(n,v)=>{c.ev.push([n,v]);c.on&&c.on(n,v)};
 c.createSelectorQuery=()=>{const j=[];let s='';const q={select:x=>{s=x;return q},fields:()=>{const e=el.querySelector(s);j.push(e?{width:e.offsetWidth,height:e.offsetHeight}:null);return q},boundingClientRect:f=>{const e=el.querySelector(s),r=e&&e.getBoundingClientRect();j.push(r);f&&f(r);return q},exec:f=>{f&&f(j)}};return q};
 c.boot=()=>{fire(Object.keys(d.properties));d.lifetimes.attached.call(c);paint()};return c}
window.go=(o)=>{const W=innerWidth,H=innerHeight,run=o.run,n=run.start?run.start.n:20,duel=R('run-open/stub/duel.js').createDuel({W,H,n}),G=R('run-open/test/kit/ground.js')[o.look][o.pal],sky=R('run-open/stub/skin.js').skin(o.look,o.pal).sky,$=q=>document.getElementById(q);if(!run.start)Object.assign(duel.die,{d:duel.view.near,x:0});
 $('s').style.background='linear-gradient('+sky+' 28%,'+G[1]+' 42%,'+G[1]+')';let l=performance.now();
 const draw=()=>{const t=performance.now();duel.step(o.reduced?1e4:t-l);l=t;const g=duel.geo(),p=g.pet;$('pet').style.cssText='left:'+(p.x-p.w/2)+'px;top:'+p.t+'px;width:'+p.w+'px;height:'+p.h+'px';$('pet').textContent=duel.pet.act;[['me',g.die,duel.die.face,'#3c7d55'],['rv',g.rival,'11','#4a4d55']].forEach(([k,q,t,c])=>{$(k).style.cssText='left:'+(q.x-q.r)+'px;top:'+(q.y-q.r)+'px;width:'+q.r*2+'px;height:'+q.r*2+'px;background:'+c+';font-size:'+q.r*.7+'px';$(k).textContent=t});$('bub').hidden=!duel.pet.say;$('bub').textContent=duel.pet.say;$('bub').style.left=Math.max(110,p.x)+'px';$('bub').style.top=p.t-10+'px';requestAnimationFrame(draw)};draw();
 const base={look:o.look,pal:o.pal,reduced:!!o.reduced,pet:'peng',petName:'阿蓬'},cue=(k,v)=>{if(k==='cue')duel.cue(v.who,v.do,v.args)};
 const P=make(1,$('p'),{...base,show:!!o.points,run,geo:duel.geo()}),O=make(0,$('o'),{...base,show:!o.points,run,data:o.data||{},geo:duel.geo()});P.on=cue;O.on=(k,v)=>{cue(k,v);if(k==='done')P.setData({show:true,geo:duel.geo()})};P.boot();O.boot();window.X={O,P,duel}};
</script>`;
}
module.exports = { build, compile };
