// 排序、连线、选图、分类第一次答错以后，外壳会不会停在「在等」。QROOT=仓库 node hold.js；stuck 不是 0 就是锁住了
process.env.QFAST='1';process.env.QDPR='0.5';process.env.QFRAME='40';
const Q=require('./qshell.js');
(async()=>{const out={};for(const name of ['order','match','image','sorting'])for(const look of ['stardust','paper','cyber','survival'])for(const reduced of [false,true])for(const gl of [true,false]){Q.reset();Q.mode.gl=gl;const P=Q.page({name,look,how:'dice',reduced});const h=Q.handOf(P),no=Q.ANS[name][1];await Q.go(2600);for(let i=0;i<300&&!P.posts.length;i++){if(i%80===0)await h(P,no);await Q.go(20);}
let v=P.s._hold,hit=0,ev=[];const t0=Q.now();Object.defineProperty(P.s,'_hold',{get:()=>v,set:(x)=>{if(x&&typeof x==='object'){hit++;ev.push('hold@'+(Q.now()-t0));}v=x;}});const st=P.s.onSettle;let stuck=0,box=0;for(let t=0;t<9000;t+=50){await Q.go(50);const d=P.s.data;if(P.ph()==='play'&&d.phase==='judging')stuck++;if(P.s._petBox&&!box)box=t;}
const k=`${name} hold=${hit?1:0} stuck=${stuck}`;(out[k]=out[k]||[]).push(look[0]+(reduced?'减':'')+(gl?'':'平')+' '+ev.join()+' box@'+box);P.kill();}
Object.keys(out).forEach(k=>console.log(k,out[k].join(' | ')));process.exit(0)})();
