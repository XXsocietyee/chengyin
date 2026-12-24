/* 场景图：星尘、末世、城市三套的地和天，都从这一份来。用法写在 artifacts-wire/怎么用.md。
   图是按掷骰那台镜头渲的（离地 9.6、平视、焦距 619.43、地平线 251.7，390×867 的点），所以地上每一点都知道自己落在图的哪里：镜头推近、拉远，地跟着走，宠物和骰子钉在上面。
   SCENE.has(look,pal)               这一套这一色有没有图（纸本、圣诞没有，照旧）
   SCENE.load(look,pal) → Promise    取图：先出 default 的三层，别的配色点到才取。没取到以前先铺 1KB 的小图
   SCENE.paint(ctx,w,h,o)            平着画一屏。o = {look, pal, lit 0 故事页的暗底..1 掷骰的亮地, dim 再压暗多少, t 秒}
   SCENE.floor(sc,o) → {tick(cam,s)} 三维里的地：图 + 踩实的影子 + 水里的倒影。o = {T, look, pal, pet 宠物的网格, dice() → [网格], dim} */
const SCENE = (() => {
  const DATA = SCENE_DATA, K = 3.1282, F0 = 619.4325, EYE = 9.6, MAXD = 3, PIC = {}, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || DICE.still();
  const has = (l, p) => !!(DATA[l] && DATA[l].tiny[p || 'default']), key = (l, p) => l + '/' + (p || 'default');
  const img = s => new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = no; i.src = s; }), D2 = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  /* 每套只留最近两种配色，别把内存占满 */
  function get(l, p) {
    p = p || 'default'; const k = key(l, p); if (PIC[k]) { PIC[k].at = performance.now(); return PIC[k]; } const d = DATA[l], s = p === 'default' ? '' : '-' + p, dir = 'assets/scene/' + l + '/', q = PIC[k] = {d, at: performance.now(), ok: 0, layers: null, story: null, mask: null, full: null, tiny: null};
    img(d.tiny[p]).then(i => { q.tiny = i; });
    q.lit = Promise.all([Promise.all(d.layers.map(a => img(dir + a[0] + s + '.webp'))), d.mask ? img(dir + 'mask.webp') : null]).then(([a, m]) => { q.layers = a; q.mask = m; const c = q.full = D2(d.w, d.h), x = c.getContext('2d'); a.forEach((i, n) => x.drawImage(i, d.layers[n][1], d.layers[n][2])); q.ok = 1; return q; });
    q.dark = img(dir + 'story-' + p + '.webp').then(i => { q.story = i; return q; }); q.lit.catch(() => { delete PIC[k]; }); q.dark.catch(() => {});
    const old = Object.keys(PIC).sort((a, b) => PIC[b].at - PIC[a].at).slice(4); old.forEach(o => { PIC[o].tex && PIC[o].tex.forEach(t => t.dispose()); delete PIC[o]; }); return q;
  }
  const load = (l, p) => has(l, p) ? Promise.all([get(l, p).lit, get(l, p).dark]).then(a => a[0]) : Promise.resolve(null);

  /* 手机歪一点（电脑上是鼠标），远中近各错开一点。x、y 都在 -1 到 1 */
  const tilt = {x: 0, y: 0, tx: 0, ty: 0, n: 0}; let g0 = null;
  addEventListener('deviceorientation', e => { if (e.gamma == null) return; if (!g0) g0 = [e.gamma, e.beta]; g0[0] += (e.gamma - g0[0]) * .01; g0[1] += (e.beta - g0[1]) * .01; tilt.tx = clamp((e.gamma - g0[0]) / 16, -1, 1); tilt.ty = clamp((e.beta - g0[1]) / 16, -1, 1); });
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = ph().getBoundingClientRect(); tilt.tx = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1) * .7; tilt.ty = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1) * .7; }, {passive: true});
  const lean = () => { const n = performance.now(), k = 1 - Math.exp(-Math.min(80, n - tilt.n) / 160); tilt.n = n; if (still()) { tilt.x = tilt.y = 0; return tilt; } tilt.x += (tilt.tx - tilt.x) * k; tilt.y += (tilt.ty - tilt.y) * k; return tilt; };

  /* 图上一个像素在屏幕上多大、左上角在哪：和掷骰那台镜头用同一条式子，掷骰、故事、结局换屏时地不挪 */
  const fit = (d, w, h) => { const s = Math.max(Math.max(.72, h / 844) * 603 / F0 / K, (w + 24) / d.w), hz = 200 + (h - 350) * .1; return {s, x: w / 2 - d.w * s / 2, y: Math.min(0, hz - d.hz * s)}; };
  const RAIN = Array.from({length: 46}, (_, i) => { const r = n => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); }; return [r(1), r(2), .35 + r(3) * .65]; });
  function paint(c, w, h, o) {
    const l = o.look, p = o.pal || 'default', q = get(l, p), d = q.d, a = fit(d, w, h), lit = q.layers ? o.lit : 0, t = lean(); c.imageSmoothingQuality = 'high';
    if (!q.layers && !q.story) { if (q.tiny) c.drawImage(q.tiny, a.x, a.y, d.w * a.s, d.h * a.s); if (o.lit < 1 || !q.tiny) { c.fillStyle = `rgba(6,8,12,${q.tiny ? .62 * (1 - o.lit) : 1})`; c.fillRect(0, 0, w, h); } return false; }
    if (lit > 0 || !q.story) d.layers.forEach((L, i) => { const m = L[3], b = q.layers[i]; c.drawImage(b, a.x + L[1] * a.s - t.x * m, a.y + L[2] * a.s - Math.max(0, t.y) * m * .4, b.width * a.s, b.height * a.s); });
    if (lit < 1 && q.story) { c.globalAlpha = 1 - lit; c.drawImage(q.story, a.x - t.x * 4, a.y - Math.max(0, t.y) * 2, d.w * a.s, d.h * a.s); c.globalAlpha = 1; }
    if (l === 'survival' && !still()) { c.strokeStyle = 'rgba(205,214,224,.5)'; c.lineWidth = .7; const T = o.t || 0; for (const [x, y, z] of RAIN) { const Y = ((y + T * (.9 + z * .7)) % 1) * (h + 60) - 40, X = x * (w + 40) - 20 - Y * .05; c.globalAlpha = (.10 + .20 * z) * (.55 + .45 * lit); c.beginPath(); c.moveTo(X, Y); c.lineTo(X - 1.2 * z, Y + 12 + 16 * z); c.stroke(); } c.globalAlpha = 1; }
    if (o.dim) { c.fillStyle = `rgba(5,7,11,${o.dim})`; c.fillRect(0, 0, w, h); } return true;
  }

  /* ---------- 三维里的地 ---------- */
  const LOOK = {survival: {sh: .62, soft: 1.5, ref: .86, rain: 1, wet: 1, lamp: [.62, .66, .50]}, cyber: {sh: .50, soft: 1.1, ref: .62, rain: .35, wet: .9, lamp: [.6, .6, .6]}, stardust: {sh: .80, soft: 1, ref: 0, rain: 0, wet: .25, lamp: [.5, .5, .5]}};
  const VS = 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}';
  const FS = () => `precision highp float;varying vec3 w;uniform sampler2D tx,mk,pt;uniform vec2 sz,o0,o1,fw,ps;uniform float wetK,hz,mix1,t,hasM,ref,rain,shK,soft,dim,petOn,pyaw,pool,da,dcr;uniform vec3 ld,pp,lit;uniform vec4 dq[2],sv[2];uniform vec2 sw[2];uniform float vig;uniform vec3 gc[2];uniform vec4 rp[4];uniform vec2 p1,kO;uniform vec3 kC;${typeof WIN !== 'undefined' && WIN.FRONT || 'uniform vec2 kR;vec2 ring(float d){return vec2(0.);}'}
#define FK 1937.7087
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
/* 地上一点 → 图上一点：从渲图那台镜头看过去 */
vec2 at(vec2 p,vec2 o){vec2 r=p-o;float d=max(.6,dot(r,fw)),x=dot(r,vec2(-fw.y,fw.x));return vec2(.5+x/d*FK/sz.x,(hz+9.6/d*FK)/sz.y);}
vec2 up(vec2 u){u.y=u.y>1.?2.-u.y:u.y;return vec2(1.-abs(1.-abs(u.x)),1.-u.y);}/* 镜头往后让时会看到图边以外：照着镜子接过去，不拉成横条 */
/* 宠物是一张立着的纸：一条光线碰到它的哪里 */
float pet(vec3 a,vec3 r,vec2 n,float b0,out vec3 col,out float dist){col=vec3(0.);dist=0.;float dn=dot(r.xz,n);if(abs(dn)<.02)return 0.;float s=dot(pp.xz-a.xz,n)/dn;if(s<0.)return 0.;vec3 h=a+r*s;dist=s;float lx=dot(h.xz-pp.xz,vec2(n.y,-n.x))/ps.x,ly=(h.y-pp.y)/ps.y;vec2 u=vec2(lx/1.69697+.5,(ly+.193939)/1.69697);
if(u.x<-.1||u.x>1.1||u.y<.0||u.y>1.1)return 0.;float b=b0*(.004+.018*s/ps.y),A=0.;vec3 S=vec3(0.);for(int i=0;i<9;i++){float f=float(i),g=f*2.4,q=sqrt(f/9.);vec2 v=u+vec2(cos(g),sin(g))*q*b*3.;if(v.x<0.||v.x>1.||v.y<.02||v.y>1.)continue;vec4 c=texture2D(pt,v);c.a*=smoothstep(0.,.08,v.x)*smoothstep(1.,.92,v.x)*smoothstep(.02,.12,v.y);S+=c.rgb*c.a;A+=c.a;}col=A>0.?S/A:vec3(0.);return A/9.;}
void main(){vec2 p=w.xz,u0=at(p,o0),u=u0;vec3 c=texture2D(tx,up(u0)).rgb;if(mix1>0.){vec2 u1=at(p,o1);c=mix(c,texture2D(tx,up(u1)).rgb,mix1);u=mix1>.5?u1:u0;}
c*=1.-.62*smoothstep(-.02,.09,abs(u.x-.5)-.5);/* 图边以外暗下去，接缝不显 */
float yy=u0.y*sz.y-hz,ed=smoothstep(48.,150.,yy);if(ed<=0.)discard;
float m=hasM>.5?texture2D(mk,up(u)).r:0.;vec3 V=normalize(w-cameraPosition),R=vec3(V.x,-V.y,V.z);float D=length(w-cameraPosition),fr=.35+.65*pow(1.-max(-V.y,0.),3.);
/* 雨点打在水面上：一圈一圈散开，只在水里 */
float rip=0.;vec2 rn=vec2(0.);if(m>.05&&rain>0.){for(int i=0;i<2;i++){float s=i==0?.42:.8;vec2 q=p*s+float(i)*5.3,ic=floor(q),f=fract(q)-.5;float r0=H(ic+3.),k=t*(.42+r0*.3)+r0*7.,n=floor(k),a=k-n;if(H(ic+n*1.7+9.)>.55)continue;vec2 j=(vec2(H(ic+n),H(ic+8.+n))-.5)*.5,v=f-j;float r=length(v),R0=a*.30,wd=.013+.02*a,g=exp(-pow((r-R0)/wd,2.))-.5*exp(-pow((r-R0*.62)/wd,2.));g*=(1.-a)*(1.-a);rip+=g;rn+=v/max(r,.01)*g;}rip*=m*rain;rn*=m*rain;}
for(int i=0;i<4;i++){float a=rp[i].z;if(a>=0.){vec2 v=p-rp[i].xy;float r=length(v),g=rp[i].w*exp(-pow((r-a*11.)/(.18+a*.6),2.))*(1.-a);rip+=g*m*.8;rn+=v/max(r,.01)*g*m;c*=1.+g*.10*(1.-m);}}
/* 影子：挨着地的一圈最实，顺着主光拖出去越远越散 */
float occ=0.;vec3 pc;float ds;if(petOn>.5){vec2 n=normalize(ld.xz);float a=pet(vec3(p.x,0.,p.y),ld,n,soft,pc,ds);occ=a*shK*exp(-ds/(ps.y*(.55+.9/max(soft,.3))));
vec2 q=(p-pp.xz-vec2(0.,.10*ps.y*.3));vec2 rx=vec2(cos(pyaw),-sin(pyaw)),rz=vec2(sin(pyaw),cos(pyaw));q=vec2(dot(q,rx),dot(q,rz))/ps.y;float lift=1./(1.+pp.y*pp.y*.6);float ft=max(exp(-dot(q/vec2(.24,.075),q/vec2(.24,.075))),0.),wd=exp(-dot(q/vec2(.42,.20),q/vec2(.42,.20)));occ=1.-(1.-occ)*(1.-max(ft*.98,wd*.80)*lift);}
vec3 glow=vec3(0.);for(int i=0;i<2;i++){float r=dq[i].w;if(r<=0.)continue;vec3 a=vec3(p.x,0.,p.y)-dq[i].xyz;float b=dot(-a,ld),q2=dot(a,a)-b*b,x=sqrt(max(q2,0.))/r,s=b>0.?shK*(1.-smoothstep(1.-.35*soft*.6,1.+.55*soft,x))*exp(-b/(r*4.2))*pow(sw[i].y,.32):0.;vec2 e=a.xz+vec2(0.,.10*r);float g=length(a.xz)/r,f=sw[i].y;float g1=length(e/vec2(.78,.56))/r,g2=length(e/vec2(1.25,1.0))/r;s=1.-(1.-s)*(1.-.97*exp(-pow(g1,3.2))*f*f)*(1.-.62*exp(-g2*g2)*f);
/* 离了地：影子顺着光挪开、放大、变淡、边散开，全跟高度走（THUD 的 shade） */
s=1.-(1.-s)*(1.-sv[i].w*(1.-smoothstep(1.-sw[i].x,1.+sw[i].x,length(p-sv[i].xy)/max(sv[i].z,.01))));occ=1.-(1.-occ)*(1.-s);
/* 骰子的光：一片摊开的，再加湿地上朝人拖过来的那一道，碎在石子尖上 */
vec3 T0=dq[i].xyz-vec3(p.x,0.,p.y);float tl=length(T0),sp=dot(T0/tl,normalize(R));sp=exp(-(1.-sp)*(m>.3?30.:20.))*smoothstep(0.,.5,g);float df=1./(1.+g*g*.14);df*=df;glow+=gc[i]*(df*.55*(1.-.6*exp(-g*g/.6))+sp*(1.1+.5*m)*wetK/(1.+tl*.035));}
vec2 q1=(p-p1-vec2(0.,-1.))/vec2(3.4,4.6);float g1=exp(-dot(q1,q1));c*=1.-occ*(1.-.35*m*(1.-step(.6,occ)));c+=c*lit*g1*pool*1.6+glow*(c*5.+pow(max(c.g,0.),1.6)*9.+.012)*mix(1.,.14,smoothstep(.3,.62,dot(c,vec3(.3,.59,.11))));c*=mix(1.,dcr,min(1.,g1*1.25)*da);
/* 水里的倒影：骰子和宠物，照遮罩裁在湿的地方，被雨点打碎 */
if(m>.01&&ref>0.){vec3 wv=vec3(rn.x,0.,rn.y)*.35;wv.x+=sin(p.y*3.1+t*1.3)*.006+(H(floor(p*vec2(3.,9.)))-.5)*.012;vec3 r=normalize(R+wv);vec3 col;float A=0.;if(petOn>.5){vec2 n=vec2(sin(pyaw),cos(pyaw));A=pet(vec3(p.x,0.,p.y),r,n,.10,col,ds);A*=1.-.62*clamp(ds*r.y/ps.y,0.,1.);}
c=mix(c,col*.80,A*m*ref);}
/* 赢的那一圈光贴着地漫开：石子上照亮，水里映着 */
if(kR.x>0.){vec2 wv=ring(distance(p,kO));float wl=wv.x+wv.y*.8;c+=kC*wl*(c*2.2+.03+m*.16);}
c+=rip*vec3(.16,.17,.18)*(.35+c*3.);if(vig>0.){vec2 vd=p-dq[0].xz;c*=1.-vig*(1.-exp(-dot(vd,vd)/70.));}c*=1.-dim;c/=max(1.,max(c.r,max(c.g,c.b)));/* 亮地上光是染上去的，不冲成白 */gl_FragColor=vec4(c,ed);}`;
  /* 给一张图配一张贴图，三维里共用 */
  const tex = (T, q) => { if (q.tex) return q.tex; const mk = s => { const t = new T.Texture(s); t.minFilter = t.magFilter = T.LinearFilter; t.generateMipmaps = false; t.wrapS = T.ClampToEdgeWrapping; t.needsUpdate = true; return t; }; return q.tex = [mk(q.full), mk(q.mask || D2(2, 2))]; };
  function floor(sc, o) {
    const T = o.T, l = o.look, d = DATA[l], A = LOOK[l] || LOOK.survival, v = (a, b) => ({value: new T.Vector2(a || 0, b || 0)}), n = v => ({value: v}), az = d.az * Math.PI / 180, el = Math.max(9, o.pal === 'white' && d.elw || d.el) * Math.PI / 180, blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat); blank.needsUpdate = true;
    const u = {tx: n(blank), mk: n(blank), pt: n(blank), sz: v(d.w, d.h), o0: v(), o1: v(), fw: v(0, -1), ps: v(5, 5), hz: n(d.hz), wetK: n(A.wet), mix1: n(0), t: n(0), hasM: n(0), ref: n(A.ref), rain: n(A.rain), shK: n(A.sh), soft: n(A.soft), dim: n(o.dim || 0), petOn: n(0), pyaw: n(0), pool: n(o.pool == null ? .22 : o.pool), da: n(0), dcr: n(1), ld: n(new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el))), pp: n(new T.Vector3(0, 0, -39)), lit: n(new T.Vector3(.8, .8, .8)), dq: n([new T.Vector4(), new T.Vector4()]), gc: n([new T.Vector3(), new T.Vector3()]), sv: n([new T.Vector4(), new T.Vector4()]), sw: n([new T.Vector2(.1, 1), new T.Vector2(.1, 1)]), vig: n(0), brk: n(0), /* 进场最后几帧来读这两个，着色器不用 */ p2: v(-6, -54), dc: n(new T.Vector3()), rp: n([0, 1, 2, 3].map(() => new T.Vector4(0, 0, -1, 0))), p1: v(0, -14), kO: v(), kR: v(), kT: n(0), kA: n(0), kC: n(new T.Vector3())};
    const g = new T.Mesh(new T.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new T.ShaderMaterial({uniforms: u, vertexShader: VS, fragmentShader: FS(), transparent: true, depthWrite: false})); g.renderOrder = -10; g.frustumCulled = false; g.visible = false; sc.add(g); const tw = new Map(), dir = THUD.dirOf(l); let first = 1, go = 0, last = [0, 0], F = new T.Vector3();
    load(l, o.pal).then(q => { if (!q) return; const [a, m] = tex(T, q); u.tx.value = a; u.mk.value = m; u.hasM.value = q.mask ? 1 : 0; g.visible = true; });
    /* 每一帧。镜头离开渲图的位置不远，地就真的留在原处；拉得太远（分点那一屏），图边不够了，就在移动里化到新的位置，停下来又是整张清楚的图 */
    function tick(cam, now) {
      const p = cam.position, dt = Math.min(.05, (now - (g.now || now)) / 1000); g.now = now; g.position.set(p.x, 0, p.z); u.t.value = now / 1000 % 600; if (first) { first = 0; u.o0.value.set(p.x, p.z); cam.getWorldDirection(F); F.y = 0; F.normalize(); u.fw.value.set(F.x, F.z); }
      const dx = p.x - u.o0.value.x, dz = p.z - u.o0.value.y, f = u.fw.value, back = -(dx * f.x + dz * f.y), off = Math.hypot(dx, dz), sp = Math.hypot(p.x - last[0], p.z - last[1]) / Math.max(dt, .004); last = [p.x, p.z]; if (!go && (back > 1.1 || off > 3.2)) go = 1; if (go) { u.o1.value.set(p.x, p.z); const k = u.mix1.value = Math.min(1, u.mix1.value + dt / .32); if (k >= 1 && sp < .25) { u.o0.value.copy(u.o1.value); u.mix1.value = 0; go = 0; } }
      const m = o.pet; u.petOn.value = 0; if (m && m.parent && m.parent.visible && m.visible) { const b = m.parent; u.petOn.value = 1; u.pt.value = m.material.map; u.pp.value.set(b.position.x, Math.max(0, b.position.y), b.position.z); u.ps.value.set(m.scale.x, m.scale.y); u.p2.value.set(b.position.x, b.position.z); u.pyaw.value = b.rotation.y; }
      const ds = o.dice ? o.dice() : []; if (A.ref) ds.forEach(b => { if (!tw.has(b)) { const q = twin(T, b, u, A); tw.set(b, q); sc.add(q); } }); tw.forEach((q, b) => { if (!b.parent) { sc.remove(q); q.material.dispose(); tw.delete(b); return; } q.visible = g.visible && b.visible && b.scale.x > .05; if (!q.visible) return; const U = b.material.uniforms, r = U.low ? U.low.value : b.scale.x; q.position.set(b.position.x, Math.max(r * .795, b.position.y - .795 * (b.scale.x - r)), b.position.z); q.quaternion.copy(b.quaternion); q.scale.setScalar(r); q.updateMatrix(); q.matrixWorld.copy(q.matrix); }); [0, 1].forEach(i => { const b = ds[i], q = u.dq.value[i]; if (!b || !b.visible || b.scale.x < .05) { q.w = u.sv.value[i].w = 0; u.sw.value[i].y = 0; return; } const U = b.material.uniforms, r = U.low ? U.low.value : b.scale.x; /* 手里那颗画得比碰的小：按画出来的算 */ q.set(b.position.x, Math.max(r * .795, b.position.y - .795 * (b.scale.x - r)), b.position.z, r * .92); { const S = THUD.N.shade((q.y - r * .795) / (2 * r)), k = S.off * r; u.sv.value[i].set(q.x + dir[0] * k, q.z + dir[1] * k, r * .92 * S.size, Math.pow(S.ink, .4) * .8); u.sw.value[i].set(S.soft, S.core); } const e = U.glow && U.lit ? clamp(U.lit.value, 0, 1.2) * .62 + (U.heat ? clamp(U.heat.value, 0, 1) * .40 : 0) : 0, c = u.gc.value[i], k = U.res && U.front ? clamp(U.front.value - .5, 0, 1) : 0, L = n => ((U.glow ? U.glow.value[n] : 0) * (1 - k) + (k ? U.res.value[n] * k : 0)) * e; /* 掷过、没过，地上的光跟着它的字换颜色 */ e ? c.set(L('r') * A.lamp[0], L('g') * A.lamp[1], L('b') * A.lamp[2]) : c.set(0, 0, 0); if (!i) { u.p1.value.x += (q.x - u.p1.value.x) * .2; u.p1.value.y += (q.z - u.p1.value.y) * .2; } });
      u.vig.value = THUD.gather * .34; u.brk.value *= Math.exp(-dt * 6.5); if (u.brk.value < .004) u.brk.value = 0;
      u.rp.value.forEach(q => { if (q.z >= 0) { q.z += dt * .95; if (q.z > 1) q.z = -1; } });
    }
    /* 地上这一点有多湿：和着色器里 at() 同一条式子，去遮罩那张图上读 */
    const spot = (x, z) => { const f = u.fw.value, a = x - u.o0.value.x, b = z - u.o0.value.y, D = Math.max(.6, a * f.x + b * f.y), s = b * f.x - a * f.y; return [clamp(Math.round((.5 + s / D * 1937.7087 / d.w) * 139), 3, 136), clamp(Math.round((d.hz + 9.6 / D * 1937.7087) / d.h * 309), 3, 306)]; }, small = i => { const k = D2(140, 310).getContext('2d', {willReadFrequently: true}); k.drawImage(i, 0, 0, 140, 310); return k.getImageData(0, 0, 140, 310).data; };
    const wet = (x, z) => { const q = PIC[key(l, o.pal)]; if (!q || !q.mask) return 0; q.wet = q.wet || small(q.mask); const [X, Y] = spot(x, z); return q.wet[(Y * 140 + X) * 4] / 255; };
    /* 这一块地是什么颜色：溅起来的就是它。取附近偏亮的那一半，颗粒是翻起来朝着光的 */
    const tone = (x, z) => { const q = PIC[key(l, o.pal)]; if (!q || !q.full) return null; q.rgb = q.rgb || small(q.full); const [X, Y] = spot(x, z), a = []; for (let i = -3; i < 4; i++) for (let j = -3; j < 4; j++) { const k = ((Y + i) * 140 + X + j) * 4; a.push([q.rgb[k], q.rgb[k + 1], q.rgb[k + 2]]); } a.sort((m, n) => n[0] + n[1] + n[2] - m[0] - m[1] - m[2]); return [0, 1, 2].map(k => a.slice(0, 24).reduce((s, v) => s + v[k], 0) / 24); };
    let ri = 0; return {mesh: g, u, tick, wet, tone, dir, shatter(k) { u.brk.value = Math.max(u.brk.value, k); }, wave(k) { if (!k) return u.kR.value.set(0, 0); u.kR.value.copy(k.kR.value); u.kT.value = k.kT.value; u.kA.value = k.kA.value; const c = k.cR.value; u.kC.value.set(c.r, c.g, c.b); u.kO.value.set(k.A.value.x, k.A.value.z); }, ripple(x, z, k) { ri = (ri + 1) % 4; u.rp.value[ri].set(x, z, 0, k); }, free() { tw.forEach(q => { sc.remove(q); q.material.dispose(); }); tw.clear(); sc.remove(g); g.geometry.dispose(); g.material.dispose(); blank.dispose(); }};
  }
  /* 水里的骰子：同一颗、同一套灯，绕水面翻过来再画一遍，照遮罩裁 */
  function twin(T, m, u, A) {
    const M = m.material, own = {mk: u.mk, sz: u.sz, o0: u.o0, fw: u.fw, hz: u.hz, wa: {value: A.ref}, wt: u.t, brk: u.brk};
    const vs = M.vertexShader.replace('void main()', 'varying vec3 wg;uniform float brk,wt;void main()').replace(/gl_Position=.*;\s*}\s*$/, 'vec4 z=p;z.y=-z.y;z.x+=sin(z.y*7.+wt*31.)*brk*.5;z.y*=1.+sin(z.x*5.+wt*23.)*brk*.16;wg=z.xyz;gl_Position=projectionMatrix*viewMatrix*z;}');
    const fs = M.fragmentShader.replace(/void main\(\)/, 'void die()') + `
varying vec3 wg;uniform sampler2D mk;uniform vec2 sz,o0,fw;uniform float hz,wa,wt;void main(){die();vec3 v=wg-cameraPosition;vec2 g=cameraPosition.xz+v.xz*(cameraPosition.y/max(.01,cameraPosition.y-wg.y)),r=g-o0;float d=max(.6,dot(r,fw)),x=dot(r,vec2(-fw.y,fw.x));vec2 q=vec2(.5+x/d*1937.7087/sz.x,(hz+9.6/d*1937.7087)/sz.y);float a=texture2D(mk,vec2(q.x+sin(g.y*3.+wt*1.4)*.0012,1.-q.y)).r;gl_FragColor=vec4(gl_FragColor.rgb*.85,a*wa*clamp(1.+wg.y*.13,0.35,1.));}`;
    const t = new T.Mesh(m.geometry, new T.ShaderMaterial({uniforms: {...M.uniforms, ...own}, vertexShader: vs, fragmentShader: fs, transparent: true, depthTest: false, depthWrite: false, side: T.BackSide, extensions: {derivatives: true}})); t.renderOrder = -6; t.frustumCulled = false; t.matrixAutoUpdate = false; return t;
  }
  /* 真的歪镜头：横着挪一点点，地、宠物、骰子、字一起按远近错开，谁也不会滑 */
  const sway = cam => { const t = lean(); if (Math.abs(t.x) < .002) return; cam.position.x += t.x * .14; cam.updateMatrixWorld(); };

  /* ---------- 每一屏的底：World 还是那块画布，画法换成图 ---------- */
  const P = World.prototype, own = {}; ['init', 'prep', 'prepImg', 'draw'].forEach(k => { own[k] = P[k]; });
  P.init = function () { this.scene = has(this.fam, this.pal) ? {lit: null} : null; if (!this.scene) return own.init.apply(this, arguments); this.dpr = Math.min(MAXD, devicePixelRatio || 1); this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr); this.ctx = this.cv.getContext('2d', {alpha: false}) || this.ctx; this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); get(this.fam, this.pal); };
  P.prep = function () { return this.scene ? undefined : own.prep.apply(this, arguments); }; P.prepCity = () => {}; P.prepImg = function () { return this.scene ? undefined : own.prepImg.apply(this, arguments); };
  /* 正在掷骰、分点：亮的地。别的屏：同一个地方压暗。中间化过去，不跳 */
  const bright = w => { const c = w.cv, p = ph(); return !!(c.closest('.dock') || p.classList.contains('dz-pre') || p.classList.contains('dz-on') && c.closest('#ph')); };
  P.draw = function () { const s = this.scene; if (!s) return own.draw.apply(this, arguments); const to = bright(this) ? 1 : 0, dt = Math.min(.05, this.dt || .016); s.lit = s.lit == null || still() ? to : s.lit + clamp(to - s.lit, -dt / .55, dt / .45); const c = this.ctx; c.save(); paint(c, this.W, this.H, {look: this.fam, pal: this.pal, lit: s.lit, t: this.t, dim: 0}); c.restore(); };
  /* 输赢那一下要把画布补实：补的就是天上那一张，摆在和底下画布同一个位置 */
  const back = (T, l, p, w, h) => { if (!has(l, p)) return null; const q = get(l, p); if (!q.layers) return null; const a = fit(q.d, w, h), m = q.d.layers[0][3]; return {tx: {value: tex(T, q)[0]}, sz: {value: new T.Vector2(w / q.d.w / a.s, h / q.d.h / a.s)}, off: {value: new T.Vector2(-(a.x - tilt.x * m) / a.s / q.d.w, -(a.y - Math.max(0, tilt.y) * m * .4) / a.s / q.d.h)}}; };
  return {has, get, load, paint, floor, sway, fit, tilt, back, DATA};
})();
