/* ===== 引擎：小程序 subpackageMember/signup/glass-deck.js 加上侧转、亮边、落笔。业主点头后整段搬回去，别在这里改排版 ===== */
const GLASS = (() => { const module = {};
/* subpackageMember/signup/glass-deck.js —— 票夹玻璃卡带(WebGL)
 *
 * 业主 2026-12-13 指定参考:rit3zh/expo-glass-carousel(MIT)。照它的三件事做:
 *   ① 背景 = 当前票封面重度模糊,随拖动在相邻两张之间渐变;
 *   ② 卡面 = 封面铺满,下半截渐渐糊开并压一层封面主色,白字居中写在糊开的那段上;
 *   ③ 屏幕两侧一圈玻璃透镜:靠边的卡被放大、拉伸、带一点色散(镜头着色器逐值移植自参考的 LENS_SHADER)。
 * 运动也照参考:手指 1:1 拖、按甩速投影落点、弹簧(170 / 0.92)回位,速度越快卡越缩(最多 25%)。
 *
 * 本模块不碰 wx:只拿一个 WebGL 上下文和几个注入函数(读图 / 建 2D 画布 / 要下一帧),
 * 所以浏览器里的核对页和小程序用的是同一份代码。坐标一律 CSS px,内部按 dpr 放大。 */

const LENS = { rim: 46, pull: 23, blur: 54, pinch: 0.1 };
const MOTION = { friction: 0.865, frameMs: 1000 / 60, maxFrameMs: 64, springStepMs: 4, stiffness: 170, damping: 0.92, flickVelocity: 280, flickIdleMs: 90, shrinkMax: 60, shrinkAttack: 0.25, shrinkDecay: 0.1, shrinkAmount: 0.25 };
/* 卡片手感(业主 2026-12-23,参考 ref-card-spring.mp4)。角度:ry > 0 右边往里沉,rx > 0 下边往里沉 */
const TILT = { rest: -8, ry: 9, rx: 7, side: 15, drag: 0.35, k: 150, z: 0.32, swayK: 120, swayZ: 0.26, sway: 0.26, swayMax: 9, press: 0.012, flatMs: 110 };
const INK_T = { from: 0.3, base: 420, per: 150, max: 1700 };   // 落笔:离停稳还差 0.3 张时起笔;每个字约 150ms
const TAP_SLOP = 8;
const DRAG_SLOP = 6;
const SOLO = 0.25;            // 只有一张票:拉伸 = 手指位移的 25%
const SMALL_W = 36;           // 模糊用的小图宽(px),高按卡比例
const FLIP_OUT_MS = 180;      // 正面转到 90°(与 wxss .gback 的过渡对齐)
const FLIP_IN_MS = 260;
const FLIP_IN_DELAY = 180;
const NUDGE_STEP = 48 / 560;
const NUDGE_MS = 240;
const NUDGE_DELAY = 600;
const NO_IMG_TINT = [0.16, 0.17, 0.2];
const NO_IMG = { tint: NO_IMG_TINT, crop: [0, 0, 1, 1], hasImg: false, smallTexel: [1, 1] };
const INK = '#fff'; /* ds-ok: 画布上的卡面白字,2D 画布读不到 CSS token */

const VS_QUAD = 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.,1.);}';

const VS_CARD = [
  'attribute vec2 aPos;attribute float aW;attribute vec2 aUV;varying vec2 vUV;',
  'void main(){vUV=aUV;gl_Position=vec4(aPos*aW,0.,aW);}'
].join('\n');

const FS_CARD = [
  'precision mediump float;',
  'varying vec2 vUV;',
  'uniform sampler2D uImg;uniform sampler2D uSmall;uniform sampler2D uText;',
  'uniform vec4 uCrop;uniform vec2 uSize;uniform vec2 uTexel;uniform float uRad;uniform float uPx;',
  'uniform sampler2D uInk;uniform vec4 uInkBox;uniform float uInkP;uniform vec3 uLight;uniform float uSheen;',
  'uniform float uAlpha;uniform float uGray;uniform float uHasImg;uniform vec3 uTint;',
  'vec3 blurSmall(vec2 uv){',
  '  vec3 c=vec3(0.);float w=0.;',
  '  for(int y=-2;y<=2;y++){for(int x=-2;x<=2;x++){',
  '    vec2 o=vec2(float(x),float(y));float k=exp(-dot(o,o)/4.5);',
  '    c+=texture2D(uSmall,clamp(uv+o*uTexel*1.6,0.,1.)).rgb*k;w+=k;}}',
  '  return c/w;}',
  'void main(){',
  '  vec2 p=(vUV-.5)*uSize;vec2 q=abs(p)-(uSize*.5-uRad);',
  '  float d=length(max(q,0.))+min(max(q.x,q.y),0.)-uRad;',
  '  float m=clamp(.5-d*uPx,0.,1.);',
  '  if(m<=0.){discard;}',
  '  vec3 col;',
  '  if(uHasImg>.5){',
  '    col=texture2D(uImg,uCrop.xy+vUV*uCrop.zw).rgb;',
  '    if(vUV.y>.38){col=mix(col,blurSmall(vUV),smoothstep(.38,.86,vUV.y));}',
  '  }else{col=mix(uTint*1.5,uTint*.7,vUV.y);}',
  '  float t=vUV.y;',
  '  float ta=t<.4?0.:(t<.64?(t-.4)/.24*.5:.5+(t-.64)/.36*.42);',
  '  col=mix(col,uTint,ta);',
  '  vec4 tx=texture2D(uText,vUV);col=mix(col,tx.rgb,tx.a);',
  '  vec2 iv=(vUV-uInkBox.xy)/uInkBox.zw;',
  '  if(uInkP>0.&&iv.x>0.&&iv.x<1.&&iv.y>0.&&iv.y<1.){vec4 k=texture2D(uInk,iv);col=mix(col,vec3(1.),k.g*smoothstep(k.r-.012,k.r+.012,uInkP*1.03-.012));}',
  '  float g=dot(vUV-vec2(.5),vec2(.94,.34))-uSheen;col+=vec3(.075)*exp(-g*g*16.);',
  // 细亮边:朝光的那条边最亮,沿着边慢慢暗下去
  '  vec2 n=(q.x>0.&&q.y>0.)?normalize(q)*sign(p):(q.x>q.y?vec2(sign(p.x),0.):vec2(0.,sign(p.y)));',
  '  float rim=smoothstep(-1.7,-1.,d)*(1.-smoothstep(-.55,.1,d));',
  '  float face=max(dot(n,uLight.xy),0.);float along=.5+.5*dot(p/(uSize*.5),uLight.xy);',
  '  col=mix(col,vec3(1.),rim*(.05+uLight.z*face*face*along*along));',
  '  float l=dot(col,vec3(.299,.587,.114));col=mix(col,vec3(l),uGray);',
  '  float a=m*uAlpha;gl_FragColor=vec4(col*a,a);',
  '}'
].join('\n');

// 背景:两张小图(已按卡比例裁好)放大铺满屏、再糊一遍,按拖动进度渐变,压暗 30%
const FS_BG = [
  'precision mediump float;',
  'uniform sampler2D uA;uniform sampler2D uB;uniform float uMix;uniform vec2 uRes;uniform vec2 uTexel;uniform float uSx;',
  'uniform float uHasA;uniform float uHasB;uniform vec3 uTintA;uniform vec3 uTintB;',
  'vec3 soft(sampler2D s,vec2 uv){',
  '  vec3 c=vec3(0.);float w=0.;',
  '  for(int y=-2;y<=2;y++){for(int x=-2;x<=2;x++){',
  '    vec2 o=vec2(float(x),float(y));float k=exp(-dot(o,o)/5.);',
  '    c+=texture2D(s,clamp(uv+o*uTexel*2.4,0.,1.)).rgb*k;w+=k;}}',
  '  return c/w;}',
  'void main(){',
  '  vec2 f=gl_FragCoord.xy/uRes;vec2 uv=vec2(.5+(f.x-.5)*uSx,1.-f.y);uv=.5+(uv-.5)/1.1;',
  '  vec3 a=uHasA>.5?soft(uA,uv):uTintA;vec3 b=uHasB>.5?soft(uB,uv):uTintB;',
  '  vec3 c=mix(a,b,uMix)*.7;',
  '  c*=mix(1.,.72,smoothstep(.62,1.,1.-f.y));',
  '  gl_FragColor=vec4(c,1.);',
  '}'
].join('\n');

