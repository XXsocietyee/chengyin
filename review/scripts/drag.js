// 用法：node review/scripts/drag.js <仓库目录> [主题]。从骰子不同高度按下往上甩，看掷没掷；碰到的是哪个节点
const path=require('path'); const R=process.argv[2]+'/chengyinhub-xcx/';
const { buildPage } = require(R+'scripts/dice-shot/page.js'); const { SITE, launch, openPage } = require(R+'scripts/dice-shot/browser.js');
(async()=>{ const b=await launch(); const { html }=buildPage(R+'pages/playrun/components/run-duel',true);
 for (const look of (process.argv[3]||'stardust').split(',')) {
 const { page, errors }=await openPage(b,{w:390,h:844,scale:1,mounts:{'/page.html':html,'/fs':'/'}}); await page.goto(SITE+'/page.html');
 const open=()=>page.evaluate(async look=>{ const s=window.SHOT.scenes.find(x=>/3 样/.test(x)); await window.SHOT.open({scene:s,look,pal:'default',pet:'peng',w:390,h:844,force:[]}); await window.SHOT.to(2600); const e=document.querySelector('.dz__arrow')||[...document.querySelectorAll('*')].find(x=>/dz__arrow/.test(x.className)); const r=e.getBoundingClientRect(); const go=r.height; return {l:r.left,t:r.top,go}; },look);
 const g=await open(); const cx=g.l+31, tipY=g.t+31, cy=tipY+2.6*g.go/2.4; console.log(path.basename(process.argv[2]),look,'箭头',JSON.stringify(g),'骰子中心约',cx.toFixed(0),cy.toFixed(0),errors.slice(0,2));
 for (const dy of [-60,-45,-20]) {
   await open(); const r=await page.evaluate(async ([x,y])=>{ const h=document.elementFromPoint(x,y); const hit=(h&&h.className||'').toString().slice(0,40);
     const before=window.SHOT.report().events.length; const keys=Object.keys(window.SHOT);
     return {hit,keys}; },[cx,cy+dy]);
   if(dy===-60&&!global.k){global.k=1;console.log(r.keys.join(' '));}
   const act=await page.evaluate(async ([x,y])=>{ const S=window.SHOT,n=S.report().events.length; await S.live.step({drag:[x,y,x+15,y-110],ms:200}); await S.run(1500); const ar=document.querySelector('[class*=dz__arrow]'); return (S.report().events.slice(n).filter(e=>e.name==='act').map(e=>e.detail.type).join(',')||'没有掷')+(ar?' 箭头还在':' 箭头没了'); },[cx,cy+dy]);
   console.log('  按在中心',dy,'碰到',r.hit,'→',act);
 } await page.context().close(); }
 await b.close(); })().catch(e=>{console.error(e);process.exit(1)});
