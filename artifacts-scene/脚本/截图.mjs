import {createRequire} from 'module';const rq=createRequire('/opt/');let pw;try{pw=rq('playwright')}catch(e){pw=createRequire(import.meta.url)('playwright')}
const clock = () => {
  const R = {raf: requestAnimationFrame.bind(window), st: setTimeout.bind(window), now: performance.now.bind(performance), date: Date.now.bind(Date)}; let t = R.now(), id = 1, man = false, fresh = false; const d0 = R.date() - t, T = new Map(); let F = new Map();
  performance.now = () => t; Date.now = () => Math.round(d0 + t); window.requestAnimationFrame = f => (F.set(++id, f), id); window.cancelAnimationFrame = i => { F.delete(i); };
  window.setTimeout = (f, ms, ...a) => (T.set(++id, {at: t + Math.max(0, +ms || 0), f, a}), id); window.setInterval = (f, ms, ...a) => (T.set(++id, {at: t + Math.max(4, +ms || 0), f, a, ev: Math.max(4, +ms || 0)}), id); window.clearTimeout = window.clearInterval = i => { T.delete(i); };
  const err = e => { console.error(e && e.stack || e); }, step = dt => { const end = t + dt; for (let g = 0; g < 4000; g++) { let k = null, b = null; for (const [i, q] of T) if (q.at <= end && (!b || q.at < b.at)) { k = i; b = q; } if (!b) break; t = Math.max(t, b.at); if (b.ev) b.at = t + b.ev; else T.delete(k); try { typeof b.f === 'function' && b.f(...b.a); } catch (e) { err(e); } } t = end;
    if (man) sweep(dt);
    const q = F; F = new Map(); q.forEach(f => { try { f(t); } catch (e) { err(e); } }); if (man) sweep(0); };
  /* 淡入淡出也由脚本拨：刚起的停在开头，截图花多久都不会自己走掉 */
  const sweep = dt => document.getAnimations().forEach(a => { try { if (a.playState === 'finished') return; if (a._t == null) { a._t = fresh ? 0 : +a.currentTime || 0; a.pause(); a.currentTime = a._t; } if (!dt) return; a._t += dt; const e = a.effect.getComputedTiming().endTime; if (a._t >= e) a.finish(); else a.currentTime = a._t; } catch (_) {} });
  const live = () => { if (man) return; step(Math.min(50, Math.max(1, R.now() - (live.l || R.now() - 16)))); live.l = R.now(); R.raf(live); }; R.raf(live);
  window.__ck = {R, step, man() { sweep(0); man = true; fresh = true; }, sweep, get t() { return t; }, rest: () => new Promise(r => R.raf(() => R.st(r, 0)))};
  /* 看得见多少：一路乘上去 */
  const op = e => { let o = 1; for (; e && e.nodeType === 1; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' && o === 1) return 0; o *= +s.opacity; if (o < .01) return 0; if (e.id === 'ph') break; } return o; };
  const ids = new WeakMap(); let idn = 0; const idOf = c => (ids.has(c) || ids.set(c, ++idn), ids.get(c)); window.__see = () => { const P = document.querySelector('#ph'), a = s => [...P.querySelectorAll(s)], on = s => a(s).some(e => op(e) > .01), txt = on('.rd .chh__t,.rd .ln'), gate = on('.gate:not(.out)') || on('.scr.op'), cin = !!P.querySelector('.scr.cin:not(.cin-bg)');
    return {story: txt, enter: on('.fin-l'), dice: on('.dz.walk:not(.out)'), points: on('.dz__pts'), opening: gate, words: txt && cin, wallet: on('.wlt'), wop: Math.max(0, ...a('.wlt').map(op)), gate: a('.gate:not(.out)').length > 0, map: a('.gate:not(.out)').some(e => op(e) > .99) && on('.scr.op'), tts: a('.gate__t,.chh__t,.sky-t').filter(e => op(e) > .06).length, sky: a('canvas.world').filter(c => op(c) > .1).map(idOf), early: cin && a('.rd .ln:not(.cin-f),.rd .hero,.rd .nx,.rd .cr').some(e => op(e) > .02), ink: txt ? a('.rd .ln').slice(0, 4).map(l => { const o = op(l); if (!o) return 0; const c = [...l.querySelectorAll('span:not(.who)')].filter(x => !x.children.length); return c.length ? o * c.reduce((n, x) => n + +getComputedStyle(x).opacity, 0) / c.length : o; }) : null, bri: (() => { const c = P.querySelector('.scr.sky>canvas.world'); return c ? +getComputedStyle(c).opacity : null; })(), lens: a('.rd .hero .lens').some(e => e._p > .01 && e._p < .99 && op(e) > .05), stay: !!P.querySelector('.dz.stay'), pos: (() => { const z = P.getBoundingClientRect().width / P.offsetWidth, q = e => { if (!e) return null; const b = e.getBoundingClientRect(); return [b.left / z, b.top / z]; }; return txt ? [q(P.querySelector('.rd .chh__t')), q(P.querySelector('.rd .grp .ln'))] : null; })()}; };
};


const T=process.env.T||'',T0=Date.now();const b=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:390,height:867},deviceScaleFactor:+(process.env.DPR||2)});p.on('pageerror',e=>console.log('ERR',e.message));
await p.addInitScript(clock);await p.addInitScript(()=>{window.__skip=0;for(const C of [WebGLRenderingContext,window.WebGL2RenderingContext].filter(Boolean))for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const f=C.prototype[k];if(f)C.prototype[k]=function(...a){if(!window.__skip)return f.apply(this,a)}}});await p.goto('http://127.0.0.1:8811/index.html');await p.waitForFunction(()=>window.RP&&document.fonts.status==='loaded');
await p.evaluate(()=>{FIN.size(390,867);fitPhone=()=>{};document.documentElement.style.setProperty('--fit',1)});
await p.addStyleTag({content:'.twp,.twb{display:none!important}.stage{position:fixed!important;inset:0!important;padding:0!important;margin:0!important;display:block!important}.stage>*{margin:0!important}#ph{position:fixed!important;left:0!important;top:0!important;transform:none!important;margin:0!important;border-radius:0!important;box-shadow:none!important}'});
await p.evaluate(()=>{RP.set(GAMES.findIndex(g=>g.id==='9900001'),'paper','default');RP.go('wallet','15')});
await p.waitForFunction(()=>document.querySelector('.wlt-go')&&!document.querySelector('.scr.fade-out'));await p.waitForTimeout(800);await p.evaluate(()=>__ck.man());await p.evaluate(()=>document.querySelector('.wlt-go').click());

