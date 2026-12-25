// 点得最急时路线图晚多少、空黑多少。HOLD=结局出来后停多久再点 node artifacts-mem/lag.js 那份chengyinhub-xcx的绝对路径 外观 [每格毫秒=16] [骰子画布晚还] [分包晚到]
const K=require('../chengyinhub-xcx/tests/playrun/last-roll/kit.js'), [,,x,look,frame='16',late='0',pack='0']=process.argv
;(async()=>{ const b=await K.launch(), w=await K.open(b,{look,xcx:x,frame:+frame,pack:+pack})
 await w.call('roll'); await w.run(2600,50)
 if(+late) await w.p.evaluate((ms)=>{ const k=window.STORY.selectComponent('#diceStage').selectComponent('#run-duel'), free=k._free, gate=(f)=>function(){ if(!f) return; if(!this._s){f.call(this);return} if(!this._late){this._late=true; window.SHOT.vt.setTimeout(()=>free.call(this),ms)} }; k._free=gate(free); if(k._strip) k._strip=gate(k._strip) },+late)
 await w.call('cast'); const F=+frame, rows=[]; let r=await w.look(), stop=0, tap0=0, up=0, end=0, leave=0, book=0
 for(let i=0;i<4000;i++){ const before=await w.p.evaluate(()=>{const s=window.STORY.selectComponent('#diceStage')._s;return {landed:s.landed,cast:s.cast}})
  if(before.landed&&!stop){ stop=r.t; await w.p.evaluate(()=>window.SHOT.live.step({tap:[195,700]})).catch(()=>{}) }
  if(r.scene==='duel'&&r.step==='leave'&&!leave) leave=r.t
  if(r.scene==='ending'&&r.step==='last'&&!end) end=r.t; if(end&&r.t-end>=+(process.env.HOLD||0)&&!tap0){ tap0=r.t; await w.tap() }
  await w.run(stop?F:50,stop?F:50); r=await w.look(); if(leave) rows.push(r)
  if(r.what==='路线图'&&!up) up=r.t
  if(r.what==='护照'){ book=r.t; break } if(tap0&&r.t-tap0>40000) break }
 const run=(f)=>{let m=0,n=0,s=0;for(const q of rows){ if(f(q)){n+=F;s+=F;m=Math.max(m,n)}else n=0}return m}
 const empty=run(q=>q.what==='空'), emptyMap=(()=>{let n=0;for(const q of rows) if(q.t>=tap0&&q.what==='空') n+=F;return n})(), push=rows.filter(q=>q.t>=tap0&&q.t<(up||1e9)).map(q=>q.push)
 console.log(JSON.stringify({tree:x.split('/').slice(-2)[0],look,F,late:+late,pack:+pack,停到点:tap0-stop,点到图:up?up-tap0:null,图到护照:book&&up?book-up:null,空黑最长:empty,点后空黑:emptyMap,等时推:push.length>2?[push[0],push[push.length-1]]:push,gl:Math.max(...rows.map(q=>q.gl)),bad:[...new Set(rows.flatMap(q=>q.bad))],said:w.said,errs:w.errs.slice(0,2)}))
 await b.close() })().catch(e=>{console.log(process.argv.slice(2).join(),e.message.slice(0,300));process.exit(1)})
