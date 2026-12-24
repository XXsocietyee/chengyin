// node shot.mjs <out.png> [scene.jpg] [mode] ; mode: list
import {createRequire} from 'module'; import fs from 'fs'; const pw=createRequire(import.meta.url)('playwright');
const [,,out,bg,mode]=process.argv, W=390,H=867;
const b=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:+(process.env.DPR||2)});
p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://127.0.0.1:8811/index.html');await p.waitForFunction(()=>window.RP&&document.fonts.status==='loaded');
await p.evaluate(([w,h])=>{FIN.size(w,h);fitPhone=()=>{};document.documentElement.style.setProperty('--fit',1);},[W,H]);
await p.addStyleTag({content:'.twp,.twb{display:none!important}.stage{position:fixed!important;inset:0!important;padding:0!important;margin:0!important;display:block!important}.stage>*{margin:0!important}#ph{position:fixed!important;left:0!important;top:0!important;transform:none!important;margin:0!important;border-radius:0!important;box-shadow:none!important}'});
await p.evaluate(()=>{if(typeof STEPS==='object')STEPS.clear(GAMES[0].id);RP.set(0,'cyber','');RP.go('wallet','');});
await p.waitForSelector('.wlt-go');await p.waitForTimeout(800);
await p.evaluate(()=>STEPS.from('dice'));
await p.waitForFunction(()=>DICE.cur&&DICE.cur.st==='wait',null,{timeout:40000});await p.waitForTimeout(3000);await p.evaluate(async()=>{const a=DICE.cur.a;PET.sheet('idle');await new Promise(r=>setTimeout(r,900));a.set('idle');a.fix=4;a.draw(performance.now());a.draw=()=>{};a.set=()=>{};});await p.waitForTimeout(500);
const info=await p.evaluate(()=>{const X=DICE.cur.X,a=[];X.sc.traverse(o=>{if(o.isMesh||o.isPoints||o.isLight)a.push([o.type,o.name,o.renderOrder,o.visible,o.material&&o.material.type,o.geometry&&o.geometry.type,o.geometry&&o.geometry.parameters&&o.geometry.parameters.width,o.position.toArray().map(v=>+v.toFixed(2)),o.parent&&o.parent.type])});const d=DICE.cur.die;return{a,home:d.home,r:d.r,f:X.f(),hz:X.hz(),pos:X.pos,W:innerWidth,pet:X.proj(X.pos[0],0,X.pos[1]),die:X.proj(d.home[0],0,d.home[1]),dom:[...document.querySelectorAll('#ph *')].filter(e=>e.offsetWidth&&!e.closest('svg')).map(e=>e.tagName+'.'+e.className+' '+e.offsetLeft+','+e.offsetTop+','+e.offsetWidth+','+e.offsetHeight).slice(0,60)}});
if(mode==='list')console.log(JSON.stringify(info,null,0).replace(/\],\[/g,'],\n['));
if(bg&&bg!=='-'){const u='data:image/'+(bg.endsWith('png')?'png':'jpeg')+';base64,'+fs.readFileSync(bg).toString('base64');
 await p.evaluate(async([u,mode])=>{const X=DICE.cur.X;X.sc.traverse(o=>{if(!o.isMesh)return;const g=o.geometry.parameters||{};if(g.width>=100||(window.HIDE||[]).includes(o.renderOrder)){o.onBeforeRender=()=>{};o.scale.set(0,0,0);o.visible=false;Object.defineProperty(o,'visible',{get:()=>false,set(){}})}});
 document.querySelectorAll('.world,.st-shade').forEach(e=>e.style.setProperty('visibility','hidden','important'));document.querySelectorAll('.scr,.dz,.pm').forEach(e=>{e.style.background='none'});
 const i=new Image();i.src=u;await i.decode();i.style.cssText='position:absolute;left:0;top:0;width:390px;height:867px;z-index:0';document.querySelector('#ph').prepend(i);},[u,mode]);await p.waitForTimeout(600);}

const m=await p.evaluate(()=>{const o=[];const keep=new Set();DICE.cur.X.sc.traverse(q=>{if(q.isMesh&&q.renderOrder===0&&q.material.type==='ShaderMaterial'&&q.geometry.type==='BufferGeometry'){q.updateWorldMatrix(true,false);const P=q.geometry.attributes.position,v=[];const t=new THREE.Vector3();for(let i=0;i<P.count;i++){t.fromBufferAttribute(P,i).applyMatrix4(q.matrixWorld);v.push(+t.x.toFixed(4),+(-(t.z+130)).toFixed(4),+t.y.toFixed(4))}o.push({v,i:q.geometry.index?[...q.geometry.index.array]:null});keep.add(q)}if(q.isMesh&&q.renderOrder>=10&&q.renderOrder<11)keep.add(q)});
 DICE.cur.X.sc.traverse(q=>{if((q.isMesh||q.isPoints)&&!keep.has(q)){q.onBeforeRender=()=>{};q.visible=false;Object.defineProperty(q,'visible',{get:()=>false,set(){}});}});
 return o});fs.writeFileSync('dice.json',JSON.stringify(m));
await p.addStyleTag({content:'html,body,.stage,#ph,#ph .scr,#ph .walk,#ph .pm{background:none!important}body *{visibility:hidden!important}.pm__3d{visibility:visible!important}'});await p.waitForTimeout(700);
await p.screenshot({path:out,omitBackground:true});await b.close();process.exit(0);
