const P=require('./proto.json'),M=require('./mp.json');
const LOOKS=['stardust','paper','survival','cyber'];
const MAP={tools:'tools',bag:'bag',map:'map',cast:'cast',cluesList:'cluesList',evidence:'cluesList',record:'record2',rewards:'rewards2',settings:'settings',charCard:'leaveConfirm',hintPop:'leaveConfirm',leaveConfirm:'leaveConfirm'};
const COMP={tools:'tools-sheet → proto-sheet',bag:'proto-bag → proto-sheet(switching)',map:'map-popup → proto-sheet(neutral)',cast:'list-sheet',cluesList:'list-sheet',evidence:'list-sheet',record:'cy-theme-records → proto-sheet',rewards:'play-topbar → list-sheet',settings:'tools-sheet(设置卡) → proto-sheet',charCard:'proto-pop(play-overlays)',hintPop:'proto-pop(play-help)',leaveConfirm:'proto-pop',recap:'chapter-flip .cfs__sheet',shareCard:'(无对应:小程序走系统分享 / 离屏画布)',station:'(无对应:小程序到站在故事流内联)',branch:'playkit-branch(内联,不是底部卡)',toast:'cy-toast(lift)',gameFull:'playkit 全屏(playkit/index)'};
const r=v=>v==null?'—':(typeof v==='number'?v.toFixed(1).replace(/\.0$/,''):v);
const rad=s=>s?String(s).replace(/px/g,'').split(' ')[0]:'—';
let out='';
for(const name of Object.keys(COMP)){
 out+=`\n### ${name} — ${COMP[name]}\n\n| 外观 | 端 | 左 | 右 | 上 | 下 | 圆角 | 内边距 | × (左,右,上,宽) | 内容块 左/右 |\n|---|---|---|---|---|---|---|---|---|---|\n`;
 for(const l of LOOKS){const p=P[l+'/'+name];
  if(p&&!p.err){const blocks=[...new Set((p.blocks||[]).map(b=>b[1]+'/'+b[2]))].join(' · ');out+=`| ${l} | 原型 | ${r(p.L)} | ${r(p.R)} | ${r(p.T)} | ${r(p.B)} | ${rad(p.radius)} | ${p.bodyPad||p.pad} | ${p.x?p.x.join(','):'—'} | ${blocks||'—'} |\n`;}
  else out+=`| ${l} | 原型 | (${p&&p.err?'打不开':'无'}) |||||||||\n`;
  const m=MAP[name]&&M[l+'/'+MAP[name]];
  if(m){const blocks=[...new Set((m.blocks||[]).map(b=>b[1]+'/'+b[2]))].join(' · ');
   const d=p&&!p.err?[Math.abs(m.L-p.L),Math.abs(m.R-p.R),Math.abs(parseFloat(rad(m.radius))-parseFloat(rad(p.radius)))].some(x=>x>0.5):false;
   out+=`| ${l} | 小程序 | ${r(m.L)} | ${r(m.R)} | — | ${r(m.B)} | ${rad(m.radius)} | ${m.inPad} | ${m.x?m.x.join(','):'—'} | ${blocks} |${d?' ⚠️':''}\n`;}
 }
}
require('fs').writeFileSync(require('path').join(__dirname,'table.md'),out);console.log(out.length);
