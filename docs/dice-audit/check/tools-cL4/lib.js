'use strict';
const window_noLazy=process.argv[3]==='reduced'||process.argv[3]==='idle';
const fs=require('fs'),os=require('os'),path=require('path'),http=require('http');const {chromium}=require('playwright');
const S=path.resolve(__dirname,'..'),SITE=S+'/web/proto/run/site',FONTS=SITE+'/assets/fonts';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const serve=(dir)=>new Promise(ok=>{const s=http.createServer((q,r)=>{const f=path.join(dir,path.normalize(decodeURIComponent(q.url.split('?')[0])));if(!f.startsWith(dir)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);r.end();return;}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);}).listen(0,'127.0.0.1',()=>ok(s));});
const COMMON=()=>{
 window.PUMP=ms=>document.getAnimations().forEach(a=>{try{const el=a.effect.target;if(!el.closest('.jn,.qs,.pt,.nx')){if(el.closest('#ph')&&Number.isFinite(a.effect.getComputedTiming().endTime))a.finish();return;}if(a.playState!=='paused'){a.pause();a.currentTime=0;}const t=Number(a.currentTime)+ms,e=a.effect.getComputedTiming().endTime;if(Number.isFinite(e)&&t>=e)a.finish();else a.currentTime=t;}catch(_){}});
 const G=WebGLRenderingContext.prototype,draw=G.drawArrays;G.drawArrays=function(...a){if(!window.LAZY||this.getParameter(this.FRAMEBUFFER_BINDING))draw.apply(this,a);};
 window.FINGER=mk=>{let el=null;return{down(p){el=document.elementFromPoint(p[0],p[1]);mk(el,'down',p);},move(p){if(el)mk(el,'move',p);},up(p){if(el)mk(el,'up',p);el=null;}};};
 window.VIB=[];if(window.NOGL){const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a);};}
};
const PEEK={
 proto:(k)=>{const x=JN.X();if(!x)return{ph:'home'};const r=v=>Math.round(v*100)/100,o={ph:x.ph,msg:x.msg.textContent};const pt=document.querySelector('#ph .by-in .pt, #ph .pt');
  const pet=[...document.querySelectorAll('#ph .by')].map(e=>{const b=e.getBoundingClientRect(),q=document.querySelector('#ph').getBoundingClientRect();return [e.className,r(b.left-q.left),r(b.top-q.top),r(b.width),r(b.height),e.innerText].join('|');});o.pet=pet;
  try{if(k==='order'){const g=JN._od.G();if(g)Object.assign(o,{st:g.ph,age:r(JN.now()-g.t),tool:[r(g.tool.x),r(g.tool.y)],front:r(g.front),fault:Object.keys(g.fault).join(),sag:r(g.sag||0),go:g.go?r(JN.now()-g.go):0,s:g.s.slice().sort((a,b)=>a.slot-b.slot).map(s=>[s.i,r(s.x),r(s.y+(s.oy||0)),r(s.r*1000),r(s.lift||0),r(s.a==null?1:s.a)]),geo:{n:g.n,top:g.top,h:g.h,H:g.H,end:g.end}});}
  if(k==='match'){const g=JN.test.match.G();if(g)Object.assign(o,{st:g.fin?'fin':g.split?'split':'in',age:r(JN.now()-g.t0),lx:r(g.lx),ox:r(g.ox),oy:r(g.oy),sc:r(g.sc),fin:g.fin?r(JN.now()-g.fin):0,s:g.S.slice().sort((a,b)=>a.slot-b.slot).map(s=>[s.i,r(s.x),r(s.y),r(s.r*1000),r(s.up),r(s.al),s.on?(s.on.ok?'ok':'no'):'']),R:g.R.map(q=>[q.t?1:0,r(q.near),q.ok?1:0,q.off?1:0]),geo:{N:g.N,SN:g.SN,H:g.H,top:g.top+g.oy}});}
  if(k==='sorting'){const g=JN.test.sorting.G();if(g)Object.assign(o,{st:g.ph,age:r(g.now-g.t0-1),round:g.round,lock:g.lock,tip:g.tip.map(r),k:r(g.k),fy:r(g.fy),strain:r(g.strain),W:r(g.W),I:r(g.I),dl:r(g.dl[0]),dot:r(g.dr_),rows:g.L.rows.map(q=>[q.t||'',r(q.y0),r(q.y1),r(q.cx),r(q.w),q.side,r(q.off),q.cls]),geo:{top:g.L.top,bot:g.L.bot,hh:g.L.hh}});}
  if(k==='story'){const z=JN.story.z();if(z)Object.assign(o,{st:z.st,age:r(JN.now()-({in:z.ti,go:z.tg,set:z.tc,fin:z.tf}[z.st]||0)),runs:z.runs.map(q=>({k:q.k,y:r(q.y),lh:q.lh,s:r(q.s),L:r(q.L),gone:r(q.gone),lines:q.lines.map(l=>({x:r(l.x),y:r(l.y),w:r(l.w),t:l.cs.map(c=>c.c).join('')}))}))});}
  }catch(e){o.err=e.message;}return o;},
 shell:(k)=>{const s=SHOT.live.s,v=s._m.view(),now=SHOT.clock.now()/1000,r=q=>Math.round(q*100)/100,o={ph:v.ph,msg:v.msg||''};const kid=SHOT.live.kid();
  const q0=document.querySelector('#phone').getBoundingClientRect();o.pet=[...document.querySelectorAll('#phone [class*="qs__pet"], #phone [class^="rp"]')].slice(0,4).map(e=>{const b=e.getBoundingClientRect();return [e.className,r(b.left-q0.left),r(b.top-q0.top),r(b.width),r(b.height),e.innerText].join('|');});
  try{if(k==='order'){const G=kid&&kid.game,g=G&&G.model.g,L=G&&G.layout;if(g)Object.assign(o,{st:g.ph,age:r(g.T-g.t),tool:[r(g.tool.x),r(g.tool.y)],front:r(g.front),fault:Object.keys(g.fault).join(),sag:r(g.sag),go:g.go?r(g.T-g.go):0,s:g.s.slice().sort((a,b)=>a.slot-b.slot).map(s=>[s.id,r(s.x),r(s.y+(s.oy||0)),r(s.r*1000),r(s.lift||0),r(s.a==null?1:s.a)]),geo:{n:L.n,top:L.top,h:L.h,H:L.H,end:g.end}});}
  if(k==='match'){const R=kid&&(kid.r||kid.g||kid.run||kid.game),m=R&&(R.m||R.model),g=m&&m.g;if(g){const top=(kid.top!=null?kid.top:0);Object.assign(o,{st:g.fin?'fin':g.split?'split':'in',age:r(g.T),lx:r(g.lx),ox:r(g.ox),fin:g.fin?r(g.t0+g.T-g.fin):0,s:g.S.slice().sort((a,b)=>a.slot-b.slot).map(s=>[s.i,r(s.x),r(s.y),r(s.r*1000),r(s.up),r(s.al),s.on?(s.on.ok?'ok':'no'):'']),R:g.R.map(q=>[q.t?1:0,r(q.near),q.ok?1:0,q.off?1:0]),geo:{N:g.N,SN:g.SN,H:g.H}});}else o.keys=kid&&Object.keys(kid).join();}
  if(k==='sorting'){const g=kid&&kid._e&&kid._e.model.G;if(g)Object.assign(o,{st:g.ph,age:r(g.now-g.t0-1),round:g.round,lock:g.lock,tip:g.tip.map(r),k:r(g.k),fy:r(g.fy),strain:r(g.strain),W:r(g.W1),I:r(g.I),dl:r(g.dl[0]),dot:r(g.dotR),rows:g.L.rows.map(q=>[q.t||'',r(q.y0),r(q.y1),r(q.cx),r(q.w),q.side,r(q.off),q.id]),geo:{top:g.L.top,bot:g.L.bot,hh:g.L.hh}});}
  if(k==='story'){const z=kid&&kid.m&&kid.m.z;if(z){const n=kid.clk.now();Object.assign(o,{st:z.st,age:r(n-({in:z.ti,go:z.tg,set:z.tc,fin:z.tf}[z.st]||0)),runs:z.runs.map(q=>({k:q.k,y:r(q.y),lh:q.lh,s:r(q.s),L:r(q.L),gone:r(q.gone),lines:q.lines.map(l=>({x:r(l.x),y:r(l.y),w:r(l.w),t:l.cs.map(c=>c.c).join('')}))}))});}}
  }catch(e){o.err=e.message;}return o;},
};
function side(name,page,kind){const P=name==='proto',D={name,P,page,kind,T:0,shots:[],vib:[]};
 const step=ms=>(P?page.clock.runFor(ms).then(()=>page.evaluate(m=>{PUMP(m);window.VT=(window.VT||0)+m;},ms)):page.evaluate(async m=>{await SHOT.to(SHOT.t+m);PUMP(m);window.VT=(window.VT||0)+m;},ms));
 D.go=async ms=>{for(let l=Math.round(ms);l>0;l-=16){const d=Math.min(16,l);await step(d);D.T+=d;}};
 D.peek=()=>page.evaluate(PEEK[name],kind);
 D.wait=async(f,max=15000)=>{for(let i=0;i<max;i+=16){const v=await D.peek();if(f(v))return v;await D.go(16);}throw new Error(name+' 等不到 '+f+' 现在 '+JSON.stringify(await D.peek()).slice(0,400));};
 D.lazy=v=>page.evaluate(x=>{window.LAZY=x;},v&&!window_noLazy);
 D.t0=0;D.zero=()=>{D.t0=D.T;};
 D.shot=async(tag)=>{await D.lazy(false);if(kind==='match')await page.evaluate(p=>{try{if(p)JN.X().msg.append(document.createTextNode(''));else SHOT.live.kid().r.kick();}catch(_){}},P);await D.go(16);const png=await page.screenshot({clip:P?D.clip:{x:0,y:0,width:390,height:844}});const i=await D.peek();D.shots.push({tag,ms:D.T-D.t0,png,i});await D.lazy(!D.full);};
 // 从现在起，在 list（毫秒，相对 zero）每一刻各截一张
 D.film=async(tag,list)=>{for(const m of list){const d=m-16-(D.T-D.t0);if(d>0)await D.go(d);await D.shot(tag);}};
 const at=p=>P?[p[0]+D.clip.x,p[1]+D.clip.y]:p;
 D.down=p=>{D.p=p;return page.evaluate(q=>F.down(q),at(p));};
 D.move=async(p,ms)=>{const a=D.p,n=Math.max(1,Math.round(ms/16));for(let i=1;i<=n;i++){await D.go(16);D.p=[a[0]+(p[0]-a[0])*i/n,a[1]+(p[1]-a[1])*i/n];await page.evaluate(q=>F.move(q),at(D.p));}};
 D.up=()=>page.evaluate(q=>F.up(q),at(D.p));
 D.click=async(p)=>{await D.down(p);await D.go(48);await D.up();if(!P)await page.evaluate(q=>{const e=document.elementFromPoint(q[0],q[1]);if(e&&!e.matches('canvas'))e.click();},p);};
 D.css=s=>page.evaluate(q=>{const e=document.querySelector(q);if(e)e.click();return !!e;},s);
 D.aria=()=>page.evaluate(x=>[...document.querySelectorAll(x+' button,'+x+' [aria-label],'+x+' [aria-live]')].map(e=>(e.getAttribute('aria-label')||e.innerText||'').trim()+(e.getAttribute('aria-pressed')==='true'?' [按下]':'')+(e.getAttribute('aria-live')?' {念}':'')).filter(Boolean),P?'#ph .jn':'#phone .qs');
 D.ready=()=>page.evaluate(x=>x?JN.X()&&JN.X().ph==='read':!!SHOT.live.s.data.st.read,P);
 D.tillRead=async()=>{D.full=true;await D.lazy(false);for(let i=0;i<700;i++){if(await D.ready())return;await D.go(16);}throw new Error(name+' 没走到读回复');};
 const bub=()=>page.evaluate(x=>{const e=document.querySelector(x?'#ph .pt__bub.on':'#phone .rp__say');return e?e.textContent.trim():'';},P);
 // 宠物每一句都叫出来，念出气泡里的字
 D.say=async(what,n,box)=>{const out=[];for(let i=0;i<n;i++){await page.evaluate(([x,w,box])=>{if(x){if(w==='bad'){JN.X()._miss=0;BUDDY.bad(4);}else BUDDY.good(w==='ok');}else{const s=SHOT.live.s;if(box)s._petBox=box;s._pet(w==='bad'?{m:'bad',nth:1}:{m:'good',first:w==='ok'});}},[P,what,box]);let t='';for(let k=0;k<250&&!t;k++){await D.go(16);t=await bub();}await D.go(320);out.push(await bub()||t);await D.shot('70台词·'+what+(i+1));await D.go(3300);}return out;};
 D.vibs=()=>page.evaluate(()=>VIB.slice());
 return D;}