// 屏边的玻璃:只作用在左右最外面 rim 这么宽。越靠边拉得越长(取样往里收)、糊得越开、三色错得越开,上下略收窄
const FS_LENS = [
  'precision highp float;',
  'uniform sampler2D uTex;uniform vec2 uRes;uniform vec2 uSize;uniform float uCy;uniform vec4 uRim;',   // uRim = 宽, 拉长, 糊开(都是 px), 收窄
  'float gauss(float x,float w){float v=x/w;return exp(-v*v);}',
  'vec4 S(vec2 p){return texture2D(uTex,clamp(vec2(p.x,uSize.y-p.y)/uSize,0.,1.));}',
  'void main(){',
  '  vec2 p=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uRes*uSize;',
  '  float e=min(p.x,uSize.x-p.x),f=1.-clamp(e/uRim.x,0.,1.);f*=f;',
  '  if(f<=0.){gl_FragColor=S(p);return;}',
  '  float side=p.x<uSize.x*.5?1.:-1.;',
  '  vec2 q=vec2(p.x+side*uRim.y*f,p.y+(p.y-uCy)*uRim.w*f);',
  '  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));',
  '  vec4 c=vec4(0.);vec4 w=vec4(0.);',
  '  for(int i=0;i<18;i++){',
  '    float t=(float(i)+jitter)/18.;',
  '    vec3 rgb=vec3(gauss(t-.14,.27),gauss(t-.5,.27),gauss(t-.86,.27));',
  '    vec4 ww=vec4(rgb,(rgb.x+rgb.y+rgb.z)/3.);',
  '    c+=S(q+vec2(side*uRim.z*f*(t-.5),0.))*ww;w+=ww;}',
  '  gl_FragColor=c/w*(1.-.3*f);',
  '}'
].join('\n');

function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
function mod(a, n) { return ((a % n) + n) % n; }
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
function easeIn(t) { return t * t * t; }

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
  return s;
}
function program(gl, vs, fs, names) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  const u = {};
  names.forEach(n => { u[n] = gl.getUniformLocation(p, n); });
  return { p, u };
}
/* 2D 画布 → 纹理:走 getImageData,小程序与浏览器都认 */
function canvasTexture(gl, cv) {
  const w = cv.width, h = cv.height;
  const data = cv.getContext('2d').getImageData(0, 0, w, h).data;
  const t = texture(gl, null);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  return t;
}
function texture(gl, src) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  return t;
}

/* 卡面两行小字:类型 / 剩余;场次票是「时间 / 地点」。拆在第一个「 · 」处 */
function subLines(sub) {
  const s = String(sub || '');
  const k = s.indexOf(' · ');
  return k < 0 ? [s, ''] : [s.slice(0, k), s.slice(k + 3)];
}

