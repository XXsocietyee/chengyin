/* 假的宠物模式和一套最小的小游戏（一份规则变出 14 个：先按对三下算赢，按错三下算输） */
const F = {}, IDS = ['turn', 'code', 'strike', 'catch', 'hide', 'toss', 'hop', 'pose', 'fit', 'light', 'watch', 'dice', 'd20', 'ask'];
F['run-pet-mode/games/mini.js'] = `const rnd=s=>{s.seed=(s.seed*16807)%2147483647;return s.seed/2147483647;};
module.exports=id=>({id,start(o){return{id,seed:(o.seed||1)*97+3,t:0,idle:0,touched:0,n:0,miss:0,on:0,reduced:!!o.reduced,over:null};},
input(s0,e){if(s0.over)return s0;if(!/^(btn|down|pick)$/.test(e.type)&&!(e.type==='hold'&&e.on))return s0;const s={...s0,idle:0,touched:1};s.t%1000<500?s.n++:s.miss++;if(s.n>=3)s.over={win:true};else if(s.miss>=3)s.over={win:false};return s;},
step(s0,ms){if(s0.over)return s0;const s={...s0};s.t+=ms;s.idle+=ms;rnd(s);if(s.t>=60000)s.over={win:false,late:true};return s;},
view(s){return{pet:{act:s.miss?'sad':'idle',pos:{x:0,near:.8},n:0},things:[{id:'a',img:'o:clock',x:0,near:.5}],prog:{n:s.n,of:3},bar:0,btn:s.over?null:{text:'按'},hint:!s.over&&(!s.touched||s.idle>=5000)?{kind:'tap',at:[{x:0,near:.5}],u:s.reduced?1:s.t%1400/1400,still:s.reduced}:null,over:s.over,fx:[]};}});`;
IDS.forEach(i => { F['run-pet-mode/games/' + i + '.js'] = `module.exports=require('./mini.js')('${i}');`; });
F['run-pet-mode/games/index.js'] = `const G={};[${IDS.map(i => `require('./${i}.js')`)}].forEach(g=>{G[g.id]=g;});module.exports={get:i=>G[i]||null,list:()=>Object.keys(G)};`;
F['run-pet-mode/lines.js'] = `const SAY={chat:['你走前面，我断后。'],near:['前面有人在放唱片？'],here:['就是这儿！'],dig:['看，我刨到的！'],poke:['痒！'],who:['我叫{pet}。']};module.exports={SAY,all:()=>[].concat(...Object.values(SAY))};`;
F['run-pet-mode/leg.js'] = `const create=()=>({said:{},u:0});function update(m,l){const e=[],said={...m.said};if(!l)return{mem:m,events:e};const once=k=>{if(!said[k]){said[k]=1;e.push({k,say:k});}},at=l.arrived||l.m<=20;if(!at&&l.m<l.m0*.8&&l.m>90)once('chat');if(l.part&&!l.got&&(at||l.m<=l.m0*.55))once('dig');if(!at&&l.m<=90)once('near');if(at)once('here');return{mem:{said},events:e};}
module.exports={create,update};`;
F['run-pet-mode/index.wxml'] = `<view wx:if="{{show}}" class="rm"><run-ground id="pet" show="{{true}}" mode="free" pet="{{pet}}" look="{{look}}" pal="{{pal}}" reduced="{{reduced}}"/><view class="rm__ball {{nudge?'is-demo':''}}"/><view class="rm__story" aria-label="故事" bindtap="close">故事</view><view wx:if="{{line}}" class="rm__say">{{line}}</view><view wx:if="{{can}}" class="rm__part {{nudge?'is-demo':''}}" aria-label="装上去" bindtap="play"/><view wx:if="{{wait}}" class="rm__wait" aria-label="再试一次" bindtap="again"/><view wx:if="{{gift}}" class="rm__gift">{{gift}}</view></view>`;
F['run-pet-mode/index.json'] = `{"component":true,"usingComponents":{"run-ground":"../run-ground/index"}}`; F['run-pet-mode/index.wxss'] = `.rm{position:absolute}`;
F['run-pet-mode/index.js'] = `const L=require('./leg.js'),{SAY}=require('./lines.js'),G=require('./games/index.js');
Component({properties:{pet:{type:String,value:'peng'},show:Boolean,look:String,pal:String,reduced:Boolean,run:{type:Object,value:{}},data:{type:Object,value:{}}},data:{line:'',can:false,wait:false,gift:'',nudge:false},
observers:{show(v){this.up&&(v?this.open():this.shut());},data(){this.on&&this.leg();},run(){this.on&&this.back();}},
lifetimes:{attached(){this.up=1;this.data.show&&this.open();},detached(){this.shut(1);}},
methods:{open(){if(this.on)return;this.on=1;this.mem=L.create();this.ts=new Set();this.leg();const n=()=>{this.setData({nudge:true});this.data.reduced||this.later(1200,()=>this.setData({nudge:false}));this.later(5000,n);};n();},
shut(d){if(!this.on)return;this.on=0;this.ts.forEach(clearTimeout);clearInterval(this.iv);this.iv=0;d||this.setData({line:'',wait:false,gift:'',nudge:false});},
later(ms,f){const t=setTimeout(()=>{this.ts.delete(t);f();},ms);this.ts.add(t);},say(t){const g=this.selectComponent('#pet');g&&g.say(t,{ms:3000});this.setData({line:t});clearTimeout(this.st);this.ts.add(this.st=setTimeout(()=>this.setData({line:''}),500));},
leg(){const l=(this.data.data||{}).leg,r=L.update(this.mem,l);this.mem=r.mem;r.events.forEach((e,i)=>this.later(i*600,()=>this.say(SAY[e.k][0])));this.setData({can:!!(l&&l.play&&(l.arrived||l.m<=20)&&!this.sent)});},
play(){if(this.iv||this.sent)return;const g=G.get(this.data.data.leg.play);let s=g.start({seed:3,w:390,h:844,leg:this.data.data.leg});this.setData({can:false});this.iv=setInterval(()=>{s=g.step(s,50);if(s.over){clearInterval(this.iv);this.iv=0;if(s.over.win)this.send();else this.setData({can:true});}},50);},
send(){this.sent=1;this.sentAt=Date.now();this.setData({wait:true});const l=this.data.data.leg;this.triggerEvent('act',{type:'pet.play',payload:{play:l.play,win:true,stop:l.stop}});},
again(){if(Date.now()-this.sentAt>8000)this.send();},
back(){if(!this.sent||this.got)return;const g=((this.data.run||{}).gifts||[]).find(x=>x.stop===this.data.data.leg.stop);if(!g)return;this.got=1;this.setData({wait:false});if(g.n){this.setData({gift:(g.k==='luck'?'幸运':'提示')+' +'+g.n});this.later(2000,()=>this.setData({gift:''}));}},
close(){this.triggerEvent('done',{anchor:(this.data.data||{}).anchor});}}});`;
for (const d of ['run-pet', 'run-ground', 'run-pet-mode']) F[d + '/demo.js'] = `module.exports={scenes:{a:{},b:{}}};`;
const map = `| 网页元素 | 出处 | 小程序文件 | 做到没有 | 差在哪 |\n|---|---|---|---|---|\n` + [1, 2, 3, 4, 5].map(i => `| 第${i}条 | pet.js ${i} | index.js | 做到 | — |`).join('\n') + `\n| 打字 | pet.js 9 | — | 没做 | 总负责定了不打字，换成点选项 |\n`; ['a', 'b', 'c', 'd'].forEach(x => { F['/tests/playrun/pet/notes/m4-' + x + '-map.md'] = map; });
F['/tools/run-assets/pet-props/list.json'] = JSON.stringify([{ file: 'o-clock.webp' }]);
module.exports = F;
