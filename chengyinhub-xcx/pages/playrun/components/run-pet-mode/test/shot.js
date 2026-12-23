/* 给真组件截图：index.js / index.wxml / index.wxss 原样放进无头浏览器，只把地面和宠物换成替身（run-ground 到了以后就用真的）。
   PET_LIB=<验收组 lib> node test/shot.js --pet <宠物切图目录> --art <东西的图，o/clock.png 这样放> --out <目录> [--look paper] [--state 远,近] [--size 390x844] [--pal red] */
const fs = require('fs'), path = require('path'), D = path.resolve(__dirname, '..'), XCX = path.resolve(D, '../../../..'), LIB = process.env.PET_LIB || path.join(XCX, 'tests/playrun/pet/lib');
const { bundle } = require(path.join(XCX, 'scripts/dice-shot/bundle.js')), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const uri = f => 'data:image/' + path.extname(f).slice(1) + ';base64,' + fs.readFileSync(f).toString('base64');
const PETDIR = arg('pet'), ART = arg('art'), OUT = arg('out', '/tmp/pet-mode-shot'), LOOKS = arg('look', 'stardust').split(','), PALS = arg('pal', 'default').split(','), [W, H] = arg('size', '390x844').split('x').map(Number), only = arg('state', '');
const map = {}; ['o', 'p', 'c'].forEach(k => { const d = path.join(ART, k); if (fs.existsSync(d)) fs.readdirSync(d).forEach(f => { map[k + ':' + path.parse(f).name] = uri(path.join(d, f)); }); });
const sheets = {}; fs.readdirSync(PETDIR).filter(f => /\.webp$/.test(f)).forEach(f => { sheets[path.parse(f).name] = uri(path.join(PETDIR, f)); });
const boot = `
let DEF=null; const Behavior=x=>x, Component=d=>{DEF=d}; window.Behavior=Behavior; window.Component=Component;
window.wx={getWindowInfo:()=>({windowWidth:${W},windowHeight:${H},statusBarHeight:47}),getMenuButtonBoundingClientRect:()=>({left:${W}-97,right:${W}-10,top:51,bottom:83,width:87,height:32})};
const IM={};for(const k in SHEETS){IM[k]=new Image();IM[k].src=SHEETS[k]}
const SKY={paper:['#d3be93','#e9dcbb','#c9b384'],stardust:['#04050b','#04050b','#04050b'],survival:['#6f88a3','#f1f6fa','#b4c6d7'],cyber:['#0c0f15','#262c37','#0b0e14']};
function ground(){const g={pos:{x:0,near:1},k:'idle',f:null,flip:false,t0:0,end:0,up:0,hv:0,hy:0,line:'',mode:'free',look:'stardust',mv:null};
 const V=()=>SPACE.view(g.mode,${W},${H});
 Object.assign(g,{act(n,ms,o){if(g.k!==n)g.t0=performance.now();g.k=CLIPS.CLIP[n]?n:'idle';g.f=null;g.end=ms?performance.now()+ms:0;g.flip=!!(o&&o.flip)},pose(n,f,o){g.k=n;g.f=f;g.end=0;g.flip=!!(o&&o.flip)},put(p){g.pos=p},raise(h){g.up=h},squash(){},lean(){},hop(n){g.hv=8+Math.min(n,4)*1.7},hush(){g.line=''},stop(){},
  say(t,o){g.line=t;clearTimeout(g.lt);g.lt=setTimeout(()=>{g.line=''},(o&&o.ms)||2800)},at:()=>g.pos,box(){const s=SPACE.toScreen(V(),g.pos);return{x:s.x,top:s.y-s.tall*(.98+g.up),bottom:s.y-s.tall*g.up,w:s.tall*.55,h:s.tall*.98}},
  to(p){return new Promise(r=>{const a=g.pos,L=Math.hypot(p.x-a.x,(p.near-a.near)*2),T=Math.max(60,L*700),t0=performance.now(),h=SPACE.heading(p.x-a.x,p.near-a.near);if(L<.02)return r(true);g.act(h.act,0,h);g.mv={a,p,t0,T,r}})},
  draw(cv){const c=cv.getContext('2d'),n=performance.now(),s=SKY[g.look]||SKY.paper,v=V();if(g.mv){const m=g.mv,u=Math.min(1,(n-m.t0)/m.T);g.pos={x:m.a.x+(m.p.x-m.a.x)*u,near:m.a.near+(m.p.near-m.a.near)*u};if(u>=1){g.mv=null;g.act('idle');m.r(true)}}if(g.end&&n>g.end){g.end=0;g.k='idle';g.t0=n}
   c.setTransform(2,0,0,2,0,0);const q=c.createLinearGradient(0,v.hor-60,0,${H});q.addColorStop(0,s[0]);q.addColorStop(.12,s[2]);q.addColorStop(1,s[1]);c.fillStyle=s[0];c.fillRect(0,0,${W},${H});c.fillStyle=q;c.fillRect(0,v.hor-60,${W},${H});
   g.hv-=34*.016;g.hy=Math.max(0,g.hy+g.hv*.016);if(!g.hy)g.hv=Math.max(0,g.hv);const p=SPACE.toScreen(v,g.pos),im=IM[g.k],C=CLIPS.CLIP[g.k],f=g.f==null?CLIPS.frameAt(g.k,n-g.t0):g.f,cw=im.width/8,ch=im.height/Math.ceil(C.n/8),z=p.tall/330*480/480;c.save();c.translate(p.x,p.y-g.hy/5*p.tall-g.up*p.tall);if(g.flip)c.scale(-1,1);c.drawImage(im,f%8*cw,Math.floor(f/8)*ch,cw,ch,-240*z,-470*z,480*z,508*z);c.restore();
   if(g.line){c.font='500 16px sans-serif';const w=c.measureText(g.line).width+32,b=g.box(),x=Math.max(14,Math.min(${W}-14-w,b.x-w/2)),y=Math.max(150,b.top-58);c.fillStyle='#fff';c.beginPath();c.roundRect(x,y,w,44,22);c.fill();c.fillStyle='#111';c.fillText(g.line,x+16,y+28)}}});return g}
const MAPT={view:'div',text:'span',image:'img','scroll-view':'div','run-ground':'canvas',block:'div'};
function patch(host,list,self,G){let i=0;for(const n of list){let e=host.childNodes[i];if(n.text!=null){if(!e||e.nodeType!==3){e=document.createTextNode('');host.insertBefore(e,host.childNodes[i]||null)}if(e.data!==n.text)e.data=n.text;i++;continue}
  const key=n.tag+'|'+String(n.at.class||'').split(' ')[0]+'|'+(n.at.style&&/rm__(cue|ping)/.test(n.at.class)?'':'');if(!e||e._k!==key){const m=document.createElement(MAPT[n.tag]||'div');m._k=key;host.insertBefore(m,e||null);e=m;if(n.tag==='run-ground'){e.width=${W}*2;e.height=${H}*2;self.G=ground();self.cv=e}}
  if(e.className!==(n.at.class||''))e.className=n.at.class||'';if(e._s!==n.at.style){e._s=n.at.style;e.style.cssText=n.at.style||''}
  if(n.tag==='image'&&e._src!==n.at.src){e._src=n.at.src;e.src=n.at.src;e.style.objectFit='contain'}if(n.tag==='run-ground'){self.G.mode=n.at.mode;self.G.look=n.at.look}
  if(n.tag!=='run-ground'&&n.tag!=='image')patch(e,n.kids,self,G);e._n=n;i++}while(host.childNodes[i])host.childNodes[i].remove()}
function mountComp(props){DEF=null;MAIN();const d=DEF,b=d.behaviors[0],root=document.getElementById('phone');root.innerHTML='';const dom=WX.parse(WXML),self=Object.assign(Object.create({}),b.methods,d.methods),P=Object.assign({},b.properties,d.properties);self.data=JSON.parse(JSON.stringify(d.data));for(const k in P)self.data[k]=P[k].value;Object.assign(self.data,props);self.events=[];
 self.triggerEvent=(n,x)=>self.events.push([n,x]);self.selectComponent=()=>self.G;const render=()=>patch(root,WX.expand(dom,self.data),self);
 self.setData=(o,cb)=>{for(const k in o){const p=k.split('.');let t=self.data;while(p.length>1){const q=p.shift();t=t[q]=t[q]||{}}t[p[0]]=o[k]}render();cb&&setTimeout(()=>cb.call(self),0)};
 self.set=o=>{Object.assign(self.data,o);for(const k in d.observers)if(k.split(',').some(q=>q.trim() in o))d.observers[k].apply(self,k.split(',').map(q=>self.data[q.trim()]));render()};
 d.lifetimes.attached.call(self);render();const loop=()=>{if(self.dead)return;self.G&&self.cv.isConnected&&self.G.draw(self.cv);requestAnimationFrame(loop)};loop();window.CUR=self;return self}
`;
const wxss = fs.readFileSync(path.join(D, 'index.wxss'), 'utf8').replace(/env\(safe-area-inset-bottom\)/g, '34px');
const tail = s => s.replace(/<\/script/g, '<\\/script'), sc = s => '<script>' + tail(s) + '</script>';
/* 打包工具不认还没写出来的文件：抄一份到临时目录，缺的小游戏补一个空文件（没有 id 就不登记） */
const TMP = path.resolve(OUT, 'src'); fs.rmSync(TMP, { recursive: true, force: true }); fs.cpSync(path.resolve(D, '../..'), TMP, { recursive: true });
fs.readFileSync(path.join(D, 'games/index.js'), 'utf8').replace(/require\('\.\/(\w+)\.js'\)/g, (_, n) => { const f = path.join(TMP, 'components/run-pet-mode/games', n + '.js'); if (!fs.existsSync(f)) fs.writeFileSync(f, 'module.exports = {};'); });
const main = bundle(path.join(TMP, 'components/run-pet-mode/index.js'), '__M').replace(/^window\["__M"\]=/, 'window.MAIN=function(){return ').replace(/;$/, '}');
const html = `<!doctype html><meta charset=utf-8><style>*{box-sizing:border-box}body{margin:0}#phone{position:relative;width:${W}px;height:${H}px;overflow:hidden;font-family:sans-serif}#phone canvas{width:${W}px;height:${H}px}.rm__asks{overflow:hidden}${wxss}</style><div id=phone></div>`
  + sc('window.SHEETS=' + JSON.stringify(sheets) + ';window.WXML=' + JSON.stringify(fs.readFileSync(path.join(D, 'index.wxml'), 'utf8')) + ';window.ART=' + JSON.stringify({ map, pet: 'file://' + path.resolve(PETDIR, '..', 'petflat') })) + sc(bundle(path.join(LIB, 'wxml.js'), 'WX')) + sc(bundle(path.join(D, '../run-pet/space.js'), 'SPACE')) + sc(bundle(path.join(D, '../run-pet/clips.js'), 'CLIPS')) + sc(bundle(path.join(D, 'demo.js'), 'DEMO')) + sc(boot.replace("window.Behavior=Behavior", 'window.Behavior=Behavior')) + sc(main);
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const f = path.resolve(OUT, 'page.html'); fs.writeFileSync(f, html); const b = await require('playwright').chromium.launch(), errs = [];
  const names = Object.keys(require('../demo.js').states).filter(n => !only || only.split(',').includes(n)), jobs = []; LOOKS.forEach(l => PALS.forEach(p => names.forEach(n => jobs.push([l, p, n]))));
  await Promise.all(Array.from({ length: 4 }, async () => {
    const page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }); page.on('pageerror', e => errs.push(e.message)); await page.goto('file://' + f); await page.waitForTimeout(400);
    for (;;) { const j = jobs.shift(); if (!j) return; const [look, pal, n] = j;
      const at = await page.evaluate(([look, pal, n]) => { if (window.CUR) { CUR.dead = 1; CUR.shut(); } const s = DEMO.make(ART)[n]; const c = mountComp(Object.assign({ look, pal, pet: 'peng' }, s.props)); window.ST = s; return { at: s.at || 2200, play: !!s.play, finish: s.finish || '' }; }, [look, pal, n]);
      if (at.play || at.finish) { await page.waitForTimeout(700); await page.evaluate(() => CUR.start()); await page.waitForTimeout(at.finish ? 150 : at.at); }
      if (at.finish) { await page.evaluate(w => { CUR.over({ win: w === 'win' }); }, at.finish); await page.waitForTimeout(1300); await page.evaluate(() => { if (ST.reply) CUR.set({ run: ST.reply }); }); await page.waitForTimeout(at.at > 5000 ? at.at : 700); }
      if (!at.play && !at.finish) await page.waitForTimeout(at.at); await page.evaluate(() => { if (ST.say) CUR.speak([ST.say]); }); await page.waitForTimeout(120);
      await page.screenshot({ path: path.join(OUT, [n, look, pal].join('-') + '.png') }); }
  }));
  await b.close(); console.log('出图在 ' + OUT + (errs.length ? '\n报错：' + [...new Set(errs)].join('\n') : '')); if (errs.length) process.exit(1);
})();
