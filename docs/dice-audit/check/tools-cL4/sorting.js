const {duo}=require('./lib.js');const [look,mode='main',pal='default']=process.argv.slice(2);
const three=mode==='three'||mode==='second',I=[['写着名字的课本',0],['磨花了的硬币',1],['绣着地址的手帕',0],['单只的旧手套',three?2:1]],B=three?['找得到','找不到','说不准']:['找得到','找不到'];
const web={k:'sorting',q:'哪些还找得到主人？',b:B,o:I,ok:'手帕上绣的是阿禾的地址：河对岸，十七号。',no:'有一件放错了边。',h:['看看有没有写字。']};
const o={name:`sorting-${look}-${mode}`,kind:'sorting',look,pal,web,reduced:mode==='reduced',nogl:mode==='nogl',mini:{name:'sorting',no:web.no,opt:{kit:{bins:B.map((l,i)=>({id:'b'+(i+1),label:l}))},answer:{cats:B.map((_,i)=>'b'+(i+1)),placement:Object.fromEntries(I.map((x,i)=>['i'+(i+1),'b'+(x[1]+1)]))}}}};
async function main(S){
 if(mode==='nogl'&&S.P){await S.go(1500);S.zero();for(let i=0;i<5;i++){await S.shot('56没显卡');}return;}
 let v=await S.wait(v=>v.geo&&v.st);S.zero();S.t0-=v.age*1000;
 const cls=r=>I.find(x=>x[0]===r[0].replace(/\n/g,''))[1];
 const line=async(bad)=>{const q=await S.peek(),P=[q.tip.slice()];q.rows.forEach((r,k)=>{if(k<q.lock)return;const ok=cls(r)===q.round?1:-1,sd=k===bad?-ok:ok,x=r[3]+sd*(r[4]/2+25);P.push([x,r[1]-4],[x,r[2]+4]);});P.push([P[P.length-1][0],q.rows[q.rows.length-1][2]+60]);return P;};
 const walk=async(P,ms,tag,cuts=[])=>{let L=[0];for(let i=1;i<P.length;i++)L[i]=L[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);const n=L.length-1;S.zero();await S.down(P[0]);let c=0;for(let i=1;i<=n;i++){await S.move(P[i],Math.max(16,ms*(L[i]-L[i-1])/L[n]));if(cuts.includes(i))await S.shot(tag);}await S.up();};
 const pull=async(ms,dist,tag,every)=>{S.zero();await S.down([200,430]);const n=every?Math.floor(ms/every):1;for(let i=1;i<=n;i++){await S.move([200+Math.min(170,dist*i/n),430+Math.max(0,dist*i/n-170)],ms/n);if(every)await S.shot(tag);}};
 if(mode==='idle'){S.notes=[];let was=0;while(S.T-S.t0<21000){await S.go(48);const q=(await S.peek()).rows[0][5];if(q!==was)S.notes.push([Math.round(S.T-S.t0),q]);was=q;}return;}
 if(mode==='main'){
  await S.film('41开场',[100,250,420,700]);S.i0=v;await S.film('42自己绕',[2300,2900,3400,3900,4600,5400,6000,6500,7200,8500,10300,11000]);
  await S.go(200);await S.wait(v=>true);{const P=await line(3);await walk(P,1500,'43划',[1,2,3,4,5,6,7,8,9]);S.zero();await S.film('43划·松手',[80,300,700]);}
  await S.go(300);await pull(1000,230,'44分错·拉',125);await S.up();S.zero();await S.film('44分错·以后',[100,300,500,700,900,1200]);S.zero();S.t0-=1200;await S.film('45答错宠物',[1800,2200,2500,2700,2900,3200,3800]);
  await S.go(900);{const P=await line(-1);await walk(P,500,'x');}await S.go(500);
  {const q=await S.peek();S.zero();const r=q.rows[3],p=[r[3]+r[6],(r[1]+r[2])/2];await S.click(p);await S.film('46点一句',[120,400,700]);await S.click([r[3]+(await S.peek()).rows[3][6],p[1]]);await S.go(600);await S.shot('46点一句·再点回');}
  await S.go(300);await pull(900,230,'47分开·拉',150);S.zero();await S.up();S.full=true;await S.wait(v=>v.st==='done');S.zero();await S.film('48分开了',[100,300,500,700,900,1100,1350,1700]);await S.tillRead();S.zero();await S.film('49对后宠物',[200,900,1600,2300,3200]);
 } else if(mode==='tug'){
  await S.go(1200);await walk(await line(3),900,'x');await S.go(400);await pull(1000,230);await S.up();await S.wait(v=>v.st==='held'||v.st==='back');S.zero();await S.film('55跟着拽',[1500,1750,2000,2200,2300,2400,2500,2600,2700,2800,2900,3000,3150,3400]);
 } else if(mode==='three'){
  await S.go(1200);await walk(await line(-1),900,'50三类·第一轮',[9]);await S.go(400);await pull(800,240);await S.up();await S.wait(v=>v.st==='done');S.zero();await S.film('50三类·第一轮完',[600,1400,1800,2000,2300]);await S.wait(v=>v.round===1&&v.st==='draw');await S.go(700);await S.click((await S.peek()).tip);await S.go(100);await walk(await line(-1),700,'x');await S.go(400);await S.shot('50三类·第二轮');await pull(800,240);await S.up();S.full=true;await S.wait(v=>v.st==='done');S.zero();await S.film('51拼一整张',[900,1500,1900,2200,2600]);await S.tillRead();await S.go(600);await S.shot('51拼一整张·读');
 } else if(mode==='lines'){
  await S.go(1200);S.notes={bad:await S.say('bad',3)};await walk(await line(-1),700,'x');await S.go(400);await pull(800,240);await S.up();await S.tillRead();await S.go(5000);S.notes.ok=await S.say('ok',3);S.notes.ok2=await S.say('ok2',2);
 } else if(mode==='first'){
  await S.go(1200);await walk(await line(-1),900,'x');await S.go(400);await pull(800,240);await S.up();S.full=true;await S.tillRead();S.zero();await S.film('52一次对',[300,900,1500,1900,2500,3300]);
 } else if(mode==='second'){
  await S.go(1200);await walk(await line(-1),900,'x');await S.go(400);await pull(800,240);await S.up();await S.wait(v=>v.st==='done');await S.wait(v=>v.round===1&&v.st==='draw');await S.go(700);await walk(await line(-1),700,'57第二轮第一笔',[3]);await S.go(300);await S.shot('57第二轮第一笔·松手');await walk(await line(-1),700,'57第二轮第一笔·再划',[3]);await S.go(300);await S.shot('57第二轮第一笔·再划完');
 } else if(mode==='nogl'){
  await S.go(1200);await S.shot('56没显卡·打开');await walk(await line(-1),900,'56没显卡',[6]);await S.go(400);await pull(800,240);await S.shot('56没显卡·拉');await S.up();S.full=true;await S.tillRead();await S.go(300);await S.shot('56没显卡·完');await S.go(1500);await S.shot('56没显卡·读');
 } else if(mode==='reduced'){
  S.zero();await S.shot('53减弱·打开');await S.go(3000);await S.shot('53减弱·不动');await walk(await line(3),400,'53减弱·划',[6]);await S.go(60);await S.shot('53减弱·划完');await pull(500,230,'53减弱·拉',250);await S.up();await S.go(500);await S.shot('53减弱·错后');await walk(await line(-1),300,'x');await pull(500,230);await S.up();S.full=true;await S.go(120);await S.shot('53减弱·对');await S.tillRead();await S.go(300);await S.shot('53减弱·读');await S.go(1500);await S.shot('53减弱·读');await S.go(1500);await S.shot('53减弱·读');
 } else if(mode==='keys'){
  await S.go(1200);S.notes={a1:await S.aria()};const press=async(t)=>S.page.evaluate(([x,t])=>{const e=[...document.querySelectorAll(x+' button,'+x+' [aria-label]')].find(e=>(e.getAttribute('aria-label')||e.innerText).startsWith(t));if(!e)return 'none';e.click();return 'ok';},[S.P?'#ph':'#phone',t]);
  S.zero();const R=[];for(const i of [0,1,2,3]){R.push(await press(I[i][0]));await S.go(200);if(cls([I[i][0]])!==0){}const r=(await S.peek()).rows[i];if((r[5]>0)!==(I[i][1]===0)){R.push(await press(I[i][0]));await S.go(200);}}S.notes.r=R;await S.go(300);S.notes.a2=await S.aria();await S.shot('54读屏·换好边');S.notes.p=await press('分开');await S.film('54读屏·分开',[S.T-S.t0+400,S.T-S.t0+900,S.T-S.t0+1800]);
 }
 S.vib=await S.vibs();}
duo(o,main);
