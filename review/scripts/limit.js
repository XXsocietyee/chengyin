'use strict'
// 限时：真故事页、真 advanced-game。服务器给 deadlineAt，过点再留 5 秒收件（和后端 DEADLINE_GRACE_MS 一样），然后 EXPIRED。
// QROOT=仓库 node limit.js 题,… [情形,…]　时间是测试底座的快表（mount.js 的 SPEED），下面的毫秒都是玩家看到的毫秒
const path=require('path');const X=path.join(process.env.QROOT,'chengyinhub-xcx')
const M=require(path.join(X,'tests/playrun/m7-q/server.js')), base=M.server
const LIM=Number(process.env.LIM)||12000, GRACE=5000; let D={}, slow=0
M.server=(o)=>{ const s=base(o), serve=s.serve; s.serve=(r)=>{ const b=typeof r.data==='string'?JSON.parse(r.data):r.data||{}; if(!r.url.startsWith('/api/play/advanced/')) return serve(r)
  const op=r.url.split('/').pop(), x0=Object.values(s.sessions).find(x=>x.id===String(b.sessionId))
  if(x0&&D[x0.id]&&Date.now()>D[x0.id]+GRACE&&!['FAILED','EXPIRED'].includes(x0.status)&&!x0.segs.every(k=>x0.done[k])){ x0.status='EXPIRED'; x0.canRetry=true; x0.version+=1 }
  const fix=(res)=>{ const v=res&&res.data&&(res.data.view||res.data); if(v&&v.sessionId){ if(b.action==='RETRY'||!D[v.sessionId]) D[v.sessionId]=Date.now()+LIM; v.deadlineAt=D[v.sessionId]; v.serverNow=Date.now(); v.config=Object.assign({},v.config,{timer:{enabled:true,limitSeconds:LIM/1000}}) } return res }
  const w=op==='action'&&b.action!=='RETRY'?slow:0, go=(f,...a)=>w?setTimeout(()=>f(...a),w):f(...a)
  return serve(Object.assign({},r,{success:(x)=>go(r.success,fix(x)),successStatusAbnormal:(x,c)=>go(r.successStatusAbnormal,fix(x),c)})) }; return s }
const si=global.setInterval, K=require(path.join(X,'tests/playrun/m7-q/kit.js')), { open, KINDS }=K, F=Number(/SPEED = [^\d]*(\d+)/.exec(require('fs').readFileSync(path.join(X,'tests/playrun/story-page/mount.js'),'utf8'))[1])
{ const O=global.Date, N=function(...a){ return a.length?new O(...a):new O(O.now()) }; N.prototype=O.prototype; N.now=()=>O.now(); N.now.fast=true; N.UTC=O.UTC; N.parse=O.parse; global.Date=N }   // new Date() 也走快表
global.setInterval=(f,ms,...a)=>si(f,ms/F,...a); const nap=(ms)=>K.sleep(ms/F)
async function run(k,how){ slow=0; D={}; const w=await open({kinds:[k]}); try{ await w.enter(); await w.start(1); const t=()=>w.shell&&w.shell.data.st.time, out=[`${k} ${how}：开`,t()]
  const v=()=>w.shell?w.shell._m.view():{}, acts=()=>w.srv.sent.filter(x=>x[0]==='action').length, end=()=>Object.values(D).pop()
  if(how==='不答'||how==='一亮就按'){ await w.until(()=>w.ph==='read','到点收',9000); out.push('话='+v().reply,'题='+w.shell.data.phase); const n=acts(); w.answer(KINDS[k].right); await nap(200); out.push('到点后再答发出 '+(acts()-n)) }
  if(how.startsWith('卡点')){ slow=2500; await nap(end()-Date.now()-900); w.answer(KINDS[k][how==='卡点交对'?'right':'wrong']); const st=[], t0=Date.now(); while(Date.now()-t0<14000){ const s=w.ph+(v().over?'(收)':'')+' '+(t()||''); if(st[st.length-1]!==s) st.push(s); await nap(40); if(w.ph==='read'&&v().ready) break } out.push(st.join('→'),'话='+v().reply); slow=0; if(how==='卡点交对'&&k!=='story'){ await w.until(()=>w.ph==='read'&&v().ready,'读回复',9000); out.push('版本 passed='+!!w.kit.kit.passed,'能继续='+v().ready,'btn='+v().btn); w.shell.onNext(); try{ await w.until(()=>w.done.has(1),'走完') }catch(e){ return '✗ '+out.concat('点继续没过站','旧面板='+w.old(),'readyForBase='+w.kit.readyForBase).join(' ') } return '✓ '+out.concat('过站').join(' ') } }
  if(how!=='一亮就按') await w.until(()=>w.kit.kit.terminal,'页面重取',9000); await w.until(()=>v().ready,'按钮能按',9000)
  out.push(`到点后 ${((Date.now()-end())/1000).toFixed(1)} 秒按钮亮：${v().btn}，服务器说收了=${!!w.kit.kit.terminal}`); w.shell.onNext(); await nap(1500)
  if(w.ph!=='play'){ const old=w.old(), n=acts(); out.push('按了以后外壳='+(w.ph||'没了'),'旧面板='+old); if(old){ w.page.onPlayKitAction({detail:{type:w.kit.kit.type,action:'submit',detail:{optionId:'b',optionIds:['b']}}}); await nap(600); out.push('旧面板里还能交，发出 '+(acts()-n)+'，过了='+!!w.kit.kit.passed) } return '✗ '+out.join(' ') }
  out.push('重开后钟='+t(),'题='+w.shell.data.phase); if(k==='story') return '✓ '+out.join(' '); await w.give(k,true); await w.go(); await w.until(()=>w.done.has(1),'走完'); return '✓ '+out.concat('做完').join(' ') } finally{ w.close() } }
;(async()=>{ for(const k of process.argv[2].split(',')) for(const h of (process.argv[3]||'不答,一亮就按,卡点交对,卡点交错').split(',')) try{ console.log(await run(k,h)) }catch(e){ console.log('✗',k,h,e.message.slice(0,260)) } process.exit(0) })()
