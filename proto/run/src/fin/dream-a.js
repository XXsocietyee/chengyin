/* 入梦 a 合眼。一块 WebGL1 画布，四步：摆场景（清楚的）→ 光圈散焦 → 眼皮、睫毛 → 残留的光斑。
   现实 = 票夹的一张快照；故事 = 版画拆成的外景、雁、窗和屋子、猫。换场只发生在眼睛闭上的时候。
   时间用 τ（毫秒）：平时等于 u × 全长；按住时走得快，松手后慢慢让回来，所以按住眼睛就合得更快。 */
DREAM.of.a = (() => {
  let kit = null; const MS = 4600, LAND = .7826, L = MS * LAND, IM = {}, BASE = 'assets/dream/a/';
  const pic = n => IM[n] || (IM[n] = new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = BASE + n + '.webp'; }));
  /* 一条轨：[毫秒, 值]，中间缓入缓出 */
  const track = K => t => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) { const a = K[i - 1], b = K[i], u = (t - a[0]) / (b[0] - a[0]), e = b[2] === 1 ? u * u : b[2] === 2 ? 1 - (1 - u) * (1 - u) : u * u * (3 - 2 * u); return a[1] + (b[1] - a[1]) * e; } return K[K.length - 1][1]; };
  /* 眼睛张多大：1 是平常，0 是合上。每次都是先失守一下、救回来、再真的合上；睁开也要撑两下 */
  const OPEN = track([[0, 1.3], [330, 1.22], [480, .56, 1], [580, .8, 2], [640, .77], [890, .07, 1], [950, 0, 2], [1070, 0], [1190, .25], [1260, .17], [1500, .84, 2], [1700, .8], [1860, .7], [2130, .08, 1], [2210, 0, 2], [2350, 0], [2470, .3], [2550, .2], [2800, .98, 2], [3090, .95], [3220, .8], [3470, .07, 1], [3550, 0, 2], [3650, 0], [3790, .24], [3890, .15], [4330, .9], [4600, 1.45, 1]]);
  /* 散焦半径（像素）：每次都比眼皮早一步 */
  const BLUR = track([[0, 0], [170, 6], [270, 2.2], [470, 11], [900, 24], [1200, 24], [1420, 12], [1640, 0], [1760, 0], [1900, 7], [2160, 24], [2480, 26], [2640, 13], [2800, 0], [3150, 0], [3250, 7], [3500, 25], [4600, 25]]);
  /* 眼皮后面透进来的光：闭上以后慢慢暗，不到零 */
  const GLOW = track([[0, 1], [900, 1], [1060, .42], [1150, .8], [2180, 1], [2350, .34], [2450, .8], [3500, 1], [3720, .4], [4600, .1]]);
  const TURN = track([[2620, 0], [2700, .6], [2920, 7]]), SHUT = track([[3030, 0], [3150, 4]]);
  /* 雁在原画里的位置；田里那队人手里的灯（避开猫身后：光斑是后加的，猫挡不住） */
  const GEESE = [[637, 580], [652, 570], [676, 558], [660, 503], [680, 495], [678, 514], [703, 482], [757, 467], [752, 452], [782, 439], [810, 432], [834, 421], [840, 399], [856, 394], [790, 369], [810, 361], [812, 372], [834, 374], [830, 356], [856, 364], [920, 337], [938, 330], [956, 323]];
  const LAMPS = [[418, 1012, .5], [462, 948, .85], [486, 990, .35], [604, 926, .6], [866, 1088, 1], [690, 940, .45], [774, 1118, .7], [776, 951, .9], [812, 1020, .4], [858, 868, .5], [934, 946, .75], [972, 1066, .95], [1100, 952, .8]];
  const VS = 'attribute vec2 p;uniform vec4 R,U;uniform vec2 S;varying vec2 v,q;void main(){v=U.xy+p*U.zw;q=p;vec2 a=(R.xy+p*R.zw)/S*2.-1.;gl_Position=vec4(a.x,-a.y,0.,1.);}', PH = 'precision highp float;varying vec2 v,q;';
  const FS = {
    pic: PH + 'uniform sampler2D T;uniform float A;void main(){gl_FragColor=texture2D(T,v)*A;}',
    /* 版画化进黑里：边是毛的，像纸上洇开的墨 */
    edge: PH + `uniform sampler2D T;uniform vec4 B;uniform vec2 S;uniform float A,K;float h(vec2 p){return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec2 p=q*S,c=B.xy+B.zw*.5,d=abs(p-c)-B.zw*.5+K;float e=length(max(d,0.))-K+min(max(d.x,d.y),0.);e+=(n(p*.011)-.5)*K*.5+(n(p*.045)-.5)*K*.22;
        /* 画外面不是黑：是这间屋子的墙和席子，只有画里漏出来的光照着 */
        vec2 k=clamp((p-B.xy)/B.zw,.1,.9);vec3 sp=vec3(0.);for(int i=0;i<5;i++)sp+=texture2D(T,vec2(k.x+(float(i)-2.)*.09,mix(k.y,.5,.35))).rgb;sp*=.2;
        float r=max(e+K*.6,0.),fl=B.y+B.w+S.y*.015,pl=p.x/S.x*5.+.35,g=n(vec2(p.x*.55,p.y*.018))*.6+n(vec2(p.x*1.7,p.y*.05))*.4,m;vec3 mt;
        if(p.y<fl){m=(.72+.5*g)*(1.-.45*smoothstep(.985,1.,abs(fract(pl)*2.-1.)));mt=vec3(.62,.45,.33);}
        else{float y=(p.y-fl)/(S.y-fl)+.25,x=(p.x/S.x-.5)/y;m=(.8+.35*sin(x*120.)*smoothstep(.2,.7,y))*(.85+.3*n(vec2(x*26.,24./y)))*(1.-.5*smoothstep(.97,1.,abs(fract(x*1.1+.5)*2.-1.)));mt=vec3(.50,.52,.36);}
        vec3 wall=mt*m*(vec3(.030,.026,.028)+sp*.50*exp(-r/(S.x*.20)));gl_FragColor=vec4(wall,1.)*smoothstep(-K*1.5,-K*.12,e)*A;}`,
    /* 散焦：圆盘上取 44 点，亮的地方权重大，才会成片成片地亮成圆斑 */
    disc: PH + 'uniform sampler2D T;uniform vec2 P;uniform float K;void main(){vec3 s=vec3(0.);float w=0.;for(int i=0;i<44;i++){float f=float(i)+.5,r=sqrt(f/44.),a=f*2.39996;vec3 c=texture2D(T,v+vec2(cos(a),sin(a))*r*P).rgb;float l=dot(c,vec3(.3,.5,.2)),k=1.+K*l*l*l*l;s+=c*k;w+=k;}gl_FragColor=vec4(s/w,1.);}',
    /* 一盏灯的光斑：盘里匀，边上一圈略亮 */
    lamp: PH + 'uniform vec4 C;uniform float K;void main(){float d=length(q-.5)*2.,e=fwidth_(d);gl_FragColor=vec4(C.rgb*C.a*(1.-smoothstep(1.-e,1.,d))*mix(1.,.72+.5*smoothstep(.55,.95,d),K),0.);}'.replace('fwidth_(d)', '.16'),
    /* 眼皮 */
    eye: PH + `uniform sampler2D T,F,H;uniform vec2 S;uniform float A,B,G,N,V,X;
      float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      vec3 far(vec2 u){float d=B*.3/S.x;return(texture2D(F,u+vec2(d,0.)).rgb+texture2D(F,u-vec2(d,0.)).rgb)*.5;}
      void main(){vec2 u=vec2(q.x,1.-q.y),p=q*S;float x=(q.x-.5)*2.+.1,ax=abs(x),hh=S.y;
        /* 上眼皮走得多，弧高；下眼皮几乎不动，弧平；合拢线偏下，微微往下兜 */
        float yc=hh*(.695+.026*(1.-x*x)+.006*x),up=yc-A*hh*.86*(1.-.21*pow(ax,2.3)),lo=yc+hh*.36*pow(A,.62)*(1.-.12*pow(ax,2.6)),w=mix(16.,84.,clamp(A*1.5,0.,1.));
        float s=smoothstep(-w,w,p.y-up)*smoothstep(-w*.75,w*.75,lo-p.y)*smoothstep(0.,.07,A);
        /* 眯着的时候，泪水把光往上下拉长 */
        float sq=1.-smoothstep(.1,.75,A);vec2 z=u;vec3 c=texture2D(T,z).rgb;
        if(B>.05){vec3 m=vec3(0.);float r=min(B,4.5);for(int i=0;i<8;i++){float a=float(i)*2.4,k=sqrt((float(i)+.5)/8.);m+=texture2D(T,u+vec2(cos(a),sin(a))*k*r/S).rgb;}m*=.125;c=mix(c,m,smoothstep(0.,1.2,B));vec3 f=far(z);if(sq>.01){vec3 g=f;for(int i=1;i<5;i++){float d=float(i)*17.*sq/hh;g+=texture2D(F,z+vec2(0.,d)).rgb+texture2D(F,z-vec2(0.,d)).rgb;}f=mix(f,g/9.,sq*.8);}c=mix(c,f,smoothstep(2.2,6.,B));}
        /* 眼皮本身：背光的薄肉。越靠缝越透，带一点血管 */
        float d=p.y<yc?max(0.,up-p.y):max(0.,p.y-lo);vec3 b=vec3(0.);b+=texture2D(F,vec2(.3,.72)).rgb+texture2D(F,vec2(.7,.72)).rgb+texture2D(F,vec2(.5,.5)).rgb+texture2D(F,vec2(.25,.4)).rgb+texture2D(F,vec2(.75,.4)).rgb;float lu=dot(b,vec3(.07,.09,.04))*G;
        vec3 im=texture2D(F,mix(u,vec2(.5,.45),.12)).rgb;float gh=dot(im,vec3(.35,.45,.2))*G;
        vec2 t=p*vec2(.0075,.0052)+n(p*.009+7.)*1.3;float vein=pow(1.-abs(n(t)*2.-1.),4.)*.6+pow(1.-abs(n(t*1.9+9.)*2.-1.),5.)*.4,cloud=n(p*.005+vec2(N*.13,-N*.09))*.62+n(p*.013-vec2(N*.06,N*.15))*.38,ad=1.-smoothstep(0.,.32,A);
        float fall=.22+.78*exp(-d/(hh*mix(.045,.24,ad)));vec3 lid=vec3(.030,.013,.011)+mix(vec3(.20,.062,.036),vec3(.255,.050,.026),ad)*lu*fall*(.35+1.05*cloud)*mix(.55,1.,ad)+vec3(.20,.046,.022)*gh*.8*ad;lid*=1.-.20*vein*ad;lid*=1.-.55*smoothstep(.25,1.05,length((q-vec2(.5,.60))*vec2(.85,1.2)));
        lid+=(h(p*1.7+fract(N*3.1)*91.)-.5)*.014;
        /* 缝边一线湿光 */
        float wet=exp(-pow((p.y-lo+w*.2)/(w*.22),2.))*A*(1.-smoothstep(.45,.85,A))*smoothstep(.03,.4,dot(far(u),vec3(.4)));
        vec3 view=c*mix(vec3(.62,.27,.19),vec3(1.),smoothstep(.15,.9,s))*(1.-.22*sq);view+=wet*lu*vec3(.5,.3,.22);
        float a=1.-s+s*V;vec3 o=lid*(1.-s)+view*s*V;
        /* 睫毛：贴在镜头前，永远对不上焦 */
        float len=mix(190.,120.,clamp(A,0.,1.)),k=texture2D(H,vec2(q.x*.94+.03+x*.02,(p.y-up+w*.45)/len*.485)).a*step(up-w*.45,p.y)*step(p.y,up-w*.45+len),k2=texture2D(H,vec2(q.x*.94+.03,.5+(lo+w*.3-p.y)/70.*.485)).a*step(p.y,lo+w*.3)*step(lo+w*.3-70.,p.y);
        k=max(k,k2*.5)*smoothstep(0.,.12,A)*X;o=mix(o,vec3(.045,.020,.016),k*.5);a=mix(a,1.,k*.5);
        o+=(h(p+fract(N)*17.)-.5)*.008*a;gl_FragColor=vec4(o,a);}`};
  const lash = () => { const cv = h('canvas', {width: 1024, height: 512}), x = cv.getContext('2d'), r = rng(41); x.lineCap = 'round';
    const one = (bx, y0, len, lean, wd, a) => { const X = q => bx + lean * (q * .35 + q * q * .65), Y = q => y0 + len * (q - .2 * q * q); for (let k = 7; k > 0; k--) for (let i = 0; i < 14; i++) { const u = i / 14, v = (i + 1) / 14; x.strokeStyle = `rgba(0,0,0,${(a * .17 * Math.pow(1 - u, 1.1)).toFixed(3)})`; x.lineWidth = wd * (1 - .7 * u) * .45 + k * (2.2 + 3.4 * u); x.beginPath(); x.moveTo(X(u), Y(u)); x.lineTo(X(v), Y(v)); x.stroke(); } };
    /* 一簇一簇的，往两边撇，长短、浓淡都不齐，中间有空 */ x.lineCap = 'butt';
    for (let i = 0; i < 13; i++) { const c = (i + .5 + (r() - .5) * 1.1) / 13, d = (c - .47) * 2, m = 1 + (r() * 2.6 | 0); for (let j = 0; j < m; j++) one(c * 1024 + (j - m / 2) * 22, 0, 110 + r() * 110 - Math.abs(d) * 24, d * 170 + (j - m / 2 + .5) * 46 + (r() - .5) * 40, 9, .35 + r() * .5); }
    for (let i = 0; i < 10; i++) { const c = (i + r()) / 10; one(c * 1024, 256, 80 + r() * 90, (c - .5) * 170 + (r() - .5) * 50, 7, .4); } return cv; };
  /* 一只雁四个扇翅的样子，一笔一笔的墨 */
  const goose = () => { const cv = h('canvas', {width: 256, height: 64}), x = cv.getContext('2d'); x.strokeStyle = x.fillStyle = '#1d1a1a'; x.lineCap = x.lineJoin = 'round'; [-15, -5, 9, -2].forEach((w, i) => { x.save(); x.translate(i * 64 + 32, 34); x.beginPath(); x.ellipse(-1, 0, 12, 3.2, -.08, 0, 7); x.fill(); x.lineWidth = 2.6; x.beginPath(); x.moveTo(8, -1); x.quadraticCurveTo(15, -3, 21, -4); x.stroke(); for (const s of [1, .72]) { x.beginPath(); x.moveTo(5, -1); x.quadraticCurveTo(-1 * s, w * .9 * s, -13 * s + (s < 1 ? 9 : 0), w * 1.25 * s); x.quadraticCurveTo(-3 * s, w * .35 * s, -4, 1); x.fill(); } x.restore(); }); return cv; };
  /* 票夹此刻的样子，画成一张图。引擎那块画布、标题、按钮、正中的票，一层不少 */
  async function snap(T, c, w, D) { const cv = h('canvas', {width: Math.round(c.W * D), height: Math.round(c.H * D)}), x = cv.getContext('2d'), k = c.hand.ticket, face = await MORPH.face(T, k.w, k.h, D, false, w); x.fillStyle = '#050505'; x.fillRect(0, 0, cv.width, cv.height); w.deck.draw(); x.scale(D, D); x.drawImage(w.deck.gl ? w.deck.gl.canvas : w.el.querySelector('.wlt-gl'), 0, 0, c.W, c.H); x.save(); rrect(x, k.x, k.y, k.w, k.h, k.r); x.clip(); x.drawImage(face, k.x, k.y, k.w, k.h); x.restore();
    const tx = (el, X, Y, mid) => { const s = getComputedStyle(el), g = parseFloat(s.letterSpacing) || 0, t = [...el.textContent]; x.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; x.fillStyle = s.color; const m = x.measureText('国'), as = m.fontBoundingBoxAscent, ds = m.fontBoundingBoxDescent, wd = t.reduce((a, q) => a + x.measureText(q).width + g, 0); X -= mid ? wd / 2 : 0; for (const q of t) { x.fillText(q, X, Y + (as - ds) / 2); X += x.measureText(q).width + g; } }, tt = w.el.querySelector('.wlt-t'), b = c.hand.start;
    if (tt) tx(tt, tt.offsetLeft, tt.offsetTop + tt.offsetHeight / 2); x.fillStyle = '#fff'; rrect(x, b.x, b.y, b.w, b.h, b.h / 2); x.fill(); tx(w.go, b.x + b.w / 2, b.y + b.h / 2, 1); return cv; }

  return {ms: MS, land: LAND, hold: .775,
  /* 重的活：票夹一打开就做。没点就换了屏，下一次备的时候放掉旧的 */
  prep(T) { const W = ph().offsetWidth, H = ph().offsetHeight; if (kit && kit.W === W && kit.H === H) return kit.p; kit && kit.free(); const k = kit = {W, H, free() { this.dead = 1; this.gl && !this.gl.isContextLost() && (e => e && e.loseContext())(this.gl.getExtension('WEBGL_lose_context')); if (kit === this) kit = null; }}; k.p = load(k).catch(e => { console.warn('dream-a', e); k.bad = 1; }); return k.p; },
  async build(root, T, c, w) { await this.prep(T); const K = kit; if (K.bad) { K.free(); const m = await MORPH.build(root, T, c, w); return {frame(u, n) { m.frame(Math.min(1, u / LAND), n); root.style.opacity = u > LAND ? 1 - (u - LAND) / (1 - LAND) : 1; }, wait(n) { m.wait && m.wait(n); }}; } return K.start(root, T, c, w); }};
  async function load(kk) {
    const {W, H} = kk, D = Math.min(2, window.devicePixelRatio || 1, 2048 / H), cv = h('canvas', {class: 'dra', width: Math.round(W * D), height: Math.round(H * D), 'aria-hidden': 'true'}), gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance'});
    /* 画不了就用这个主题原来的开场 */
    if (!gl) throw Error('没有 WebGL'); kk.gl = gl; const ims = await Promise.all(['out', 'room', 'cat'].map(pic)).catch(e => { ['out', 'room', 'cat'].forEach(n => delete IM[n]); throw e; });
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error('dream-a ' + gl.getShaderInfoLog(o)); return o; }, P = {}, vs = sh(gl.VERTEX_SHADER, VS);
    for (const k in FS) { const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS[k])); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } P[k] = {p, u}; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.enable(gl.BLEND);
    const tex = (s, ww, hh) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); s ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ww, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(q => gl.texParameteri(gl.TEXTURE_2D, ...q)); return t; };
    const fbo = (ww, hh) => { const t = tex(null, ww, hh), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return {t, f, w: ww, h: hh}; };
    const mini = h('canvas', {width: 24, height: 32}); { const x = mini.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(ims[0], 135, 0, 1000, 1480, 0, 0, 24, 25); x.drawImage(ims[1], 0, 0, 24, 32); }
    const tM = tex(mini), tO = tex(ims[0]), tR = tex(ims[1]), tC = tex(ims[2]), tL = tex(lash()), tG = tex(goose()); let A = fbo(cv.width, cv.height); const qw = Math.round(W * .6), qh = Math.round(H * .6), B1 = fbo(qw, qh), B2 = fbo(qw, qh), B3 = fbo(qw, qh);
    /* 醒来时灯火换成这个主题自己的光：星尘、城市取冷的那支，纸本、末世取暖的那支 */ let hue = 0, own = [1, 1, 1]; let cur = null; const use = k => { if (cur !== P[k]) { cur = P[k]; gl.useProgram(cur.p); } return cur.u; }, to = o => { gl.bindFramebuffer(gl.FRAMEBUFFER, o ? o.f : null); gl.viewport(0, 0, o ? o.w : cv.width, o ? o.h : cv.height); }, bind = (t, i = 0) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
    const rect = (u, x, y, ww, hh) => { gl.uniform4f(u.R, x, y, ww, hh); gl.uniform2f(u.S, W, H); }, over = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), draw = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    /* 贴一块：屏幕上的方块，图里的方块（0～1） */
    const put = (t, x, y, ww, hh, a, b, cc, d, al = 1) => { const u = use('pic'); bind(t); gl.uniform1f(u.A, al); rect(u, x, y, ww, hh); gl.uniform4f(u.U, a, b, cc, d); draw(); };
    const full = (t, o) => { to(o); gl.disable(gl.BLEND); const u = use('pic'); bind(t); gl.uniform1f(u.A, 1); rect(u, 0, 0, W, H); gl.uniform4f(u.U, 0, 1, 1, -1); draw(); gl.enable(gl.BLEND); };
    const discs = (s, d, r, k) => { to(d); gl.disable(gl.BLEND); const u = use('disc'); bind(s.t); gl.uniform2f(u.P, r / W, r / H); gl.uniform1f(u.K, k); rect(u, 0, 0, W, H); gl.uniform4f(u.U, 0, 1, 1, -1); draw(); gl.enable(gl.BLEND); };
    const lamp = (x, y, r, al, i, ring) => { const u = use('lamp'); rect(u, x - r, y - r, r * 2, r * 2); gl.uniform4f(u.U, 0, 0, 1, 1); gl.uniform1f(u.K, ring); gl.uniform4f(u.C, FIN.mix(1, own[0], hue), FIN.mix([.72, .60, .80][i % 3], own[1], hue), FIN.mix([.40, .27, .56][i % 3], own[2], hue), al); draw(); };

    kk.start = async (root, T, c, w) => {
    const shot = await snap(T, c, w, D), tS = tex(shot); w.around = () => {}; root.append(cv); { const m = getComputedStyle(root).getPropertyValue(/stardust|cyber/.test(T.look) ? '--acc2' : '--acc').trim().match(/^#(..)(..)(..)$/); if (m) { const q = m.slice(1).map(v => parseInt(v, 16) / 255), t = Math.max(...q); own = q.map(v => .3 + .7 * v / t); } }
    let tau = 0, last = 0, ln = 0, press = 0, held = 0, wake = 0, gx = 0, gy = 0, vx = 0, vy = 0, beat = 0, sum = 0, cnt = 0, slim = 0, ln0 = 0; const lp = LAMPS.map(q => [0, 0, q[2]]), k = c.hand.ticket, S1 = k.w / 300 * .9375 / 4, cy0 = k.y + k.h / 2, touch = c.touch;
    /* 原画里的 (px,py) 落在屏幕哪儿：{s 倍数, x, y 原点} */
    const cam = (s, fx, fy, X, Y) => ({s, x: X - fx * s, y: Y - fy * s});
    function scene(t, n, a) { const z = n / 1000, br = Math.sin(z * 1.9), roll = (1 - clamp(a, 0, 1)) * 34; to(A); gl.clearColor(.02, .02, .02, 1); gl.clear(gl.COLOR_BUFFER_BIT); over();
      const X = gx * .5, Y = gy * .5 + roll;
      if (t < 1005) { const s = 1 + .05 * FIN.seg(t, 60, 950, FIN.E.in2), g = FIN.seg(t, 60, 400); put(tS, W / 2 - W / 2 * s + X * g, H * .5 - H * .5 * s + Y * g, W * s, H * s, 0, 0, 1, 1); return; }
      const two = t >= 2280; let N, F, ge; if (!two) { const v = FIN.seg(t, 1005, 2280), s = S1 * (1.10 + .15 * v); N = cam(s, 690, 900, W / 2 + X, cy0 + Y); F = cam(s * 1.0, 690, 900, W / 2 + X * .55, cy0 + Y * .8); ge = v; }
      else { const v = FIN.seg(t, 2280, 3600), s = H / 844 * Math.max(.60, .60 * W / 390 * 844 / H) * (1 + .09 * v); N = cam(s, 632, 760, W / 2 + X * 1.5, H * .5 + Y + br * 1.5); F = cam(s * .84, 708, 1215, W / 2 + X * .45, H * .5 + 455 * s + Y * .8 + br * .6); ge = v; }
      /* 外景铺满整屏，图外面用边上的颜色接着 */
      const ow = 1270 * F.s, oh = 1480 * F.s, ox = F.x + 135 * F.s; put(tO, 0, 0, W, H, -ox / ow, -F.y / oh, W / ow, H / oh);
      /* 雁：第一次只是动了一点，第二次真的在飞 */
      const gs = two ? 1.75 : 1; GEESE.forEach((q, i) => { const m = two ? -120 + ge * 210 : 14 + ge * 46, lag = Math.sin(i * 2.1 + z * 1.6) * (two ? 5 : 2), px = 790 + (q[0] - 790) * gs + m + lag, py = (two ? 400 : 450) + (q[1] - 450) * gs - m * .34 + Math.cos(i * 1.7 + z * 2.1) * 3, r = (two ? 58 : 30) * F.s, f = Math.floor(z * 7 + i * 1.37) & 3; put(tG, F.x + px * F.s - r / 2, F.y + py * F.s - r / 4, r, r / 2, f * .25, .125, .25, .75, .92); });
      /* 田里的灯 */
      LAMPS.forEach((q, i) => { lp[i][0] = F.x + q[0] * F.s; lp[i][1] = F.y + q[1] * F.s; }); 
      gl.blendFunc(gl.ONE, gl.ONE); const on = two ? 1 : .5 * FIN.seg(t, 1005, 1900); lp.forEach((q, i) => { const f = q[2] * (.85 + .15 * Math.sin(z * 5 + i * 9)) * on; lamp(q[0], q[1], (two ? 9 : 5) * f + 1, .22 * f, i, 0); lamp(q[0], q[1], two ? 2.1 : 1.1, f, 2, 0); }); over();
      put(tR, N.x, N.y, 1440 * N.s, 1920 * N.s, 0, 0, 1, 1);
      const cat = (sx, px, py, ww, hh, sw, shh, sy, al) => put(tC, N.x + px * N.s, N.y + py * N.s, ww * N.s, hh * N.s, sx / 960, sy / 1030, sw / 960, shh / 1030, al);
      if (!two) cat(0, 380, 1000, 290, 310, 290, 310, 720, 1);
      else { const f = TURN(t), g = SHUT(t), i = g >= .5 ? 7 + Math.min(4, Math.round(g)) : Math.round(f), lift = Math.sin(clamp(f / 7, 0, 1) * Math.PI) * -5 - br * .8; cat(300, 380, 1000, 290, 310, 290, 310, 720, 1); cat(i % 4 * 240, 585 - 84 + (1 - f / 7) * 7, 1086 - 98 + lift, 168, 168, 240, 240, (i >> 2) * 240, 1); }
      if (!two) { const u = use('edge'); bind(tM); const v = FIN.seg(t, 1005, 2200, FIN.E.io), g = 30 + 26 * v, m = 26 * v; /* 不出画的边：上下就是画的边，左右慢慢让到屏幕外 */ gl.uniform4f(u.B, Math.max(N.x, k.x - 14 - m * 2 + X), N.y, Math.min(N.x + 1440 * N.s, k.x + k.w + 14 + m * 2 + X) - Math.max(N.x, k.x - 14 - m * 2 + X), 1920 * N.s); gl.uniform1f(u.A, 1); gl.uniform1f(u.K, g); rect(u, 0, 0, W, H); gl.uniform4f(u.U, 0, 0, 1, 1); draw(); }
    }
    function paint(t, n) {
      const tr = v => v > .015 && v < .24 && !(t > 3600) ? Math.sin(n * .071) * .022 + Math.sin(n * .113) * .012 : 0; let a = OPEN(t), r = BLUR(t); a += tr(a);
      if (t < L) { a = a * (1 - .26 * press) + wake * .4 * Math.min(1, a * 4); r = r * (1 - .75 * wake) + press * 5 * clamp(1 - r / 8, 0, 1); } else a -= press * .22 * FIN.seg(t, L + 160, L + 400) * (1 - FIN.seg(t, 4250, 4560)); a = Math.max(0, a);
      const past = t >= L; hue = FIN.seg(t, L + 120, L + 620); if (!past && a > 0) scene(t, n, a); const rr = Math.max(r, 1);
      if (!past && (a > 0 && r > .02 || a > 0 && a < 1.1)) { full(A.t, B1); discs(B1, B2, Math.max(rr, 3), 9); discs(B2, B3, Math.max(rr, 3) * .24, 0); if (t >= 1005) { to(B3); gl.blendFunc(gl.ONE, gl.ONE); lp.forEach((q, i) => lamp(q[0], q[1], rr * (.7 + .3 * q[2]) + 1.5, clamp(30 / (rr * rr), .1, .8) * q[2] * (t < 2280 ? .35 : 1) * 1.6, i, 1)); over(); } }
      /* 眼皮、睫毛，盖到屏幕上 */
      to(null); gl.disable(gl.BLEND); const u = use('eye'); bind(A.t, 0); bind(B3.t, 1); bind(tL, 2); gl.uniform1i(u.T, 0); gl.uniform1i(u.F, 1); gl.uniform1i(u.H, 2); gl.uniform1f(u.A, a); gl.uniform1f(u.B, r); gl.uniform1f(u.G, GLOW(t) * (1 + (1 - Math.min(1, a * 4)) * .16 * Math.sin(n * .0024))); gl.uniform1f(u.N, n / 1000 % 1000); gl.uniform1f(u.V, past ? 1 - FIN.seg(t, L + 60, L + 520, FIN.E.io) : 1); gl.uniform1f(u.X, t < 1 ? 0 : 1); rect(u, 0, 0, W, H); gl.uniform4f(u.U, 0, 0, 1, 1); draw(); gl.enable(gl.BLEND); gl.activeTexture(gl.TEXTURE0);
      /* 闭着眼，灯还印在眼里；最后一次睁开，光斑对上焦，缩成一点，没了 */
      if (t >= 2150) { const dark = 1 - FIN.seg(a, .02, .5), f = past ? 1 - FIN.seg(t, L + 420, MS - 60) : 1, rs = past ? 27 * (1 - FIN.seg(t, L + 180, MS - 120, FIN.E.io)) + 1.2 : 25; const al = (past ? .30 * f * (1 + 1.4 * FIN.seg(t, L + 300, MS - 200)) : .26 * dark) * (t < 2280 ? .0 : 1) * (past ? 1 : GLOW(t)); if (al > .004) { gl.blendFunc(gl.ONE, gl.ONE); lp.forEach((q, i) => { const e = n / 1000 + i * 2.4, d = past || a < .05 ? 1 : 0; lamp(q[0] + Math.sin(e * .7) * 4 * d + gx * .3, q[1] + Math.cos(e * .5) * 5 * d + (past ? 34 : 0), rs * (.6 + .4 * q[2]), al * q[2], i, 1); }); over(); } }
    }
    const vib = (at, p) => { if (beat < at && tau >= at) { beat = at; c.vib(p); } };
    const step = n => { const dt = clamp(n - ln, 0, 50) / 1000; ln = n; const dn = touch && touch.down; press += ((dn ? 1 : 0) - press) * Math.min(1, dt * (dn ? 7 : 10)); if (dn) held += dt; else { if (held > .22) { wake = 1; c.vib(16); } held = 0; } wake *= Math.exp(-dt * 5.5);
      if (touch) { const X = dn ? (touch.x - W / 2) * .16 : touch.tx * 16, Y = dn ? (touch.y - H / 2) * .09 : touch.ty * 10; vx += ((X - gx) * 60 - vx * 11) * dt; vy += ((Y - gy) * 60 - vy * 11) * dt; gx += vx * dt; gy += vy * dt; } };
    gl.clearColor(0, 0, 0, 0);
    return {frame(u, n) { const t = u * MS; if (!ln) ln = ln0 = n; sum += n - ln0; ln0 = n; cnt++; step(n);
        /* 手机跟不上（平均一帧超过 21 毫秒）：趁第一次闭着眼，清楚的那一层降到 1.2 倍 */
        if (!slim && tau > 955) { slim = 1; if (D > 1.2 && sum / cnt > 21) { gl.deleteTexture(A.t); gl.deleteFramebuffer(A.f); cv.width = Math.round(W * 1.2); cv.height = Math.round(H * 1.2); gl.activeTexture(gl.TEXTURE0); A = fbo(cv.width, cv.height); } }
        const d = Math.max(0, t - last);
        /* 按了返回：一切按比例收回去，手指带偏的也归位 */
        if (t < last) { const q = t / Math.max(1, last); tau *= q; gx *= q; gy *= q; vx = vy = press = held = wake = 0; last = t; return paint(tau, n); } last = t;
        if (t >= L) tau = Math.max(tau, t); else { const lead = tau - t; tau += lead < 420 && touch && touch.down ? d * (1 + .9 * press) : lead > 0 ? d * .6 : d; tau = clamp(tau, t, L - 1); }
        /* 合上那一下轻轻一碰；第三次合上以后是一呼一吸 */
        vib(930, 10); vib(2190, 14); vib(3540, [18, 160, 6, 40, 9, 40, 12, 40, 9, 40, 6]);
        paint(tau, n); if (u >= 1) kk.free(); },
      /* 网慢：闭着眼，光斑慢慢漂，暗红一呼一吸 */
      wait() {}};
    };
    /* 预热：把每个着色器真画一遍，点下去的时候不卡 */
    to(B1); for (const k in FS) { const u = use(k); if (u.R) rect(u, 0, 0, 1, 1); draw(); } gl.finish();
  }
})();
