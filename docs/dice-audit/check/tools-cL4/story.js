const {duo}=require('./lib.js');const [look,mode='main',pal='default']=process.argv.slice(2);
const {TREE,STEPS,OPEN}=require('../q/chengyinhub-xcx/tests/playrun/cmp-story/story.js');
const o={name:`story-${look}-${mode}`,kind:'story',look,pal,web:TREE,reduced:mode==='reduced',mini:{name:'story',steps:STEPS,opt:{kit:STEPS[OPEN]}}};
async function main(S){
 if(!S.P)await S.page.evaluate(()=>{const A=window.AUDIT;A.next=(L)=>{const a=L.acts[L.acts.length-1],i=L.kit.options.findIndex(o=>o.id===a.payload.detail.optionId);L.set({...L.kit,...A.steps[A.steps[L.kit.stepId].to[i]],version:L.kit.version+1});};});
 let v=await S.wait(v=>v.st==='in');S.zero();S.t0-=v.age*1000;
 const op=async i=>(await S.peek()).runs.filter(r=>r.k==='o')[i];
 const write=async(i,upto)=>{const r=await op(i);for(const l of r.lines){const y=l.y+r.lh/2;await S.down([l.x+4,y]);await S.move([l.x+l.w+6,y],Math.max(400,l.w*4));for(let k=0;k<40;k++){const v=await S.peek();if(v.st!=='go'){await S.up();return;}if(l!==r.lines[r.lines.length-1]&&k>3)break;await S.go(16);}await S.up();}};
 if(mode==='main'){
  await S.film('61起头',[100,240,400,560,720,860,1000]);await S.wait(v=>v.st==='go');S.zero();await S.film('62往前探',[1300,1700,2100,2500,2900,3600,4300,5000,6000]);
  S.zero();{let r=await op(0),y=r.lines[0].y+r.lh/2,x=r.lines[0].x;await S.down([x+30,y]);await S.film('63写·按住',[150,400]);await S.move([x+90,y],240);await S.shot('63写·走');await S.move([x+150,y],240);await S.shot('63写·走');await S.go(700);await S.shot('63写·停住');await S.go(700);await S.shot('63写·停久');await S.move([x+200,y],240);await S.shot('63写·再走');await S.up();S.zero();await S.film('64松手退回',[400,700,850,1000,1300,1700]);}
  await S.go(700);await write(0);await S.wait(v=>v.st==='set');S.zero();S.t0-=(await S.peek()).age*1000;await S.film('65定住升上去',[80,300,600,900,1150,1400,1650,1900,2200,2600]);await S.wait(v=>v.st==='go');await S.go(300);
  S.full=true;await write(1);await S.wait(v=>v.st==='fin'||v.ph==='read');S.zero();await S.film('66排回来',[60,300,600,900,1150]);await S.tillRead();S.zero();await S.film('67宠物走来',[300,900,1300,1600,2000,2400,2800,3300,4000,5000]);
 } else if(mode==='reduced'){
  await S.film('68减弱',[60,300]);await S.wait(v=>v.st==='go');await S.go(2500);await S.shot('68减弱·不动');S.full=true;await write(0);await S.go(100);await S.shot('68减弱·写完');await S.wait(v=>v.st==='go');await write(1);await S.tillRead();S.zero();await S.film('68减弱·结局',[100,900]);
 } else if(mode==='keys'){
  await S.wait(v=>v.st==='go');S.notes={a1:await S.aria()};S.zero();
  if(S.P){await S.page.evaluate(()=>{const b=document.querySelector('#ph .st-kb button');b.focus();b.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));});await S.film('69读屏·按住回车',[300,700,1100]);}
  else{const press=()=>S.page.evaluate(()=>{const e=[...document.querySelectorAll('#phone [aria-label]')].find(e=>/把门留着/.test(e.getAttribute('aria-label')));if(!e)return 'none';e.click();return 'ok';});S.notes.p=await press();await S.film('69读屏·点',[300,700]);S.notes.a2=await S.aria();S.notes.p2=await press();await S.film('69读屏·再点',[1100]);}
  await S.go(400);S.notes.st=(await S.peek()).st;S.notes.a3=await S.aria();
 }
 S.vib=await S.vibs();}
duo(o,main);
