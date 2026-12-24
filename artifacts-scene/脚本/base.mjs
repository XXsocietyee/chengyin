import {createRequire} from 'module'; import fs from 'fs';
const pw=createRequire('/')('playwright');
const src=fs.readFileSync(process.argv[2]+'/web2/proto/run/order.mjs','utf8');
const clock='('+src.slice(src.indexOf('const clock = ')+14, src.indexOf('async function play(')).trim().replace(/;$/,'')+')()';
export const out=process.argv[2]+'/now2';
export async function open(dpr=2,W=390,H=867){
 const b=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const cx=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:dpr}),p=await cx.newPage(); p.on('pageerror',e=>console.log('ERR',e.message));
 await p.addInitScript(clock); await p.goto('http://127.0.0.1:8812/index.html'); await p.waitForFunction(()=>window.RP&&document.fonts.status==='loaded');
 await p.evaluate(([w,h])=>{FIN.size(w,h); fitPhone=()=>{}; document.documentElement.style.setProperty('--fit',1);},[W,H]);
 await p.addStyleTag({content:'.twp,.twb{display:none!important}.stage{position:fixed!important;inset:0!important;padding:0!important;margin:0!important;display:block!important}.stage>*{margin:0!important}#ph{position:fixed!important;left:0!important;top:0!important;transform:none!important;margin:0!important;zoom:1;border-radius:0!important;box-shadow:none!important}'});
 await p.evaluate(()=>{const id='9900001';STEPS.clear&&STEPS.clear(id);RP.set(GAMES.findIndex(g=>g.id===id),'stardust','');RP.go('wallet','15');});
 await p.waitForFunction(()=>document.querySelector('.wlt-go')&&!document.querySelector('.scr.fade-out')); await p.waitForTimeout(1200); await p.evaluate(()=>__ck.man());
 const tick=(act,dt=33.33)=>p.evaluate(async([dt,act])=>{if(act){const e=document.querySelector(act);e&&e.click();}__ck.step(dt);__ck.sweep(0);await __ck.rest();__ck.sweep(0);return window.DICE&&DICE.cur&&DICE.cur.st||typeof DICE!=='undefined'&&DICE.cur&&DICE.cur.st;},[dt,act]);
 let st=await tick('.wlt-go'),n=0; while(st!=='wait'&&n++<400) st=await tick(null,60); for(let i=0;i<30;i++) st=await tick(); console.log('state',st,n);
 return {b,p,tick};
}
