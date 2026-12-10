// 原型侧量尺:先 python3 -m http.server -d <prototype-web worktree>/prototype/web 8765,再 NODE_PATH=$(npm root -g) node measure-proto.js → proto.json
const {chromium}=require('playwright');
const LOOKS=['stardust','paper','survival','cyber'];
const OPEN={
 tools:'openTools()', bag:'openBag()', map:'mapPopup()', cast:'cast()', charCard:'charCard()', cluesList:'cluesList()',
 evidence:'evidence()', record:'record()', rewards:'rewards()', settings:'settings()', recap:'recapSheet()', shareCard:'shareCard()',
 hintPop:'(()=>{const st=S.stops.find(s=>(s.n.hints||[]).length)||S.next();st.n.hints=st.n.hints&&st.n.hints.length?st.n.hints:[{text:"x"},{text:"y"}];hintPop(st,null)})()',
 leaveConfirm:'leaveConfirm()', branch:'(()=>{const st=S.stops.find(s=>s.n.kit.type==="branch");sheet(v=>branchView(v,st,()=>{}))})()', station:'openStop(S.next())',
 toast:'toast("已记下，会转给这条线的作者",9000)', gameFull:'(()=>{const k=Object.keys(KIT).find(k=>modeOf(k)==="full");const d=(typeof DEMO!=="undefined"&&DEMO[k])?DEMO[k]():{};fullShell(k,d,"标题",()=>{})})()'
};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1300,height:892}});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://127.0.0.1:8765/mp.html');await p.waitForTimeout(1500);
const out={};
for(const look of LOOKS){
 await p.evaluate(l=>{OVR={style:l,pal:null};startGame(GAMES[0]);},look);await p.waitForTimeout(1500);
 for(const [name,js] of Object.entries(OPEN)){
  await p.evaluate(()=>{clearLayers();document.querySelectorAll('.toast,.popw').forEach(x=>x.remove());});
  try{await p.evaluate(js);}catch(e){out[look+'/'+name]={err:e.message.slice(0,120)};continue;}
  await p.waitForTimeout(1100);
  const m=await p.evaluate(()=>{const ph=document.querySelector('#ph');const P=ph.getBoundingClientRect();const sc=P.width/390;
   const c=[...document.querySelectorAll('.sh,.pop,.toast,.gfull,.sheet,.gk--pop')].filter(e=>e.offsetParent||e.classList.contains('toast')).pop();if(!c)return null;
   const R=c.getBoundingClientRect();const cs=getComputedStyle(c);const f=v=>Math.round(v/sc*10)/10;
   const box={cls:c.className.split(' ').slice(0,3).join('.'),L:f(R.left-P.left),R:f(P.right-R.right),T:f(R.top-P.top),B:f(P.bottom-R.bottom),W:f(R.width),H:f(R.height),radius:cs.borderRadius,pad:cs.padding};
   const body=c.querySelector('.sh__b');if(body){box.bodyPad=getComputedStyle(body).padding;}
   const v=c.querySelector('.sh__v')||(c.classList.contains('gfull')?c:c);
   box.blocks=[...v.children].filter(e=>e.offsetWidth).map(e=>{const r=e.getBoundingClientRect();return [e.className.split(' ')[0]||e.tagName.toLowerCase(),f(r.left-R.left),f(R.right-r.right),f(r.width)]});
   const x=c.querySelector('.sh__x,.pop__x');if(x){const r=x.getBoundingClientRect();box.x=[f(r.left-R.left),f(R.right-r.right),f(r.top-R.top),f(r.width)];}
   return box;});
  out[look+'/'+name]=m;
 }
}
require('fs').writeFileSync(require('path').join(__dirname,'proto.json'),JSON.stringify(out,null,1));console.log('errs',errs.slice(0,8));await b.close();})();
