// #743 自己走一遍：支线题按返回 / 做完、翻回前一章、点图、听读
// ROOT=<检出目录> node review/scripts/23-side-again-pic.js（要带 #743）
const L=require('./lib.js');const {open,opening,walk,roll,again,act,sleep,D,must}=L
const T=async(n,f)=>{try{console.log('好　'+n+'\n      '+(await f()||''))}catch(e){process.exitCode=1;console.log('坏　'+n+'\n      '+e.message.slice(0,400))}}
;(async()=>{for(const rm of [false,true]){const N=rm?'减弱动态 ':'',st=rm?{store:{play_reduced_motion:true}}:{}
await T(N+'支线：做到一半返回，再点接着；做完写的话在正文里；退出重进还在',async()=>{const o=Object.assign({rolls:[15,19,18]},st);let w=await open(o);await opening(w);await walk(w,3);await roll(w,'mid');await sleep(80)
 const go=()=>act(w,'open-question',{where:'side'});go();await w.until(()=>w.scene==='quiz'&&w.stage.c.kids['q-shell'],'题');await sleep(200);const n=w.page.data.chapterParas.length;w.page.openLeaveConfirm();await w.until(()=>w.scene==='story','回故事');must(!w.page.data.leavePop.show,'问离开');await sleep(100);must(D(w).fold!=='in'&&!D(w).veil,'正文还收着 fold='+D(w).fold+' veil='+D(w).veil);must(w.page.data.chapterParas.length===n,'段数变了')
 go();await w.until(()=>w.scene==='quiz'&&w.stage.c.kids['q-shell'],'再开');await sleep(150);let g=0;while(w.scene==='quiz'&&g++<12){await w.tap('q-shell').catch(()=>{});await sleep(150)}
 must(w.scene==='story','题没收，停在 '+w.scene);await sleep(300);must(!D(w).veil,'正文还收着');const s=D(w).side||(D(w).past&&{d:D(w).past.side});must(w.run.side.done,'没做完');must(s&&s.d&&s.d.state==='done','支线那块 '+JSON.stringify(s&&s.d&&s.d.state));const a=JSON.stringify([s.d.answer,s.d.said&&s.d.said.length]);
 w=await again(w,{store:w.kept()});w.page.loadData(true);await sleep(60);if(w.page.data.storyIntro.show)w.page.startStoryIntro();await w.until(()=>w.scene==='story','重进');await sleep(200);const q=D(w).side||(D(w).past&&{d:D(w).past.side});const r='做完 '+a+' 重进 '+(q&&q.d&&q.d.state);must(q&&q.d&&q.d.state==='done',r);
 await walk(w,6);await sleep(200);const p=D(w).past;must(p&&p.d&&p.side,'翻过章以后前几章里没有骰子或支线 '+JSON.stringify(p));w.close();return r+'；到第 '+w.page.data.chapter.id+' 章，前几章里：第 '+p.c+' 章第 '+p.k+' 段，骰子 '+p.d.state+' 支线 '+p.side.state})
}
await T('点图：掷骰的主题第一下就开，普通主题照旧',async()=>{const out=[];for(const dice of [true,false]){const w=await open({dice,topic:dice?1:9,rolls:[15,19,18]});if(dice)await opening(w);else{await w.enter()}const c=[];w.page.openHeroPic=()=>{c.push('开图');return true};w.page._tapSettledAt=Date.now();w.page.onStoryTap({});out.push((dice?'掷骰':'普通')+' 刚停下来就点：'+(c.length?'开':'不开'));w.page._tapSettledAt=0;w.page.onStoryTap({});out.push('再点：'+c.length);w.close()}return out.join('，')})
process.exit()})()
