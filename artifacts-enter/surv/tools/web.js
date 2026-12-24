/* node web.js 目录 '{"at":[...],"pal":"","size":[390,844],"after":[500,1500]}' 直接跑 6cf2ad97 */
const {chromium}=require('playwright'),fs=require('fs');(async()=>{const [,,dir,js]=process.argv,o=JSON.parse(js||'{}'),[W,H]=o.size||[390,844],D=o.dpr||1.5;fs.mkdirSync(dir,{recursive:true});
const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:1500,height:Math.max(900,H+60)},deviceScaleFactor:D}),err=[];p.on('pageerror',e=>err.push(e.message));p.on('console',m=>m.type()==='error'&&!/Failed to load|ERR_/.test(m.text())&&err.push(m.text()));
await p.goto('http://127.0.0.1:8811/index.html');await p.waitForFunction(()=>window.eval('typeof RP')!=='undefined'&&document.fonts.status==='loaded');
await p.evaluate(([w,h,pal])=>{FIN.size(w,h);FIN.fake(null);RP.set(0,'survival',pal)},[W,H,o.pal||'']);
const ok=await p.evaluate(([l])=>DREAM.film.start('in','survival',l,[]),[o.pal||'']);if(!ok)throw Error('没开始');
await p.evaluate(()=>{const r=FIN.run,d=r.draw;r.draw=v=>{window.__u=v*4430;if(window.__u>=(window.__from||0))d(v);else window.__v=v}});
const shot=n=>p.locator('#ph').screenshot({path:`${dir}/${n}.png`});const log=[];
for(const t of o.at){await p.evaluate(t=>{window.__from=t-20},Math.min(t,4040));await p.evaluate(t=>DREAM.film.to(t),t-.5);await p.waitForTimeout(30);log.push([t,await p.evaluate(()=>[+(window.__u||0).toFixed(1),FIN.clk])]);await shot(String(t).padStart(5,'0'));}
if(o.after){await p.evaluate(()=>DREAM.film.to(6000));await p.evaluate(()=>DREAM.film.end());let w=0;for(const a of o.after){await p.waitForTimeout(a-w);w=a;await shot('after'+String(a).padStart(4,'0'))}log.push(await p.evaluate(()=>{const g=DICE.cur;return g&&g.die?Object.fromEntries(['heat','lit','sm','fill','dimN','own','kind','gold','gild'].map(k=>[k,(g.die.body||g.me.die.body||{U:{}}).U[k]&&(g.die.body).U[k].value])):Object.keys(g||{})}).catch(e=>e.message))}
console.log(JSON.stringify(log));if(err.length)console.log('报错',[...new Set(err)].join('\n'));await b.close()})().catch(e=>{console.error(e);process.exit(1)})
