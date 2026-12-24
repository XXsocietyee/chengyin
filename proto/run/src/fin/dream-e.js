/* 入梦 e · 灯灭。一块 WebGL1 画布：票夹（拍成一张图）→ 一盏盏灭 → 只剩一小团火光 → 火光照到的地方是画里的屋子 → 天亮。
   坐标两套：屏幕（CSS 像素，y 向下）和画里的像素（360×480 那张封面，下面都叫「画里」）。镜头把画里的点放到屏幕上。
   素材见 site/assets/dream/e/SOURCES.md。 */
DREAM.of.e = (() => {
  /* 公用层在 LAND 那一刻要停半秒等第一屏画好：这半秒算进节拍里，画面不停。看到的一共 5 秒 */
  const LM = 3340, WAIT = 500, END = 4900, MS = END - WAIT, LAND = LM / MS, HOLD = .6, DIR = 'assets/dream/e/';
  const ART = {x0: 36, w: 270, h: 480}, GX = 27, GY = 48, AT = 1024;                 // 贴图只收了画里 x 36～306；余温的格子 10 像素一格
  const CAT = {x: 98, y: 248, w: 68, h: 76};
  /* 节拍，毫秒。灯：右边的卡、左边的卡、按钮、标题和票边。最后火一晃灭了，黑里阿蓬重新点亮一处光，光撑开，就是第一屏 */
  const LAMP = [16, 330, 560, 720], DIM = [420, 1150], ZOOM = [700, 2000], DAWN = [1900, 3000], GEESE = [1500, 3700], TURN = [2520, 2900], OUT = [3180, 3360], LIT = 3820, REV = [3860, 4900];
  /* 没人碰的时候，火光自己走的路：[毫秒, 屏宽的几分之几, 屏高的几分之几]。先在猫背上停一停，再抬头看窗，看毛巾，扫过榻榻米，回到猫 */
  const PATH = [[0, .44, .5], [800, .43, .5], [1150, .37, .52], [1550, .52, .33], [1900, .77, .40], [2200, .76, .67], [2520, .50, .70], [2850, .53, .57], [3300, .54, .555], [4900, .54, .555]];

  const VS = 'attribute vec2 aP;varying vec2 vP;uniform vec2 uRes;void main(){vP=vec2(aP.x*.5+.5,.5-aP.y*.5)*uRes;gl_Position=vec4(aP,0.,1.);}';
  const HEAD = `precision highp float;varying vec2 vP;uniform vec2 uRes,uCam,uCen,uPar;uniform float uS,uCatF;uniform vec4 uL;uniform sampler2D uNorm,uCatN;
    vec2 art(vec2 q){return vec2((q.x-${ART.x0}.)/${ART.w}.,q.y/${ART.h}.);}
    vec2 cell(vec2 c,float f){return (clamp(c,.004,.996)+vec2(mod(f,4.),floor(f/4.)))/vec2(4.,2.);}
    vec2 catUV(vec2 q){return (q-vec2(${CAT.x}.,${CAT.y}.))/vec2(${CAT.w}.,${CAT.h}.);}
    float inBox(vec2 c){vec2 s=step(vec2(0.),c)*step(c,vec2(1.));return s.x*s.y;}
    float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
  /* 影子：从这一点往火光走，路上有东西比光线高，就挡住。半分辨率画，影子本来就是软的 */
  const FS_SH = HEAD + `
    float hAt(vec2 q){float h=texture2D(uNorm,art(q)).b*36.-10.;vec2 c=catUV(q);if(inBox(c)>.5){float k=texture2D(uCatN,cell(c,floor(uCatF+.5))).b;h=max(h,k>.03?8.+k*13.:-10.);}return h;}
    void main(){vec2 q=(vP-uCen)/uS+uCam;float h0=hAt(q)+.7,j=ign(gl_FragCoord.xy),occ=0.;vec3 d=vec3(uL.xy-q,uL.z-h0);float far=length(d.xy);
      if(far<150.){for(int i=0;i<15;i++){float t=(float(i)+.35+j)/15.;t*=t;t*=min(1.,70./max(far,1.));float o=hAt(q+d.xy*t)-(h0+d.z*t);occ=max(occ,smoothstep(0.,1.4+16.*t,o));}}
      gl_FragColor=vec4(1.-occ,h0/36.+.28,0.,1.);}`;
  const FS = HEAD + `uniform sampler2D uWal,uRoom,uOut,uMask,uCat,uSh,uWarm;uniform vec4 uLamp,uGlow,uTk;uniform vec2 uCam0,uShPx;uniform vec3 uBounce,uBg;uniform float uS0,uR,uDim,uGain,uDawn,uRev,uFlame,uSmoke,uTime,uGeese;uniform vec2 uFl,uLean;uniform vec3 uPop;uniform float uSeed,uBtn,uEdge,uMat;uniform vec3 uFar;
    float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1.,0.)),f.x),mix(h1(i+vec2(0.,1.)),h1(i+vec2(1.,1.)),f.x),f.y);}
    float box(vec2 p,vec4 b,float r){vec2 q=abs(p-b.xy-b.zw*.5)-b.zw*.5+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    vec3 lampOut(vec3 c,float on,float g){float l=dot(c,vec3(.3,.59,.11));return c*on+vec3(1.,.42,.13)*(l*l*.9+l*.12)*g;}   // 灯丝：先丢掉颜色，最亮的地方最后才凉
    void main(){
      vec2 q=(vP-uCen)/uS+uCam,qq=q;if(uRev>0.&&q.y>479.)q.y=958.-q.y;vec2 p0=uTk.xy+uTk.zw*.5+(q-uCam0)*uS0;float dTk=box(p0,uTk,uR);
      /* 票夹 */
      vec3 w=texture2D(uWal,vP/uRes).rgb;
      float below=smoothstep(uTk.y+uTk.w+8.,uTk.y+uTk.w+16.,vP.y),above=1.-smoothstep(uTk.y-14.,uTk.y-6.,vP.y),right=step(uRes.x*.5,vP.x),mid=(1.-below)*(1.-above);
      vec4 zone=vec4(mid*right,mid*(1.-right),below,above);
      float core=mix(1.,exp(-pow((vP.x-uRes.x*.5)/62.,2.))*(1.1-abs(vP.y-uBtn)/42.),below);
      vec3 col=lampOut(w,dot(zone,uLamp),dot(zone,uGlow)*core*mix(1.,.6,below));
      /* 火光在画里的位置和衰减 */
      vec2 a=art(q);vec4 nt=texture2D(uNorm,a);vec3 n=vec3(nt.rg*2.-1.,0.);n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));float h=nt.b*36.-10.;
      vec4 mk=texture2D(uMask,a);vec3 alb=texture2D(uRoom,a).rgb;
      vec2 qo=q+uPar;vec4 gz=vec4(0.);{vec2 qg=qo+vec2(-34.,15.)*uGeese;gz=texture2D(uOut,vec2((qg.x-36.)/270.,clamp(qg.y/346.,0.,1.)));}vec3 sky=texture2D(uOut,vec2((qo.x-${ART.x0}.)/${ART.w}.,clamp(qo.y/346.,0.,1.))).rgb;sky*=1.-clamp((1.-gz.a)*2.,0.,1.)*.82;
      vec2 cu=catUV(q-uPar*.18);float cb=inBox(cu),cA=0.;
      if(cb>.5){float cn1=floor(uCatF+.5);vec4 c=texture2D(uCat,cell(cu,cn1));cA=smoothstep(.2,.8,c.a);vec3 cn=texture2D(uCatN,cell(cu,cn1)).rgb;
        alb=mix(alb,c.rgb,cA);vec3 m=vec3(cn.rg*2.-1.,0.);m.z=sqrt(max(.02,1.-dot(m.xy,m.xy)));n=normalize(mix(n,m,cA));h=mix(h,8.+cn.b*13.,cA);mk*=1.-cA;}
      float open=mk.r;alb=mix(alb,sky,open);alb*=alb;                    // 转成线性光再算
      vec2 su=vP/uRes;su.y=1.-su.y;float vis=(texture2D(uSh,su+uShPx*vec2(.7,.3)).r+texture2D(uSh,su+uShPx*vec2(-.3,.7)).r+texture2D(uSh,su+uShPx*vec2(-.7,-.3)).r+texture2D(uSh,su+uShPx*vec2(.3,-.7)).r)*.25;
      vec3 lv=vec3(uL.xy-q,uL.z-h);float d2=dot(lv,lv),d=sqrt(d2),nl=dot(n,lv/d);
      float wrap=max(0.,(nl+.22)/1.22);                                  // 纸会透一点、散一点：背光面不是全黑
      vec2 ld=lv.xy/max(1.,length(lv.xy));float lick=1.+(ns(ld*2.2+vec2(uTime*3.1,-uTime*2.3))-.5)*.26+(ns(ld*5.+uTime*6.)-.5)*.08;float r2=uL.w*uL.w*lick*lick,att=1./(1.+d2/r2*2.6);att*=att;float wide=1./(1.+dot(lv.xy,lv.xy)/(r2*5.));wide*=wide;
      vec3 fire=vec3(1.,.60,.27);
      vec3 lit=alb*(fire*att*wrap*vis*6.2*uGain+uBounce*fire*wide*.42*uGain);
      vec3 sp=texture2D(uWarm,a).rgb;float warm=sp.r,seen=sp.g;
      lit+=alb*vec3(1.,.50,.24)*warm*warm*(.05+.30*max(0.,n.y*-.7+n.z*.35));
      /* 窗外泛一点灰蓝，只够看见猫在看你。最亮的始终是火 */
      float hz=smoothstep(-60.,200.,q.y);lit+=open*alb*uDawn*mix(vec3(.05,.085,.16),vec3(.15,.20,.29),hz);
      lit+=alb*uDawn*vec3(.012,.018,.032)*(.4+.6*n.z)+mk.b*alb*uDawn*vec3(.05,.07,.11);
      if(cA>.01)lit+=alb*cA*uDawn*vec3(.16,.23,.36)*pow(1.-n.z,1.3)*max(0.,-n.y+.45);   // 猫背上一道冷边
      float edge=smoothstep(38.,60.,q.x)*(1.-smoothstep(290.,305.,q.x));lit*=mix(1.,edge,step(q.x,60.)*step(uS,1.4)+step(290.,q.x));
      lit*=step(0.,q.y)*step(q.y,480.);float rim=smoothstep(0.,130.,q.y)*(1.-smoothstep(340.,480.,q.y))*smoothstep(30.,125.,q.x)*(1.-smoothstep(200.,306.,q.x));rim=mix(1.,rim,uEdge);float cut=rim*mix(1.,exp(-dot(lv.xy,lv.xy)/(r2*.6)),uEdge);
      /* 暗处不是纯黑：没照到的地方是同一间屋子，只剩一点月光 */
      vec3 moon=vec3(.022,.036,.078)*uDim;lit+=alb*moon;lit=sqrt(1.-exp(-lit*1.35));
      vec2 qf=(vP-uRes*.5)/uFar.z+uFar.xy;vec3 far=texture2D(uRoom,art(qf)).rgb;far=sqrt(1.-exp(-far*far*moon*1.35));
      /* 票：灯灭以后，只有火光照着的地方还看得见；看着看着，票面就成了屋子 */
      if(dTk<1.){vec3 f=texture2D(uWal,clamp(p0/uRes,0.,1.)).rgb;float e=att*wrap;vec3 fl2=1.-exp(-f*f*(fire*att*3.6*uGain+uBounce*fire*wide*.4*uGain)*1.35);f=mix(f,max(sqrt(fl2),far),uDim);col=mix(mix(col*(1.-uDim*uDim),far,uDim),f,(1.-smoothstep(-.5,.5,dTk))*rim);}
      else col=max(col*(1.-uDim*uDim),far);
      col=mix(col,lit,seen*cut);
      col+=(ign(gl_FragCoord.xy+uSeed)-.5)*(1.6/255.)*uDim;
      /* 火苗：蓝根、白芯、橙边，被手带着歪 */
      if(uFlame>.01){vec2 f=(vP-uFl)/(17.*uFlame);float up=clamp(-f.y,0.,2.2);f.x-=uLean.x*up*up*.42+(ns(vec2(uTime*5.,up*1.6-uTime*7.))-.5)*.5*up;f.y+=uLean.y*up*.2;
        float wd=.62*sqrt(max(0.,(f.y+2.05)))*(1.-smoothstep(-.1,.62,f.y))*.78*(1.-.25*up*.45),body=1.-smoothstep(wd*.55,wd,abs(f.x));body*=step(-2.05,f.y);
        float core=1.-smoothstep(0.,.75,length(vec2(f.x*2.1,(f.y+.45)*.85)));vec3 fc=mix(vec3(1.,.42,.10),vec3(1.,.80,.42),smoothstep(-1.9,-.6,f.y));fc=mix(fc,vec3(1.,.97,.86),core);fc=mix(fc,vec3(.22,.38,.95),smoothstep(-.02,.42,f.y)*.8);
        col=mix(col,fc,body*.95);col+=vec3(1.,.55,.20)*.30*uFlame*exp(-dot(f+vec2(0.,.6),f+vec2(0.,.6))*.42);}
      /* 灭了：灯芯红一下，一缕烟 */
      if(uSmoke>0.&&uSmoke<1.){vec2 f=vP-uFl;float up=-f.y,rise=uSmoke*210.,x=f.x-sin(up*.045-uTime*2.6)*up*.09-(ns(vec2(up*.03-uTime*1.1,3.))-.5)*up*.22,wd=1.6+up*.075;
        float sm=exp(-x*x/(wd*wd))*smoothstep(-2.,10.,up)*(1.-smoothstep(rise*.55,rise,up))*(1.-uSmoke*.55);col+=vec3(.20,.24,.31)*sm*.85*(.7+.6*ns(vec2(x*.12,up*.05-uTime*2.)));col+=vec3(1.,.26,.06)*exp(-dot(f,f)/7.)*pow(1.-uSmoke,2.);}
      float al=1.;
      if(uRev>0.){ /* 黑里「噗」地一下，阿蓬点亮一处光；光撑开到哪，第一屏就实实在在露到哪。中间是一条实的边，边是什么做的跟着主题走 */
        vec2 pv=vP-uPop.xy;float pd=length(pv*vec2(1.,.88));vec2 pn=pv/max(1.,pd);float e=uPop.z-pd+(ns(pn*1.7+uTime*1.3)-.5)*uPop.z*.16;vec2 v=vP;
        if(uMat<.5){ /* 星尘：榻榻米碎成一粒粒，落在地上就是那些星点 */
          vec2 c=v/6.,g=floor(c);float r=h1(g),r2_=h1(g+7.3),p=smoothstep(-150.,0.,e),dd=length(fract(c)-.5-(vec2(r,r2_)-.5)*.86);
          float hole=smoothstep(-.06,.06,p*2.3*(.45+.55*h1(g+3.1))-dd);al=1.-hole;float s2=(1.-smoothstep(0.,170.,e))*step(.80,r2_)*step(-60.,e);float star=smoothstep(.06,-.06,dd-.20*s2);al=max(al,star*step(.01,s2));col=mix(col,vec3(.95,.93,.88),star*smoothstep(-60.,0.,e));}
        else if(uMat<1.5){ /* 纸本：撕开的纸边，毛的，白的，压着一道影子 */
          float t=(ns(v/46.)-.5)*34.+(ns(v/9.)-.5)*8.,f=(ns(v/2.3)-.5)*4.,k=e+t,w2=7.+ns(v/17.+3.)*9.;al=1.-smoothstep(-.8,.8,k+f*.5);
          col=mix(col,vec3(.93,.90,.83)*(.86+.2*ns(v/3.)),smoothstep(-w2-1.,-w2+1.,k+f));if(al<1.){float sh=.55*exp(-max(k,0.)/20.);col=col*al/(al+(1.-al)*sh+1e-4);al=al+(1.-al)*sh;}}
        else if(uMat<2.5){ /* 末世，雨：墨被水冲下来，一道道往下挂 */
          float down=smoothstep(.25,-.55,pn.y);float cw=15.,cx=v.x/cw+(ns(vec2(v.y/70.,1.))-.5)*.7,id=floor(cx),r=h1(vec2(id,3.)),x=fract(cx)*2.-1.,len=(8.+r*r*r*120.)*(.25+uRev)*down;float k=e-len*sqrt(max(0.,1.-x*x))+6.;
          al=1.-smoothstep(-.8,.8,k);float wet=smoothstep(-34.,0.,k);col=mix(col,col*vec3(.30,.34,.38),wet);col+=vec3(.75,.82,.88)*smoothstep(3.,0.,abs(k+5.))*(.5*smoothstep(.1,-.5,x)*down+.22*(1.-down));}
        else if(uMat<3.5){ /* 城市：湿路面上的灯，屋子的倒影断成一条条横着的光 */
          float row=floor(v.y/4.),r=h1(vec2(row,1.)),k=e+(r-.5)*min(90.,uPop.z*.8)+(h1(vec2(row,step(0.,pv.x)+8.))-.5)*30.;al=1.-smoothstep(-.8,.8,k);e=k;
          vec3 neon=mix(vec3(.10,.85,.95),vec3(.98,.86,.18),step(.62,v.x/uRes.x+(r-.5)*.3));float l=dot(col,vec3(.3,.59,.11));col=mix(col,neon*(l*.9+.22),smoothstep(-70.,-2.,e)*.95);}
        else{ /* 末世，雪：雪从地上堆起来 */
          float t=(ns(vec2(v.x/60.,uRev*2.))-.5)*52.+(ns(v/14.)-.5)*7.,k=e+t;al=1.-smoothstep(-.8,.8,k);float b=smoothstep(-30.,-24.,k+ns(v/11.)*9.);col=mix(col,mix(vec3(.70,.77,.86),vec3(.97),smoothstep(0.,-26.,k)),b);}
        al*=1.-step(.999,uRev);}
      gl_FragColor=vec4(col*al,al);}`;
  const VS_P = 'attribute vec2 aP,aT;attribute vec4 aC;varying vec2 vT;varying vec4 vC;uniform vec2 uRes;void main(){vT=aT;vC=aC;gl_Position=vec4(aP.x/uRes.x*2.-1.,1.-aP.y/uRes.y*2.,0.,1.);}';
  const FS_P = 'precision mediump float;varying vec2 vT;varying vec4 vC;uniform sampler2D uAt;void main(){float a=texture2D(uAt,vT).a*vC.a;gl_FragColor=vec4(vC.rgb*a,a);}';

  const load = f => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { console.error('dream-e 缺图 ' + f); r(null); }; i.src = DIR + f; });

  /* 把一片字拆成一笔一笔：每个墨点看它往哪个方向连得最长，同方向连着的算一笔；太碎的并给挨着的 */
  function strokes(cv) {
    const W = cv.width, H = cv.height, px = cv.getContext('2d').getImageData(0, 0, W, H).data, on = new Uint8Array(W * H), dir = new Uint8Array(W * H), best = new Uint16Array(W * H), id = new Int32Array(W * H).fill(-1), out = [];
    for (let i = 0; i < W * H; i++) on[i] = px[i * 4 + 3] > 40 ? 1 : 0;
    [[1, 0], [0, 1], [1, 1], [1, -1]].forEach(([dx, dy], k) => { const run = new Uint16Array(W * H), at = (x, y) => x >= 0 && y >= 0 && x < W && y < H; const len = k > 1 ? 1.41 : 1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sx = x, sy = dy < 0 ? H - 1 - y : y, i = sy * W + sx; if (!on[i] || at(sx - dx, sy - dy) && on[(sy - dy) * W + sx - dx]) continue; let n = 0, a = sx, b = sy; while (at(a, b) && on[b * W + a]) { n++; a += dx; b += dy; } for (let j = 0; j < n; j++) { const q = (sy + dy * j) * W + sx + dx * j; run[q] = n * len; } }
      for (let i = 0; i < W * H; i++) if (run[i] > best[i]) { best[i] = run[i]; dir[i] = k; } });
    const st = new Int32Array(W * H);
    for (let i = 0; i < W * H; i++) { if (!on[i] || id[i] >= 0) continue; const k = out.length, p = {n: 0, x0: W, y0: H, x1: 0, y1: 0, px: []}; let a = 0, b = 0; st[b++] = i; id[i] = k; while (a < b) { const q = st[a++], x = q % W, y = (q - x) / W; p.px.push(q); p.n++; for (let j = -1; j < 2; j++) for (let g = -1; g < 2; g++) { const u = x + g, v = y + j, m = v * W + u; if (u < 0 || v < 0 || u >= W || v >= H || id[m] >= 0 || !on[m] || dir[m] !== dir[q]) continue; id[m] = k; st[b++] = m; } } out.push(p); }
    const small = Math.max(10, W * H * .0009); out.forEach((p, k) => { if (p.n >= small) return; const c = {}; p.px.forEach(q => { [1, -1, W, -W].forEach(o => { const m = id[q + o]; if (m >= 0 && m !== k && m < out.length) c[m] = (c[m] || 0) + 1; }); }); const t = Object.keys(c).sort((a, b) => c[b] - c[a])[0]; if (t == null) return; const T = out[t]; for (const q of p.px) { id[q] = +t; T.px.push(q); } T.n += p.n; p.px = []; });
    /* 笔画外沿的淡边也得有主，不然静止时字会瘦一圈 */
    for (let i = 0; i < W * H; i++) if (!on[i] && px[i * 4 + 3] > 0) { let t = -1; for (let j = -2; j < 3 && t < 0; j++) for (let g = -2; g < 3; g++) { const m = i + j * W + g; if (m >= 0 && m < W * H && on[m]) { t = id[m]; break; } } if (t >= 0) out[t].px.push(i); }
    return out.filter(p => p.px.length).map(p => { for (const q of p.px) { const x = q % W, y = (q - x) / W; p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x + 1); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y + 1); } p.src = px; p.W = W; return p; });
  }

  /* 换了别的封面：没有分层素材，就从这一张图现算。照票上的裁法摆进画里的坐标；亮的当凸、暗的当凹，算出高度和法线；没有窗格和猫，火最后停在最亮的那一处 */
  const PRINT = /assets\/dream\/cover\.jpg$/;
  async function plain(src) {
    const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src || 'data:,'; }); if (!im) return null;
    const K = Math.max(320 / im.width, 480 / im.height), put = (w, hh) => { const c = h('canvas', {width: w, height: hh}), x = c.getContext('2d', {willReadFrequently: w < 400}), z = w / ART.w; x.fillStyle = '#14161c'; x.fillRect(0, 0, w, hh); x.imageSmoothingQuality = 'high'; x.drawImage(im, (180 - im.width * K / 2 - ART.x0) * z, (240 - im.height * K / 2) * z, im.width * K * z, im.height * K * z); return [c, x]; };
    const [room] = put(810, 1440), NW = 270, NH = 480, [nc, nx] = put(NW, NH), d = nx.getImageData(0, 0, NW, NH), px = d.data, lum = new Float32Array(NW * NH), tmp = new Float32Array(NW * NH);
    for (let i = 0; i < lum.length; i++) lum[i] = (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255;
    const blur = (a, r) => { const o = new Float32Array(a.length); for (let y = 0; y < NH; y++) { let t = 0; for (let x = -r; x <= r; x++) t += a[y * NW + clamp(x, 0, NW - 1)]; for (let x = 0; x < NW; x++) { tmp[y * NW + x] = t / (2 * r + 1); t += a[y * NW + Math.min(NW - 1, x + r + 1)] - a[y * NW + Math.max(0, x - r)]; } } for (let x = 0; x < NW; x++) { let t = 0; for (let y = -r; y <= r; y++) t += tmp[clamp(y, 0, NH - 1) * NW + x]; for (let y = 0; y < NH; y++) { o[y * NW + x] = t / (2 * r + 1); t += tmp[Math.min(NH - 1, y + r + 1) * NW + x] - tmp[Math.max(0, y - r) * NW + x]; } } return o; };
    const fine = blur(lum, 1), soft = blur(blur(lum, 7), 7), H0 = (x, y) => { const i = clamp(y, 0, NH - 1) * NW + clamp(x, 0, NW - 1); return soft[i] * 26 + fine[i] * 3.2; }, mc = h('canvas', {width: NW, height: NH}), mx = mc.getContext('2d'), md = mx.createImageData(NW, NH); let best = -1, spot = [170, 240];
    for (let y = 0, i = 0; y < NH; y++) for (let x = 0; x < NW; x++, i++) { const gx = (H0(x + 1, y) - H0(x - 1, y)) / 2, gy = (H0(x, y + 1) - H0(x, y - 1)) / 2, l = Math.hypot(gx, gy, 1); px[i * 4] = (-gx / l * .5 + .5) * 255; px[i * 4 + 1] = (-gy / l * .5 + .5) * 255; px[i * 4 + 2] = (10 + soft[i] * 9 + fine[i] * 2) / 36 * 255; px[i * 4 + 3] = 255; md.data[i * 4 + 2] = clamp((soft[i] - .35) * 1.6, 0, 1) * 255; md.data[i * 4 + 3] = 255; const q = soft[i]; if (x > 60 && x < 210 && y > 110 && y < 370 && q > best) { best = q; spot = [ART.x0 + x, y]; } }
    nx.putImageData(d, 0, 0); mx.putImageData(md, 0, 0); const none = h('canvas', {width: 2, height: 2}); return {ims: [room, none, nc, mc, none, none], spot};
  }

  /* 提前备好：票夹一打开就取图、编着色器、传贴图、拆「票夹」和按钮上的字。点下去只剩拍一张票夹 */
  let P = null;
  function prep(T) {
    const W = ph().offsetWidth, H = ph().offsetHeight, dpr = Math.min(clamp(window.devicePixelRatio || 1, 2, 3), 2048 / H), cover = T.cover || '', key = [W, H, dpr, cover].join();
    if (P && !P.used && !P.dead && P.key === key) return P; if (P) P.free();
    const p = P = {key, W, H, dpr, used: false, dead: false, ok: false}, cv = p.cv = h('canvas', {class: 'de-cv', width: Math.round(W * dpr), height: Math.round(H * dpr), 'aria-hidden': 'true'}), gl = p.gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance'});
    p.free = () => { if (p.dead) return; p.dead = true; p.mo && p.mo.disconnect(); const x = gl && gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); cv.width = cv.height = 1; p.tx = p.at = p.bits = null; if (P === p) P = null; };
    p.ready = (async () => {
      const t0 = performance.now(), any = PRINT.test(cover) ? null : await plain(cover), ims = any ? any.ims : await Promise.all(['room.webp', 'out.webp', 'norm.webp', 'mask.webp', 'cat.webp', 'catn.webp'].map(load)); p.any = any && any.spot; p.took = performance.now() - t0; if (p.dead) return; if (!gl || ims.some(i => !i)) { p.bad = true; return; }
      const sh1 = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }, prog = (v, f) => { const q = gl.createProgram(); gl.attachShader(q, sh1(gl.VERTEX_SHADER, v)); gl.attachShader(q, sh1(gl.FRAGMENT_SHADER, f)); gl.linkProgram(q); const u = {}, n = gl.getProgramParameter(q, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(q, i).name; u[a] = gl.getUniformLocation(q, a); } return {p: q, u, a: gl.getAttribLocation(q, 'aP')}; };
      const tex = p.tex = src => { const o = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(q => gl.texParameteri(gl.TEXTURE_2D, q[0], q[1])); if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); return o; };
      p.pS = prog(VS, FS_SH); p.pM = prog(VS, FS); p.pP = prog(VS_P, FS_P); await sleep(0); if (p.dead) return;
      p.tx = {room: tex(ims[0]), out: tex(ims[1]), norm: tex(ims[2]), mask: tex(ims[3]), cat: tex(ims[4]), catn: tex(ims[5]), at: tex(), sh: tex(), warm: tex(), wal: tex()}; await sleep(0); if (p.dead) return;
      p.SW = Math.round(W * .75); p.SH = Math.round(H * .75); gl.bindTexture(gl.TEXTURE_2D, p.tx.sh); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, p.SW, p.SH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); p.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, p.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, p.tx.sh, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, p.tx.warm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GX, GY, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(GX * GY * 4));
      p.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, p.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); p.vbo = gl.createBuffer();
      /* 火光落在什么颜色上，周围就染上一点那个颜色 */
      const tiny = h('canvas', {width: GX, height: GY}), tq = tiny.getContext('2d'); tq.drawImage(ims[0], 0, 0, GX, GY); p.alb = tq.getImageData(0, 0, GX, GY).data;
      /* 纸屑：每一笔裁到一张小图集里。字照 DOM 的排法写在原位 */
      const go = FIN.hand().start, ui = getComputedStyle(ph()).getPropertyValue('--ui') || 'sans-serif', rnd = p.rnd = rng(T.seed || 7), at = p.at = h('canvas', {width: AT, height: AT}), ax = at.getContext('2d'); p.bits = []; let sx = 2, sy = 2, sh = 0; const slot = p.slot = (a, b) => { if (sx + a + 2 > AT) { sx = 2; sy += sh + 2; sh = 0; } const o = [sx, sy]; sx += a + 2; sh = Math.max(sh, b); return sy + b < AT ? o : null; };
      p.mk = (a, b, cpu) => { const k = h('canvas', {width: Math.ceil(a * dpr), height: Math.ceil(b * dpr)}), x = k.getContext('2d', {willReadFrequently: !!cpu}); x.scale(dpr, dpr); return [k, x]; };
      p.chop = o => { const ps = strokes(o.cv); if (!ps.length) return; const L = Math.min(...ps.map(q => q.x0)), Rr = Math.max(...ps.map(q => q.x1)); ps.forEach(q => { const a = q.x1 - q.x0, b = q.y1 - q.y0, s = slot(a, b); if (!s) return; const im = ax.createImageData(a, b); for (const k of q.px) { const x = k % q.W, y = (k - x) / q.W, i = ((y - q.y0) * a + x - q.x0) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = q.src[k * 4 + 3]; } ax.putImageData(im, s[0], s[1]);
        p.bits.push({u: s[0], v: s[1], a, b, x: o.x + (q.x0 + a / 2) / dpr, y: o.y + (q.y0 + b / 2) / dpr, z: o.z, t0: o.at - 120 + (q.x0 - L) / Math.max(1, Rr - L) * 380 + rnd() * 300, ms: 1000 + rnd() * 650, rot: (rnd() - .5) * 2.6, spin: 2 + rnd() * 5, ph: rnd() * 6.3, dx: 6 + rnd() * 34, dy: 26 + rnd() * 60, sw: 5 + rnd() * 9}); }); };
      const word = (s, font, x, y, lh, sp) => { const [k, q] = p.mk(W, lh, 1); q.font = font; q.textBaseline = 'alphabetic'; q.fillStyle = '#fff'; const m = q.measureText(s), A = m.fontBoundingBoxAscent || 16, B = m.fontBoundingBoxDescent || 4, base = (lh - A - B) / 2 + A, wd = Array.from(s).reduce((a, ch) => a + q.measureText(ch).width + sp, 0); let u = x == null ? go.x + (go.w - wd) / 2 : x; for (const ch of s) { q.fillText(ch, u, base); u += q.measureText(ch).width + sp; } return {cv: k, x: 0, y}; };
      p.chop({...word('票夹', `700 23px ${ui}`, 16, 94, 46, 0), at: 420, z: 3}); p.chop({...word('开始游戏', `700 16px ${ui}`, null, go.y, go.h, 16 * .12), at: 300, z: 2});
      p.ok = true;
    })().catch(e => { console.error('dream-e', e); p.bad = true; });
    return p;
  }

  function build(root, T, c, w) {
    const p = prep(T); if (p.ok) return start(root, T, c, w, p);
    /* 还没备好就点了：票先轻轻起伏着等 */
    let on = 1; const t0 = performance.now(), f = () => { if (!on || !root.isConnected) return; w.set({s: 1 + .012 * Math.sin((performance.now() - t0) / 260)}); requestAnimationFrame(f); }; requestAnimationFrame(f);
    return p.ready.then(() => { on = 0; w.set({}); return p.bad || p.dead ? MORPH.build(root, T, c, w) : start(root, T, c, w, p); });
  }

  function start(root, T, c, w, p) {
    p.used = true; const {W, H, dpr, cv, gl, tx, pS, pM, pP, quad, vbo, fb, SW, SH, bits, alb, at} = p, tk = c.hand.ticket, go = c.hand.start, t = c.touch;
    p.mo = new MutationObserver(() => { if (!root.isConnected) p.free(); }); p.mo.observe(root.parentNode, {childList: true});   // 这一层一撤就全放掉
    w.around = () => {};                                                 // 票夹其余的东西由这一层自己收
    /* 票夹拍成一张。票上的字先连着拍，下一帧再拆，第一帧不等它 */
    const D = w.deck, deck = D.gl.canvas, [wal, wx] = p.mk(W, H), zz = deck.width / W, LOW = Math.floor(tk.h * .55), lowH = tk.h - LOW, own = w.card.querySelector('img');   // 平放的那张票，票夹自己存过一份
    const rr = (x, a, b, e, f, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + e, b, a + e, b + f, r); x.arcTo(a + e, b + f, a, b + f, r); x.arcTo(a, b + f, a, b, r); x.arcTo(a, b, a + e, b, r); x.closePath(); };
    wx.fillStyle = '#050505'; wx.fillRect(0, 0, W, H); wx.drawImage(deck, 0, 0, W, H); wx.drawImage(own, tk.x, tk.y, tk.w, tk.h);
    wx.fillStyle = '#fff'; rr(wx, go.x, go.y, go.w, go.h, go.h / 2); wx.fill(); gl.bindTexture(gl.TEXTURE_2D, tx.wal); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wal); gl.bindTexture(gl.TEXTURE_2D, tx.at); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, at);
    let cutAt = 3; const cut = () => { /* 票拍两遍：有字的、没字的。同一个引擎、同样的取样，相减剩下的就只有字 */
      const [full, fx] = p.mk(tk.w, lowH, 1), [bare, bx] = p.mk(tk.w, lowH, 1), flat = h('canvas', {width: Math.round(tk.w * zz), height: Math.round(tk.h * zz)}), r = D.res[D.cards[0].key], keep = [r.text, r.ink, D.hideCentre, D.only];
      D.hideCentre = false; D.only = 0; r.text = D.blank; r.ink = null; D.draw(); flat.getContext('2d').drawImage(deck, Math.round(tk.x * zz), Math.round(tk.y * zz), flat.width, flat.height, 0, 0, flat.width, flat.height); [r.text, r.ink, D.hideCentre, D.only] = keep; fx.drawImage(own, 0, -LOW, tk.w, tk.h); bx.drawImage(flat, 0, -LOW, tk.w, tk.h);
      const a = fx.getImageData(0, 0, full.width, full.height), b = bx.getImageData(0, 0, full.width, full.height).data, d = a.data; for (let i = 0; i < d.length; i += 4) { const k = Math.max(0, (d[i] - b[i]) / Math.max(12, 255 - b[i]), (d[i + 1] - b[i + 1]) / Math.max(12, 255 - b[i + 1])); d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = k < .035 ? 0 : Math.min(255, k * 255); } fx.putImageData(a, 0, 0);
      p.chop({cv: full, x: tk.x, y: tk.y + LOW, at: 620, z: 4}); wx.save(); wx.beginPath(); rr(wx, tk.x, tk.y, tk.w, tk.h, tk.r); wx.clip(); wx.drawImage(bare, tk.x, tk.y + LOW, tk.w, lowH); wx.restore();
      const y0 = Math.floor((tk.y + LOW) * dpr), hh = Math.min(wal.height - y0, Math.ceil(lowH * dpr) + 2), strip = h('canvas', {width: wal.width, height: hh}); strip.getContext('2d').drawImage(wal, 0, -y0); gl.bindTexture(gl.TEXTURE_2D, tx.wal); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, gl.RGBA, gl.UNSIGNED_BYTE, strip); gl.bindTexture(gl.TEXTURE_2D, tx.at); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, at); };
    const grid = new Uint8Array(GX * GY * 4), heat = new Float32Array(GX * GY), seen = new Float32Array(GX * GY), MAX = 420, vb = new Float32Array(MAX * 48); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, vb.byteLength, gl.DYNAMIC_DRAW); let vn = 0;
    const piece = (g, x, y, rot, fx, k, r, gg, b, a, dy2) => { if (a <= .003 || vn >= MAX) return; const co = Math.cos(rot), si = Math.sin(rot), hw = g.a / dpr / 2 * k, hh2 = g.b / dpr / 2 * k; for (let i = 0; i < 6; i++) { const e = i === 0 || i === 2 || i === 3 ? -1 : 1, f = i < 2 || i === 4 ? -1 : 1, lx = e * hw * fx, ly = f * hh2, o = vn * 48 + i * 8; vb[o] = x + lx * co - ly * si; vb[o + 1] = y + lx * si + ly * co + (dy2 || 0); vb[o + 2] = (g.u + (e > 0 ? g.a : 0)) / AT; vb[o + 3] = (g.v + (f > 0 ? g.b : 0)) / AT; vb[o + 4] = r; vb[o + 5] = gg; vb[o + 6] = b; vb[o + 7] = a; } vn++; };

    /* ---- 镜头 ---- */
    const s0 = Math.max(tk.w / 360, tk.h / 480), s1 = Math.max(H / 480, W / 222), C0 = [tk.x + tk.w / 2, tk.y + tk.h / 2], cam = {x: 180, y: 240, s: s0, cx: C0[0], cy: C0[1]}, vh = H / s1;
    const seg = FIN.seg, E = FIN.E, mix = FIN.mix, bgc = (() => { const d = document.createElement('canvas').getContext('2d'); d.fillStyle = getComputedStyle(root).getPropertyValue('--bg').trim() || '#0a0a0a'; d.fillRect(0, 0, 1, 1); return Array.from(d.getImageData(0, 0, 1, 1).data).slice(0, 3).map(v => v / 255); })();
    const way = p.any ? PATH.map(([m, x, y]) => m >= 2850 ? [m, clamp((p.any[0] - 170) * s1 / W + .5, .15, .85), clamp((p.any[1] - (vh < 470 ? 262 : 240)) * s1 / H + .5, .2, .8)] : [m, x, y]) : PATH;
    const walk = ms => { let i = 0; while (i < way.length - 2 && ms > way[i + 1][0]) i++; const P = j => way[clamp(j, 0, way.length - 1)], k = clamp((ms - P(i)[0]) / (P(i + 1)[0] - P(i)[0]), 0, 1), f = a => { const [p, q, r, s] = [P(i - 1)[a], P(i)[a], P(i + 1)[a], P(i + 2)[a]]; return .5 * (2 * q + (r - p) * k + (2 * p - 5 * q + 4 * r - s) * k * k + (3 * q - 3 * r + s - p) * k * k * k); }; return [f(1) * W, f(2) * H]; };
    const MAT = {stardust: 0, paper: 1, survival: typeof WEATHER_OF !== 'undefined' && WEATHER_OF[T.pal] === 'snow' ? 4 : 2, cyber: 3}[T.look] || 0, L = {x: C0[0] - tk.w * .06, y: C0[1], vx: 0, vy: 0, hold: 0}, buzz = {}, once = (k, v) => { if (!buzz[k] && !rewind) { buzz[k] = 1; c.vib(v); } }; const lean = [0, 0]; let relit = 0, rewind = false, last = 0, wind = 0, ex = 0, lost = 0, hold0 = 0, pu = 0, idle = 0, lin = 0, lt = 0, px = 0, py = 0;
    root.append(cv);

    function frame(u, n) {
      if (u >= LAND - 1e-6 && !hold0) hold0 = n; const ms = u * MS + (hold0 ? u > LAND + 1e-6 ? WAIT : Math.min(WAIT, n - hold0) : 0), dt = last ? clamp(n - last, 0, 50) / 1000 : 0; last = n; if (lost || p.dead) return; const back = u < pu - 1e-6; pu = u; if (cutAt && !--cutAt) cut(); rewind = back; if (back) { hold0 = 0; L.hold = 0; ex *= .9; }
      /* 灯：灭之前先亮一下，灭了以后灯丝慢慢凉 */
      const on = LAMP.map(a => ms < a - 70 || ms <= 0 ? 1 : ms < a ? 1.12 : ms < a + 40 ? .25 : ms < a + 75 ? .5 : 0), gw = LAMP.map(a => ms < a + 75 ? 0 : .62 * Math.exp(-(ms - a - 75) / 300)); LAMP.forEach((a, i) => { if (ms >= a) once('l' + i, [8, 8, 12, 16][i]); });
      /* 网慢停在半路：火光不停，自己多转几圈，等到了再接着走 */
      lin += ((idle ? 1 : 0) - lin) * Math.min(1, dt * 2.5); if (idle) lt += dt; idle = 0;
      const dim = seg(ms, DIM[0], DIM[1], E.io), z = seg(ms, ZOOM[0], ZOOM[1], E.io), push = 1 + .05 * seg(ms, ZOOM[1] - 500, END, E.out2), rev = seg(ms, REV[0], REV[1]), re = ms > LIT;
      px += ((t.tx || 0) - px) * Math.min(1, dt * 5); py += ((t.ty || 0) - py) * Math.min(1, dt * 5);
      cam.s = Math.exp(mix(Math.log(s0), Math.log(s1), z)) * push; cam.cx = mix(C0[0], W / 2, z); cam.cy = mix(C0[1], H / 2, z); cam.x = mix(180, 170, z) + px * 3 * z; cam.y = mix(240, vh < 470 ? 262 : 240, z) + py * 3 * z;
      /* 火光：弹簧牵着，慢半拍，拿不稳。松手以后停一停再自己走 */
      if (t.down) L.hold = n; const mine = back || re ? 0 : t.down ? 1 : clamp(1 - (n - L.hold - 350) / 600, 0, 1) * (L.hold ? 1 : 0), au = ms > LIT ? [W * .37, H * .395] : walk(ms), sha = mine > 0 ? 1 : .7, gx = mix(au[0], t.x, mine) + Math.sin(lt * .9) * W * .2 * lin * (1 - mine) + (Math.sin(n * .0031) * 5 + Math.sin(n * .0083 + 1) * 2.2) * sha * dim, gy = mix(au[1], t.y - 30, mine) + Math.sin(lt * 1.37) * H * .13 * lin * (1 - mine) + (Math.sin(n * .0026 + 2) * 6 + Math.sin(n * .0097) * 1.8) * sha * dim, k = mine ? 95 : 60, da = 2 * Math.sqrt(k) * .62;
      for (let i = 0; i < 4; i++) { const q = dt / 4; L.vx += ((gx - L.x) * k - L.vx * da) * q; L.vy += ((gy - L.y) * k - L.vy * da) * q; L.x += L.vx * q; L.y += L.vy * q; }
            /* 火快灭时乱晃，灭；再亮就是阿蓬手里那一处：先「噗」地小小一团，缩一下，再撑开 */
      const die = seg(ms, OUT[0], OUT[1]), gut = die > 0 && die < 1 ? .55 + .45 * Math.sin(ms * .11) : 1, pop = [W * .37, H * .395], o1 = seg(ms, REV[0], REV[0] + 170, E.out3), o2 = seg(ms, REV[0] + 170, REV[0] + 330, E.io), o3 = seg(ms, REV[0] + 330, REV[1] - 40, E.io), pr = 102 * o1 - 24 * o2 + (Math.hypot(W, H) + 120) * o3;
      if (re && !relit && !back) { relit = 1; L.x = pop[0]; L.y = pop[1]; L.vx = L.vy = 0; } if (!re) relit = 0;
      lean[0] += (clamp(-L.vx / 420, -1.5, 1.5) + die * (1 - die) * 5 * Math.sin(ms * .05) - lean[0]) * Math.min(1, dt * 11); lean[1] += (clamp(-L.vy / 700, -.7, .9) - lean[1]) * Math.min(1, dt * 11);
      const lx = (L.x - cam.cx) / cam.s + cam.x, ly = (L.y - cam.cy) / cam.s + cam.y, fl = 1 + .05 * Math.sin(n * .013) + .035 * Math.sin(n * .031 + 1) + .02 * Math.sin(n * .071), sp = Math.min(.18, Math.hypot(L.vx, L.vy) / 6000), R = mix(170, 82, seg(ms, DIM[0], DIM[1] + 250, E.io)) * (1 + .16 * seg(t.hold, 200, 1400)), fed = bits.reduce((a, b) => { const q = ms - b.t0 - b.ms; return q > 0 && q < 400 ? a + Math.exp(-q / 90) : a; }, 0), gain = (1 + Math.min(.45, fed * .05)) * fl * (1 - sp) * (re ? 1.25 * seg(ms, LIT, LIT + 90) : gut * (1 - die));
      /* 余温：照过的地方记住，慢慢往旁边漫 */
      const roomOn = seg(ms, 850, 1350), cap = seg(ms, 850, 2300), dawn = seg(ms, DAWN[0], DAWN[1], E.io); let j = 0;
      for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++, j++) { const qx = ART.x0 + (x + .5) * 10 - lx, qy = (y + .5) * 10 - ly, d = qx * qx + qy * qy, e = Math.exp(-d / (R * R * 1.15)); if (dt) { heat[j] += e * dt * 2.1 * roomOn * (1 - heat[j]); heat[j] -= heat[j] * dt * (die > 0 ? 3.2 : .12); seen[j] = Math.max(seen[j], Math.min(1, seen[j] + Math.exp(-d / (R * R * 2.6)) * dt * 6.5 * roomOn)); if (x && x < GX - 1 && y && y < GY - 1) heat[j] += (heat[j - 1] + heat[j + 1] + heat[j - GX] + heat[j + GX] - 4 * heat[j]) * Math.min(.2, dt * 1.5); } if (back) { seen[j] = Math.min(seen[j], cap); heat[j] = Math.min(heat[j], cap); } grid[j * 4] = Math.min(255, Math.max(heat[j], 0) * 255); grid[j * 4 + 1] = Math.min(255, Math.max(seen[j], seg(ms, 2050, 2600)) * 255); }
      const ci = clamp(Math.floor((lx - ART.x0) / 10), 0, GX - 1) + clamp(Math.floor(ly / 10), 0, GY - 1) * GX, bo = i => Math.pow(alb[ci * 4 + i] / 255, 2) * .8 + .08; if (!L.b) L.b = [bo(0), bo(1), bo(2)]; for (let i = 0; i < 3; i++) L.b[i] += (bo(i) - L.b[i]) * Math.min(1, dt * 7);
      const turn = seg(ms, TURN[0], TURN[1], E.io) * 7; if (turn > .5) once('cat', [8, 70, 8]); if (die >= 1) once('out', 10); if (re) once('land', [18, 40, 8]);

      gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      const use = (P, a, b) => { gl.useProgram(P.p); const l = gl.getAttribLocation(P.p, 'aP'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); gl.viewport(0, 0, a, b); gl.uniform2f(P.u.uRes, W, H); gl.uniform2f(P.u.uCam, cam.x, cam.y); gl.uniform2f(P.u.uCen, cam.cx, cam.cy); gl.uniform1f(P.u.uS, cam.s); gl.uniform1f(P.u.uCatF, turn); gl.uniform4f(P.u.uL, lx, ly, 34, R); }, bind = (P, m) => m.forEach(([a, o], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, o); gl.uniform1i(P.u[a], i); });
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.warm); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GX, GY, gl.RGBA, gl.UNSIGNED_BYTE, grid);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); use(pS, SW, SH); bind(pS, [['uNorm', tx.norm], ['uCatN', tx.catn]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); use(pM, cv.width, cv.height); const U = pM.u; bind(pM, [['uNorm', tx.norm], ['uCatN', tx.catn], ['uWal', tx.wal], ['uRoom', tx.room], ['uOut', tx.out], ['uMask', tx.mask], ['uCat', tx.cat], ['uSh', tx.sh]].concat([['uWarm', tx.warm]]).slice(0, 9));
      gl.uniform4f(U.uLamp, on[0], on[1], on[2], on[3]); gl.uniform4f(U.uGlow, gw[0], gw[1], gw[2], gw[3]); gl.uniform4f(U.uTk, tk.x, tk.y, tk.w, tk.h); gl.uniform1f(U.uR, tk.r); gl.uniform1f(U.uBtn, go.y + go.h / 2); gl.uniform2f(U.uCam0, 180, 240); gl.uniform1f(U.uS0, s0); gl.uniform2f(U.uShPx, 1 / SW, 1 / SH); gl.uniform2f(U.uPar, px * 5 * z + (cam.x - lx) * .02, py * 4 * z); gl.uniform3f(U.uBounce, L.b[0], L.b[1], L.b[2]); gl.uniform3f(U.uBg, bgc[0], bgc[1], bgc[2]); gl.uniform1f(U.uDim, dim); gl.uniform1f(U.uEdge, dim * (1 - seg(z, .8, 1))); gl.uniform1f(U.uGain, gain); gl.uniform1f(U.uDawn, dawn * .8 * (1 - .80 * die)); gl.uniform1f(U.uGeese, seg(ms, GEESE[0], GEESE[1])); gl.uniform1f(U.uTime, (n % 100000) / 1000); gl.uniform1f(U.uFlame, seg(ms, LAMP[3] - 40, LAMP[3] + 200, v => 1 + 2.2 * Math.pow(v - 1, 3) + 1.2 * Math.pow(v - 1, 2)) * gut * (1 - die) * (.94 + .06 * Math.sin(n * .021))); gl.uniform1f(U.uSmoke, re ? 0 : seg(ms, OUT[1] - 60, LIT)); gl.uniform2f(U.uFl, L.x, L.y); gl.uniform2f(U.uLean, lean[0], lean[1]); gl.uniform3f(U.uPop, pop[0], pop[1], pr); gl.uniform1f(U.uRev, rev); gl.uniform1f(U.uMat, MAT); gl.uniform3f(U.uFar, 170, vh < 470 ? 262 : 240, s1); gl.uniform1f(U.uSeed, (n % 640) | 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      /* 字和钟 */
      vn = 0; wind += (clamp((t.down ? t.vx : 0) * .05, -40, 40) - wind) * Math.min(1, dt * 3); ex += wind * dt * 3;
      /* 字：松开，飘起来，被火光吸过去，烧掉。火跟着手走，字也就跟着手走 */
      for (const b of bits) { const v = clamp((ms - b.t0) / b.ms, 0, 1); if (v >= 1) continue; const loose = seg(v, 0, .2, E.io), fly = seg(v, .12, 1), f2 = Math.pow(fly, 1.5), pull = Math.pow(seg(v, .38, 1), 2.6), hot = seg(v, .80, .97), lamp = b.z === 2 ? on[2] : b.z === 3 ? on[3] : 1 - dim * .8;
        const x0 = b.x + b.dx * f2 + Math.sin(b.ph + fly * 5) * b.sw * fly + ex * fly * (1 - pull), y0 = b.y - b.dy * f2 + Math.cos(b.ph + fly * 4) * b.sw * .5 * fly + loose * 1.2 * (1 - fly), x = mix(x0, L.x, pull), y = mix(y0, L.y, pull), d = Math.hypot(x - L.x, y - L.y) / (R * cam.s), li = Math.min(1, 1.6 / Math.pow(1 + d * d * 1.3, 2) + .5), g = Math.max(lamp, li), dark = b.z === 2 ? on[2] : 0;
        const r = mix(g, .067, dark), gg = mix(g * mix(1, mix(.82, .62, hot), dim), .067, dark), bb = mix(g * mix(1, mix(.60, .22, hot), dim), .067, dark); piece(b, x, y, b.rot * f2 + Math.sin(b.ph + n * .004) * .10 * loose, mix(1, Math.cos(fly * b.spin), fly * .9), mix(1, .18, Math.pow(pull, .8)), r, gg, bb, 1 - seg(v, .97, 1)); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(pP.p); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, vb.subarray(0, vn * 48)); [['aP', 2, 0], ['aT', 2, 8], ['aC', 4, 16]].forEach(([a, s, o]) => { const l = gl.getAttribLocation(pP.p, a); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, o); }); gl.uniform2f(pP.u.uRes, W, H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.at); gl.uniform1i(pP.u.uAt, 0); gl.drawArrays(gl.TRIANGLES, 0, vn * 6);
      ['aT', 'aC'].forEach(a => { const l = gl.getAttribLocation(pP.p, a); l > 0 && gl.disableVertexAttribArray(l); });
      if (u >= 1) lost = 1;
    }
    frame(0, 0); last = 0; return {frame, wait() { idle = 1; }};
  }
  return {ms: MS, land: LAND, hold: HOLD, prep, build};
})();
