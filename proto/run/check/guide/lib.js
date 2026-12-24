const {chromium}=require('playwright'),fs=require('fs');
exports.open=async(o={})=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const [w,h]=o.size||[390,867];
const p=await b.newPage({viewport:{width:1500,height:Math.max(h+60,930)},deviceScaleFactor:o.dpr||1,reducedMotion:o.rm?'reduce':'no-preference'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(fs.readFileSync(__dirname+'/clock.js','utf8'));await p.goto('http://127.0.0.1:'+(process.env.PORT||8811)+'/index.html'+(o.hash||''));
const run=async(ms,f=60)=>p.evaluate(async([ms,d])=>{for(let i=0;i<ms;i+=d){VC.step(d);if(((i/d)|0)%12===0)await VC.real(6)}},[ms,1000/f]);
await p.waitForTimeout(2500);await run(600);await p.waitForFunction(()=>window.RP);await p.evaluate(([w,h])=>FIN.size(w,h),[w,h]);
return {b,p,run,errs,shot:f=>p.locator('#ph').screenshot({path:f,type:/jpe?g$/.test(f)?'jpeg':'png',timeout:60000})}};
