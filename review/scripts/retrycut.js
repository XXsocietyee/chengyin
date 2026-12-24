'use strict'
// 「重新来过」那一下断网：真故事页 + 真 advanced-game。QROOT=仓库 node retrycut.js [题]
const path=require('path');const X=path.join(process.env.QROOT,'chengyinhub-xcx')
const { open, KINDS, sleep } = require(path.join(X,'tests/playrun/m7-q/kit.js')); const k=process.argv[2]||'choice'
async function run(old){ const w=await open({limit:1,kinds:[k],noShell:false}); try{ await w.enter(); await w.start(1); w.answer(KINDS[k].wrong); await w.until(()=>w.ph==='read'&&w.shell._m.view().ready,'收了')
  if(old){ w.page._quizBack(false); console.log('旧面板出来=',w.old()) }
  let cut=true; w.srv.cut=(r)=>cut&&/advanced\//.test(r.url); const n0=w.srv.sent.length
  const press=()=>{ if(old) w.page.onPlayKitAction({detail:{type:w.kit.kit.type,action:'retry',detail:{}}}); else w.shell.onNext() }
  press(); await sleep(500); cut=false; const g=w.game.data
  console.log(old?'旧面板':'新外壳','断网后：unknown',g.unknown,'可原样重发',g.originalRetryable,'提示:',g.unknownText)
  for(let i=1;i<=3;i++){ const t0=Date.now(); while(!old&&w.ph==='read'&&!w.shell._m.view().ready&&Date.now()-t0<20000) await sleep(50); press(); await sleep(400); console.log(' 网好了再点第',i,'次：外壳=',w.ph,'发出去',w.srv.sent.slice(n0).map(x=>x[0]+':'+(x[1].action||'')).join(','),'unknown',w.game.data.unknown); if(w.ph==='play')break }
  if(w.ph!=='play'){ if(!old){ w.shell.onClose(); await sleep(300); console.log(' 按返回以后：外壳=',w.ph,'题面=',!!w.kit.kit); w.card(1); await sleep(1500); console.log(' 再点开：外壳=',w.ph||'没有','旧面板=',w.old(),'unknown',w.game.data.unknown,'发',w.srv.sent.slice(n0).map(x=>x[0]+':'+(x[1].action||'')).join(',')) } }
 }finally{w.close()} }
(async()=>{ try{ await run(process.argv[3]==='old') }catch(e){console.log('✗',e.message.slice(0,400))} process.exit(0) })()