async function openProto(b,port,o,errs){const q=await b.newPage({viewport:{width:1300,height:900},reducedMotion:o.reduced?'reduce':'no-preference'});q.on('pageerror',e=>errs.push('网页：'+e.message));
 await q.clock.install({time:1.7e12});if(o.nogl)await q.addInitScript(()=>{window.NOGL=1;const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a);};});await q.goto(`http://127.0.0.1:${port}/index.html`);await q.evaluate(COMMON);await q.clock.pauseAt(1.7e12+60000);
 await q.evaluate(async([l,c,k,data])=>{await Promise.all(['Rub','CY WenKai'].map(f=>document.fonts.load(`20px "${f}"`,'渡口末班船')));Element.prototype.setPointerCapture=()=>{};Element.prototype.releasePointerCapture=()=>{};navigator.vibrate=p=>{VIB.push([Math.round(window.VT||0),p]);return true;};
  window.F=FINGER((el,t,p)=>el.dispatchEvent(new PointerEvent('pointer'+t,{pointerId:91,pointerType:'touch',isPrimary:true,bubbles:true,cancelable:true,buttons:t==='up'?0:1,clientX:p[0],clientY:p[1]})));
  if(data.ord)JN.seedless=()=>data.ord.slice();const o=QUIZ.open;QUIZ.open=(kk,lk,g,pl)=>o(kk,lk,g,pl,data);RP.set(0,l,c==='default'?'':c);RP.q(k);},[o.look,o.pal||'default',o.kind,o.web]);
 const D=side('proto',q,o.kind);for(let i=0;i<300&&!(await q.evaluate(()=>!!JN.X()));i++)await q.clock.runFor(16);
 D.clip=await q.evaluate(()=>{const r=document.querySelector('#ph').getBoundingClientRect();return{x:r.left,y:r.top,width:r.width,height:r.height};});return D;}