/* 按宽度把标题折成最多两行,放不下就缩字,最后一行仍放不下才加省略号 */
function fitTitle(ctx, text, maxW, sizes, font) {
  const s = String(text);
  // 先求一行放下;两行时优先在「 · 」处断,其次按宽度折,但末行不许只剩一两个字
  for (let i = 0; i < sizes.length; i++) {
    ctx.font = font(sizes[i]);
    if (ctx.measureText(s).width <= maxW) return { size: sizes[i], lines: [s] };
  }
  const dot = s.indexOf(' · ');
  for (let i = 0; i < sizes.length; i++) {
    ctx.font = font(sizes[i]);
    if (dot > 0) {
      const a = s.slice(0, dot), b = s.slice(dot + 3);
      if (ctx.measureText(a).width <= maxW && ctx.measureText(b).width <= maxW) return { size: sizes[i], lines: [a, b] };
    }
    const lines = wrap(ctx, s, maxW);
    if (lines.length === 2 && Array.from(lines[1]).length >= 3) return { size: sizes[i], lines };
    if (lines.length === 2) return { size: sizes[i], lines: balance(ctx, s, maxW) };
  }
  const size = sizes[sizes.length - 1];
  ctx.font = font(size);
  const lines = wrap(ctx, text, maxW).slice(0, 2);
  let last = lines[1];
  while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
  lines[1] = last + '…';
  return { size, lines };
}
/* 两行等分:从中间往两边找第一个两半都放得下的断点 */
function balance(ctx, text, maxW) {
  const ch = Array.from(text), mid = Math.floor(ch.length / 2);
  for (let d = 0; d <= mid; d++) {
    for (const k of [mid + d, mid - d]) {
      if (k <= 0 || k >= ch.length) continue;
      const a = ch.slice(0, k).join('').trim(), b = ch.slice(k).join('').trim();
      if (ctx.measureText(a).width <= maxW && ctx.measureText(b).width <= maxW) return [a, b];
    }
  }
  return wrap(ctx, text, maxW).slice(0, 2);
}
function wrap(ctx, text, maxW) {
  const out = [];
  let line = '';
  for (const ch of String(text)) {
    if (line && ctx.measureText(line + ch).width > maxW) { out.push(line); line = ch.trim() ? ch : ''; } else line += ch;
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

class GlassDeck {
  /* opts: { gl, width, height, dpr, card: {x, y, w, h, r}, gap, font,
             band: {top, height, screen}(可选:画布只是屏上 top 起的一条,screen = 整屏高;此时不画背景、画布透明),
             loadImage(src, cb(img|null)), makeCanvas(w, h), requestFrame(fn), now(),
             onIndex(i), onTap(where), onBg(lo, hi, mix)(可选:条带模式下背景在 WXML,拖动时告诉页面两张封面的混合比) } */
  constructor(opts) {
    this.o = opts;
    const gl = this.gl = opts.gl;
    this.W = opts.width; this.H = opts.height; this.dpr = opts.dpr;
    this.band = opts.band || null;
    this.card = opts.card;
    this.slot = opts.card.w + (opts.gap || 12);
    this.cards = [];
    this.res = {};               // 票 key → { sig, text }:卡面字;视野外的停下来再一帧画一张(warm)
    this.imgs = {};              // 封面地址 → { img, small, tint, crop, hasImg }:同一张封面多张票共用,只读一次、只传一次 GPU
    this.scroll = 0; this.target = 0; this.velocity = 0; this.prevScroll = 0; this.energy = 0; this.moveIdle = 0;
    this.index = 0; this.n = 0; this.wrapOn = false;
    this.drag = null; this.flip = { on: false, rot: 0, anim: null, side: 0 }; this.sideAlpha = 1;
    this.enter = null; this.nudge = null; this.nudgeAt = 0; this.nudgeWait = false;
    this.tl = { rx: 0, ry: 0, vx: 0, vy: 0, p: 0, vp: 0 }; this.sw = { a: 0, v: 0 }; this.touch = null; this.flat = null; this.speed = 0; this.ink = {};
    this.spread = 0; this.hideCentre = false; this.only = -1;   // 进游戏:周围的卡退下去,正中那张交给开场
    this.last = 0; this.raf = false; this.dead = false; this.bgSent = '';
    this.pending = 0;

    this.pCard = program(gl, VS_CARD, FS_CARD, ['uImg', 'uSmall', 'uText', 'uCrop', 'uSize', 'uTexel', 'uRad', 'uPx', 'uAlpha', 'uGray', 'uHasImg', 'uTint', 'uInk', 'uInkBox', 'uInkP', 'uLight', 'uSheen']);
    this.pBg = program(gl, VS_QUAD, FS_BG, ['uA', 'uB', 'uMix', 'uRes', 'uTexel', 'uSx', 'uHasA', 'uHasB', 'uTintA', 'uTintB']);
this.pLens = program(gl, VS_QUAD, FS_LENS, ['uTex', 'uRes', 'uSize', 'uCy', 'uRim']);
    this.aCard = { pos: gl.getAttribLocation(this.pCard.p, 'aPos'), w: gl.getAttribLocation(this.pCard.p, 'aW'), uv: gl.getAttribLocation(this.pCard.p, 'aUV') };
    this.aQuadBg = gl.getAttribLocation(this.pBg.p, 'aPos');
    this.aQuadLens = gl.getAttribLocation(this.pLens.p, 'aPos');
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.cardBuf = gl.createBuffer();
    this.blank = texture(gl, null);
    gl.bindTexture(gl.TEXTURE_2D, this.blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    this.fbW = Math.round(this.W * this.dpr); this.fbH = Math.round(this.H * this.dpr);
    this.fbTex = texture(gl, null);
    gl.bindTexture(gl.TEXTURE_2D, this.fbTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.fbW, this.fbH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fbTex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer incomplete');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  /* ——— 数据 ——— */
  setCards(list, index) {
    const keep = {};
    this.cards = (list || []).map(c => ({ key: c.wKey, title: c.wTitle || '', sub: c.wSub || '', tag: c.wTag || '', mark: c.wMark || null, img: c.wImg || '', locked: !!c.wLocked }));
    this.cards.forEach(c => {
      const sig = c.title + '|' + c.sub + '|' + c.tag;
      keep[c.key] = keep[c.img] = true;
      const r = this.res[c.key];
      if (c.img && !this.imgs[c.img]) this.loadImg(c.img);
      if (r && r.sig === sig) return;
      if (r) this.freeRes(r);
      this.res[c.key] = { sig };
    });
    Object.keys(this.res).forEach(k => { if (!keep[k]) { this.freeRes(this.res[k]); delete this.res[k]; } });
    Object.keys(this.imgs).forEach(k => { if (!keep[k]) { this.freeRes(this.imgs[k]); delete this.imgs[k]; } });
    this.n = this.cards.length;
    this.wrapOn = this.n >= 3;
    const i = clamp(index | 0, 0, Math.max(0, this.n - 1));
    const t = Math.round(this.target);
    const cur = this.n ? (this.wrapOn ? mod(t, this.n) : clamp(t, 0, this.n - 1)) : -1;
    if (cur !== i || t !== Math.round(this.scroll) && !this.wrapOn && (t < 0 || t > this.n - 1)) this.jump(i);
    this.kick();
  }
  jump(i) {
    this.drag = null; this.nudge = null; this.velocity = 0;
    this.scroll = this.target = this.prevScroll = i; this.index = i;
  }
  freeRes(r) {
    const gl = this.gl;
    r.dead = true;
    [r.img, r.small, r.text, r.ink].forEach(t => { if (t) gl.deleteTexture(t); });
  }
  loadImg(src) {
    const r = this.imgs[src] = Object.assign({}, NO_IMG);
    this.pending++;
    this.o.loadImage(src, img => {
      this.pending--;
      if (!r.dead && !this.dead && img && img.width > 0) this.attachImage(r, img);
      this.kick();
    });
  }
  attachImage(r, img) {
    const gl = this.gl, cw = this.card.w, ch = this.card.h;
    const ia = img.width / img.height, ca = cw / ch;
    // aspectFill:图更宽就裁左右,更高就裁上下
    r.crop = ia > ca ? [(1 - ca / ia) / 2, 0, ca / ia, 1] : [0, (1 - ia / ca) / 2, 1, ia / ca];
    r.img = texture(gl, img);
    const sw = SMALL_W, sh = Math.round(SMALL_W * ch / cw);
    const sc = this.o.makeCanvas(sw, sh);
    const sx = sc.getContext('2d');
    sx.drawImage(img, r.crop[0] * img.width, r.crop[1] * img.height, r.crop[2] * img.width, r.crop[3] * img.height, 0, 0, sw, sh);
    r.small = canvasTexture(gl, sc);
    r.smallTexel = [1 / sw, 1 / sh];
    r.tint = this.tintOf(sx, sw, sh);
    r.hasImg = true;
  }
  /* 卡下半截压的颜色 = 封面下半截的平均色压暗(参考里每张卡手配一个 tint,这里从图里取) */
  tintOf(ctx, w, h) {
    let px;
    try { px = ctx.getImageData(0, Math.floor(h / 2), w, h - Math.floor(h / 2)).data; } catch (e) { return NO_IMG_TINT; }
    let r = 0, g = 0, b = 0, k = 0;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; k++; }
    if (!k) return NO_IMG_TINT;
    r /= k * 255; g /= k * 255; b /= k * 255;
    // 压暗到亮度 ≤ .32,并稍微提饱和,让白字始终读得清
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const s = Math.min(1, 0.32 / Math.max(l, 0.001));
    const f = c => clamp(l * s + (c - l) * s * 1.25, 0, 1);
    return [f(r), f(g), f(b)];
  }
  drawText(r, c) {
    const gl = this.gl, d = Math.min(this.dpr, 3), cw = this.card.w, ch = this.card.h;
    const cv = this.o.makeCanvas(Math.round(cw * d), Math.round(ch * d));
    const x = cv.getContext('2d');
    x.scale(d, d);
    x.clearRect(0, 0, cw, ch);
    const k = cw / 330;                           // 参考卡宽 ≈ 330pt,字号按比例
    const font = this.o.font || 'sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = INK;
    const lines = subLines(c.sub);
    const line2 = lines[1];
    let y = ch - 26 * k;
    if (line2) {
      x.font = 'normal ' + Math.round(15 * k) + 'px ' + font; x.fillStyle = 'rgba(255,255,255,0.72)';
      x.fillText(line2, cw / 2, y, cw - 32 * k);
      y -= 20 * k;
    }
    if (lines[0]) {
      x.font = 'normal ' + Math.round(15 * k) + 'px ' + font; x.fillStyle = 'rgba(255,255,255,0.88)';
      x.fillText(lines[0], cw / 2, y, cw - 32 * k);
      y -= 20 * k;
    }
    y -= 10 * k;
    if (c.title) this.drawInk(r, c.title, cw, ch, y, k, d);
    if (c.mark) { x.save(); x.translate(cw - 80 * k, 80 * k); const sh = x.createRadialGradient(0, 0, 20 * k, 0, 0, 92 * k); sh.addColorStop(0, 'rgba(238,242,252,0.94)'); sh.addColorStop(0.7, 'rgba(238,242,252,0.9)'); sh.addColorStop(0.76, 'rgba(238,242,252,0)'); x.fillStyle = sh; if (!c.mark.own) x.fillRect(-92 * k, -92 * k, 184 * k, 184 * k); x.rotate(-9 * Math.PI / 180); x.drawImage(c.mark, -66 * k, -66 * k, 132 * k, 132 * k); x.restore(); }
    if (c.tag) {
      const fs = Math.round(14 * k), h = 30 * k, px = 12 * k;
      x.font = 'bold ' + fs + 'px ' + font;
      const w = x.measureText(c.tag).width + px * 2;
      x.fillStyle = 'rgba(0,0,0,0.56)';   // 封面有亮有暗:小牌自己带底
      roundRect(x, 16 * k, 16 * k, w, h, h / 2); x.fill();
      x.fillStyle = INK; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillText(c.tag, 16 * k + px, 16 * k + h / 2 + 0.5);
    }
    r.text = canvasTexture(gl, cv);
  }

  /* 手写的票名:先整句写好,再给每个墨点记一个「什么时候写到」。
     同一笔里从起笔处沿着墨走(广度优先),笔与笔按先左后右、先上后下排。着色器只比较时间,拖动时不重画 */
  drawInk(r, title, cw, ch, bottom, k, d) {
    const gl = this.gl, face = this.o.inkFont || this.o.font || 'sans-serif', font = s => 'normal ' + s + 'px ' + face, dd = Math.min(d, 2);
    const probe = this.o.makeCanvas(8, 8).getContext('2d');
    const t = fitTitle(probe, title, cw - 40 * k, [42, 38, 34, 30, 26].map(s => Math.round(s * k)), font);
    const lh = Math.round(t.size * 1.16), bw = Math.round(cw - 12 * k), bh = lh * t.lines.length + Math.round(t.size * 0.3);
    const cv = this.o.makeCanvas(bw * dd, bh * dd), x = cv.getContext('2d'), W = cv.width, H = cv.height, cells = [];
    x.scale(dd, dd); x.font = font(t.size); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = INK;
    t.lines.forEach((ln, i) => {
      let px = (bw - x.measureText(ln).width) / 2; const y = lh * (i + 1) - t.size * 0.18;
      x.fillText(ln, px, y);
      Array.from(ln).forEach(c => { const w = x.measureText(c).width; cells.push([i, (px + w) * dd]); px += w; });
    });
    const im = x.getImageData(0, 0, W, H), px = im.data, time = new Int32Array(W * H).fill(-1), queue = new Int32Array(W * H), parts = [];
    for (let p = 0; p < W * H; p++) {
      if (time[p] >= 0 || px[p * 4 + 3] < 12) continue;
      const mark = start => {                                         // 从 start 沿墨走一遍,返回墨点个数和最远距离
        let a = 0, b = 0, far = 0; queue[b++] = start; time[start] = 0;
        while (a < b) { const q = queue[a++], qx = q % W, t0 = time[q] + 1; far = t0;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const nx = qx + i, n = q + j * W + i; if (nx < 0 || nx >= W || n < 0 || n >= W * H || time[n] >= 0 || px[n * 4 + 3] < 12) continue; time[n] = t0; queue[b++] = n; } }
        return [b, far];
      };
      const n = mark(p)[0]; let best = p, score = 1e9, x0 = W, y0 = H, sx = 0;
      for (let i = 0; i < n; i++) { const q = queue[i], qx = q % W, qy = (q - qx) / W; sx += qx; if (qx < x0) x0 = qx; if (qy < y0) y0 = qy; if (px[q * 4 + 3] > 120 && qx + qy < score) { score = qx + qy; best = q; } }
      const all = Array.from(queue.subarray(0, n)); all.forEach(q => { time[q] = -1; });
      const far = mark(best)[1], line = Math.min(t.lines.length - 1, Math.floor(y0 / dd / lh)), mx = sx / n;
      let cell = cells.findIndex(c => c[0] === line && mx <= c[1]); if (cell < 0) cell = cells.length - 1;
      parts.push({ all, far, o: cell * 1e5 + y0 * 1.4 + x0 });
    }
    parts.sort((a, b) => a.o - b.o);
    const gap = t.size * dd * 0.12; let sum = 0; parts.forEach(p => { p.t0 = sum; sum += p.far + gap; });
    parts.forEach(p => p.all.forEach(q => { px[q * 4] = Math.round((p.t0 + time[q]) / sum * 255); px[q * 4 + 1] = px[q * 4 + 3]; }));
    // 墨外面一圈借旁边的时间,不然放大时边上会先冒出散点
    for (let p = 0; p < W * H; p++) { if (px[p * 4 + 3] >= 12) continue; const x0 = p % W; let t0 = 255; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const n = p + j * W + i; if (x0 + i < 0 || x0 + i >= W || n < 0 || n >= W * H || px[n * 4 + 3] < 12) continue; if (px[n * 4] < t0) t0 = px[n * 4]; } px[p * 4] = t0; px[p * 4 + 1] = 0; }
    for (let p = 0; p < W * H; p++) { px[p * 4 + 2] = 0; px[p * 4 + 3] = 255; }
    r.ink = texture(gl, null);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(px.buffer, px.byteOffset, px.byteLength));
    r.inkBox = [(cw - bw) / 2 / cw, (bottom - bh + 4 * k) / ch, bw / cw, bh / ch];
    r.inkMs = Math.min(INK_T.max, INK_T.base + INK_T.per * cells.length);
  }
  /* 停稳那张写票名;写过的不再写 */
  stepInk(elapsed) {
    if (!this.n) return false;
    const c = this.cards[mod(Math.round(this.scroll), this.n)], r = this.res[c.key], p = this.ink[c.key] || 0;
    if (p >= 1 || this.enter || !r.text) return p < 1 && !this.enter;
    if (!p && (this.drag && this.drag.on || Math.abs(this.target - this.scroll) > INK_T.from)) return false;
    this.ink[c.key] = this.o.reduced || !r.inkMs ? 1 : Math.min(1, p + elapsed / r.inkMs);
    return this.ink[c.key] < 1;
  }

  /* 侧转:按着时哪边低听手指的,松手由弹簧送回去、过一点再回来;左右晃(sway)由卡带的速度带出来,停下时自己荡几下 */
  aim(x, y) { const c = this.card; this.touch = { u: clamp((x - c.x - c.w / 2) / (c.w / 2), -1, 1), v: clamp((y - c.y - c.h / 2) / (c.h / 2), -1, 1) }; }
  stepTilt(elapsed) {
    const q = this.tl, w = this.sw, p = this.touch;
    if (this.flat) {
      const f = this.flat, k = 1 - easeOut(clamp((this.o.now() - f.t0) / TILT.flatMs, 0, 1));
      q.rx = f.rx * k; q.ry = f.ry * k; q.p = f.p * k; w.a = f.a * k; q.vx = q.vy = q.vp = w.v = 0;
      return k > 0;
    }
    const m = this.drag && this.drag.on ? TILT.drag : 1, off = this.flip.on;
    const ry = off ? 0 : p ? TILT.ry * p.u * m : TILT.rest, rx = off || !p ? 0 : TILT.rx * p.v * m, sq = p && !off ? 1 : 0;
    const sway = off || this.o.reduced ? 0 : clamp(-this.speed * TILT.sway, -TILT.swayMax, TILT.swayMax);
    const c = 2 * Math.sqrt(TILT.k) * TILT.z, sc = 2 * Math.sqrt(TILT.swayK) * TILT.swayZ, steps = Math.max(1, Math.ceil(elapsed / MOTION.springStepMs)), dt = elapsed / 1000 / steps;
    for (let i = 0; i < steps; i++) {
      q.vx += (-TILT.k * (q.rx - rx) - c * q.vx) * dt; q.rx += q.vx * dt;
      q.vy += (-TILT.k * (q.ry - ry) - c * q.vy) * dt; q.ry += q.vy * dt;
      q.vp += (-TILT.k * (q.p - sq) - c * q.vp) * dt; q.p += q.vp * dt;
      w.v += (-TILT.swayK * (w.a - sway) - sc * w.v) * dt; w.a += w.v * dt;
    }
    if (Math.abs(q.rx - rx) + Math.abs(q.ry - ry) + Math.abs(w.a - sway) + Math.abs(q.p - sq) < 0.02 && Math.abs(q.vx) + Math.abs(q.vy) + Math.abs(w.v) + Math.abs(q.vp) < 0.1) { q.rx = rx; q.ry = ry; q.p = sq; w.a = sway; q.vx = q.vy = q.vp = w.v = 0; return false; }
    return true;
  }
  /* 把卡放平(进游戏前);false = 松开,弹回平时的角度 */
  level(on) { this.touch = null; this.flat = on ? { t0: this.o.now(), rx: this.tl.rx, ry: this.tl.ry, p: this.tl.p, a: this.sw.a } : null; this.kick(); }

  /* ——— 输入 ——— */
  touchStart(x, y, t) {
    if (!this.n || this.enter) return;
    const caught = Math.abs(this.velocity) > 0.05 || Math.abs(this.target - this.scroll) > 0.01;
    this.nudge = null; this.nudgeAt = 0; this.nudgeWait = false;
    this.drag = { x0: x, y0: y, x, t0: t, on: false, caught, s0: this.scroll, base: Math.round(this.target), xs: [x], ts: [t] };
    if (caught) { this.velocity = 0; this.target = this.scroll; }
    const c = this.card;
    if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) { this.aim(x, y); this.kick(); }
  }
  touchMove(x, y, t) {
    const d = this.drag;
    if (!d) return false;
    const dx = x - d.x0, dy = y - d.y0;
    if (this.touch) { this.aim(x, y); this.kick(); }
    d.xs.push(x); d.ts.push(t);
    while (d.xs.length > 2 && t - d.ts[0] > 100) { d.xs.shift(); d.ts.shift(); }
    if (!d.on) {
      if (this.flip.on || Math.abs(dx) <= DRAG_SLOP || Math.abs(dx) <= Math.abs(dy)) return false;
      d.on = true;
    }
    this.moveIdle = 0;
    let s;
    if (this.n === 1) s = d.s0 - SOLO * dx / this.slot;
    else {
      s = d.s0 - dx / this.slot;
      if (!this.wrapOn) {
        if (s < 0) s = -rubber(-s);
        else if (s > this.n - 1) s = this.n - 1 + rubber(s - (this.n - 1));
      }
    }
    this.scroll = this.target = s; this.velocity = 0;
    d.x = x;
    this.kick();
    return true;
  }
  touchEnd(x, y, t, cancelled) {
    const d = this.drag;
    this.drag = null; this.touch = null; this.kick();
    this.warm();
    if (!d) return;
    const dx = x - d.x0, dy = y - d.y0;
    if (!d.on) {
      if (d.caught) { this.target = Math.round(this.scroll); this.kick(); return; }
      if (cancelled || Math.abs(dx) > TAP_SLOP || Math.abs(dy) > TAP_SLOP || t - d.t0 > 500) return;
      const c = this.card;
      const where = x < c.x ? 'prev' : x > c.x + c.w ? 'next' : (y >= c.y && y <= c.y + c.h ? 'center' : '');
      if (where === 'prev' || where === 'next') { if (!this.flip.on && this.n > 1) this.go(this.index + (where === 'next' ? 1 : -1)); }
      else if (where && this.o.onTap) this.o.onTap(where);
      return;
    }
    if (this.n === 1) { this.target = 0; this.velocity = 0; this.kick(); return; }
    // 参考 releaseDrag:按甩速投影落点;甩过阈值至少翻一张
    const n = d.xs.length, dt = Math.max(1, d.ts[n - 1] - d.ts[0]);
    const vx = cancelled ? 0 : (d.xs[n - 1] - d.xs[0]) / dt * 1000;       // px/s
    const stale = t - d.ts[n - 1] > MOTION.flickIdleMs;
    const v = stale ? 0 : -vx / this.slot;
    const projected = this.scroll + v * MOTION.frameMs / 1000 / (1 - MOTION.friction);
    const nearest = Math.round(projected);
    const flicked = !stale && Math.abs(vx) > MOTION.flickVelocity;
    let target = !flicked ? nearest : v > 0 ? Math.max(nearest, Math.ceil(this.scroll)) : Math.min(nearest, Math.floor(this.scroll));
    target = clamp(target, d.base - 1, d.base + 1);                       // 一次最多翻一张,和原卡带一致
    if (!this.wrapOn) target = clamp(target, 0, this.n - 1);
    this.target = target; this.velocity = v;
    this.kick();
  }
  go(i) {
    if (!this.n) return;
    const base = Math.round(this.target);
    let t = i;
    if (this.wrapOn) { const di = mod(i, this.n) - mod(base, this.n); t = base + (di > this.n / 2 ? di - this.n : di < -this.n / 2 ? di + this.n : di); }
    else t = clamp(i, 0, this.n - 1);
    this.target = t;
    this.kick();
  }
  /* deckCmd 同一套指令:enter(arrive, nudge) / nudge / go(i) */
  cmd(kind, a, b) {
    if (kind === 'enter') {
      this.enter = { t: 1, v: 0, arrive: String(a) === '1' };
      if (String(b) === '1') this.nudgeWait = true;
    } else if (kind === 'nudge') {
      if (this.enter) this.nudgeWait = true; else this.nudgeAt = this.o.now() + NUDGE_DELAY;
    } else if (kind === 'go') {
      if (this.drag || this.flip.on || this.n < 2) return;
      this.go(Number(a));
    }
    this.kick();
  }
  /* 翻面:正面转到 90° 后隐去,背面(WXML .gback)从 -90° 接上;翻回时反过来 */
  setFlipped(on, animate) {
    on = !!on;
    if (this.flip.on === on) return;
    this.flip.on = on;
    const now = this.o.now();
    if (!animate) { this.flip.rot = on ? 90 : 0; this.flip.anim = null; this.sideAlpha = on ? 0 : 1; }
    else this.flip.anim = on ? { from: this.flip.rot, to: 90, t0: now, ms: FLIP_OUT_MS, ease: easeIn } : { from: 90, to: 0, t0: now + FLIP_IN_DELAY, ms: FLIP_IN_MS, ease: easeOut };
    this.kick();
  }

  /* ——— 帧 ——— */
  kick() {
    if (this.raf || this.dead) return;
    this.raf = true;
    this.o.requestFrame(() => { this.raf = false; if (!this.dead) this.frame(); });
  }
  frame() {
    const now = this.o.now();
    const elapsed = this.last ? clamp(now - this.last, 0, MOTION.maxFrameMs) : MOTION.frameMs;
    this.last = now;
    const frames = elapsed / MOTION.frameMs;
    this.moveIdle += elapsed;
    let busy = false;

    if (this.nudge) {
      const k = Math.min(1, (now - this.nudge.t0) / NUDGE_MS);
      this.scroll = this.target = this.nudge.from + NUDGE_STEP * easeOut(k);
      if (k >= 1) { this.target = this.nudge.from; this.nudge = null; }
      busy = true;
    } else if (!this.drag) busy = this.stepSpring(elapsed) || busy;
    if (this.nudgeAt) {
      if (now >= this.nudgeAt) { this.nudgeAt = 0; if (this.n > 1 && !this.flip.on && !this.drag) this.nudge = { from: Math.round(this.scroll), t0: now }; }
      busy = true;
    }
    if (this.enter) {
      const e = this.enter, k = 170, c = 2 * Math.sqrt(k) * 0.92, steps = Math.max(1, Math.ceil(elapsed / 4)), dt = elapsed / 1000 / steps;
      for (let i = 0; i < steps; i++) { e.v += (-k * e.t - c * e.v) * dt; e.t += e.v * dt; }
      if (Math.abs(e.t) < 0.001 && Math.abs(e.v) < 0.02) { this.enter = null; if (this.nudgeWait) { this.nudgeWait = false; this.nudgeAt = now + NUDGE_DELAY; } }
      busy = true;
    }
    const f = this.flip;
    if (f.anim) {
      const k = clamp((now - f.anim.t0) / f.anim.ms, 0, 1);
      f.rot = f.anim.from + (f.anim.to - f.anim.from) * f.anim.ease(k);
      if (k >= 1) f.anim = null;
      busy = true;
    }
    const sideTo = f.on ? 0 : 1;
    if (this.sideAlpha !== sideTo) {
      this.sideAlpha = clamp(this.sideAlpha + (sideTo - this.sideAlpha > 0 ? 1 : -1) * elapsed / 200, 0, 1);
      busy = true;
    }
    // 参考 stepCarousel:速度 → energy,卡随速度缩小
    const speed = (this.scroll - this.prevScroll) * this.slot / Math.max(frames, 0.001);
    this.prevScroll = this.scroll; this.speed = speed;
    busy = this.stepTilt(elapsed) || Math.abs(speed) > 0.01 || busy;
    busy = this.stepInk(elapsed) || busy;
    const norm = Math.min(1, Math.abs(speed) / MOTION.shrinkMax);
    if (norm !== this.energy) {
      const rate = norm > this.energy ? MOTION.shrinkAttack : MOTION.shrinkDecay;
      const e = this.energy + (norm - this.energy) * (1 - Math.pow(1 - rate, frames));
      this.energy = Math.abs(norm - e) < 0.001 ? norm : e;
      busy = true;
    }
    if (this.n) {
      const idx = this.wrapOn ? mod(Math.round(this.scroll), this.n) : clamp(Math.round(this.scroll), 0, this.n - 1);
      if (idx !== this.index) { this.index = idx; if (this.o.onIndex) this.o.onIndex(idx); }
    }
    this.sendBg();
    if (this.wrapOn && !this.drag && !busy && this.n) { const m = mod(this.scroll, this.n); this.target += m - this.scroll; this.scroll = this.prevScroll = m; }
    this.draw();
    if (busy || this.drag) this.kick(); else { this.last = 0; this.warm(); }   // 等封面不空转:图到了 loadImg 自己 kick
  }
  /* 背景随拖动渐变(参考 getBackgroundOpacity):当前位置落在 lo 与 hi 两张之间,hi 的不透明度 = smoothstep(小数部分)。
     只在两张换了或比例变了 ≥ .04 时回调,一次滑动最多二十来次 setData */
  bgPair() {
    const s = this.wrapOn ? mod(this.scroll, this.n) : clamp(this.scroll, 0, this.n - 1);
    const lo = Math.floor(s), hi = this.wrapOn ? (lo + 1) % this.n : Math.min(lo + 1, this.n - 1);
    const lin = s - lo;
    return { lo, hi, mix: lin * lin * (3 - 2 * lin) };
  }
  sendBg() {
    if (!this.o.onBg || !this.n) return;
    const b = this.bgPair();
    let mix = b.mix < 0.02 ? 0 : b.mix > 0.98 ? 1 : b.mix;
    let lo = b.lo, hi = b.hi;
    if (mix === 1) { lo = hi; mix = 0; }
    if (mix === 0) hi = lo;
    const last = this.bgSent;
    if (last && last.lo === lo && last.hi === hi && Math.abs(last.mix - mix) < 0.04 && !(mix === 0 && last.mix !== 0)) return;
    this.bgSent = { lo, hi, mix };
    this.o.onBg(lo, hi, mix);
  }
  /* 视野外的卡面字(每张一次 2D 画布读回 + 上传)不在进页那一刻全画:停下来后一帧画一张,一动就让路 */
  warm() {
    if (this.warming || this.dead || this.cards.every(k => this.res[k.key].text)) return;
    this.warming = true;
    this.o.requestFrame(() => {
      this.warming = false;
      if (this.dead || this.raf || this.drag) return;   // 动起来了:这一段停下时 frame 收尾会再叫
      const c = this.cards.find(k => !this.res[k.key].text);
      if (c) { this.drawText(this.res[c.key], c); this.warm(); }
    });
  }
  stepSpring(elapsed) {
    if (this.scroll === this.target && this.velocity === 0) return false;
    const k = MOTION.stiffness, c = 2 * Math.sqrt(k) * MOTION.damping;
    const steps = Math.max(1, Math.ceil(elapsed / MOTION.springStepMs)), dt = elapsed / 1000 / steps;
    let s = this.scroll, v = this.velocity;
    for (let i = 0; i < steps; i++) { v += (-k * (s - this.target) - c * v) * dt; s += v * dt; }
    const rest = Math.abs(this.target - s) * this.slot < 0.05 && Math.abs(v) * this.slot < 2;
    this.scroll = rest ? this.target : s; this.velocity = rest ? 0 : v;
    return !rest;
  }

  /* ——— 画 ——— */
  draw() {
    const gl = this.gl, W = this.W, c = this.card;
    const H = this.H;
    gl.viewport(0, 0, this.fbW, this.fbH);
    // 1 背景(条带模式下背景在 WXML 里,画布清成透明)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    if (this.band) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } else this.drawBg();
    // 2 卡 → 离屏
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const scale = 1 - MOTION.shrinkAmount * this.energy;
    if (this.n) {
      const base = Math.round(this.scroll), reach = Math.ceil(W / 2 / this.slot) + 1;
      const order = [];
      for (let k = -reach; k <= reach; k++) {
        const i = base + k;
        if (!this.wrapOn && (i < 0 || i > this.n - 1)) continue;
        order.push(i);
      }
      order.sort((a, b) => Math.abs(b - this.scroll) - Math.abs(a - this.scroll));   // 远的先画
      order.forEach(i => this.drawCard(i, scale));
    }
    // 3 透镜 → 屏幕(叠在背景上);以下 H / 卡心一律按整屏算
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const P = this.pLens;
    gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbTex); gl.uniform1i(P.u.uTex, 0);
    const rim = Math.min(LENS.rim, (W - c.w) / 2 + 1);                 // 不碰停稳的那张
    gl.uniform2f(P.u.uRes, this.fbW, this.fbH); gl.uniform2f(P.u.uSize, W, H); gl.uniform1f(P.u.uCy, c.y + c.h / 2);
    gl.uniform4f(P.u.uRim, rim, this.flip.on ? 0 : LENS.pull * rim / LENS.rim, LENS.blur, LENS.pinch);
    this.quadDraw(this.aQuadLens);
  }
  drawBg() {
    const gl = this.gl, P = this.pBg;
    gl.useProgram(P.p);
    let a = null, b = null, mix = 0;
    if (this.n) {
      const p = this.bgPair();
      mix = p.mix;
      a = this.imgs[this.cards[p.lo].img]; b = this.imgs[this.cards[p.hi].img];
    }
    const bind = (unit, r, u, uh, ut) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, r && r.small ? r.small : this.blank);
      gl.uniform1i(u, unit);
      gl.uniform1f(uh, r && r.small ? 1 : 0);
      const t = r ? r.tint : NO_IMG_TINT;
      gl.uniform3f(ut, t[0], t[1], t[2]);
    };
    bind(0, a, P.u.uA, P.u.uHasA, P.u.uTintA);
    bind(1, b, P.u.uB, P.u.uHasB, P.u.uTintB);
    gl.uniform1f(P.u.uMix, mix);
    gl.uniform2f(P.u.uRes, this.fbW, this.fbH);
    const sh = Math.round(SMALL_W * this.card.h / this.card.w);
    gl.uniform2f(P.u.uTexel, 1 / SMALL_W, 1 / sh);
    gl.uniform1f(P.u.uSx, (this.W / this.H) / (this.card.w / this.card.h));
    this.quadDraw(this.aQuadBg);
  }
  drawCard(i, scale) {
    const gl = this.gl, W = this.W, H = this.H, c = this.card;
    const card = this.cards[mod(i, this.n)];
    const tx = this.res[card.key], r = this.imgs[card.img] || NO_IMG;
    if (!tx.text) this.drawText(tx, card);
    const centre = Math.abs(i - this.scroll) < 0.5, away = i - this.scroll;
    if (this.only >= 0 ? mod(i, this.n) !== this.only || !centre : this.hideCentre && centre) return;
    let alpha = centre ? 1 : this.sideAlpha;
    let rot = 0;
    if (centre && Math.round(this.scroll) === i) {
      rot = this.flip.rot;
      if (rot >= 89.9) return;                    // 背面交给 WXML
    }
    if (alpha <= 0.001) return;
    alpha *= (1 - 0.4 * Math.min(1, Math.abs(away))) * (centre ? 1 : 1 - this.spread);
    let cx = W / 2 + away * this.slot + (centre ? 0 : (away < 0 ? -1 : 1) * 90 * this.spread), cy = c.y + c.h / 2, s = scale * (centre ? 1 - TILT.press * this.tl.p : 1);
    if (this.enter) {
      const t = this.enter.t;
      const far = this.band ? 0.1 : 1;            // 条带模式:卡飞不出条带,只走一小段 + 淡入
      if (this.enter.arrive) { cx += 40 * t * far; cy -= 720 * t * far; s *= 1 + 0.15 * t; } else { cy += 560 * t * far; s *= 1 - 0.1 * t; }
      alpha *= clamp(1 - Math.abs(t) * 0.6, 0, 1);
    }
    // 四角:先绕 Y 再绕 X,翻面时透视距离 = 1500rpx ≈ 2 屏宽(和背面那层对齐),平时近一些。靠边的卡朝外弯过去,像贴在一只大圆筒上
    const near = Math.max(0, 1 - Math.abs(away)), yaw = TILT.rest * (this.flat ? 0 : 1 - near) + this.tl.ry * near + this.sw.a + TILT.side * clamp(away, -1.3, 1.3), pitch = this.tl.rx * near;
    const flatOnly = this.only >= 0, still = this.o.reduced || flatOnly;
    const a = (rot + (still ? 0 : yaw)) * Math.PI / 180, b = (still ? 0 : pitch) * Math.PI / 180;
    const hw = c.w * s / 2, hh = c.h * s / 2, cos = Math.cos(a), sin = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), persp = W * (1.5 + 0.5 * Math.min(1, rot / 30));
    const corner = (sx, sy, u, v) => {
      const x = sx * hw * cos, z0 = sx * hw * sin, y = sy * hh * cb - z0 * sb, z = sy * hh * sb + z0 * cb;
      const w = persp / (persp + z);
      const px = cx + x * w, py = cy + y * w;
      // 齐次:把 1/w 交给 GPU 做透视校正
      return [(px / W) * 2 - 1, 1 - (py / H) * 2, 1 / w, u, v];
    };
    const v = [corner(-1, -1, 0, 0), corner(1, -1, 1, 0), corner(-1, 1, 0, 1), corner(1, 1, 1, 1)];
    const data = new Float32Array(20);
    v.forEach((q, k) => {
      data[k * 5] = q[0]; data[k * 5 + 1] = q[1]; data[k * 5 + 2] = q[2]; data[k * 5 + 3] = q[3]; data[k * 5 + 4] = q[4];
    });
    const P = this.pCard;
    gl.useProgram(P.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cardBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(this.aCard.pos); gl.vertexAttribPointer(this.aCard.pos, 2, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(this.aCard.w); gl.vertexAttribPointer(this.aCard.w, 1, gl.FLOAT, false, 20, 8);
    gl.enableVertexAttribArray(this.aCard.uv); gl.vertexAttribPointer(this.aCard.uv, 2, gl.FLOAT, false, 20, 12);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, r.img || this.blank); gl.uniform1i(P.u.uImg, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, r.small || this.blank); gl.uniform1i(P.u.uSmall, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tx.text); gl.uniform1i(P.u.uText, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tx.ink || this.blank); gl.uniform1i(P.u.uInk, 3);
    const box = tx.inkBox || [0, 0, 1, 1], dry = tx.ink ? (flatOnly ? 1 : this.ink[card.key] || 0) : 0;
    gl.uniform4f(P.u.uInkBox, box[0], box[1], box[2], box[3]); gl.uniform1f(P.u.uInkP, dry);
    // 光从上面来;卡往哪边翘,那边的边就亮
    const lx = flatOnly ? 0 : -yaw / 5, ly = -0.3 - (flatOnly ? 0 : pitch / 6), ll = Math.sqrt(lx * lx + ly * ly);
    gl.uniform3f(P.u.uLight, lx / ll, ly / ll, (0.45 + 0.55 * Math.min(1, ll)) * (0.25 + 0.75 * near)); gl.uniform1f(P.u.uSheen, flatOnly ? -0.9 : clamp(yaw / 22, -0.9, 0.9));
    gl.uniform4f(P.u.uCrop, r.crop[0], r.crop[1], r.crop[2], r.crop[3]);
    gl.uniform2f(P.u.uSize, c.w, c.h);
    gl.uniform2f(P.u.uTexel, r.smallTexel[0], r.smallTexel[1]);
    gl.uniform1f(P.u.uRad, c.r);
    gl.uniform1f(P.u.uPx, s * this.dpr * Math.max(0.2, cos));
    gl.uniform1f(P.u.uAlpha, alpha * (card.locked ? 0.55 : 1));
    gl.uniform1f(P.u.uGray, card.locked ? 1 : 0);
    gl.uniform1f(P.u.uHasImg, r.hasImg ? 1 : 0);
    gl.uniform3f(P.u.uTint, r.tint[0], r.tint[1], r.tint[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(this.aCard.w); gl.disableVertexAttribArray(this.aCard.uv);
  }
  quadDraw(attr) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  destroy() {
    this.dead = true;
    [this.res, this.imgs].forEach(m => Object.keys(m).forEach(k => this.freeRes(m[k])));
    this.res = {}; this.imgs = {};
    const gl = this.gl;
    [this.fbTex, this.blank].forEach(t => gl.deleteTexture(t));
    gl.deleteFramebuffer(this.fb);
    gl.deleteBuffer(this.quad); gl.deleteBuffer(this.cardBuf);
    [this.pCard, this.pBg, this.pLens].forEach(p => gl.deleteProgram(p.p));
  }
}

/* 越界阻尼(以步计,渐近线 = 一步) */
function rubber(x) { return 1 - 1 / (x * 0.55 + 1); }

module.exports = { GlassDeck, subLines, LENS, MOTION, TILT };

return module.exports; })();
/* ===== 引擎完 ===== */
/* 票夹。【卡片手感】卡由 GLASS 画，拖动、侧转、写字都在引擎里。
   WALLET.make(root, {trip, done}) → {el, card(正中那张票，一张平放的图，位置大小 = FIN.hand().ticket), go, around(u)：0 票夹全在，1 除了那张票都退下去, set({rx,ry,rz,s,x,y}), live()：开始能玩, flat()：放平交出去, kill()}
   make 出来是平放着的（出游戏的最后一屏直接用）；live 以后正中那张改由引擎画，flat 以后又换回 card，两张图一样，看不出换过
   WALLET.show({done})：整屏的票夹，点「开始游戏」就进 */
