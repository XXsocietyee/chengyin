/* 入梦 e · 灯灭。一块 WebGL1 画布：票夹（拍成一张图）→ 一盏盏灭 → 只剩一小团火光 → 火光照到的地方是画里的屋子 → 天亮。
   坐标两套：屏幕（CSS 像素，y 向下）和画里的像素（360×480 那张封面，下面都叫「画里」）。镜头把画里的点放到屏幕上。
   素材见 site/assets/dream/e/SOURCES.md。 */
DREAM.of.e = (() => {
  /* 公用层在 LAND 那一刻要停半秒等第一屏画好：这半秒算进节拍里，画面不停。看到的一共 5 秒 */
  const LM = 3450, WAIT = 500, END = 5000, MS = END - WAIT, LAND = LM / MS, HOLD = .6, DIR = 'assets/dream/e/';
  const ART = {x0: 36, w: 270, h: 480}, GX = 27, GY = 48;                 // 贴图只收了画里 x 36～306；余温的格子 10 像素一格
  const CAT = {x: 98, y: 248, w: 68, h: 76};
  /* 节拍，毫秒。灯：右边的卡、左边的卡、按钮、标题和票边 */
  const LAMP = [220, 480, 800, 1040], DIM = [780, 1700], ZOOM = [1050, 2750], CLOCK = [620, 2450], DAWN = [2750, 4250], TURN = [2950, 3450], FULL = [3450, 4250], REV = [3950, 5000];
  /* 没人碰的时候，火光自己走的路：[毫秒, 屏宽的几分之几, 屏高的几分之几]。先在猫背上停一停，再抬头看窗，看毛巾，扫过榻榻米，回到猫 */
  const PATH = [[0, .44, .5], [1150, .44, .5], [1600, .36, .53], [2050, .52, .34], [2450, .78, .42], [2800, .78, .69], [3150, .45, .74], [3500, .37, .6], [5000, .4, .58]];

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
  const FS = HEAD + `uniform sampler2D uWal,uRoom,uOut,uMask,uCat,uSh,uWarm;uniform vec4 uLamp,uGlow,uTk;uniform vec2 uCam0,uShPx;uniform vec3 uBounce,uBg;uniform float uS0,uR,uDim,uGain,uDawn,uFull,uSun,uRev,uSeed,uBtn,uEdge;
    float box(vec2 p,vec4 b,float r){vec2 q=abs(p-b.xy-b.zw*.5)-b.zw*.5+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    vec3 lampOut(vec3 c,float on,float g){float l=dot(c,vec3(.3,.59,.11));return c*on+vec3(1.,.42,.13)*(l*l*.9+l*.12)*g;}   // 灯丝：先丢掉颜色，最亮的地方最后才凉
    void main(){
      vec2 q=(vP-uCen)/uS+uCam,p0=uTk.xy+uTk.zw*.5+(q-uCam0)*uS0;float dTk=box(p0,uTk,uR);
      /* 票夹 */
      vec3 w=texture2D(uWal,vP/uRes).rgb;
      float below=smoothstep(uTk.y+uTk.w+8.,uTk.y+uTk.w+16.,vP.y),above=1.-smoothstep(uTk.y-14.,uTk.y-6.,vP.y),right=step(uRes.x*.5,vP.x),mid=(1.-below)*(1.-above);
      vec4 zone=vec4(mid*right,mid*(1.-right),below,above);
      float core=mix(1.,exp(-pow((vP.x-uRes.x*.5)/62.,2.))*(1.1-abs(vP.y-uBtn)/42.),below);
      vec3 col=lampOut(w,dot(zone,uLamp),dot(zone,uGlow)*core*mix(1.,.6,below));
      /* 火光在画里的位置和衰减 */
      vec2 a=art(q);vec4 nt=texture2D(uNorm,a);vec3 n=vec3(nt.rg*2.-1.,0.);n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));float h=nt.b*36.-10.;
      vec4 mk=texture2D(uMask,a);vec3 alb=texture2D(uRoom,a).rgb;
      vec2 qo=q+uPar;vec3 sky=texture2D(uOut,vec2((qo.x-${ART.x0}.)/${ART.w}.,clamp(qo.y/346.,0.,1.))).rgb;
      vec2 cu=catUV(q-uPar*.18);float cb=inBox(cu),cf=floor(uCatF),cm=uCatF-cf,cA=0.;
      if(cb>.5){vec4 c1=texture2D(uCat,cell(cu,cf)),c2=texture2D(uCat,cell(cu,min(7.,cf+1.)));vec4 c=mix(c1,c2,smoothstep(.42,.58,cm));cA=c.a;vec3 cn=mix(texture2D(uCatN,cell(cu,cf)),texture2D(uCatN,cell(cu,min(7.,cf+1.))),cm).rgb;
        alb=mix(alb,c.rgb,cA);vec3 m=vec3(cn.rg*2.-1.,0.);m.z=sqrt(max(.02,1.-dot(m.xy,m.xy)));n=normalize(mix(n,m,cA));h=mix(h,8.+cn.b*13.,cA);mk*=1.-cA;}
      float open=mk.r;alb=mix(alb,sky,open);alb*=alb;                    // 转成线性光再算
      vec2 su=vP/uRes;su.y=1.-su.y;float vis=(texture2D(uSh,su+uShPx*vec2(.7,.3)).r+texture2D(uSh,su+uShPx*vec2(-.3,.7)).r+texture2D(uSh,su+uShPx*vec2(-.7,-.3)).r+texture2D(uSh,su+uShPx*vec2(.3,-.7)).r)*.25;
      vec3 lv=vec3(uL.xy-q,uL.z-h);float d2=dot(lv,lv),d=sqrt(d2),nl=dot(n,lv/d);
      float wrap=max(0.,(nl+.22)/1.22);                                  // 纸会透一点、散一点：背光面不是全黑
      float r2=uL.w*uL.w,att=1./(1.+d2/r2*2.6);att*=att;float wide=1./(1.+dot(lv.xy,lv.xy)/(r2*5.));wide*=wide;
      vec3 fire=vec3(1.,.60,.27);
      vec3 lit=alb*(fire*att*wrap*vis*6.2*uGain+uBounce*fire*wide*.42*uGain);
      vec3 sp=texture2D(uWarm,a).rgb;float warm=sp.r,seen=sp.g;
      lit+=alb*vec3(1.,.50,.24)*warm*warm*(.05+.30*max(0.,n.y*-.7+n.z*.35));
      /* 天亮：光从窗外进来，窗格的影子落在窗台和榻榻米上，跟着太阳（和手机的倾斜）走 */
      float hz=smoothstep(-40.,190.,q.y);
      lit+=open*alb*uDawn*mix(vec3(.30,.42,.75),vec3(1.5,1.12,.82),hz*uDawn)*(.25+.62*uDawn);
      float bl=283.+(q.x-46.)*.2315,fl=391.5+(q.x-46.)*.3625,dy=q.y<fl-1.?q.y-bl:(q.y-fl)*.8+44.,xb=q.x-uSun*dy,pen=.05+dy*.0016;
      float st=abs(fract((xb-82.3)/39.8)-.5);st=smoothstep(.13-pen,.13+pen,.5-st);
      float cs=0.;vec2 qc=catUV(vec2(q.x-uSun*(q.y-314.),314.-(q.y-314.)*1.5));if(q.y>312.&&inBox(qc)>.5)cs=smoothstep(.12,.62,texture2D(uCatN,cell(qc,floor(uCatF+.5))).b);
      float sun=mk.g*st*(1.-cs*.85)*uDawn;
      lit+=alb*(vec3(1.35,.92,.58)*sun*1.9+uDawn*vec3(.17,.18,.25)*(.55+.45*n.z)+mk.b*uDawn*vec3(.75,.62,.45));
      lit+=alb*uFull*vec3(.36,.25,.16)*(.6+.5*wrap);
      if(cA>.01)lit+=alb*cA*uDawn*vec3(.9,.62,.4)*pow(1.-n.z,1.5)*max(0.,-n.y+.35);   // 猫背上的一道边光
      float edge=smoothstep(38.,60.,q.x)*(1.-smoothstep(290.,305.,q.x));lit*=mix(1.,edge,step(q.x,60.)*step(uS,1.4)+step(290.,q.x));
      lit*=step(0.,q.y)*step(q.y,480.);float rim=smoothstep(0.,130.,q.y)*(1.-smoothstep(340.,480.,q.y))*smoothstep(30.,125.,q.x)*(1.-smoothstep(200.,306.,q.x));rim=mix(1.,rim,uEdge);lit*=rim*mix(1.,exp(-dot(lv.xy,lv.xy)/(r2*1.5)),uEdge);
      lit=1.-exp(-lit*1.35);lit=sqrt(lit);
      /* 票：灯灭以后，只有火光照着的地方还看得见；看着看着，票面就成了屋子 */
      if(dTk<1.){vec3 f=texture2D(uWal,clamp(p0/uRes,0.,1.)).rgb;float e=att*wrap;vec3 fl2=1.-exp(-f*f*(fire*att*3.6*uGain+uBounce*fire*wide*.4*uGain)*1.35);f=mix(f,sqrt(fl2)*rim,uDim);col=mix(col,f,1.-smoothstep(-.5,.5,dTk));}
      else col*=1.-uDim*uDim;
      col=mix(col,lit,seen);
      col+=(ign(gl_FragCoord.xy+uSeed)-.5)*(1.6/255.)*uDim;
      float al=1.;
      if(uRev>0.){ /* 低头：屋子往上走，榻榻米先化成第一屏的地，然后是墙，窗子的亮最后离开 */
        float fd=q.y-(391.5+(q.x-46.)*.3625),gr=(nt.r-.5)*50.,line=mix(130.,-225.,uRev),k=fd+gr-line;
        col=mix(col,uBg+col*vec3(.30,.27,.25),smoothstep(-110.,10.,k));al=1.-smoothstep(-55.,45.,k);al=mix(al,0.,smoothstep(.86,1.,uRev));col*=1.-.55*smoothstep(.2,.9,uRev);}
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

  async function build(root, T, c, w) {
    const W = c.W, H = c.H, tk = c.hand.ticket, go = c.hand.start, dpr = Math.min(clamp(window.devicePixelRatio || 1, 2, 3), 2048 / H), t = c.touch, rnd = rng(T.seed || 7);
    const ims = await Promise.all(['room.webp', 'out.webp', 'norm.webp', 'mask.webp', 'cat.webp', 'catn.webp'].map(load));
    const cv = h('canvas', {class: 'de-cv', width: Math.round(W * dpr), height: Math.round(H * dpr), 'aria-hidden': 'true'}), gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance'});
    if (!gl || ims.some(i => !i)) return MORPH.build(root, T, c, w);
    w.around = () => {};                                                 // 票夹其余的东西由这一层自己收

    /* ---- 票夹拍成一张，字单独拿出来 ---- */
    const mk = (a, b) => { const k = h('canvas', {width: Math.ceil(a * dpr), height: Math.ceil(b * dpr)}), x = k.getContext('2d', {willReadFrequently: true}); x.scale(dpr, dpr); return [k, x]; }, D = w.deck, deck = D.gl.canvas;
    const [wal, wx] = mk(W, H), [bare, bx] = mk(tk.w, tk.h), ui = getComputedStyle(w.go).fontFamily;
    /* 票拍两遍：有字的、没字的。同一个引擎、同样的取样，相减剩下的就只有字 */
    const [full, fx] = mk(tk.w, tk.h), snap = x => { D.draw(); const z = deck.width / W; x.drawImage(deck, Math.round(tk.x * z), Math.round(tk.y * z), Math.round(tk.w * z), Math.round(tk.h * z), 0, 0, tk.w, tk.h); };
    { const r = D.res[D.cards[0].key], keep = [r.text, r.ink, D.hideCentre, D.only]; D.hideCentre = false; D.only = 0; snap(fx); r.text = D.blank; r.ink = null; snap(bx); [r.text, r.ink, D.hideCentre, D.only] = keep; D.draw(); }
    const [ink, ix] = mk(tk.w, tk.h); { const a = fx.getImageData(0, 0, ink.width, ink.height), b = bx.getImageData(0, 0, ink.width, ink.height).data, d = a.data; for (let i = 0; i < d.length; i += 4) { const k = Math.max(0, (d[i] - b[i]) / Math.max(12, 255 - b[i]), (d[i + 1] - b[i + 1]) / Math.max(12, 255 - b[i + 1])); d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = k < .035 ? 0 : Math.min(255, k * 255); } ix.putImageData(a, 0, 0); }
    wx.fillStyle = '#050505'; wx.fillRect(0, 0, W, H); wx.drawImage(deck, 0, 0, W, H);
    const rr = (x, a, b, e, f, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + e, b, a + e, b + f, r); x.arcTo(a + e, b + f, a, b + f, r); x.arcTo(a, b + f, a, b, r); x.arcTo(a, b, a + e, b, r); x.closePath(); };
    wx.save(); rr(wx, tk.x, tk.y, tk.w, tk.h, tk.r); wx.clip(); wx.drawImage(bare, tk.x, tk.y, tk.w, tk.h); wx.restore(); wx.fillStyle = '#fff'; rr(wx, go.x, go.y, go.w, go.h, go.h / 2); wx.fill();
    /* 字：照 DOM 的排法写在原位 */
    const word = (s, font, x, y, lh, sp) => { const [k, q] = mk(W, lh); q.font = font; q.textBaseline = 'alphabetic'; q.fillStyle = '#fff'; const m = q.measureText(s), A = m.fontBoundingBoxAscent || 16, B = m.fontBoundingBoxDescent || 4, base = (lh - A - B) / 2 + A, wd = Array.from(s).reduce((a, ch) => a + q.measureText(ch).width + sp, 0); let u = x == null ? go.x + (go.w - wd) / 2 : x; for (const ch of s) { q.fillText(ch, u, base); u += q.measureText(ch).width + sp; } return {cv: k, x: 0, y}; };
    const texts = [{...word('票夹', `700 23px ${ui}`, 16, 94, 46, 0), at: 700, z: 3}, {...word(w.go.textContent, `700 16px ${ui}`, null, go.y, go.h, 16 * .12), at: 560, z: 2}, {cv: ink, x: tk.x, y: tk.y, at: 900, z: 4}];

    /* ---- 纸屑：每一笔裁到一张小图集里 ---- */
    const AT = 1024, at = h('canvas', {width: AT, height: AT}), ax = at.getContext('2d'), bits = []; let sx = 2, sy = 2, sh = 0; const slot = (a, b) => { if (sx + a + 2 > AT) { sx = 2; sy += sh + 2; sh = 0; } const o = [sx, sy]; sx += a + 2; sh = Math.max(sh, b); return sy + b < AT ? o : null; };
    texts.forEach(o => { const ps = strokes(o.cv), L = Math.min(...ps.map(p => p.x0)), R = Math.max(...ps.map(p => p.x1)); ps.forEach(p => { const a = p.x1 - p.x0, b = p.y1 - p.y0, s = slot(a, b); if (!s) return; const im = ax.createImageData(a, b); for (const q of p.px) { const x = q % p.W, y = (q - x) / p.W, i = ((y - p.y0) * a + x - p.x0) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = p.src[q * 4 + 3]; } ax.putImageData(im, s[0], s[1]);
      bits.push({u: s[0], v: s[1], a, b, x: o.x + (p.x0 + a / 2) / dpr, y: o.y + (p.y0 + b / 2) / dpr, z: o.z, t0: o.at + (p.x0 - L) / Math.max(1, R - L) * 420 + rnd() * 380, ms: 1250 + rnd() * 900, rot: (rnd() - .5) * 2.6, spin: 2 + rnd() * 5, ph: rnd() * 6.3, dx: 10 + rnd() * 46, dy: 34 + rnd() * 84, sw: 5 + rnd() * 9}); }); });
    /* 钟：和状态栏同一个位置、同一种字 */
    const sbs = $('.sb>span', ph()), clk = {ok: false, g: {}, x: 38, y: 17, m: 581, hh: 20}; if (sbs) { const b = sbs.getBoundingClientRect(), P = ph().getBoundingClientRect(), z = W / P.width, cs = getComputedStyle(sbs), f = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, lh = b.height * z; clk.ok = true; clk.x = (b.left - P.left) * z; clk.y = (b.top - P.top) * z; clk.lh = lh; clk.c = /rgb\((\d+), (\d+), (\d+)/.exec(cs.color).slice(1).map(v => v / 255);
      '0123456789:'.split('').forEach(ch => { const [k, q] = mk(16, lh + 6); q.font = f; q.fillStyle = '#fff'; const m = q.measureText(ch), A = m.fontBoundingBoxAscent, B = m.fontBoundingBoxDescent; let gw = m.width; if (ch === ':') { /* 冒号夹在数字中间会抬高一点、收窄一点：照整串排，只裁它那一段 */ const d = q.measureText('9').width, r = q.measureText('41').width; gw = q.measureText('9:41').width - d - r; q.save(); q.beginPath(); q.rect(1, 0, gw, lh + 6); q.clip(); q.fillText('9:41', 1 - d, 3 + (lh - A - B) / 2 + A); q.restore(); } else q.fillText(ch, 1, 3 + (lh - A - B) / 2 + A); const s = slot(k.width, k.height); ax.drawImage(k, s[0], s[1]); clk.g[ch] = {u: s[0], v: s[1], a: k.width, b: k.height, w: gw}; }); }
    /* 火光落在什么颜色上，周围就染上一点那个颜色 */
    const tiny = h('canvas', {width: GX, height: GY}), tq = tiny.getContext('2d'); tq.drawImage(ims[0], 0, 0, GX, GY); const alb = tq.getImageData(0, 0, GX, GY).data;

    /* ---- GL ---- */
    const sh1 = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }, prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh1(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh1(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a] = gl.getUniformLocation(p, a); } return {p, u}; };
    const pS = prog(VS, FS_SH), pM = prog(VS, FS), pP = prog(VS_P, FS_P), tex = src => { const o = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(q => gl.texParameteri(gl.TEXTURE_2D, q[0], q[1])); if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); return o; };
    const tx = {wal: tex(wal), room: tex(ims[0]), out: tex(ims[1]), norm: tex(ims[2]), mask: tex(ims[3]), cat: tex(ims[4]), catn: tex(ims[5]), at: tex(at), sh: tex(), warm: tex()}, SW = Math.round(W * .75), SH = Math.round(H * .75), grid = new Uint8Array(GX * GY * 4), heat = new Float32Array(GX * GY), seen = new Float32Array(GX * GY);
    gl.bindTexture(gl.TEXTURE_2D, tx.sh); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SW, SH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx.sh, 0);
    gl.bindTexture(gl.TEXTURE_2D, tx.warm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GX, GY, 0, gl.RGBA, gl.UNSIGNED_BYTE, grid);
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const MAX = bits.length + 24, vb = new Float32Array(MAX * 6 * 8), vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, vb.byteLength, gl.DYNAMIC_DRAW); let vn = 0;
    const piece = (g, x, y, rot, fx, k, r, gg, b, a, dy2) => { if (a <= .003 || vn >= MAX) return; const co = Math.cos(rot), si = Math.sin(rot), hw = g.a / dpr / 2 * k, hh2 = g.b / dpr / 2 * k; for (let i = 0; i < 6; i++) { const e = i === 0 || i === 2 || i === 3 ? -1 : 1, f = i < 2 || i === 4 ? -1 : 1, lx = e * hw * fx, ly = f * hh2, o = vn * 48 + i * 8; vb[o] = x + lx * co - ly * si; vb[o + 1] = y + lx * si + ly * co + (dy2 || 0); vb[o + 2] = (g.u + (e > 0 ? g.a : 0)) / AT; vb[o + 3] = (g.v + (f > 0 ? g.b : 0)) / AT; vb[o + 4] = r; vb[o + 5] = gg; vb[o + 6] = b; vb[o + 7] = a; } vn++; };

    /* ---- 镜头 ---- */
    const s0 = Math.max(tk.w / 360, tk.h / 480), s1 = Math.max(H / 480, W / 222), C0 = [tk.x + tk.w / 2, tk.y + tk.h / 2], cam = {x: 180, y: 240, s: s0, cx: C0[0], cy: C0[1]}, vh = H / s1;
    const seg = FIN.seg, E = FIN.E, mix = FIN.mix, bgc = (() => { const d = document.createElement('canvas').getContext('2d'); d.fillStyle = getComputedStyle(root).getPropertyValue('--bg').trim() || '#0a0a0a'; d.fillRect(0, 0, 1, 1); return Array.from(d.getImageData(0, 0, 1, 1).data).slice(0, 3).map(v => v / 255); })();
    const walk = ms => { let i = 0; while (i < PATH.length - 2 && ms > PATH[i + 1][0]) i++; const P = j => PATH[clamp(j, 0, PATH.length - 1)], k = clamp((ms - P(i)[0]) / (P(i + 1)[0] - P(i)[0]), 0, 1), f = a => { const [p, q, r, s] = [P(i - 1)[a], P(i)[a], P(i + 1)[a], P(i + 2)[a]]; return .5 * (2 * q + (r - p) * k + (2 * p - 5 * q + 4 * r - s) * k * k + (3 * q - 3 * r + s - p) * k * k * k); }; return [f(1) * W, f(2) * H]; };
    const L = {x: C0[0] - tk.w * .06, y: C0[1], vx: 0, vy: 0, hold: 0}, buzz = {}, once = (k, v) => { if (!buzz[k]) { buzz[k] = 1; c.vib(v); } }; let last = 0, wind = 0, ex = 0, lost = 0, hold0 = 0, idle = 0, lin = 0, lt = 0, side = 0, px = 0, py = 0;
    root.append(cv); root.classList.add('de-clk');

    function frame(u, n) {
      if (u >= LAND - 1e-6 && !hold0) hold0 = n; const ms = u * MS + (hold0 ? u > LAND + 1e-6 ? WAIT : Math.min(WAIT, n - hold0) : 0), dt = last ? clamp(n - last, 0, 50) / 1000 : 0; last = n; if (lost) return;
      /* 灯：灭之前先亮一下，灭了以后灯丝慢慢凉 */
      const on = LAMP.map(a => ms < a - 70 ? 1 : ms < a ? 1.12 : ms < a + 45 ? .35 : ms < a + 85 ? .6 : 0), gw = LAMP.map(a => ms < a + 85 ? 0 : .62 * Math.exp(-(ms - a - 85) / 420)); LAMP.forEach((a, i) => { if (ms >= a) once('l' + i, i === 2 ? 14 : 7); });
      /* 网慢停在半路：火光不停，自己多转几圈，等到了再接着走 */
      lin += ((idle ? 1 : 0) - lin) * Math.min(1, dt * 2.5); if (idle) lt += dt; idle = 0;
      const dim = seg(ms, DIM[0], DIM[1], E.io), z = seg(ms, ZOOM[0], ZOOM[1], E.io), push = 1 + .05 * seg(ms, ZOOM[1] - 500, END, E.out2) + .06 * seg(ms, REV[0], END, E.in2), rev = seg(ms, REV[0], REV[1]);
      px += ((t.tx || 0) - px) * Math.min(1, dt * 5); py += ((t.ty || 0) - py) * Math.min(1, dt * 5);
      cam.s = Math.exp(mix(Math.log(s0), Math.log(s1), z)) * push; cam.cx = mix(C0[0], W / 2, z); cam.cy = mix(C0[1], H / 2, z); cam.x = mix(180, 170, z) + px * 3 * z; cam.y = mix(240, vh < 470 ? 262 : 240, z) + py * 3 * z + E.io(rev) * 250;
      /* 火光：弹簧牵着，慢半拍，拿不稳。松手以后停一停再自己走 */
      if (t.down) L.hold = n; const mine = t.down ? 1 : clamp(1 - (n - L.hold - 350) / 600, 0, 1) * (L.hold ? 1 : 0), au = walk(ms), sha = mine > 0 ? 1 : .7, gx = mix(au[0], t.x, mine) + Math.sin(lt * .9) * W * .2 * lin * (1 - mine) + (Math.sin(n * .0031) * 5 + Math.sin(n * .0083 + 1) * 2.2) * sha * dim, gy = mix(au[1], t.y - 14, mine) + Math.sin(lt * 1.37) * H * .13 * lin * (1 - mine) + (Math.sin(n * .0026 + 2) * 6 + Math.sin(n * .0097) * 1.8) * sha * dim, k = mine ? 95 : 60, da = 2 * Math.sqrt(k) * .62;
      for (let i = 0; i < 4; i++) { const q = dt / 4; L.vx += ((gx - L.x) * k - L.vx * da) * q; L.vy += ((gy - L.y) * k - L.vy * da) * q; L.x += L.vx * q; L.y += L.vy * q; }
      side += ((L.x / W - .5) * .55 * mine - side) * Math.min(1, dt * 4);
      const lx = (L.x - cam.cx) / cam.s + cam.x, ly = (L.y - cam.cy) / cam.s + cam.y, fl = 1 + .05 * Math.sin(n * .013) + .035 * Math.sin(n * .031 + 1) + .02 * Math.sin(n * .071), sp = Math.min(.18, Math.hypot(L.vx, L.vy) / 6000), R = mix(170, 82, seg(ms, DIM[0], DIM[1] + 250, E.io)) * (1 + .16 * seg(t.hold, 200, 1400)), gain = fl * (1 - sp) * mix(1, .55, seg(ms, FULL[0], FULL[1]));
      /* 余温：照过的地方记住，慢慢往旁边漫 */
      const roomOn = seg(ms, 1150, 1700), full = seg(ms, FULL[0], FULL[1], E.io), dawn = seg(ms, DAWN[0], DAWN[1], E.io); let j = 0;
      for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++, j++) { const qx = ART.x0 + (x + .5) * 10 - lx, qy = (y + .5) * 10 - ly, d = qx * qx + qy * qy, e = Math.exp(-d / (R * R * 1.15)); if (dt) { heat[j] += e * dt * 2.1 * roomOn * (1 - heat[j]); heat[j] -= heat[j] * dt * .10; seen[j] = Math.max(seen[j], Math.min(1, seen[j] + Math.exp(-d / (R * R * 2.6)) * dt * 6.5 * roomOn)); if (x && x < GX - 1 && y && y < GY - 1) heat[j] += (heat[j - 1] + heat[j + 1] + heat[j - GX] + heat[j + GX] - 4 * heat[j]) * Math.min(.2, dt * 1.5); } grid[j * 4] = Math.min(255, Math.max(heat[j], 0) * 255); grid[j * 4 + 1] = Math.min(255, Math.max(seen[j], seg(ms, 2300, 2900)) * 255); }
      const ci = clamp(Math.floor((lx - ART.x0) / 10), 0, GX - 1) + clamp(Math.floor(ly / 10), 0, GY - 1) * GX, bo = i => Math.pow(alb[ci * 4 + i] / 255, 2) * .8 + .08; if (!L.b) L.b = [bo(0), bo(1), bo(2)]; for (let i = 0; i < 3; i++) L.b[i] += (bo(i) - L.b[i]) * Math.min(1, dt * 7);
      const turn = seg(ms, TURN[0], TURN[1], E.io) * 7; if (turn > .5) once('cat', [8, 70, 8]); if (rev > .02) once('land', [6, 40, 14]);

      gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      const use = (P, a, b) => { gl.useProgram(P.p); const l = gl.getAttribLocation(P.p, 'aP'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); gl.viewport(0, 0, a, b); gl.uniform2f(P.u.uRes, W, H); gl.uniform2f(P.u.uCam, cam.x, cam.y); gl.uniform2f(P.u.uCen, cam.cx, cam.cy); gl.uniform1f(P.u.uS, cam.s); gl.uniform1f(P.u.uCatF, turn); gl.uniform4f(P.u.uL, lx, ly, 34, R); }, bind = (P, m) => m.forEach(([a, o], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, o); gl.uniform1i(P.u[a], i); });
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.warm); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GX, GY, gl.RGBA, gl.UNSIGNED_BYTE, grid);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); use(pS, SW, SH); bind(pS, [['uNorm', tx.norm], ['uCatN', tx.catn]]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); use(pM, cv.width, cv.height); const U = pM.u; bind(pM, [['uNorm', tx.norm], ['uCatN', tx.catn], ['uWal', tx.wal], ['uRoom', tx.room], ['uOut', tx.out], ['uMask', tx.mask], ['uCat', tx.cat], ['uSh', tx.sh]].concat([['uWarm', tx.warm]]).slice(0, 9));
      gl.uniform4f(U.uLamp, on[0], on[1], on[2], on[3]); gl.uniform4f(U.uGlow, gw[0], gw[1], gw[2], gw[3]); gl.uniform4f(U.uTk, tk.x, tk.y, tk.w, tk.h); gl.uniform1f(U.uR, tk.r); gl.uniform1f(U.uBtn, go.y + go.h / 2); gl.uniform2f(U.uCam0, 180, 240); gl.uniform1f(U.uS0, s0); gl.uniform2f(U.uShPx, 1 / SW, 1 / SH); gl.uniform2f(U.uPar, px * 5 * z + (cam.x - lx) * .02, py * 4 * z); gl.uniform3f(U.uBounce, L.b[0], L.b[1], L.b[2]); gl.uniform3f(U.uBg, bgc[0], bgc[1], bgc[2]); gl.uniform1f(U.uDim, dim); gl.uniform1f(U.uEdge, dim * (1 - seg(z, .8, 1))); gl.uniform1f(U.uGain, gain); gl.uniform1f(U.uDawn, dawn); gl.uniform1f(U.uFull, full); gl.uniform1f(U.uSun, -.55 + .45 * seg(ms, DAWN[0], END) + px * .4 + side); gl.uniform1f(U.uRev, rev); gl.uniform1f(U.uSeed, (n % 640) | 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      /* 字和钟 */
      vn = 0; wind += (clamp((t.down ? t.vx : 0) * .05, -40, 40) - wind) * Math.min(1, dt * 3); ex += wind * dt * 3;
      for (const b of bits) { const v = clamp((ms - b.t0) / b.ms, 0, 1); if (v >= 1) continue; const loose = seg(v, 0, .2, E.io), fly = seg(v, .12, 1), f2 = Math.pow(fly, 1.7), lamp = b.z === 2 ? on[2] : b.z === 3 ? on[3] : 1 - dim * .8;
        const x = b.x + b.dx * f2 + Math.sin(b.ph + fly * 5) * b.sw * fly + ex * fly, y = b.y - b.dy * f2 + Math.cos(b.ph + fly * 4) * b.sw * .5 * fly + loose * 1.2 * (1 - fly), d = Math.hypot(x - L.x, y - L.y) / (R * cam.s), li = Math.min(1, 1.5 / Math.pow(1 + d * d * 1.3, 2) + .46 * (1 - fly * .4)), g = Math.max(lamp, li), a = 1 - seg(v, .55, 1, E.io), dark = b.z === 2 ? on[2] : 0;
        const r = mix(g, .067, dark), gg = mix(g * mix(1, .80, dim), .067, dark), bb = mix(g * mix(1, .56, dim), .067, dark); piece(b, x, y, b.rot * f2 + Math.sin(b.ph + n * .004) * .10 * loose, mix(1, Math.cos(fly * b.spin), fly), 1, r, gg, bb, a); }
      if (clk.ok) { const v = seg(ms, CLOCK[0], CLOCK[1]), e = Math.pow(v, 3.2), at0 = 581 - 389 * e, m = Math.max(192, Math.round(at0)), sp2 = v > 0 && v < 1 ? 389 * 3.2 * Math.pow(v, 2.2) / (CLOCK[1] - CLOCK[0]) * 16 : 0, a = (1 - .45 * seg(ms, CLOCK[1], CLOCK[1] + 700)) * (1 - seg(rev, .0, .35)); if (v >= 1) once('clk', 18);
        const put = (mm, al, dy) => { let x = clk.x; for (const ch of `${Math.floor(mm / 60)}:${String(mm % 60).padStart(2, '0')}`) { const g = clk.g[ch]; piece(g, x - 1 + g.a / dpr / 2, clk.y - 3 + g.b / dpr / 2, 0, 1, 1, clk.c[0], clk.c[1], clk.c[2], a * al, dy); x += g.w; } }; if (sp2 > 1.2) { put(m, .62, 0); put(m + Math.round(sp2 * .5) + 1, .30, 1.6); put(m + Math.round(sp2) + 3, .16, 3.2); } else put(m, 1, 0); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(pP.p); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, vb.subarray(0, vn * 48)); [['aP', 2, 0], ['aT', 2, 8], ['aC', 4, 16]].forEach(([a, s, o]) => { const l = gl.getAttribLocation(pP.p, a); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, o); }); gl.uniform2f(pP.u.uRes, W, H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.at); gl.uniform1i(pP.u.uAt, 0); gl.drawArrays(gl.TRIANGLES, 0, vn * 6);
      ['aT', 'aC'].forEach(a => { const l = gl.getAttribLocation(pP.p, a); l > 0 && gl.disableVertexAttribArray(l); });
      if (rev > .25) root.classList.add('de-back');
      if (u >= 1) { lost = 1; setTimeout(() => { const q = gl.getExtension('WEBGL_lose_context'); q && q.loseContext(); }, 200); }
    }
    frame(0, 0); last = 0; return {frame, wait() { idle = 1; }};
  }
  return {ms: MS, land: LAND, hold: HOLD, build};
})();
