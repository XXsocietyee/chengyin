const {duo}=require('./lib.js');const [look,mode='main',pal='default']=process.argv.slice(2);
const A=['屋里太安静了','夜里看不成书','信写好了，寄不出去','那句话只录过一遍'],B=['收音机','台灯','邮票','录音带'];
const extra=mode==='extra'||mode==='low',no=mode==='long'?'再看看他少了什么。簿子上记着他说的话，一句一句对着找，别急，慢慢来，先把最像的那一对放在一起，再去看剩下的几样东西各是谁的，灯还亮着，不着急。'.slice(0,90):'再看看他少了什么。';
const web={k:'match',q:'他们各丢了什么？',o:A.map((a,i)=>[a,B[i]]),x:mode==='low'?['登记簿','雨伞','一条很长很长的红围巾，边上绣着一个看不清的字，像是谁的名字']:extra?['登记簿']:[],ok:'最后一个就是她。簿子上记着名字：阿禾。',no,h:['先看最安静的那一间。'],ord:mode==='low'?[2,0,4,3,1,5,6]:extra?[2,0,4,3,1]:[2,0,3,1]};
const T=B.concat(mode==='low'?['登记簿','雨伞','一条很长很长的红围巾，边上绣着一个看不清的字，像是谁的名字']:extra?['登记簿']:[]);
const o={name:`match-${look}-${mode}`,kind:'match',tree:'m53',look,pal,web,reduced:mode==='reduced',mini:{name:'match',no,patch:{no},opt:{kit:{right:web.ord.map(i=>({id:'r'+(i+1),label:T[i]}))}}}};
async function main(S){
 // 两边 s[0]：网页是答案号，小程序是摆放号
 const ans=(id)=>S.P?id:web.ord[id];
 let v=await S.wait(v=>v.geo&&v.st);S.zero();S.t0-=v.age*1000;
 const top=S.P?v.geo.top:await S.page.evaluate(()=>{const k=SHOT.live.kid();return k.top+k.r.y;});
 const pt=async(s,dx=0)=>{const q=await S.peek();return [300+s[1],(S.P?q.geo.top:top)+(s[2]+q.geo.H/2)*(q.sc||1)];};
 const find=async(i)=>(await S.peek()).s.find(s=>ans(s[0])===i);
 const push=async(i,k,near)=>{const s=await find(i),p=await pt(s),H=(await S.peek()).geo.H;const yt=p[1]+(k*H-s[2]);await S.down(p);await S.move([p[0],yt],240);await S.move([p[0]-(s[1]-9),yt],120);if(near){await S.go(160);await S.shot(near);}await S.move([p[0]-34,yt],120);};
 const idle=async()=>S.wait(v=>v.s.every(s=>s[6]!=='no'));
 if(mode==='idle'){S.notes=[];let was=false;while(S.T-S.t0<21000){await S.go(48);const q=(await S.peek()).s.sort((a,b)=>a[2]-b[2])[0][1]<13;if(q!==was&&S.T-S.t0>1200)S.notes.push([Math.round(S.T-S.t0),q?'探':'回']);was=q;}return;}
 if(mode==='main'||mode==='extra'){
  await S.film('21开场',[150,350,550,650,720,800,900,1000,1200,1600]);await S.film('22自己探',[2200,2280,2360,2480,2600,2800,3100,7600,7700,7900]);
  await S.go(700);S.zero();await S.down(await pt(await find(1)));await S.film('23拖·按下',[100]);{const s=S.p;await S.move([s[0]-3,s[1]-40],160);await S.shot('23拖·拎起');}{const q=await S.peek(),s=await find(1);}
  await S.up();await S.go(700);
  S.zero();await push(1,0,'23拖·靠近');S.zero();await S.film('24不对·按着',[60,160,300,440,600,760]);await S.up();S.zero();await S.film('24不对·松手',[60,140,260,420,700,1000,1500,2100,2900]);
  await idle();await S.go(900);await push(0,0);S.zero();await S.up();await S.film('25对',[60,200,340,480,600,800,1000,1300,1700,2200]);
  for(const i of [1,2]){await S.go(300);const s=await find(i),p=await pt(s),H=(await S.peek()).geo.H;S.zero();await S.click(p);await S.go(160);if(i===1)await S.shot('26点两下·点右');await S.click([80,p[1]+(i*H-s[2])]);if(i===1)await S.film('26点两下·点左',[500,700,900,1300]);await S.go(1200);}
  S.zero();{const y=top+20;await S.down([70,y]);await S.move([90,y],80);await S.shot('27左边推');await S.up();await S.go(80);await S.shot('27左边推');await S.go(500);}
  await push(3,3);await S.up();S.full=true;await S.wait(v=>v.st==='fin'||v.fin);S.zero();await S.film('28合上',[200,600,900,1100,1300,1500,1800,2100,2500]);await S.tillRead();S.zero();await S.film('29对后宠物',[300,900,1500,2000,2400,2800,3200,3700,4300]);
 } else if(mode==='first'||mode==='firstx'){ // 一次答对：看欢呼后转身
  await S.go(1500);for(const i of [0,1,2,3]){await push(i,i);await S.up();await S.go(1500);}S.full=true;await S.tillRead();S.zero();await S.film('30一次全对',[300,900,1500,2000,2700,3000,3400,3900,4500]);
 } else if(mode==='lines'){
  await S.go(1500);S.notes={bad:await S.say('bad',3)};for(const i of [0,1,2,3]){await push(i,i);await S.up();await S.go(1200);}await S.tillRead();await S.go(5000);S.notes.ok=await S.say('ok',3);S.notes.ok2=await S.say('ok2',2);
 } else if(mode==='low'){
  await S.go(1500);await push(1,0);await S.up();S.zero();await S.film('34底下挤',[1500,2200,3000]);
 } else if(mode==='long'){
  await S.go(1500);await push(1,0);await S.up();S.zero();await S.film('31长话',[300,900,1500,2500,3500,5000]);
 } else if(mode==='reduced'){
  await S.film('32减弱',[100,300]);await push(1,0);await S.go(200);await S.shot('32减弱·错');await S.up();await S.go(100);await S.shot('32减弱·松手');await idle();await S.go(900);for(const i of [0,1,2,3]){await push(i,i);await S.up();await S.go(300);}S.full=true;await S.tillRead();S.zero();await S.film('32减弱·完',[200,900,2000,3500]);
 } else if(mode==='keys'){
  await S.go(1500);if(!S.P)await S.page.evaluate(()=>SHOT.live.kid().setData({reader:true}));await S.go(100);S.notes={a1:await S.aria()};
  const press=async(t)=>S.page.evaluate(([x,t])=>{const e=[...document.querySelectorAll(x+' button,'+x+' [aria-label]')].find(e=>(e.getAttribute('aria-label')||e.innerText).startsWith(t));if(!e)return 'none';e.click();return 'ok';},[S.P?'#ph':'#phone',t]);
  S.zero();S.notes.p1=await press('收音机');await S.go(200);S.notes.a2=await S.aria();await S.shot('33读屏·选');S.notes.p2=await press(S.P?'屋里太安静了':'第 1 行');await S.go(1800);S.notes.a3=await S.aria();await S.shot('33读屏·连上');
 }
 S.vib=await S.vibs();}
duo(o,main);
