import {open,out} from './base.mjs'; const {b,p,tick}=await open(+(process.argv[3]||2)); const tag=process.argv[3]||'2';
const Yd=()=>p.evaluate(()=>[DICE.cur.die.body.m.position.y,DICE.cur.die.at().y]);let k=0,q=await Yd(),pr;do{pr=q;await tick(null,50);q=await Yd()}while(k++<90&&(q[0]>1.632||Math.abs(q[1]-pr[1])>.05||Math.abs(q[1]-608)>1));console.log('停稳',k,q);await tick(null,.01);console.log(await p.evaluate(()=>{const c=DICE.cur,X=c.X,m=c.die.body.m,g=new X.T3.Group(),k=.7538,P=m.parent;g.scale.setScalar(k);g.position.set(m.position.x*(1-k),0,m.position.z*(1-k));P.add(g);g.add(m);return k}));await tick(null,.01);
await p.screenshot({path:out+'/now@3.png'});
await p.addStyleTag({content:'html,body,.stage,#ph,#ph>.scr,.dz,.dz__pm{background:transparent!important;background-image:none!important} html{background:transparent!important}'});
const mode=async m=>{await p.evaluate(m=>{window.__m=m;const X=DICE.cur.X,sc=X.sc,B=[DICE.cur.die.body.m,DICE.cur.rival.body.m];
 if(!window.__lst)window.__lst=(()=>{const l=[];sc.traverse(q=>{if(q.isMesh||q.isPoints)l.push([q,q.visible])});return l})();
 const under=q=>{for(let e=q;e;e=e.parent)if(B.includes(e))return 1;return 0};
 __lst.forEach(([q,v])=>{const pet=q.renderOrder>=10&&q.renderOrder<11,die=under(q),glow=q.renderOrder===-2&&q.material.type==='ShaderMaterial';q.material&&[].concat(q.material).forEach(t=>t.visible=!!(m==='pet'?pet:m==='dice'?die:m==='glow'?glow:m==='arrow'?q.renderOrder===8:false))});
 const c=document.querySelector('.pm__3d');c.style.visibility=m==='text'?'hidden':'visible';
 let st=document.getElementById('__s');if(!st){st=document.createElement('style');st.id='__s';document.head.append(st)}
 st.textContent='#ph::before,#ph::after,#ph *::before,#ph *::after{content:none}'.slice(0,0)+'html *{visibility:hidden!important}'+(m==='text'?'#ph .pm__bub,#ph .pm__bub *,#ph .dz__lead,#ph .dz__lead *,#ph .tophd,#ph .tophd *,#ph .sb,#ph .sb *,#ph>.cap,#ph>.cap *{visibility:visible!important}':'#ph .pm__3d{visibility:visible!important}');
 },m);await tick(null,.01);await p.screenshot({path:`${out}/${m}@${tag}.png`,omitBackground:true})};
const fs=await import('fs');const geo=await p.evaluate(()=>{const c=DICE.cur,X=c.X,A=X.fw(),R=X.rt();return [c.die,c.rival].map(k=>{const m=k.body.m;m.updateWorldMatrix(true,false);const a=m.geometry.attributes.position,o=[];const v=m.position.clone();const seen=new Set();for(let i=0;i<a.count;i++){v.set(a.getX(i),a.getY(i),a.getZ(i)).applyMatrix4(m.matrixWorld);const x=v.x-X.ct[0],z=v.z-X.ct[1],q=[x*R[0]+z*R[1],x*A[0]+z*A[1],v.y].map(n=>+n.toFixed(3)),s=q.join();if(!seen.has(s)){seen.add(s);o.push(q)}}return o})});fs.writeFileSync(out+'/dice.json',JSON.stringify(geo));
for(const m of ['pet','dice','arrow','text'])await mode(m);
await b.close();