async function openShell(b,o,errs){const X=S+'/'+(process.env.TREE||o.tree||'q')+'/chengyinhub-xcx';const {buildPage}=require(X+'/scripts/dice-shot/page.js'),{back}=require(X+'/tests/playrun/m5-0/back.js');
 const pg=buildPage(X+'/pages/playrun/components/q-shell'),f=path.join(os.tmpdir(),`aud-${o.kind}-${o.look}-${process.pid}-${Math.random()}.html`),face=(n,x)=>`@font-face{font-family:${n};src:url(data:font/woff2;base64,${fs.readFileSync(FONTS+'/'+x).toString('base64')}) format("woff2");font-display:block}`;
 fs.writeFileSync(f,`${pg.html}<style>${face('CyMaShan','mashan.woff2')}${face('CyWenKai','wenkai-sub.woff2')}</style>`);
 const s=await b.newPage({viewport:{width:390,height:844}});s.on('pageerror',e=>errs.push('小程序：'+e.message));await s.route(/pets5-1\//,r=>r.fulfill({path:SITE+'/pet/'+/(\w+)@/.exec(r.request().url())[1]+'.webp',headers:{'access-control-allow-origin':'*'}}));
 if(o.nogl)await s.addInitScript(()=>{window.NOGL=1;});await s.goto('file://'+f);fs.unlinkSync(f);await s.evaluate(COMMON);await s.evaluate(back(o.look,o.pal||'default'));
 await s.evaluate(async([l,c,a,rm,tip])=>{await Promise.all(['CyMaShan','CyWenKai'].map(n=>document.fonts.load(`20px ${n}`,'渡口末班船')));
  window.F=FINGER((el,t,p)=>{const x=new Touch({identifier:1,target:el,clientX:p[0],clientY:p[1]});el.dispatchEvent(new TouchEvent({down:'touchstart',move:'touchmove',up:'touchend'}[t],{bubbles:true,cancelable:true,touches:t==='up'?[]:[x],changedTouches:[x]}));});
  window.AUDIT=a;await SHOT.open({scene:'audit',look:l,pal:c,pet:'peng',reduced:rm});BACK(document.getElementById('phone'));const L=SHOT.live;L.opt.tip=tip;const ff=L.s.fireFeel;L.s.fireFeel=function(n){VIB.push([Math.round(window.VT||0),n]);return ff&&ff.apply(this,arguments);};
  L.judgeNow=true;let n=0;const tick=()=>{if(L.acts.length>n&&L.judgeNow){n=L.acts.length;if(a.steps)a.next(L);else{L.judge();const j=L.st.run&&L.st.run.judge;if(a.no&&j&&j.result==='wrong')L.set({...L.kit,feedback:a.no});}}SHOT.clock.raf(tick);};tick();},[o.look,o.pal||'default',o.mini,!!o.reduced,o.web.h&&o.web.h[0]]);
 return side('shell',s,o.kind);}
/** 上网页下小程序。tags 要哪几格 */
async function sheet(b,P,H,file,pick,w=200){const a=P.shots.filter(pick),h=H.shots.filter(pick),n=Math.max(a.length,h.length);const img=(x)=>x?`<div><p>${x.tag} ${Math.round(x.ms)}ms</p><img src="data:image/png;base64,${x.png.toString('base64')}"></div>`:'<div class=no></div>';
 const m=await b.newPage({viewport:{width:n*(w+4)+4,height:600}});await m.setContent(`<style>body{margin:0;background:#777;font:12px/16px sans-serif;color:#fff}section{display:flex;gap:4px;padding:2px 4px}p{margin:0;white-space:nowrap;overflow:hidden;width:${w}px}img{width:${w}px;display:block}.no{width:${w}px}</style><section>${Array.from({length:n},(_,i)=>img(a[i])).join('')}</section><section>${Array.from({length:n},(_,i)=>img(h[i])).join('')}</section>`);
 let Q=84;do{await m.screenshot({path:file,type:'jpeg',quality:Q,fullPage:true});Q-=6;}while(fs.statSync(file).size>330000&&Q>40);await m.close();}
async function duo(o,run){const errs=[],b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),srv=await serve(SITE);const out=S+'/'+(process.env.OUTD||'out')+'/'+o.name;fs.mkdirSync(out,{recursive:true});
 const t=Date.now(),one=async(mk)=>{let D;try{D=await mk();await run(D,o);}catch(e){errs.push('停：'+(D?D.name:'?')+' '+e.message.slice(0,700));if(D)await D.shot('停在这里').catch(()=>{});}return D;};
 let P=null,H=null;try{P=await openProto(b,srv.address().port,o,errs);if(o.prep)await o.prep(P,o);}catch(e){errs.push('停：开网页 '+e.message);}try{H=await openShell(b,o,errs);}catch(e){errs.push('停：开小程序 '+e.message);}
 await Promise.all([P,H].map(D=>D&&one(()=>D)));
 for(const D of [P,H])if(D){D.vib=await D.vibs().catch(()=>[]);D.shots.forEach((s,i)=>fs.writeFileSync(`${out}/${D.name}-${String(i).padStart(2,'0')}.png`,s.png));}
 fs.writeFileSync(out+'/info.json',JSON.stringify([P,H].map(D=>D&&{name:D.name,vib:D.vib,notes:D.notes,shots:D.shots.map(({tag,ms,i})=>({tag,ms,i}))})));
 if(P&&H){const tags=[...new Set(P.shots.concat(H.shots).map(s=>s.tag.split('·')[0]))];for(const g of tags)await sheet(b,P,H,`${out}/${g}.jpg`,s=>s.tag.split('·')[0]===g);}
 await b.close();srv.close();console.log(o.name,Math.round((Date.now()-t)/1000)+'s',P&&P.shots.length,H&&H.shots.length);if(errs.length)console.log([...new Set(errs)].join('\n'));}
module.exports={duo};
