const {duo}=require('./lib.js');const [look,mode='main',pal='default']=process.argv.slice(2);
const L4=['姑娘坐下来，按了录音','船笛响了，她跑下船去','座位空了，带子还在转','有人捡起它，送到这儿'];
const L6=['姑娘推门进来','她坐下来，按了录音','说完一句，停了很久','船笛响了','她跑下船去','座位空了，带子还在转'];
const L=mode==='tight'?L6:L4,ids=L.map((_,i)=>'a'+(i+1));
const web={k:'order',q:mode==='tight'?'四截声音，先后是什么？'.repeat(7):'四截声音，先后是什么？',o:L,w:mode==='noword'?'':'末班船',n:mode==='noword'?'渡口的旧书店':undefined,ok:'她下船太急，把它忘在了座位上。',no:'有一处接不上，再听一遍。',h:['先有人来，才会有人忘。']};
const o={name:`order-${look}-${mode}`,kind:'order',look,pal,web,reduced:mode==='reduced',prep:async(P,o)=>{const v=await P.wait(v=>v.geo);o.mini={name:'order',no:web.no,patch:{answer:ids},opt:{word:mode==='noword'?'':'末班船',answer:ids,kit:{prompt:web.q,items:v.s.map(s=>({id:ids[s[0]],label:L[s[0]]}))}}};}};
const idx=v=>typeof v==='string'?ids.indexOf(v):v;
async function main(S){
 let v=await S.wait(v=>v.geo&&v.st);S.t0=S.T-v.age*1000; // 有的进得早
 if(mode!=='main'){v=await S.wait(v=>v.st==='play');await S.go(500);}
 const row=(g,k)=>[120,g.top+(k+.5)*g.h];
 const tool=async()=>{const q=await S.peek();return [q.tool[0],q.tool[1]-10];};
 const swipe=async(ms,tag,at)=>{const p=await tool(),g=(await S.peek()).geo;S.zero();await S.down(p);let k=0,T=0;const end=[p[0],g.end+40];const a=p[1];for(const m of at){await S.move([p[0],a+(end[1]-a)*m/ms],m-T);T=m;await S.shot(tag);T+=16;}if(T<ms)await S.move(end,ms-T);await S.up();};
 const sort=async()=>{for(let k=0;k<L.length;k++){const q=await S.peek(),i=q.s.findIndex(s=>idx(s[0])===k);if(i===k)continue;await S.down(row(q.geo,i));await S.move(row(q.geo,k),300);await S.go(60);await S.up();await S.go(300);}};
 if(mode==='idle'){S.notes=[];let was=0;while(S.T-S.t0<21000){await S.go(48);const q=(await S.peek());const m=q.s.some(s=>s[4]>.3)?1:0;if(m!==was)S.notes.push([Math.round(S.T-S.t0),m?'提起一条':'放回']);was=m;}return;}
 if(mode==='main'){
  await S.film('01进场',[160,320,480,640,800,1000,1250,1500,1750,2000]);
  await S.wait(v=>v.st==='play');await S.go(600);S.g=(await S.peek()).geo;
  S.zero();await S.down(row(S.g,0));await S.film('02拖条·按下',[100,220]);await S.move([140,row(S.g,1.4)[1]],320);await S.shot('02拖条·拖着');await S.go(200);await S.shot('02拖条·停住');await S.move([120,row(S.g,2)[1]],200);await S.up();await S.film('02拖条·松手',[S.T-S.t0+50,S.T-S.t0+120,S.T-S.t0+240,S.T-S.t0+500]);
  await S.go(400);await swipe(1500,'03捋错·捋',[250,500,750,1000,1250]);
  {const b=S.T-S.t0;await S.film('03捋错·完',[b+60,b+300,b+700]);} await S.film('04错以后',[2100,2500,3000,3400,3800,4500,6000,7300,7700,8100,8600]);
  await S.go(600);
  await swipe(1000,'x',[]);await S.go(3300);S.zero();await S.shot('05拿回工具·前');await S.down(await tool());await S.go(60);await S.up();await S.film('05拿回工具·后',[100,220,400,700]);
  await S.go(3000);await swipe(1000,'x',[]);await S.go(1500);S.zero();await S.down(row(S.g,1));await S.film('06拿条散',[60,140,260,400]);await S.up();await S.go(500);
  await sort();await S.go(400);await swipe(1000,'x',[]);S.zero();S.full=true;await S.film('07对',[100,300,500,700,900,1200,1500,1800,2100,2400]);await S.tillRead();S.zero();await S.film('08对后宠物',[200,900,1500,1900,2300,2800,3400,4200]);
 } else if(mode==='half'){
  const g=v.geo,p=await tool();S.zero();await S.down(p);await S.move([p[0],p[1]+22],160);await S.shot('09半路·没过缝');await S.up();await S.film('09半路·松手',[300,500,900]);
  await S.go(1200);S.zero();const p2=await tool();await S.down(p2);await S.move([p2[0],g.top+g.h*1.5],600);await S.shot('09半路·过了一条');await S.up();await S.film('09半路·松手2',[700,900,1300,2000]);
  await S.down(row(g,3));await S.move(row(g,2),260);await S.shot('09半路·再挪条');await S.up();await S.go(500);await S.shot('09半路·挪完');S.notes={order:(await S.peek()).s.map(s=>s[0]),fault:(await S.peek()).fault};
 } else if(mode==='tight'){
  await swipe(1000,'x',[]);S.zero();await S.film('10太挤·第一次',[1500,2200,3000]);await S.go(7000);await swipe(1000,'x',[]);S.zero();await S.film('10太挤·第二次',[1500,2200,3000,8000,9200]);
 } else if(mode==='noword'){
  await sort();await S.go(300);await swipe(700,'x',[]);S.zero();S.full=true;await S.film('13没给字',[200,800,1500,2200,3000]);
 } else if(mode==='lines'){
  S.notes={bad:await S.say('bad',3,{top:v.geo.top,h:v.geo.h,n:4,sag:0})};await sort();await S.go(300);await swipe(700,'x',[]);await S.tillRead();await S.go(5000);S.notes.ok=await S.say('ok',3);S.notes.ok2=await S.say('ok2',2);
 } else if(mode==='reduced'){
  S.zero();await S.shot('11减弱·打开');await S.down(row(v.geo,0));await S.move(row(v.geo,2),300);await S.shot('11减弱·拖');await S.up();await S.film('11减弱·松手',[400,460]);await S.go(200);await swipe(600,'11减弱·捋',[300]);await S.go(200);await S.shot('11减弱·错');await S.go(800);await S.shot('11减弱·错后');await sort();await swipe(600,'x',[]);S.full=true;await S.go(100);await S.shot('11减弱·对');await S.tillRead();await S.go(300);await S.shot('11减弱·读');await S.go(1500);await S.shot('11减弱·读');await S.go(1500);await S.shot('11减弱·读');
 } else if(mode==='keys'){
  S.notes={a1:await S.aria()};S.zero();const P=S.P;const press=async(k)=>{if(P)await S.page.evaluate(k=>{const b=document.querySelectorAll('#ph .od-k')[k];b.focus();b.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));},k);else for(const i of [k,k+1]){await S.page.evaluate(i=>[...document.querySelectorAll('#phone [aria-label]')].find(b=>b.getAttribute('aria-label').startsWith('第 '+(i+1)+' 条')||b.getAttribute('aria-label').startsWith('放到第 '+(i+1)+' 条')).click(),i);await S.go(100);S.notes['t'+i]=await S.aria();}};
  await press(0);await S.go(400);S.notes.a2=await S.aria();await S.shot('12读屏·换');
  if(P)await S.page.evaluate(()=>[...document.querySelectorAll('#ph .od-k')].find(b=>/捋/.test(b.textContent)).click());else await S.page.evaluate(()=>[...document.querySelectorAll('#phone [aria-label]')].find(b=>/从头捋/.test(b.getAttribute('aria-label'))).click());
  await S.film('12读屏·自动捋',[1000,1600,2200,3000]);
 }
 S.vib=await S.vibs();
}
duo(o,main);