await p.evaluate(()=>{window.__sc=new Set();THREE.Scene.prototype.onBeforeRender=function(){__sc.add(this)}});
await p.evaluate(()=>{window.__skip=1});let w=0;for(let i=0;i<400;i++){const s=await p.evaluate(async([d])=>{__ck.step(d);await __ck.rest();const c=typeof DICE!=='undefined'&&DICE.cur;return c?c.st:'-'},[w?50:100]);if(i%50==0)console.log(i,s,Date.now()-T0);if(s==='wait'&&++w>+(process.argv[2]||24))break;if(Date.now()-T0>75000){console.log('超时');break}}

const step=async(n,d)=>{for(let i=0;i<n;i++)await p.evaluate(async d=>{__ck.step(d);await __ck.rest()},d)};
await p.evaluate(()=>{window.__skip=0});await step(3,16);
await p.screenshot({path:`work/now${T}.png`});
console.log(JSON.stringify(await p.evaluate(()=>{const r={bub:[...document.querySelectorAll('.pm__bub,.dz *')].filter(e=>e.children.length==0&&e.textContent.trim()||/bub/.test(e.className)).map(e=>{const b=e.getBoundingClientRect();return [e.className,e.textContent.slice(0,24),b.x,b.y,b.width,b.height]})};const S=[...__sc].find(s=>s.children.some(c=>c.material&&c.material.uniforms&&c.material.uniforms.pool));window.__S=S;
r.kids=S.children.map((c,i)=>[i,c.type,c.material&&c.material.uniforms?Object.keys(c.material.uniforms).slice(0,4).join():'',c.visible,c.position.toArray().map(v=>+v.toFixed(3))]);const f=S.children.find(c=>c.material&&c.material.uniforms&&c.material.uniforms.pool).material.uniforms;r.u={};for(const k in f){const v=f[k].value;r.u[k]=v&&v.toArray?v.toArray():typeof v=='number'?v:0}return r})));
// 去掉地：地、远处的城、天、影子
await p.evaluate(()=>{const K=o=>o.material&&o.material.uniforms?Object.keys(o.material.uniforms).slice(0,4).join():'';for(const c of __S.children)if(['k,t,pool,da','pb,light,bg,fx','k,y,so,lt'].includes(K(c)))c.visible=false,c.material.visible=false;
 const g=__S.children.filter(c=>c.type==='Mesh'&&!K(c)&&Math.abs(c.position.y-.08)<.02);g.forEach(c=>c.material.visible=false);
 const st=document.createElement('style');st.textContent='html,body,.stage,.stage *:not(.pm__bub):not(.pm__bub *):not(.cap):not(.cap *):not(.sb *):not(.cb){background-color:transparent!important}html,body,.stage,#ph,.scr,.walk,.dz,.pm{background:none!important}canvas.world,.scr{display:none!important}#ph::before,#ph::after,.walk::before,.walk::after,.pm::before,.pm::after,.stage::before{display:none!important}';document.head.append(st)});
await step(2,1);await p.screenshot({path:`work/ui${T}.png`,omitBackground:true});
await p.addStyleTag({content:'html,body,.stage,.stage *{box-shadow:none!important;border-color:transparent!important;background:none!important}#ph>*:not(.dz){display:none!important}.dz>*:not(.pm),.pm>*:not(canvas){display:none!important}'});
await step(1,1);await p.screenshot({path:`work/obj${T}.png`,omitBackground:true});
await b.close();
