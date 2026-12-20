// 小程序侧量尺:把真实 WXML/WXSS(rpx→px,390 宽)按组件挂进 shadow DOM,在 Chromium 里量每张卡。用法:NODE_PATH=$(npm root -g) node measure-mp.js → mp.json
const {chromium}=require('playwright');
const LOOKS=['stardust','paper','survival','cyber'];
const rows=(n)=>Array.from({length:n},(_,i)=>({a:String(i+1),t:'第 '+(i+1)+' 站 · 一个地方',d:'一句说明'}));
const DROWS=`<view class="drow"><view class="dic pic pic--gift"></view><view class="dcopy"><text class="dt">各站奖励</text><text class="ds">已完成 0 站</text></view><view class="darr"></view></view>
<view class="drow"><view class="dcopy"><text class="dt">人物表</text><text class="ds">这条线上的人</text></view><view class="darr"></view></view>
<view class="tsh-shelf"><view class="drow"><view class="dic pic pic--gear"></view><view class="dcopy"><text class="dt">动态效果</text><text class="ds">正常播放</text></view><view class="dsw is-on"><view class="dsw-i"></view></view></view></view>`;
const CASES={
 tools:{p:'pages/play/components/tools-sheet/index',props:{show:true,title:'一猫三主',prefs:[]},slot:DROWS,hostCls:'tsh-host'},
 settings:{p:'pages/play/components/tools-sheet/index',props:{show:false,settingsOn:true,prefs:[{key:'a',label:'动态效果',sub:'章节开场与背景动画',on:true},{key:'b',label:'大字号',sub:'阅读文字放大一档',on:false},{key:'c',label:'角色语音',sub:'x 开口说话',on:true},{key:'d',label:'背景音乐',sub:'主题配乐',on:false}]}},
 cast:{p:'pages/play/components/list-sheet/index',props:{show:true,kicker:'人物表',title:'这条线上的人',_rows:rows(2),_has:true,ok:'好的'}},
 cluesList:{p:'pages/play/components/list-sheet/index',props:{show:true,kicker:'本局线索',title:'你已经知道的',_rows:[],_has:false,empty:'完成站点后，答案和选择会记在这里。',ok:'好的'}},
 record:{p:'pages/play/components/list-sheet/index',props:{show:true,kicker:'我的游玩记录',title:'一猫三主',_rows:rows(4),_has:true,ok:'好的'}},
 rewards:{p:'pages/play/components/list-sheet/index',props:{show:true,kicker:'各站奖励',title:'每站完成，得一枚城印',_rows:rows(8),_has:true,ok:'好的'}},
 bag:{p:'pages/playkit/components/proto-bag/index',props:{show:true,sheetOn:true,tabIndex:0,tabs:[{key:'items',label:'物品'},{key:'clues',label:'线索'},{key:'tasks',label:'任务'}],stats:[{key:'hp',name:'生命值',value:5,p:1},{key:'stamina',name:'体力',value:10,p:1},{key:'luck',name:'幸运值',value:3,p:.6}],stamps:{kind:{noun:'星图徽章',unit:'枚'},total:8,rows:[]},counts:{items:0,pending:0,stamps:0,empty:true,pips:true},pips:[0,0,0,0,0,0],empties:[0,1,2,3,4,5],bag:{capacity:6,used:0,items:[]}}},
 map:{p:'pages/playkit/components/map-popup/index',props:{on:true,title:'导航 · 第 2 站',turn:'120 米后左转',sub:'进入 永嘉路',left:'340 米',eta:'约 5 分钟 · 地方',map:'x.png',arr:'l',rough:[]}},
 record2:{p:'pages/play/components/cy/theme-records/index',props:{historyOpen:true,title:'一猫三主',_hasRows:true,rows:[{sessionId:1,resultTitle:'走完了',sceneName:'永嘉路',endedText:'12-08',hasCard:true}],more:true}},
 rewards2:{p:'pages/play/components/list-sheet/index',props:{show:true,kicker:'各站奖励',title:'每站完成，得一枚城印',_rows:[{a:'✓',t:'永嘉路',d:'城印',r:'已领'},{a:'2',t:'武康路',d:'贴纸',r:'完成后可领'}],_has:true,ok:'好的'}},
 leaveConfirm:{p:'components/proto-pop/index',props:{show:true,_on:true,_in:true,closable:true,kicker:'暂停',title:'回到主题列表？',body:'进度会保存在这一站，回来时从这里继续。',acts:[{text:'留在故事里',ghost:true},{text:'回到主题'}]}},
};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:844}});
p.on('pageerror',e=>console.log('ERR',e.message));
const srv=require('http').createServer((q,r)=>{const fs=require('fs'),path=require('path');const u=decodeURIComponent(q.url.split('?')[0]);let f=u.startsWith('/x/')?path.join(__dirname,'../../../../chengyinhub-xcx',u.slice(3)):path.join(__dirname,u);if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;r.end();}else{r.end(d);}});}).listen(8766);
await p.goto('http://127.0.0.1:8766/index.html');
await p.evaluate(async()=>{document.getElementById('app').textContent=await MP.css('app.wxss');document.getElementById('page').textContent=await MP.css('pages/play/index.wxss');});
const out={};
for(const look of LOOKS){for(const [name,c] of Object.entries(CASES)){
 const m=await p.evaluate(async({c,look})=>{const root=document.getElementById('root');root.innerHTML='';root.className='play look look--'+look+' look-palette--default';
  const lc='look look--'+look+' look-palette--default';
  const kidsBox=document.createElement('div');kidsBox.innerHTML=c.slot||'';
  window.MP_DATA={
   'components/proto-pop/sheet/index':pr=>({_on:true,_ready:true,_kind:pr.neutral?'base':look,_pal:'default',_radRpx:pr.neutral?65:{stardust:65,survival:65,cyber:42,paper:0}[look],_rad:0,head:pr.head===undefined?true:pr.head,show:pr.show===true||pr.show==='true'||pr.show===undefined?pr.show:pr.show}),
  };
  const props=Object.assign({look:lc,lookClass:lc,sheetLook:lc,_kind:look,kind:look},c.props);
  const host=await MP.comp(c.p,props,[...kidsBox.childNodes]);if(c.hostCls)host.className=c.hostCls+' '+lc;root.append(host);
  await new Promise(r=>setTimeout(r,50));
  // find card
  const find=(n)=>{const all=[];const rec=(r)=>{r.querySelectorAll('*').forEach(e=>{all.push(e);if(e.shadowRoot)rec(e.shadowRoot);});};rec(n);return all;};
  const all=find(document);
  const card=all.filter(e=>(e.classList.contains('sh')||e.classList.contains('pp'))&&e.getBoundingClientRect().width>0).pop();
  if(!card)return null;const R=card.getBoundingClientRect();const cs=getComputedStyle(card);const f=v=>Math.round(v*10)/10;
  const inner=card.querySelector('.sh__in')||card;const ics=getComputedStyle(inner);
  let blocks=[];
  // direct content blocks: sh__in children; flatten .sh__list > slot content (assigned) > component shadow top elements
  const expand=(e)=>{if(e.tagName==='SLOT')return e.assignedElements().flatMap(expand);if(e.classList&&e.classList.contains('sh__list'))return [...e.children].flatMap(expand);
    if(e.shadowRoot)return [...e.shadowRoot.children].filter(x=>x.tagName!=='STYLE').flatMap(expand);
    if(e.classList&&(e.classList.contains('ls')||e.classList.contains('pb')||e.classList.contains('mpv')))return [...e.children].flatMap(expand);return [e];};
  [...inner.children].flatMap(expand).forEach(e=>{const r=e.getBoundingClientRect();if(!r.width)return;blocks.push([(e.className&&e.className.split?e.className.split(' ')[0]:e.tagName)||e.tagName,f(r.left-R.left),f(R.right-r.right),f(r.width)]);});
  const x=all.find(e=>(e.classList.contains('sh__x')||e.classList.contains('pp__x')||e.classList.contains('pb-x'))&&e.getBoundingClientRect().width);
  let xr=null;if(x){const r=x.getBoundingClientRect();xr=[f(r.left-R.left),f(R.right-r.right),f(r.top-R.top),f(r.width)];}
  return {cls:card.className.split(' ').slice(0,2).join('.'),L:f(R.left),R:f(390-R.right),T:f(R.top),B:f(844-R.bottom),W:f(R.width),radius:cs.borderRadius,pad:cs.padding,inPad:ics.padding,x:xr,blocks};
 },{c,look});
 out[look+'/'+name]=m;
}}
require('fs').writeFileSync(require('path').join(__dirname,'mp.json'),JSON.stringify(out,null,1));srv.close();await b.close();})();