const WALLET = (() => {
  const all = [], clk = {now: () => performance.now(), raf: f => requestAnimationFrame(f)}, wait = ms => new Promise(r => setTimeout(r, ms));
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  /* 看稿用的票夹：正中是这一趟，两边是几条真路线的封面和名字（公开仓库里本来就有的图），只有图和名字 */
  const SIDE = [['s6', '慢走的钟'], ['s7', '雪夜末班'], ['s8', '退潮以前'], ['s5', '阁楼来信']], pic = n => 'assets/sample/' + n + '.jpg';   // 旁边几张只是样例，名字是编的
  const tickets = (T, mark, done) => [{wKey: 'me', wTitle: T.name, wSub: '城市定向', wTag: done ? '已通关' : '', wImg: T.cover, wMark: mark}, ...SIDE.map(([k, n]) => ({wKey: k, wTitle: n, wSub: '城市定向', wImg: pic(k)}))];
  /* 正在往下落的章和它的影子；停下来正好盖在票上那枚的位置（drawCard 里 c.mark 那一行） */
  function falling(mark, k, dpr) { const q = k.w / 330, z = 92 * q, at = {left: k.x + k.w - 80 * q - z + 'px', top: k.y + 80 * q - z + 'px', width: z * 2 + 'px', height: z * 2 + 'px'}, c = h('canvas', {class: 'wlt-m', width: Math.round(z * 2 * dpr), height: Math.round(z * 2 * dpr)}), x = c.getContext('2d'), sh = h('i', {class: 'wlt-ms'}); x.scale(c.width / 184, c.height / 184); x.translate(92, 92); if (!mark.own) { const g = x.createRadialGradient(0, 0, 20, 0, 0, 92); g.addColorStop(0, 'rgba(238,242,252,.94)'); g.addColorStop(.7, 'rgba(238,242,252,.9)'); g.addColorStop(.76, 'rgba(238,242,252,0)'); x.fillStyle = g; x.fillRect(-92, -92, 184, 184); } x.drawImage(mark, -66, -66, 132, 132); [c, sh].forEach(e => { Object.assign(e.style, at); e.style.visibility = 'hidden'; }); return {c, sh}; }
  async function make(root, o) {
    while (all.length && !all[0].el.isConnected) all.shift().kill();
    const T = o.trip || FIN.trip(), k = FIN.hand().ticket, st = FIN.hand().start, W = ph().offsetWidth, H = ph().offsetHeight, dpr = clamp(window.devicePixelRatio || 1, 2, 3), rm = DICE.still();
    const el = h('div', {class: 'wlt'}), cv = h('canvas', {class: 'wlt-gl', width: W * dpr, height: H * dpr, 'aria-hidden': 'true'}), ttl = h('div', {class: 'wlt-t', text: '票夹'}), card = h('div', {class: 'wlt-c', role: 'img', 'aria-label': T.name}), go = h('button', {class: 'wlt-go', type: 'button', text: o.done ? '再走一次' : '开始游戏'});
    Object.assign(card.style, {left: k.x + 'px', top: k.y + 'px', width: k.w + 'px', height: k.h + 'px', borderRadius: k.r + 'px'}); Object.assign(go.style, {left: st.x + 'px', top: st.y + 'px'}); el.append(cv, ttl, card, go); root.append(el);
    const mark = o.done ? await BOOK2.mark(T, 480) /* 护照里刚盖的那一枚 */ : null, list = tickets(T, mark, o.done), [ims] = await Promise.all([Promise.all(list.map(c => load(c.wImg))), document.fonts.load('40px Rub', list.map(c => c.wTitle).join(''))]);
    const gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true}), face = getComputedStyle(ph()).getPropertyValue('--ui') || 'sans-serif', q = [];
    const D = new GLASS.GlassDeck({gl, width: W, height: H, dpr, card: k, gap: 12, band: {top: 0, height: H, screen: H}, font: face, inkFont: 'Rub', reduced: rm, now: () => clk.now(), requestFrame: f => clk.raf(f), makeCanvas: (w, hh) => h('canvas', {width: w, height: hh}), loadImage: (src, cb) => cb(ims[list.findIndex(c => c.wImg === src)]), onIndex: () => on && vibrate(6)});
    let on = false, dead = false, u0 = -1; D.setCards(o.bare ? tickets(T, null, 1) : list, 0);
    /* 章还没落下来的那张票：先画一遍没有章的，再换回来 */ const snap = () => { D.only = 0; D.draw(); const f = h('canvas', {width: Math.round(k.w * dpr), height: Math.round(k.h * dpr)}); f.getContext('2d').drawImage(cv, Math.round(k.x * dpr), Math.round(k.y * dpr), f.width, f.height, 0, 0, f.width, f.height); D.only = -1; return f; }, bare = o.bare ? snap() : null; if (bare) { D.freeRes(D.res.me); delete D.res.me; D.setCards(list, 0); }
    /* 平放的那张：引擎画一遍，存成图 */
    const flat = snap();
    const im = h('img', {src: flat.toDataURL(), alt: ''}); card.append(im); try { await im.decode(); } catch (_) {} D.hideCentre = true; const drop = bare && falling(mark, k, dpr); if (drop) { bare.className = 'wlt-b'; card.append(bare); el.append(drop.sh, drop.c); }
    const pt = e => { const b = cv.getBoundingClientRect(), s = W / b.width; return [(e.clientX - b.left) * s, (e.clientY - b.top) * s, clk.now()]; };
    cv.addEventListener('pointerdown', e => { if (!on) return; try { cv.setPointerCapture(e.pointerId); } catch (_) {} D.touchStart(...pt(e)); }); cv.addEventListener('pointermove', e => { if (on && D.drag) D.touchMove(...pt(e)); }); ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, e => { if (on) D.touchEnd(...pt(e), n === 'pointercancel'); }));
    const w = {el, card, go, deck: D,
      around(u) { if (u === u0) return; u0 = u; ttl.style.opacity = go.style.opacity = 1 - u; D.spread = u; D.draw(); },
      set(p) { FIN.put(card, p); },
      /* 章往票上落：u 走到 1 就是碰到；影子 v 先到 */
      stamp(u, v) { if (!drop) return; const on = u >= 1, f = u * u * u; bare.style.visibility = on ? 'hidden' : ''; drop.c.style.visibility = on || u <= 0 ? 'hidden' : ''; drop.sh.style.visibility = on || v <= 0 ? 'hidden' : ''; if (on) return; drop.c.style.opacity = Math.min(1, u * 5); FIN.put(drop.c, {y: -84 * (1 - f), rz: -9 + 5 * (1 - f), s: 1 + .5 * (1 - f)}); drop.sh.style.opacity = v * (.35 + .5 * f); FIN.put(drop.sh, {x: 22 * (1 - f), y: 30 * (1 - f) + 2, s: 1 + .4 * (1 - f)}); },
      live() { on = true; D.hideCentre = false; if (o.done) D.ink.me = 1; D.draw(); /* 先画上再把平的那张收起来，中间不空一格 */ card.style.visibility = 'hidden'; D.kick(); },
      /* 不在这一趟上就先滑回来；再用 110 毫秒放平，换成平放的那张 */
      async flat() { D.touchEnd(0, 0, clk.now(), true); on = false; if (D.index) { D.go(0); for (let i = 0; i < 40 && (D.index || Math.abs(D.scroll - Math.round(D.scroll)) > .004); i++) await wait(16); } D.ink.me = 1; D.level(true); await wait(rm ? 0 : GLASS.TILT.flatMs + 20); card.style.visibility = ''; /* 平放的那张先画上屏，再收立体的那张；两张一样，叠着看不出来。反过来会空一格 */ await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await wait(16); D.hideCentre = true; D.draw(); },
      kill() { if (dead) return; dead = true; el.remove(); D.destroy(); const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); const i = all.indexOf(w); i >= 0 && all.splice(i, 1); }};
    all.push(w); w.around(0); return w;
  }
  async function show(o = {}) {
    clearLayers(); setLook(S.fam, S.pal); ph().classList.remove('light-sb'); const s = screen('wlt-scr'), w = await make(s, o); w.live(); const pd = DREAM.get(FIN.trip().look); if (pd && pd.prep && !DICE.still() /* 减弱动态不演进场，不用备；备到一半票夹收了还会报错 */) pd.prep(FIN.trip());
    w.go.onclick = async () => { if (w.busy) return; w.busy = 1; vibrate(12); if (o.done) startGame(S.g, true);   /* 走完了再点：同一张票，这一局从头来，票夹不重搭 */ await w.flat(); STEPS.begin(w); }; return w;
  }
  return {make, show, clk};
})();
