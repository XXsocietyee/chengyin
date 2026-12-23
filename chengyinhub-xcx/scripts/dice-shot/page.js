'use strict';
// 生成一张自带脚本的网页：手机大小的框，里面跑组件自己的 demo.js。
const path = require('node:path');
const { bundle } = require('./bundle.js');

const RUN = path.resolve(__dirname, '../../pages/playrun');

function buildPage(dir) {
  const parts = [
    bundle(path.join(dir, 'demo.js'), 'DEMO'),
    bundle(path.join(RUN, 'core/clock.js'), 'CLOCK'),
    bundle(path.join(RUN, 'skins/index.js'), 'SKINS'),
  ];
  const boot = `
window.SHOT={
  scenes:Object.keys(DEMO.scenes),
  at:Object.fromEntries(Object.keys(DEMO.scenes).map(function(k){return[k,DEMO.scenes[k].at||[0]];})),
  open:async function(o){
    if(this.live){if(this.live.free)this.live.free();this.clock.free();}
    var W=o.w||390,H=o.h||844,box=document.getElementById('phone');
    box.innerHTML='';box.style.width=W+'px';box.style.height=H+'px';
    var skin=SKINS.skin(o.look,o.pal);
    box.style.cssText+=';background:'+skin.bg+';color:'+skin.ink+';'+SKINS.skinVars(o.look,o.pal);
    this.clock=CLOCK.fakeClock();
    this.live=await DEMO.scenes[o.scene].mount({
      W:W,H:H,dpr:2,look:o.look,pal:o.pal,pet:o.pet||'peng',reduced:!!o.reduced,clock:this.clock,skin:skin,root:box,
      canvas:function(w,h,x,y){var c=document.createElement('canvas');c.style.cssText='position:absolute;left:'+(x||0)+'px;top:'+(y||0)+'px;width:'+w+'px;height:'+h+'px';box.appendChild(c);return c;},
      text:function(t,css){var d=document.createElement('div');d.textContent=t;d.style.cssText='position:absolute;'+(css||'');box.appendChild(d);return d;}
    })||{};
    this.t=0;
  },
  to:async function(ms){while(this.t<ms){var s=Math.min(200,ms-this.t);this.clock.adv(s);this.t+=s;await new Promise(function(r){setTimeout(r,0);});}}
};`;
  const safe = parts.concat(boot).map((s) => `<script>${s.replace(/<\/script/g, '<\\/script')}</script>`);
  return `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#777}#phone{position:relative;overflow:hidden;font-family:-apple-system,"PingFang SC","Noto Sans CJK SC",sans-serif}</style><div id="phone"></div>${safe.join('\n')}`;
}

module.exports = { buildPage };
