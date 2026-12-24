/* 舞台组：故事和掷骰是同一个世界，控件不压字。
   ① 场地不另配颜色：故事的底图一直留在后面，地面只在它上面加纹理、光和影，所以哪套主题、哪种配色、发布者自己新配的颜色都对得上。
   ② 进出场是同一条规则：正在读的这一页绕着底边倒下去，成了地面；掷完了再从地面立起来。四种材料四种倒法。
   ③ 正文在碰到控件以前先收住：上下两道边是量出来的，不是写死的。
   play3d.js、dice.js 都不改，从外面包。宠物模式那边的地面不经过这里。 */
const STAGE = (() => {
  const T3 = window.THREE, look = () => ph().dataset.look || 'stardust', pal = () => ph().dataset.pal || 'default', still = () => DICE.still();
  const rgb = s => { const c = h('canvas', {width: 1, height: 1}).getContext('2d'); c.fillStyle = String(s).trim() || '#888'; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); }, hex = c => '#' + c.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join(''), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), lum = c => { const f = v => { v /= 255; return v <= .04 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const css = n => getComputedStyle(ph()).getPropertyValue(n).trim();

  /* 每一屏的底是谁画的，记在它自己的画布上（开始那一屏不走 S.world） */
  const _start = World.prototype.start; World.prototype.start = function () { this.cv._w = this; return _start.apply(this, arguments); };
  const world = () => { const c = SCR && SCR.querySelector('canvas.world'); return c && c._w || S && S.world; };

  /* ---------- 故事现在的底：把屏幕后面那几层画到一张小图上 ---------- */
  function shot(w, hh) { const c = h('canvas', {width: w, height: hh}), x = c.getContext('2d'); x.fillStyle = css('--bg'); x.fillRect(0, 0, w, hh); const W = world(); if (!W || !W.cv) return c; const C = W._city; if (!C) try { W.draw(); } catch (e) {} try { if (C && C.built) { C.ren.render(C.scene, C.cam); x.drawImage(C.ren.domElement, 0, 0, w, hh); } x.drawImage(W.cv, 0, 0, w, hh); } catch (e) {} return c; }
  const avg = (c, y0, y1) => { const d = c.getContext('2d').getImageData(0, Math.floor(c.height * y0), c.width, Math.max(1, Math.floor(c.height * (y1 - y0)))).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j]; return s.map(v => v / (d.length / 4)); };

  /* ---------- 地面：每种材料怎么受光 ----------
     k 材料；lit 灯光的颜色；pool 骰子和阿蓬脚下那一摊光有多亮；wet 湿；rain 雨点；snow 雪；sun 斜阳；neon 灯牌的倒影 */
  const KIND = {stardust: 0, paper: 1, survival: 2, cyber: 3};
  const WXG = {storm: {wet: 1, rain: 1}, rain: {wet: .8, rain: .55}, snow: {snow: 1}, clear: {wet: .25, sun: 1}, fog: {wet: .45}}, TMG = {night: {neon: 1, wet: 1}, dusk: {neon: .7, wet: .6}, dawn: {neon: .7, wet: .7}, cloudy: {neon: .4, wet: .8}, day: {neon: .18, wet: .2}};
  const VSH = 'varying vec3 w;varying vec3 e;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 v=viewMatrix*q;e=v.xyz;gl_Position=projectionMatrix*v;}';
  const FSH = `precision highp float;varying vec3 w;varying vec3 e;uniform float k,t,pool,da,wet,rain,snow,sun,neon,light,rise;uniform vec3 dc,lit,ink,ac,ac2;uniform vec2 p1,p2,o;uniform vec4 rp[4];uniform sampler2D tx,fx;uniform float hasTx,vf;uniform vec3 pb;uniform vec3 kC;uniform vec2 kO;${WIN.FRONT}
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
vec4 A=vec4(0.);void over(vec3 c,float a){a=clamp(a,0.,1.);A=vec4(mix(A.rgb*A.a,c,a),1.)*vec4(1.,1.,1.,a+A.a*(1.-a));if(A.a>.0001)A.rgb/=A.a;}
float ln(float x,float wd){float f=abs(fract(x-.5)-.5),q=fwidth(x);return (1.-smoothstep(wd,wd+q*1.3,f))*clamp(wd*2.6/max(q,.0001),0.,1.);}
float grain(vec2 p,float s,float r,float den,float sp){vec2 q=p*s,i=floor(q),f=fract(q)-.5;vec2 j=vec2(H(i+1.7),H(i+9.2))-.5;float b=H(i+4.4);if(b>den)return 0.;vec2 a=fwidth(q);float ax=max(r,a.x*.8),ay=max(r,a.y*.8);vec2 g=(f-j*.7)/vec2(ax,ay);return exp(-dot(g,g)*1.6)*clamp(r*r/(ax*ay)*3.,0.,1.)*(.55+.45*sin(t*sp+b*90.));}
void main(){vec2 p=w.xz,c=p-o;float d=length(e),z=-e.z,sx=e.x/max(z,.1);
/* 赢的那圈光走到这儿有多亮：wv.x 正在过，wv.y 过完留下的。每种材料自己决定光落在哪儿 */
vec2 wv=kR.x>0.?ring(distance(p,kO)):vec2(0.);if(k>1.5)wv*=smoothstep(3.,20.,kR.x);float wl=wv.x+wv.y*.8;
vec2 q1=(p-p1-vec2(0.,-1.6))/vec2(3.3,5.4),q2=(p-p2-vec2(0.,-3.))/vec2(9.,11.);float g1=exp(-dot(q1,q1)),g2=exp(-dot(q2,q2)),pl=max(g1,g2*.9);float far=1.;
float rg=0.;for(int i=0;i<4;i++){float a=rp[i].z;if(a>=0.){float r=length(p-rp[i].xy),R=a*13.;rg+=rp[i].w*exp(-pow((r-R)/(.25+a*.9),2.))*(1.-a);}}
if(k<.5){float D=clamp(pl*1.25+.16,0.,1.);float s=grain(p,1.1,.075,.55*D,1.1)*.9+grain(p+3.3,2.3,.10,.75*D,.7)*.62+grain(p+7.1,4.7,.13,.9*D,.4)*.38;over(lit,pl*pool);over(ink,clamp(s*(.5+pl*.75)*(1.+rg*3.),0.,.95)*far);over(ink,rg*.16*far);}
else if(k<1.5){
/* 纸本：一张压一张的手撕纸。每张有自己的明暗、折痕和折出来的面；撕开的边露出里面的长纤维，光从左边斜着照，边的右下有一道薄影 */
vec2 u=vec2(c.x*62.2/410.+.5,c.y*62.2/864.);vec3 tx0=texture2D(tx,u).rgb;float D=max(1.,length(c+vec2(0.,-9.7))),pz=D*D/5788.,dark=1.-light;
vec3 col=vec3(0.);float up=1.,er=0.;
/* 从最上面一张往下找，找到踩着的那张就停，上面几张的影子先记着 */
for(int j=0;j<6;j++){int i=5-j;float fi=float(i),y0=i==0?99.:i==1?-3.2:i==2?-9.5:i==3?-19.:i==4?-33.:-52.,sl=i==1?.20:i==2?-.30:i==3?.16:i==4?-.12:.22;
float tn=(N(vec2(p.x*.42+fi*9.,fi))-.5)*2.2+(N(vec2(p.x*1.7,fi*3.+1.))-.5)*.7+(N(vec2(p.x*7.,fi*5.))-.5)*.22*(1.+pz);
float s=y0-c.y+sl*c.x+tn*(.55+pz*1.6);if(i==0)s=9.;
float sh=.62*exp(-max(-s,0.)/(6.*pz+.16))+.20*exp(-max(-s,0.)/(20.*pz+.6));if(s<0.){up*=1.-sh*(light>.5?.55:.85);continue;}
/* 这一张自己的面：斜着折过几道，每一面朝光多少不一样 */
float a=.5+fi*1.13,ca=cos(a),sa=sin(a);vec2 q=mat2(ca,-sa,sa,ca)*c/vec2(11.,15.)+fi*3.7;vec2 g=floor(q),fq=fract(q)-.5;float fc=H(g+fi)-.5;vec2 fw=fwidth(q);
float lx=(.5-abs(fq.x))/max(fw.x,1e-4),ly=(.5-abs(fq.y))/max(fw.y,1e-4),sx1=fq.x>0.?1.:-1.,sy1=fq.y>0.?1.:-1.;
float cr=(exp(-lx*.7)*sx1+exp(-ly*.7)*sy1)*.5,soft=(exp(-lx*.09)*sx1+exp(-ly*.09)*sy1)*.5;
float tone=.72+.52*H(vec2(fi,7.))+fc*.17+soft*.16;float wr=1.-abs(2.*N(p*.9+fi*5.)-1.);wr=smoothstep(.93,1.,wr)*(.4+.6*N(p*.3));
vec3 b=mix(pb,tx0,light>.5?.75:.25);b=light>.5?b*(.80+.26*tone)+cr*.10-wr*.035:(b*1.55+vec3(.030,.022,.012))*(.62+.62*tone)+vec3(1.,.86,.66)*(cr*.055+wr*.03);
/* 撕边：里面的纸芯是浅的，毛的 */
float w=2.6*pz+.07,fr=N(vec2(p.x*9.,s/pz*.35+fi))*.6+N(vec2(p.x*26.,fi))*.4,rim=i==0?0.:smoothstep(w*(.45+1.1*fr),w*(.05+.5*fr),s);
b=mix(b,light>.5?min(vec3(1.),pb*1.10+.05):pb*1.2+vec3(.36,.31,.235),rim*(light>.5?.85:.72));if(i>0)b*=1.+.18*exp(-s/(9.*pz+.4));
er=i==0?0.:rim*1.1+.55*exp(-s/(5.*pz+.5));col=b*up;break;}
/* 纤维：长的、弯的，近处看得清 */
vec4 fb=texture2D(fx,c/vec2(8.6,12.));col=mix(col,fb.rgb/max(fb.a,.01),fb.a*(light>.5?.75:.62)*smoothstep(75.,16.,D));
/* 斜光：左边亮，往右下暗 */
col*=(light>.5?1.03:1.16)-(light>.5?.10:.34)*smoothstep(-.4,.45,sx);
over(col,1.);over(lit,pl*pool*(light>.5?.8:.62)*(1.+.25*N(p*3.)));
/* 光过来，先从每一层撕开的边里透出来，再漫到这一层面上 */
float el=er*(wv.x*1.5+wv.y*1.1);over(mix(kC,vec3(1.,.97,.84),.35*clamp(er,0.,1.)),el*(light>.5?.85:.36));if(light>.5)over(kC,wl*.34);
/* 阿蓬踩在纸上：脚底一块实影，顺着光往右下拖一条薄影 */
vec2 f0=(p-p2-vec2(.2,.35))/vec2(3.6,1.3),f1=(p-p2-vec2(2.6,1.7))/vec2(4.6,2.3);over(vec3(.05,.025,0.),max(exp(-dot(f0,f0)*1.2)*.62,exp(-dot(f1,f1)*1.3)*.34)*(light>.5?.62:.9));}
else if(k<2.5){float n=N(p*.22)*.6+N(p*.55+4.)*.4,pd=smoothstep(.42,.62,n)*wet;over(vec3(0.02,.03,.05),(1.-pd)*(.20*wet+.05)*far);float gl=N(vec2(sx*26.+N(p*.9)*1.3,z*.10))*N(vec2(sx*9.,z*.5+t*.12));over(ink,pd*(.01+.20*gl)*far);
/* 火光：干的地方只沾一点，水洼里整片映着，拉成竖的一条条 */
float fw=wl*(.05+pd*(.13+.8*gl));
if(snow>.01){float ee=.35,m=N(p*.17)*.65+N(p*.42)*.35,mx=N(p*.17+vec2(ee*.17,0.))*.65+N(p*.42+vec2(ee*.42,0.))*.35-m,mz=N(p*.17+vec2(0.,ee*.17))*.65+N(p*.42+vec2(0.,ee*.42))*.35-m;float L=clamp(.5+(mx*-7.+mz*6.),0.,1.);over(vec3(.93,.96,1.),snow*(.01+.19*L)*far);over(vec3(.10,.17,.28),snow*(1.-L)*.26*far);over(vec3(1.),snow*grain(p,3.1,.07,.18,2.)*far);}
if(sun>.01){float sh=smoothstep(.40,.60,N(p*.13+vec2(t*.02,0.))*.6+N(p*.31+7.)*.4),gr=N(p*5.)*.5+N(p*11.)*.5;over(vec3(.03,.07,.16),sun*sh*.20*far);over(vec3(1.,.95,.84),sun*((1.-sh)*.09+.05*gr)*far+sun*.15*smoothstep(-.35,.5,sx)*smoothstep(14.,60.,z)*far);}
if(rain>.01){for(int i=0;i<2;i++){float s=i==0?.95:1.7;vec2 q=p*s+float(i)*5.,ic=floor(q),f=fract(q)-.5;float r0=H(ic+3.),ph=fract(t*(.75+r0*.5)+r0*7.);vec2 j=(vec2(H(ic+floor(t*(.75+r0*.5)+r0*7.)),H(ic+8.+floor(t*(.75+r0*.5)+r0*7.)))-.5)*.5;float r=length(f-j),wd=.018+fwidth(r)*.8;over(ink,rain*exp(-pow((r-ph*.34)/wd,2.))*(1.-ph)*.36*far);}}
over(lit,pl*pool);over(mix(kC,vec3(1.,.86,.6),.4*gl),min(fw,.5)*far);over(ink,clamp(rg,0.,1.)*.5*far);}
else{float r=floor(p.y/3.1);vec2 q=vec2(p.x/4.6+mod(r,2.)*.5,p.y/3.1);float h=H(vec2(floor(q.x),r));float jx=ln(q.x,.011),jy=ln(q.y,.016),j=max(jx,jy);over(vec3(0.),(.06+.20*h)*far*.7);over(ink,.018*h*far);over(ink,(ln(q.x+.018,.008)+ln(q.y+.03,.010))*.07*(1.-j)*far);over(vec3(0.),j*.55*far);
float dist=N(p*1.7)*.05+h*.02;float s1=N(vec2((sx+dist)*15.+3.,1.)),s2=N(vec2((sx+dist)*11.+31.,4.));float br=.35+.65*N(vec2(p.x*.7,p.y*.9)),fa=smoothstep(16.,60.,z)*far;over(ac,neon*pow(s1,5.)*1.7*br*fa*(1.-j*.6)*(.25+.75*wet));over(ac2,neon*pow(s2,5.)*1.7*br*fa*(1.-j*.6)*(.25+.75*wet));over(lit,pl*pool);over(mix(ac,vec3(1.),.4),clamp(rg,0.,1.)*.42*far*(1.-j));
/* 霓虹：先顺着砖缝走，亮成一条条线，缝边晕开一点；湿的砖面上拉出竖的倒影 */
if(kR.x>0.){float jg=max(exp(-abs(fract(q.x-.5)-.5)*26.),exp(-abs(fract(q.y-.5)-.5)*17.)),st=N(vec2((sx+dist)*24.,z*.12))*N(vec2((sx+dist)*8.+5.,z*.4));over(kC,wl*(jg*.15+st*(.25+.75*wet)*.42)*far);over(mix(kC,vec3(1.),.2),min(1.,wl*1.3)*j*.34*far);}}
over(dc,min(1.,g1*1.25)*da);A.a*=rise;gl_FragColor=A;}`;
  const TEX = {}; let X = null, G3 = null;
  /* 纸本：地面用的就是故事那张纸（连红格一起），按倒下去以后的大小铺开 */
  function paperTex() { const k = pal() in PAPER ? pal() : 'white'; if (TEX[k]) return TEX[k]; const c = h('canvas', {width: 1024, height: 2048}), x = c.getContext('2d'); x.scale(1024 / 410, 2048 / 864); x.drawImage(paperTexture(k, 410, 864), 0, 0, 410, 864); if (PAPER[k].ruled) drawRules(x, 410, 864); const t = new T3.CanvasTexture(c); t.wrapS = t.wrapT = T3.MirroredRepeatWrapping; t.anisotropy = 8; return TEX[k] = t; }

  /* 纤维单独一张透明的图：长短两种，深的浅的都有，四边接得上 */
  function fibreTex() { const k = pal() in PAPER ? pal() : 'white', id = 'f' + k; if (TEX[id]) return TEX[id]; const P = PAPER[k], n = 1024, c = h('canvas', {width: n, height: n}), x = c.getContext('2d'), r = rng(77), up = P.light ? [P.fibC, P.fibW] : [[168, 146, 108], [120, 102, 74]]; x.lineCap = 'round'; for (let i = 0; i < 620; i++) { const long = r() < .3, L = long ? 70 + r() * 150 : 14 + r() * 40, a = r() * 6.28, b = (r() - .5) * 1.5, X = r() * n, Y = r() * n; x.strokeStyle = `rgba(${up[r() < .6 ? 0 : 1]},${(.22 + r() * (P.light ? .4 : .34)).toFixed(2)})`; x.lineWidth = long ? 1 + r() * 1.3 : .9 + r() * .9; for (const [dx, dy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) { x.beginPath(); x.moveTo(X + dx, Y + dy); x.bezierCurveTo(X + dx + Math.cos(a + b) * L * .35, Y + dy + Math.sin(a + b) * L * .35, X + dx + Math.cos(a - b) * L * .7, Y + dy + Math.sin(a - b) * L * .7, X + dx + Math.cos(a) * L, Y + dy + Math.sin(a) * L); x.stroke(); } } const t = new T3.CanvasTexture(c); t.premultiplyAlpha = true; t.wrapS = t.wrapT = T3.RepeatWrapping; t.anisotropy = 8; return TEX[id] = t; }
  /* 远处：折起来立着的纸，一排压一排，是一座纸城。每一座是一张纸从中间折一道立住，两面一明一暗，上沿露出纸的厚薄，窗是剪出来的 */
  function town(sc, W0, u) {
    const r = rng(41), pos = [], nm = [], uv = [], sz = [], add = (x0, z0, x1, z1, h0, h1, n, id, w0, w1, d) => { [[x0, 0, z0, w0, h0], [x1, 0, z1, w1, h1], [x1, h1, z1, w1, h1], [x0, 0, z0, w0, h0], [x1, h1, z1, w1, h1], [x0, h0, z0, w0, h0]].forEach(q => { pos.push(q[0], q[1], q[2]); nm.push(n); uv.push(q[3], q[1]); sz.push(q[4], id, d); }); };
    [[96, 5, 15, 21], [74, 4.4, 9, 16], [55, 3.6, 5, 10.5]].forEach(([d, w, a, b], k) => { let x = -d * .42; while (x < d * .42) { const wl = w * (.6 + r() * .6), wr = w * (.6 + r() * .6), t = r(), mid = Math.abs(x + wl) / d, low = k === 2 ? .45 + 1.7 * mid : .7 + .9 * mid, top = (a + (b - a) * r()) * Math.min(1.15, low), g = t < .4 ? top * .80 : t < .7 ? top : top * .9, z = -d + r() * 3, dz = 1.4 + r() * 2.2, id = r() * 99; add(x, z, x + wl, z + dz, g, top, 1, id, 0, wl, k); add(x + wl, z + dz, x + wl + wr, z, top, t < .7 ? g : top * .72, 0, id + 1, wl, wl + wr, k); x += wl + wr + (r() < .3 ? w * .5 : -.4); } });
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); g.setAttribute('l', new T3.Float32BufferAttribute(nm, 1)); g.setAttribute('uv', new T3.Float32BufferAttribute(uv, 2)); g.setAttribute('s', new T3.Float32BufferAttribute(sz, 3));
    const m = new T3.Mesh(g, new T3.ShaderMaterial({uniforms: {pb: u.pb, light: u.light, bg: u.bg, fx: u.fx, dim: u.dim}, transparent: true, depthWrite: false, depthTest: false, side: T3.DoubleSide, extensions: {derivatives: true}, vertexShader: 'attribute float l;attribute vec3 s;varying vec2 q;varying float n;varying vec3 z;void main(){q=uv;n=l;z=s;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `precision highp float;varying vec2 q;varying float n;varying vec3 z;uniform vec3 pb,bg;uniform float light,dim;uniform sampler2D fx;float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){float top=z.x-q.y,id=floor(z.y),k=z.z;vec3 c=light>.5?pb*mix(.74,.97,n):(pb*1.7+vec3(.03,.022,.012))*mix(.62,1.45,n);vec4 f=texture2D(fx,q/14.+id*.37);c=mix(c,f.rgb/max(f.a,.01),f.a*.35);
c*=mix(light>.5?.86:.6,1.06,smoothstep(0.,9.,q.y));float px=fwidth(q.y);float e=smoothstep(px*2.2+.05,px*.8,top);c=mix(c,light>.5?min(vec3(1.),pb*1.08+.06):pb*1.3+vec3(.30,.25,.18),e*(.5+.4*n));
vec2 g=vec2(q.x/1.25,q.y/1.9),i=floor(g),w=abs(fract(g)-.5);float on=step(.74,H(i+id*3.1))*step(w.x,.24)*step(w.y,.30)*step(1.6,top)*step(1.5,q.y);vec3 wc=light>.5?pb*.52:mix(pb*.4,vec3(.86,.60,.28),step(.62,H(i+id*7.7))*.62);c=mix(c,wc,on*.8);
c=mix(c,bg,(k<.5?.66:k<1.5?.40:.12)*(light>.5?.9:1.));c=mix(c,bg,smoothstep(12.,24.,q.y)*.5);gl_FragColor=vec4(c*(1.-dim),1.);}`}));
    m.renderOrder = -9.5; m.frustumCulled = false; sc.add(m); return m; }

  function skin(gk) { // 掷骰那一场用的颜色：全部从故事现在的样子里取
    const L = look(), c = shot(24, 52), top = avg(c, .08, .3), low = avg(c, .45, .98), b = lum(low) > .22, ink = rgb(css('--ink')), P = (PLAY3.GROUND || {})[gk], up = mix(low, b ? [255, 255, 255] : ink, b ? .5 : .34);
    const v = n => css('--' + n); return {b, low, top, ink, G: {...P, t: L === 'paper' ? 0 : L === 'survival' ? 2 : 1, sky: hex(top), g1: hex(up), g2: hex(mix(low, b ? [90, 90, 100] : [255, 255, 255], .3)), face: v('ink'), acc: v('acc'), sh: hex(mix(low, [0, 0, 0], b ? .72 : .9)), so: b ? .3 : .5, cap: 0, ref: 0, dust: [hex(up), 0, .5, 0], ink: {bg: v('bg'), ink: v('ink'), popc: v('popc'), ctl: v('ctl'), acc: v('acc'), dim: v('dim'), mute: v('mute')}}};
  }

  const _mount = PLAY3.mount; PLAY3.mount = function (host, act, api) {
    if (!T3 || !host.classList.contains('dz__pm')) return _mount.apply(this, arguments);   // 宠物模式照旧
    const pick = PLAY3.pick; PLAY3.pick = null; const gk = PLAY3.groundOf(), keep = PLAY3.GROUND[gk], K = skin(gk), S0 = T3.Scene; let sc = null, r = null;
    PLAY3.GROUND[gk] = K.G; try { T3.Scene = function () { return sc = sc || new S0(); }; r = _mount.call(this, host, act, api); } finally { T3.Scene = S0; PLAY3.GROUND[gk] = keep; PLAY3.pick = pick; }
    if (!r) return r; host.dataset.gnd = 'story'; host.dataset.tone = K.b ? 'light' : 'dark'; shade(host, K); if (sc) { floor(sc, K, host, act); const add = sc.add; sc.add = function (...a) { a.forEach(o => wide(o) && melt(o)); return add.apply(this, a); }; } enter(); return r; };

  /* 骰子和地面一样亮就看不出轮廓：脚下那一摊往亮或往暗挪，挪到和骰子差开为止，哪边近往哪边。1.9 是亮度比 */
  const con = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05), reach = (c, to, ok) => { for (let t = 0; t < 1; t += .02) { const q = mix(c, to, t); if (ok(lum(q))) return q; } return to; };
  function under(K, lit, pool, d) { const g0 = mix(K.low, lit, pool), g = lum(g0), R = 1.95; if (con(d, g) >= 1.75) return {a: 0, c: g0}; const dn = (d + .05) / R - .05, up = (d + .05) * R - .05, dark = dn > .003 && (g <= d || up > .9 || g - dn < up - g); return {a: .94, c: dark ? reach(g0, [0, 0, 0], v => v <= dn) : reach(g0, lit, v => v >= up)}; }
  /* 骰子落定以后，读它在画面上到底有多亮：在它画完的那一刻取它身上几点的中间值。换了别的骰子也对 */
  function look1(R, m, cam) { const gl = R.getContext(), S = R.getDrawingBufferSize(new T3.Vector2()), p = m.getWorldPosition(new T3.Vector3()), q = p.clone().project(cam), e = p.clone().add(new T3.Vector3(0, 1, 0)).project(cam), k = (e.y - q.y) * .5 * S.y, b = new Uint8Array(4), v = []; for (const [x, y] of [[-.7, .1], [.7, .1], [-.4, .8], [.4, .8], [0, -.8], [-.6, -.5], [.6, -.5], [0, .3], [0, 0]]) { gl.readPixels(Math.round((q.x * .5 + .5) * S.x + x * k), Math.round((q.y * .5 + .5) * S.y + y * k), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); if (b[3] > 200) v.push(lum(b)); } v.sort((a, b) => a - b); return v.length > 4 ? v[v.length >> 1] : null; }
  /* 顶栏的字压在亮天上看不清：头顶那一条往反方向压一点，正好压到看得清为止 */
  /* 下面那几行字：末世黄、红、蓝三种天色偏亮，字背后压一层暗，压到小字也有 4.5 倍。小程序 run-open/engine/tone.js 是同一张表 */
  const LOW = {survival: {yellow: .28, red: .1, blue: .08}};
  let TOP = null; function shade(host, K) { host.style.setProperty('--low', (LOW[look()] || {})[pal()] || 0); const c = shot(24, 52), top = avg(c, .055, .125), il = lum(K.ink), to = il > .4 ? [0, 0, 0] : [255, 255, 255]; let a = 0; while (a < .6 && con(il, lum(mix(top, to, a))) < 4.8) a += .02; TOP = a ? {to, a: a.toFixed(2)} : null; const w = SCR && SCR.querySelector('canvas.world'); if (SCR) SCR.querySelectorAll('.st-shade').forEach(e => e.remove()); if (a && w) { const e = h('i', {class: 'st-shade'}); e.style.backgroundImage = `linear-gradient(rgba(${to},${a.toFixed(2)}) 96px,rgba(${to},0) 190px)`; w.after(e); requestAnimationFrame(() => e.classList.add('on')); } ph().classList.toggle('dz-key', a > 0); }

  /* 铺在地上的东西（我的地面、别人打在地上的光）到了远处一律融进背景：按屏幕上离地平线多少像素算，所以多亮都没有硬边 */
  const MELT = 170, fwd = T3 && new T3.Vector3();
  function melt(m) { const mt = m.material; if (mt._melt) return m; mt._melt = 1; const u = mt.uniforms, pre = mt.blending === T3.CustomBlending && mt.blendSrc === T3.OneFactor; u.stH = {value: 1e5}; u.stR = {value: 1}; mt._far = u.pb && u.hasTx && u.hasTx.value ? 34 : MELT; mt.fragmentShader = mt.fragmentShader.replace(/void\s+main\s*\(\s*\)/, 'uniform float stH,stR;void stMain()') + `\nvoid main(){stMain();float q=clamp((stH-gl_FragCoord.y)/stR,0.,1.);q=q*q*(3.-2.*q);gl_FragColor${pre ? '' : '.a'}*=q;}`;
    const old = m.onBeforeRender; m.onBeforeRender = function (R, s, cam) { old && old.apply(this, arguments); const H = R.getDrawingBufferSize(new T3.Vector2()).y; cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize().multiplyScalar(1e4).add(cam.position); fwd.y = 0; fwd.project(cam); u.stH.value = (fwd.y * .5 + .5) * H; u.stR.value = mt._far * H / (R.domElement.clientHeight || H); mt.uniformsNeedUpdate = true; }; return m; }
  const wide = o => o && o.isMesh && o.material && o.material.isShaderMaterial && o.geometry.parameters && o.geometry.parameters.width >= 100;

  const v3 = c => ({value: new T3.Vector3(c[0] / 255, c[1] / 255, c[2] / 255)});
  function floor(sc, K, host, act) {
    const g = sc.children.find(m => m.isMesh && m.renderOrder === -10); if (!g) return; const L = look(), W = world(), m = L === 'survival' ? WXG[W ? W.weather : WEATHER_OF[pal()]] || WXG.rain : L === 'cyber' ? TMG[W ? W.time : TIME_OF[pal()]] || TMG.night : {}, ink = K.ink, f = n => ({value: m[n] || 0});
    const lit = K.b ? [255, 252, 244] : L === 'paper' ? [255, 206, 138] : L === 'survival' ? mix(ink, [190, 210, 235], .5) : L === 'cyber' ? mix(rgb(css('--ink')), rgb(css('--acc2')), .3) : mix(ink, rgb(css('--acc')), .5);
    const u = {k: {value: KIND[L] == null ? 1 : KIND[L]}, t: {value: 0}, pool: {value: K.b ? .22 : L === 'survival' ? .22 : L === 'cyber' ? .22 : .27}, da: {value: 0}, dc: v3(K.low), wet: f('wet'), rain: f('rain'), snow: f('snow'), sun: f('sun'), neon: f('neon'), light: {value: K.b ? 1 : 0}, rise: {value: 1}, kR: {value: new T3.Vector2()}, kT: {value: 0}, kA: {value: 0}, kC: {value: new T3.Vector3()}, kO: {value: new T3.Vector2()}, lit: v3(lit), ink: v3(L === 'survival' && K.b ? [255, 255, 255] : ink), ac: v3(rgb(css('--acc'))), ac2: v3(rgb(css('--acc2'))), p1: {value: new T3.Vector2(0, -29)}, p2: {value: new T3.Vector2(-6, -54)}, o: {value: new T3.Vector2(0, -15)}, rp: {value: [0, 1, 2, 3].map(() => new T3.Vector4(0, 0, -1, 0))}, tx: {value: L === 'paper' ? paperTex() : null}, fx: {value: L === 'paper' ? fibreTex() : null}, pb: v3((PAPER[pal()] || PAPER.white).base), bg: v3(K.top), dim: {value: 0}, hasTx: {value: L === 'paper' ? 1 : 0}, vf: {value: L === 'paper' && (PAPER[pal()] || {}).ruled ? 0 : .6}};
    g.material.dispose(); g.material = new T3.ShaderMaterial({uniforms: u, transparent: true, depthWrite: false, extensions: {derivatives: true}, vertexShader: VSH, fragmentShader: FSH});
    const tw = L === 'paper' ? town(sc, W, u) : null;
    /* 湿地上有阿蓬的倒影 */
    let pm = null, ref = null; if (m.wet > .3) { sc.traverse(o => { if (o.isMesh && o.material.map && o.material.map.image === act.cv) pm = o; }); if (pm) { const mt = new T3.ShaderMaterial({uniforms: {m: {value: pm.material.map}, wv: {value: 0}, kC: u.kC, a: {value: .34 * m.wet}, t: u.t}, transparent: true, depthTest: false, depthWrite: false, side: T3.DoubleSide, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D m;uniform float a,t,wv;uniform vec3 kC;void main(){vec2 q=(v*560.-vec2(40.,26.))/vec2(480.,508.);if(q.y<0.)discard;float h=min(q.y,1.);vec4 c=texture2D(m,v+vec2(sin(q.y*46.+t*1.7)*.01029*h,0.),h*2.);c.rgb*=1.+kC*wv*.25;gl_FragColor=vec4(c.rgb,c.a*a*(1.+wv*.35)*pow(1.-h,1.5)*smoothstep(0.,.05,v.x)*smoothstep(1.,.95,v.x));}'}); ref = new T3.Mesh(pm.geometry, mt); ref.renderOrder = -6; ref.frustumCulled = false; pm.parent.add(ref); } }
    const st = G3 = {u, host, K, ripple(x, z, v) { const s = u.rp.value; st.i = ((st.i || 0) + 1) % 4; s[st.i].set(x, z, 0, v); }}; let last = 0, py = 9, dn = 0, x0 = null, da = 0, seen = 0, hid = false;
    g.onBeforeRender = (R, s, cam) => { const n = performance.now(), dt = Math.min(.05, (n - (last || n)) / 1000); last = n; if (on) calm(W); u.t.value = n / 1000 % 900; const e = 1 - Math.exp(-dt * 6), toy = X && X.toy; if (!x0) { x0 = 1; u.o.value.set(cam.position.x, cam.position.z - 9.7); if (tw) tw.position.set(cam.position.x, 0, cam.position.z); }
      { const s = WIN.stage, k = s && s.live && s.Gu; if (k) { u.kR.value.copy(k.kR.value); u.kT.value = k.kT.value; u.kA.value = k.kA.value; const c = k.cR.value; u.kC.value.set(c.r, c.g, c.b); u.kO.value.set(k.A.value.x, k.A.value.z); } else u.kR.value.set(0, 0);
        /* 光过它脚边，倒影跟着亮一下，再慢慢退 */
        if (ref) { const R = u.kR.value, D = Math.hypot(u.p2.value.x - u.kO.value.x, u.p2.value.y - u.kO.value.y), b = r => { const w = 2.2 + r * .26, q = (D - r) / w; return r > 0 ? Math.exp(-q * q * (q > 0 ? 2.6 : .9)) : 0; }; ref.material.uniforms.wv.value = R.x > 0 ? u.kA.value * Math.min(1, b(R.x) + b(R.y) + (R.x > D ? .5 * Math.exp(-u.kT.value * 1.15) : 0)) : 0; } }
      if (tw) { const s = WIN.stage; u.dim.value = s ? clamp(s.U.dim.value * 1.05, 0, .85) : 0; }
      if (toy && toy.m) hid = !toy.m.visible;   /* 骰子碎了以后才松手的，脚下那块补色也不许再回来 */ u.da.value += ((hid ? 0 : da) - u.da.value) * e; if (toy && toy.m && !seen && DICE.cur && DICE.cur.st === 'wait') { seen = 1; const m = toy.m, old = m.onAfterRender; let n0 = 0; m.onAfterRender = function (R, s, cam) { old && old.apply(this, arguments); if (++n0 < 12) return; m.onAfterRender = old; const d = look1(R, m, cam), k = DICE.cur && DICE.cur.die; k && k.seen && k.seen(); if (d == null) return; const w = under(K, lit, u.pool.value, d); st.die = [d, w.a]; if (w.a) { u.dc.value.set(...w.c.map(v => v / 255)); da = w.a; } }; }
      if (toy && toy.m) { const q = toy.m.position, vis = toy.m.visible, y = q.y; if (vis) { u.p1.value.x += (q.x - u.p1.value.x) * e; u.p1.value.y += (q.z - u.p1.value.y) * e; const v = (py - y) / Math.max(dt, .008); if (dn > 2.5 && v <= 0) st.ripple(q.x, q.z, clamp(dn / 24, .25, 1)); dn = v > 0 ? v : 0; py = y; } }
      if (X && X.pos) u.p2.value.set(X.pos[0], X.pos[1]); u.rp.value.forEach(q => { if (q.z >= 0) { q.z += dt * .95; if (q.z > 1) q.z = -1; } });
      if (ref) { ref.scale.set(pm.scale.x, -pm.scale.y, 1); ref.position.set(pm.position.x, -2 * pm.parent.position.y - pm.position.y, .02); } };
    melt(g);
  }
  /* 掷骰那一局开始时，把场里的把手接过来 */
  const fg = PLAY3.GAMES.find(g => g.k === 'fate'); if (fg) { const run = fg.run; fg.run = function (x) { X = x; return run.apply(this, arguments); }; }

  /* ---------- 这一页放倒 ---------- */
  const MS = 560, HZ = .1, SKIP = '.world,.tophd,.hud2,.gauge,.seals,.lamp,.walkpill,.pt,.eggb,.fl,.st-snap,.st-shade', io = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const WAVE = Array.from({length: 41}, (_, i) => .5 + .3 * Math.sin(i / 40 * 9.4 + .6) + .2 * Math.sin(i / 40 * 20 + 2)), pc = v => (v * 100).toFixed(1) + '%';
  /* p：0 立着，1 倒平。a 倒了几度，o 字还剩多少，m 字是怎么没的 */
  const FALL = {
    stardust: {a: p => 90 * io(p), o: p => 1 - sm(.35, .95, p), fx: (e, p) => { e.style.filter = p > .02 && p < .99 ? `blur(${(p * p * 5).toFixed(1)}px)` : ''; }},
    paper: {a: p => p < .74 ? 90 * Math.pow(p / .74, 2.4) : 90 - 5 * Math.sin((p - .74) / .26 * Math.PI) * (1 - p) * 3, o: p => 1 - sm(.62, 1, p)},
    survival: {a: p => p < .58 ? 90 * Math.pow(p / .58, 2) : 90, o: p => 1 - sm(.8, 1, p), fx: (e, p) => { const q = clamp((p - .3) / .7, 0, 1); e.style.clipPath = q > 0 && q < 1 ? 'polygon(' + WAVE.map((w, i) => pc(i / 40) + ' ' + pc(clamp(q * 1.6 - w * .6, 0, 1))).join(',') + ',100% 100%,0 100%)' : ''; }},
    cyber: {a: p => 90 * io(Math.min(1, Math.round(p * 7) / 7)), o: p => 1 - sm(.85, 1, p), fx: (e, p) => { const n = 11, a = []; if (p <= .02 || p >= 1) { e.style.webkitMaskImage = e.style.maskImage = ''; return; } for (let i = 0; i < n; i++) { const b = i / n, k = b + (1 - clamp(p * 1.9 - (1 - b) * .9, 0, 1)) / n; a.push(`#000 ${pc(b)},#000 ${pc(k)},transparent ${pc(k)},transparent ${pc((i + 1) / n)}`); } e.style.webkitMaskImage = e.style.maskImage = `linear-gradient(to bottom,${a.join(',')})`; }}
  };
  let run = 0;
  const pages = scr => [...scr.children].filter(e => !e.matches(SKIP) && !e.classList.contains('page-x'));
  function tip(scr, from, to, ms, done) { // 把一屏里的内容当成一整页，绕着屏幕底边转
    const id = ++run, F = FALL[look()] || FALL.paper, H = scr.clientHeight || 844, hz = 200 + (H - 350) * HZ, els = pages(scr), base = els.map(e => { const t = getComputedStyle(e).transform; return t === 'none' ? '' : t; }); scr.style.perspective = '603px'; scr.style.perspectiveOrigin = `50% ${hz}px`; els.forEach(e => { e.classList.add('st-lay'); e.style.transformOrigin = `50% ${H - e.offsetTop}px`; });
    const put = p => els.forEach((e, i) => { e.style.transform = p > .001 ? `rotateX(${F.a(p).toFixed(2)}deg) ${base[i]}` : ''; e.style.setProperty('opacity', F.o(p).toFixed(3), 'important'); F.fx && F.fx(e, p); }), end = () => { els.forEach(e => { e.classList.remove('st-lay'); ['transform', 'transformOrigin', 'filter', 'clipPath', 'webkitMaskImage', 'maskImage'].forEach(k => { e.style[k] = ''; }); e.style.removeProperty('opacity'); }); scr.style.perspective = scr.style.perspectiveOrigin = ''; done && done(); SCR === scr && edges(); };
    if (still()) { end(); return; } const t0 = performance.now(); put(from); const step = n => { if (id !== run || !scr.isConnected) return end(); const q = clamp((n - t0) / ms, 0, 1); put(from + (to - from) * q); q < 1 ? requestAnimationFrame(step) : end(); }; requestAnimationFrame(step);
  }
  let on = 0;
  function enter() { on = 1; const L = look(), W = world(); calm(W); if (!SCR) return; tip(SCR, 0, 1, MS); if (W && L === "cyber") { try { W.draw(); } catch (e) {} W.run = false; }   // 城市那条街停在这一刻，不同时画两台
    if (!still() && L === 'survival') setTimeout(() => { if (G3) { G3.ripple(0, -28, 1); G3.ripple(-3, -34, .6); } vibrate(8); }, MS * .58); }
  /* 收场：掷骰的人把结果交出去以后，要么还在原来那一屏（路上），要么马上换一屏（第一章、结局）。两种都从倒平的那一页立起来 */
  const calm = W => { if (W && W.weather === 'storm' && look() === 'survival') { if (!W.wxp) { W.t = 0; try { W.draw(); } catch (e) {} } W.flashAt = Math.max(W.flashAt || 0, performance.now() / 1000 + 1.6); W.strobe = []; } };   // 翻页和掷骰的时候不打闪，不跟输赢抢
  let down = null;
  function leave() { on = 0; ph().classList.remove('dz-key'); if (SCR) SCR.querySelectorAll('.st-shade').forEach(e => { e.classList.remove('on'); setTimeout(() => e.remove(), 420); }); X = null; const W = world(); let snap = null; if (look() === 'cyber' && W && W._city && W._city.built) { snap = shot(390, 844); snap.className = 'st-snap'; } down = {old: SCR, W, snap}; ph().classList.add('st-hold'); let n = 0; const wait = () => { if (!down) return; if (n++ < 2) return requestAnimationFrame(wait); back(); }; requestAnimationFrame(wait); }
  function back() { const {W} = down; down = null; calm(W); ph().classList.remove('st-hold'); if (W && !W.run && W.cv.isConnected) W.start(); if (SCR && SCR.querySelector('.rd')) tip(SCR, 1, 0, MS - 40); }
  function arrive(s) { const {snap} = down, P = ph(), q = s.querySelector('.chh'); down = null; calm(world()); P.classList.remove('st-hold'); P.classList.add('st-back'); s.classList.add('st-in'); q && q.classList.add('on'); if (snap) { s.prepend(snap); setTimeout(() => snap.remove(), 1600); }
    tip(s, 1, 0, MS - 40); setTimeout(() => s.classList.add('st-ln'), 280); setTimeout(() => P.classList.remove('st-back'), MS + 80); setTimeout(() => s.classList.remove('st-in', 'st-ln'), 2600); }
  const _dis = dissolveText; dissolveText = function (done) { return down ? done() : _dis.apply(this, arguments); };   // 那一页已经倒下去了，不用再散一遍
  const _dice = DICE.open; DICE.open = function () { return _dice.apply(this, arguments).then(r => { if (on) leave(); return r; }); };

  /* ---------- 控件不压字 ---------- */
  function edges() {
    const scr = SCR, rd = scr && scr.querySelector('.rd'); if (!rd) return; const R = scr.getBoundingClientRect(), z = R.height / scr.clientHeight || 1, vis = e => e && e.offsetWidth && getComputedStyle(e).display !== 'none', rel = e => { const r = e.getBoundingClientRect(); return [(r.top - R.top) / z, (r.bottom - R.top) / z]; };
    let top = 0, bot = scr.clientHeight; const box = scr.querySelector('.navbox'); [box && !box.classList.contains('is-radar') && box, scr.querySelector('.hud2__r'), ...(scr.querySelector('.seals') || {children: []}).children].forEach(e => { if (vis(e)) top = Math.max(top, rel(e)[1]); });
    const p = scr.querySelector('.walkpill'); if (p) bot = Math.min(bot, scr.clientHeight - 26 - 48); const pt = scr.querySelector('.pt'); if (vis(pt)) { const tf = new DOMMatrix(getComputedStyle(pt).transform), y = tf.m42; pt.querySelectorAll('.pt__hit,.pt__fold,.pt__card').forEach(e => { if (vis(e) && getComputedStyle(e).opacity > .05) bot = Math.min(bot, rel(e)[0] - y); }); }
    const bb = scr.querySelector('.pt__bub.on'); scr.classList.toggle('st-tall', !!(bb && p && bb.getBoundingClientRect().bottom > p.getBoundingClientRect().top - 2));   // 阿蓬的话太长才让听读那颗让开
    rd.style.setProperty('--rt', Math.round(top + 3) + 'px'); rd.style.setProperty('--rb', Math.round(scr.clientHeight - bot + 3) + 'px');
    /* 滚到底，最后一行字、最后一个按钮要整个露在控件上面，不管它是谁放的。量的是看得见的东西，不是块，块自带的空白不重复加。页面正在倒、正在立的时候不量 */
    const inn = rd.querySelector('.rd__in'); if (!inn || scr.querySelector('.st-lay')) return; const y0 = inn.getBoundingClientRect().top; let end = 0; inn.querySelectorAll('*').forEach(e => { if (e.offsetHeight && (/^(BUTTON|A|IMG|CANVAS|INPUT|TEXTAREA)$/.test(e.tagName) || [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()))) end = Math.max(end, (e.getBoundingClientRect().bottom - y0) / z); }); if (!end) return;
    const had = parseFloat(inn.style.paddingBottom) || 0, pad = Math.max(0, Math.round(scr.clientHeight - bot + 44 - (inn.offsetHeight - had - end))); if (Math.abs(pad - had) > 1) inn.style.paddingBottom = pad ? pad + 'px' : '';
  }
  const _open = openChapter; openChapter = function () {
    const r = _open.apply(this, arguments), scr = SCR, rd = scr && scr.querySelector('.rd'); if (!rd) { if (down) back(); return r; } edges(); if (down) arrive(scr); [80, 700, 1700, 3400].forEach(t => setTimeout(() => SCR === scr && edges(), t));
    const ob = new MutationObserver(() => { clearTimeout(ob.t); ob.t = setTimeout(() => SCR === scr && edges(), 60); }); ob.observe(scr, {childList: true}); const inn = rd.querySelector('.rd__in'); if (inn && window.ResizeObserver) new ResizeObserver(() => { clearTimeout(ob.r); ob.r = setTimeout(() => SCR === scr && edges(), 80); }).observe(inn); ['.seals', '.pt', '.pt__bub', '.navbox'].forEach(q => { const e = scr.querySelector(q); e && ob.observe(e, {childList: true, attributes: true, attributeFilter: ['class']}); });
    /* 手指往下读，听读那颗收成小圆；停下来才展开。它只在正文收住以后的那一条里活动 */
    const p = scr.querySelector('.walkpill'); let y0 = rd.scrollTop, t = 0; rd.addEventListener('scroll', () => { const y = rd.scrollTop, d = y - y0; y0 = y; if (!p) return; clearTimeout(t); if (d > 0) p.classList.add('min'); t = setTimeout(() => p.isConnected && p.classList.remove('min'), 900); }, {passive: true});
    return r; };
  addEventListener('resize', () => edges());
  return {edges, tip, skin, shot, get top() { return TOP; }, ink: () => skin(PLAY3.groundOf ? PLAY3.groundOf() : 'paper').G.ink, get g3() { return G3; }, get X() { return X; }, MS};
})();
