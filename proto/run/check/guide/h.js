// node h.js <n> <look-pet> <dpr> <out> [w h] [ms多等] [rm]
const L=require('./lib');const [,,n,lp,dpr,out,w='390',h='867',more='0',rm]=process.argv;
(async()=>{const x=await L.open({dpr:+dpr,size:[+w,+h],rm:!!rm,hash:'#guide-'+n+'-'+lp});const {p,run,shot}=x;
await p.evaluate(()=>window.dispatchEvent(new Event('hashchange')));
const C={1:()=>document.querySelector('.dz__how'),2:()=>document.querySelector('.dz__word'),3:()=>document.querySelector('.dz__word'),4:()=>document.querySelector('.dz__act .dz__btn.up,.phone .dz__act .pri'),5:()=>document.querySelector('.dz__bar .held')}[n],W={1:620,2:850,3:1500,4:300,5:900}[n];
let ok=0;for(let i=0;i<140&&!(ok=await p.evaluate('!!('+C+')()'));i++)await run(100,20);if(!ok)console.log('没等到');await run(W+ +more,60);await shot(out);console.log(n,lp,w,ok,x.errs,await p.evaluate(()=>VC.errs));await x.b.close()})().catch(e=>{console.log(String(e).slice(0,300));process.exit(1)})
