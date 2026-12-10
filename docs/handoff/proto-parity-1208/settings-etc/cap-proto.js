const {chromium}=require('playwright');const fs=require('fs');
const [,,WEB,SD,OUT]=process.argv;fs.mkdirSync(OUT,{recursive:true});
const T=fs.readFileSync(SD+'/three/package/build/three.min.js','utf8');
const LOOKS={stardust:'9914601',paper:'9913301',survival:'9914001',cyber:'9914301'};
const STATES=[
 ['read',`S.opened=true;openChapter()`,2500],
 ['tools',`openTools()`,900],
 ['settings',`settings()`,900],
 ['bag',`openBag()`,900],
 ['record',`record()`,900],
 ['clues',`cluesList()`,900],
 ['evidence',`evidence()`,900],
 ['rewards',`rewards()`,900],
 ['hints',`hintsList()`,900],
 ['cast',`cast()`,900],
 ['quit',`leaveConfirm()`,900],
 ['map',`mapPopup()`,1500],
 ['walk',`openWalk()`,1500],
 ['share',`shareCard()`,900],
];
(async()=>{const b=await chromium.launch();const man=[];
for(const [look,id] of Object.entries(LOOKS)){
 const p=await b.newPage({viewport:{width:390,height:844}});
 await p.route('**/three.min.js',r=>r.fulfill({body:T,contentType:'application/javascript'}));
 const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+WEB+'/mp.html');await p.waitForTimeout(1200);
 await p.evaluate(id=>{startGame(GAMES.find(g=>g.id===id),true);panelPaint&&panelPaint();},id);
 for(const [name,code,wait] of STATES){
  try{
   if(name!=='read') await p.evaluate(()=>{document.querySelectorAll('.sheetw,.popw,.walk,.mpop,.pvpop').forEach(x=>x.remove()); if(S) S._sheetOpen=false;});
   await p.evaluate(c=>{eval(c)},code);
   if(process.env.STRIP && name!=='read'){for(let i=0;i<6;i++){await p.waitForTimeout(80);await p.screenshot({path:`${OUT}/${look}-${name}-strip${i}.png`});}}
   await p.waitForTimeout(wait);
   await p.screenshot({path:`${OUT}/${look}-${name}.png`});man.push({look,name,ok:true});
  }catch(e){man.push({look,name,ok:false,err:String(e).slice(0,200)});}
 }
 man.push({look,errs:errs.slice(0,5)});await p.close();}
fs.writeFileSync(OUT+'/manifest.json',JSON.stringify(man,null,1));console.log(JSON.stringify(man.filter(m=>!m.ok||m.errs&&m.errs.length)));await b.close();})();
