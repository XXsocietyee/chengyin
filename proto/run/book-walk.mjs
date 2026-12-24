/* 真的点一遍：地图 → 盖章 → 回到票夹。node book-walk.mjs <主题> [rm] */
import {createRequire} from 'module';const rq=createRequire(import.meta.url);const pw=rq('playwright');const [,,look,rm]=process.argv;const errs=[];
const b=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:1500,height:900},deviceScaleFactor:1,reducedMotion:rm?'reduce':'no-preference'});p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/Failed to load|ERR_/.test(m.text())&&errs.push(m.text()));
await p.goto('http://127.0.0.1:8811/index.html');await p.waitForFunction(()=>window.RP&&document.fonts.status==='loaded');
await p.evaluate(l=>{RP.set(0,l,'');RP.go('out','');},look);const log=[];
const click=async n=>{await p.waitForFunction(n=>{const b=document.querySelector('.fin-b.on');return b&&b.textContent===n&&FIN.run.hold;},n,{timeout:60000,polling:50});await p.waitForTimeout(400);const roots=await p.evaluate(()=>document.querySelectorAll('.bk-f').length);await p.click('.fin-b.on');log.push(n+' 书'+roots+'本');};
if(!rm)await click('盖章');await click('回到票夹');await p.waitForSelector('.wlt-scr .wlt-go',{timeout:60000});await p.waitForTimeout(4000);log.push('回到票夹页，结尾那层还剩 '+await p.evaluate(()=>[...document.querySelectorAll('.fin-l')].map(e=>e.className+(e===(FIN.run||0).el?' 在跑':'')).join()||'没有'));
console.log(look,rm||'',log.join(' → '),errs.length?errs.join('\n').slice(0,600):'没有报错');await b.close();
