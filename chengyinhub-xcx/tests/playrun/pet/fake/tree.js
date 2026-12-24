/* 一套「写对了」的最小假实现，只用来证明检查抓得住错：先全过，再一处一处改坏（mutants.js），每处都要被抓到。
   放成字符串，运行时写到临时目录，不进小程序包，也不会被别的门禁当成组件。 */
const fs = require('fs'), path = require('path'), D = 'pages/playrun/components/';
const F = {};
F['run-pet/actor.js'] = `const {CLIP,FADE,frameAt}=require('./clips.js');
function createActor(o){const clock=o.clock,sh=o.sheets;let want='idle',wf=false,fix=null,end=0,cur=null,prev=null,t0=0,f0=0,last={name:null};
const act=(n,ms,x)=>{want=CLIP[n]?n:'idle';wf=!!(x&&x.flip);fix=null;end=ms>0?clock()+ms:0;};
return{act,pose(n,f,x){want=n;wf=!!(x&&x.flip);fix=f;end=0;},get want(){return want;},step(){const now=clock();if(end&&now>=end)act('idle');if(prev&&now-f0>=FADE)prev=null;let t=want;if(sh.failed(t))t='idle';
if(!prev&&(!cur||cur.name!==t||cur.flip!==wf)&&sh.ready(t)){if(cur&&!o.reduced)prev={name:cur.name,frame:last.frame,flip:cur.flip};cur={name:t,flip:wf};t0=f0=now;}
sh.keep([cur&&cur.name,prev&&prev.name,t].filter((n,i,l)=>n&&l.indexOf(n)===i).slice(0,2));
return last=cur?{name:cur.name,frame:fix!=null&&cur.name===want?fix:frameAt(cur.name,now-t0,o.reduced),flip:cur.flip,prev,mix:prev?(now-f0)/FADE:1}:{name:null};}};}
module.exports={createActor};`;
F['run-pet/sheets.js'] = `function createSheets(o){const all=new Map(),bad=new Set();const drop=e=>{e.im.onload=e.im.onerror=null;e.im.src='';};
const open=(n,k)=>{const im=o.loader(),e={im,ok:false};all.set(n,e);im.onload=()=>{e.ok=true;};im.onerror=()=>{drop(e);all.delete(n);k?bad.add(n):open(n,1);};im.src=o.resolve(o.pet,n,o.tier);};
return{keep(l){all.forEach((e,n)=>{if(!l.includes(n)){all.delete(n);drop(e);}});l.forEach(n=>{if(!all.has(n)&&!bad.has(n))open(n,0);});},ready:n=>!!(all.get(n)&&all.get(n).ok),get:n=>all.get(n)&&all.get(n).ok?all.get(n).im:null,failed:n=>bad.has(n),clear(){all.forEach(drop);all.clear();}};}
module.exports={createSheets};`;
F['run-pet/painter.js'] = `const {CLIP}=require('./clips.js');
function layer(c,im,l,h,a){const w=im.width/8,g=im.height/Math.ceil(CLIP[l.name].n/8),W=h*w/g;c.save();if(l.flip)c.scale(-1,1);c.globalAlpha=a;c.drawImage(im,l.frame%8*w,Math.floor(l.frame/8)*g,w,g,-W/2,-h,W,h);c.restore();}
function paint(c,s,sh,r,o){const im=s.name&&sh.get(s.name);if(!im)return false;c.save();c.translate(r.x,r.y-(o&&o.hop||0)*r.tall);const p=s.prev&&sh.get(s.prev.name);if(p)layer(c,p,s.prev,r.tall,1-s.mix*s.mix);layer(c,im,s,r.tall,p?Math.min(1,s.mix*1.4):1);
if(o&&o.dark)layer(c,im,s,r.tall,.01);c.restore();return true;}
module.exports={paint};`;
F['run-pet/mover.js'] = `const {heading}=require('./space.js');
function createMover(o){const v=o.view;let p={...o.at},j=null,look={act:'walkf',flip:false},lt=0;const Z=n=>3015/(v.tall*n),W=q=>({x:q.x*v.w/2*Z(q.near)/603,z:Z(q.near)}),G=q=>({x:q.x*603/q.z/(v.w/2),near:3015/(v.tall*q.z)});
const fin=k=>{const q=j;j=null;if(q)q.f(k);};
return{to(g){fin(false);g={x:g.x,near:g.near};if(o.reduced){p=g;return Promise.resolve(true);}lt=o.clock();const a=W(p),b=W(g);look=heading(b.x-a.x,a.z-b.z);return new Promise(f=>{j={g,b,f};});},
step(){const n=o.clock(),h=(n-lt)/1000;lt=n;if(j){const a=W(p),dx=j.b.x-a.x,dz=j.b.z-a.z,d=Math.hypot(dx,dz),s=20*h;if(d<=s){p=j.g;fin(true);}else p=G({x:a.x+dx/d*s,z:a.z+dz/d*s});}return{...p,moving:!!j,...look};},at:()=>({...p}),place(q){fin(false);p={...q};},stop(){fin(false);}};}
module.exports={createMover};`;
F['run-pet/pets.js'] = `const PETS={peng:{name:'阿蓬'},douya:{name:'豆芽'},gudu:{name:'咕嘟'},mashu:{name:'麻薯'},mian:{name:'绵绵'}};
const LINES={ok:['我就知道你行。','你动脑，我带路。'],ok2:['这下对了。'],bad:['换一个试试？'],hint:'我闻到一条线索',one:'HP 只剩 1 了，慢慢来。',open:'我叫{pet}。路我熟。'};
module.exports={PETS,LINES};`;
/* 两个组件共用一份 */
F['run-pet/core.js'] = `const {createActor}=require('./actor.js'),{createSheets}=require('./sheets.js'),{createMover}=require('./mover.js'),{paint}=require('./painter.js'),space=require('./space.js'),{LINES}=require('./pets.js');
module.exports=function(kind){return{properties:{pet:{type:String,value:'peng'},show:Boolean,look:String,pal:String,reduced:Boolean,mode:{type:String,value:kind==='pet'?'corner':'duel'},data:{type:Object,value:{}}},data:{line:'',hintTap:false},
observers:{show(v){this.up&&(v?this.start():this.stop());}},lifetimes:{attached(){this.up=1;this.data.show&&this.start();},detached(){this.dead=1;this.stop();}},pageLifetimes:{hide(){this.stop();},show(){this.data.show&&this.start();}},
methods:{
start(){if(this.on)return;this.on=1;const no=this.no=(this.no||0)+1;this.createSelectorQuery().select('#c').fields({node:true,size:true}).exec(r=>{if(!this.on||no!==this.no||!r[0])return;const cv=this.cv=r[0].node;const w=390,h=844,k=Math.min(2,1365/h);cv.width=w*k;cv.height=h*k;this.k=k;this.c=cv.getContext('2d');const clock=()=>Date.now();
this.sheets=createSheets({loader:()=>cv.createImage(),resolve:(p,n,t)=>'https://img.invalid/'+p+'/'+n+'@'+t+'.webp',pet:this.data.pet,tier:kind==='pet'?'small':'stage'});this.actor=createActor({clock,sheets:this.sheets,reduced:this.data.reduced});this.v=space.view(this.data.mode,w,h);this.mover=createMover({view:this.v,at:(this.data.data||{}).pos||{x:0,near:.6},clock,reduced:this.data.reduced});this.hidden=this.data.mode==='quiz';this.dy=0;this.up2=0;this.sh={};this.loop();});},
loop(){if(!this.on)return;this.draw();this.raf=this.cv.requestAnimationFrame(()=>this.loop());},
draw(){const m=this.mover.step();if(this.data.line){const q=this.spot();if(q!==this.data.sayAt)this.setData({sayAt:q});}if(m.moving!==this.was){this.was=m.moving;this.actor.act(m.moving?m.act:'idle',0,{flip:m.moving&&m.flip});}const s=this.actor.step();const now=Date.now();let hop=0;if(this.h){const u=(now-this.h.t)/420;if(u>=1)this.h=null;else hop=Math.sin(u*Math.PI)*.18;}
const key=JSON.stringify([m.x,m.near,s,hop,this.hidden,this.sh]);if(key===this.key)return;this.key=key;const c=this.c;c.setTransform(this.k,0,0,this.k,0,0);c.clearRect(0,0,390,844);if(this.hidden)return;paint(c,s,this.sheets,this.rect(m),{hop,dark:this.sh.dark});},
spot(){const b=this.box(),w=Math.min(170,(this.saying||'').length*15+30),W=wx.getWindowInfo().windowWidth/390,l=Math.max(8,Math.min(382-w,b.x-w/2)),above=b.top-60>0;return 'left:'+(above?l:b.x>195?8:Math.max(8,382-w))*W+'px;top:'+Math.max(8,above?b.top-60:0)+'px;width:'+w*W+'px;height:44px';},
rect(p){return space.toScreen(this.v,p);},
clean(){(this.ts||[]).forEach(clearTimeout);this.ts=[];(this.ps||[]).forEach(f=>f(false));this.ps=[];},
stop(){if(!this.on)return;this.on=0;this.clean();if(this.cv)this.cv.cancelAnimationFrame(this.raf);if(this.mover){this.mover.stop();this.sheets.clear();}this.key=0;this.dead||this.hush();},
later(ms,f){(this.ts=this.ts||[]).push(setTimeout(f,ms));},play(f){return new Promise(r=>{(this.ps=this.ps||[]).push(r);f(v=>r(v));});},
act(n,ms){this.actor.act(n,ms);},pose(n,f,x){this.actor.pose(n,f,x);},to(q){return this.mover?this.mover.to(q):Promise.resolve(false);},put(q){this.mover.place(q);this.was=false;},shade(o){this.sh=o;},at(){return this.mover.at();},
box(){const r=this.rect(this.at());return{x:r.x,top:r.y-r.tall,bottom:r.y,h:r.tall,w:r.tall*.56};},
say(t,o){this.saying=t;this.setData({sayAt:this.mover?this.spot():'',line:t,tapSay:!!(o&&o.tap)});clearTimeout(this.st);if(o&&o.ms)(this.ts=this.ts||[]).push(this.st=setTimeout(()=>this.hush(),o.ms));},hush(){this.setData({line:'',tapSay:false});},hop(){if(!this.data.reduced)this.h={t:Date.now()};},squash(){},lean(){},
enter(){this.hidden=false;return this.play(r=>this.later(this.data.reduced?0:500,()=>{r(true);this.triggerEvent('done');}));},leave(){return this.play(r=>this.later(this.data.reduced?0:500,()=>{this.hidden=true;r(true);this.triggerEvent('done');}));},tuck(){},
good(o){this.gone();return this.play(r=>{this.hidden=false;this.actor.act('walk',700);this.later(700,()=>{if(o.first){this.actor.act('cheer',2600);this.say(o.line||LINES.ok[0]);this.hop();this.later(620,()=>this.hop());}else{this.actor.act('talk',1700);this.say(o.line||LINES.ok2[0]);}this.later(2600,()=>r(true));});});},
bad(o){this.gone();return this.play(r=>{this.later(400,()=>{this.hidden=false;this.actor.act('sad');this.say(o.line||(o.hp===1?LINES.one:o.hint?LINES.hint:LINES.bad[0]));if(o.hint)this.setData({hintTap:true});this.later(o.hint?7000:2700,()=>{this.gone();r(true);});});});},
gone(){this.clean();this.hidden=true;this.key=0;this.actor.act('idle');this.setData({hintTap:false});this.hush();this.draw();},
onPet(){if(this.data.hintTap){this.setData({hintTap:false});this.triggerEvent('act',{type:'pet.hint'});}else this.triggerEvent('act',{type:'pet.tap'});},onSay(){this.data.tapSay&&this.triggerEvent('act',{type:'pet.say.tap'});}
}};};`;
F['run-pet/index.js'] = `Component(require('./core.js')('pet'));`; F['run-ground/index.js'] = `Component(require('../run-pet/core.js')('ground'));`;
F['run-pet/index.wxml'] = `<view wx:if="{{show}}" class="rp"><canvas type="2d" id="c" class="rp__c"/><view wx:if="{{line}}" class="rp__say" style="{{sayAt}}" catchtap="onSay">{{line}}</view><view class="rp__hit" bindtap="onPet"/></view>`;
F['run-ground/index.wxml'] = F['run-pet/index.wxml'] + ''; F['run-ground/index.wxml'] = F['run-ground/index.wxml'].replace('</view>\n', '');
F['run-pet/index.json'] = F['run-ground/index.json'] = `{"component":true,"usingComponents":{}}`; F['run-pet/index.wxss'] = F['run-ground/index.wxss'] = `.rp{position:absolute}.rp__say{max-width:200px;font-size:15px}`;
function build(to, real, patch, add) { fs.mkdirSync(path.join(to, D), { recursive: true }); const all = { ...F, ...require('./mode.js'), ...add }; for (const f of ['run-pet/clips.js', 'run-pet/space.js']) all[f] = fs.readFileSync(path.join(real, D, f), 'utf8');
  for (const p of patch || []) { if (all[p.file] == null || !all[p.file].includes(p.from)) throw new Error('反例对不上：' + p.file + ' 里没有 ' + p.from); all[p.file] = all[p.file].replace(p.from, () => p.to); }
  for (const f in all) { const t = f.startsWith('/') ? path.join(to, f) : path.join(to, D, f); fs.mkdirSync(path.dirname(t), { recursive: true }); fs.writeFileSync(t, all[f]); } return to; }
module.exports = { F, build };
