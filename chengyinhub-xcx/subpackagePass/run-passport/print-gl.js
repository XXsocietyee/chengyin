// 末世、纸本两本共用的一套：壳、纸、翻、影子、灯下的那本书，盖章用的章，清点的东西怎么摆，每一段几点做什么。
// 从网页 book.js（ca7b768c、efa680f8）搬来，多张纸能翻的部分照 finale/book-turn，落下和合上照 finale/book-scene。
// 不碰 wx、不碰页面。样子（纸、墨、着色器、灯）由各自的 X 给，见 survival.js、paper.js
const K = require('./kit.js');
const TIMES = require('./times.js');
const { MAX_SIDE, freeCanvas } = require('./lib/core/canvas.js');
const slope = (u) => { u = Math.max(0, Math.min(1, u)); return u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 2.6) / 2; }; // 翻：慢慢揭起来，中间快，落平前收住
const { RAD, EYE, LIFT, SEAL, clamp: cl, mix: mx, smooth: sm, gridOf, rimOf, pose, fold, random } = K;

const TAU = Math.PI * 2;
const seg = (t, a, b, e) => { const u = cl((t - a) / Math.max(1e-6, b - a)); return e ? e(u) : u; };
const out2 = (u) => 1 - (1 - u) * (1 - u);
const io = (u) => (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const jolt = (t, a, h = 80) => (t > a ? Math.exp(-(t - a) / h) : 0);
const NIL = [0, 0, 0, 0], FLAT = [0, 1, 0];
const TOP = 180 - LIFT - .6;                        // 纸翻到头躺在几度

/* ---------- 着色器：两本都要的 ----------
   每片自己的坐标：x 从左到右（正中是 0），v 离中缝多远，h 离纸面多高。下片不动，上片绕中缝转 uF 度，uBd 是软封皮最外边比中缝多转了多少。
   uLf 空中的那张纸：中缝那头的角度、弯多少、是不是它；uTw 往哪边偏；uTr 转完以后再挪 */
const VS = `precision highp float;attribute vec3 aP;attribute vec3 aN;attribute vec2 aU;uniform mat3 uM;uniform vec4 uV;uniform vec2 uC;uniform vec3 uF;uniform vec3 uD;uniform vec3 uTr;uniform vec4 uLf;uniform float uTw;uniform vec4 uB;uniform float uBd;varying vec3 vP;varying vec3 vN;varying vec2 vU;varying vec2 vL;
vec3 fold(vec3 p,float v){if(uF.x<0.&&abs(uBd)>1e-3){float a=atan(uF.z,uF.y),k=uBd/uB.y,t=a+k*v;return vec3(p.x,-(sin(t)-sin(a))/k+p.z*sin(t),-(cos(t)-cos(a))/k+p.z*cos(t));}return uF.x>0.?p:vec3(p.x,-p.y*uF.y+p.z*uF.z,p.y*uF.z+p.z*uF.y);}
void main(){vec3 a=aP+uD;if(uLf.z>.5){float k=uLf.y*(1.+uTw*a.x),t=uLf.x,A=t+k*a.y,s=sin(A),c=cos(A);vec2 q=abs(k)<1e-5?vec2(cos(t),sin(t))*a.y:vec2(s-sin(t),cos(t)-c)/k;vP=vec3(a.x,q.x-a.z*s,q.y+a.z*c);vN=uM*vec3(aN.x,aN.y*c-aN.z*s,aN.y*s+aN.z*c);}
else{vP=fold(a,a.y);vN=aN;if(uF.x<0.){float t=atan(uF.z,uF.y)+uBd*(aP.y+uD.y)/uB.y;vN=vec3(aN.x,-aN.y*cos(t)+aN.z*sin(t),aN.y*sin(t)+aN.z*cos(t));}vN=uM*vN;}
vU=aU;vL=vec2(aP.x,aP.y*uF.x);vec3 p=(uM*vP-uTr)*uV.w;float w=1.-p.z/uV.z;gl_Position=vec4((p.x+uC.x*w)/uV.x,-(p.y+uC.y*w)/uV.y,0.,w);}`;
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「float under(float y){ret」空中那张纸落下来的影子：到离中缝多远、多软、多深
   「const vec3 L=vec3(-.460,」uB 半宽 页高 壳边 圆角；uA 照片的中心和半宽高，uQ 照片的 cos sin；uO 上片的 cos sin、翻开了多少、上片在不在下页上面投影；uW 高光的位置 强弱 虹彩强弱，再加扫过去的那道光走到哪；uH 每张照片离纸多高、在不在
   「float cards(vec2 p){floa」照片的影子：掉得远，边很软，一直落到中缝上
   「float slab(vec2 p,float 」上片整块的影子落在离它 d 的平面上
   「float band(vec2 l,vec3 n」一片宽而软的高光斜着压过两页；角度变，它就走 */
const LIB = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 vP;varying vec3 vN;varying vec2 vU;varying vec2 vL;uniform sampler2D uT;uniform vec4 uB;uniform vec4 uA[2];uniform vec2 uQ[2];uniform vec4 uO;uniform vec4 uW;uniform vec2 uZ;uniform vec4 uK;uniform vec2 uH[2];uniform vec3 uLs;

float under(float y){return 1.-uLs.z*smoothstep(uLs.x+uLs.y,uLs.x-uLs.y,abs(y));}

const vec3 L=vec3(-.460,-.620,.636);
float erf(float x){float s=x<0.?-1.:1.;x=abs(x);float d=1.+x*(.278393+x*(.230389+x*(.000972+x*.078108)));d*=d;return s*(1.-1./(d*d));}
float span(float x,float h,float s){return .5*(erf((x+h)/s)-erf((x-h)/s));}
float rr(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float cover(float d){float w=max(length(vec2(dFdx(d),dFdy(d))),1e-4);return clamp(.5-d/w,0.,1.);}
vec4 four(sampler2D t,vec2 u){vec2 a=dFdx(u)*.25,b=dFdy(u)*.25;return .25*(texture2D(t,u+a*.5+b*1.5)+texture2D(t,u-a*.5-b*1.5)+texture2D(t,u+a*1.5-b*.5)+texture2D(t,u-a*1.5+b*.5));}

float cards(vec2 p){float W=uB.x*2.,k=0.;for(int i=0;i<2;i++){vec4 a=uA[i];if(a.z<=0.||uH[i].y<=0.)continue;vec2 q=uQ[i];float s=0.,up=uH[i].x;for(int j=0;j<3;j++){vec2 o=j==0?vec2(.042,.096):j==1?vec2(.030,.042):vec2(.005,.007);float r=j==0?.088:j==1?.046:.011,m=j==0?.60:j==1?.42:.24;o=o*(1.+up*1.5)+vec2(.12,.16)*up;r+=up*.10;m*=uH[i].y*(1.-.55*up)*(j==2?1.-min(1.,up*6.):1.);vec2 l=p-a.xy-o*W;l=vec2(l.x*q.x+l.y*q.y,-l.x*q.y+l.y*q.x);s=1.-(1.-s)*(1.-m*span(l.x,a.z,r*W)*span(l.y,a.w,r*W));}k=1.-(1.-k)*(1.-s);}return k*uO.z;}

float slab(vec2 p,float d,float s0){float e=-uO.x+.97*uO.y;e=abs(e)<.03?(e<0.?-.03:.03):e;float h=uB.y+uB.z,v=(p.y-.97*d)/e,z=clamp(v,0.,h)*uO.y+d,s=s0+z*.075;return span(p.x-.40*z,uB.x+uB.z,s)*span(v-h*.5,h*.5,s/abs(e));}

float band(vec2 l,vec3 n){return (l.x*.62+l.y*.78)/(uB.x*2.)+n.y*1.7-n.x*.5+uW.x;}`;
// 半空那本投在桌上的影子：越高越大、越淡、越偏；落到底就换成原来那一片。接在桌面着色器里，k 是原来那一片
const FALL = `uniform vec4 uFa;float air(vec2 p,float k){if(uFa.w<=0.)return k;float z=uFa.w,h=uB.y+uB.z,c=cos(uFa.z),s=sin(uFa.z);vec2 q=p-uFa.xy-vec2(.723,.975)*z-vec2(0.,h*.5);q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);float r=9.+z*.13,m=.88/(1.+z*.0016)*span(q.x,uB.x+uB.z,r)*span(q.y,h*.5,r);return mix(m,max(k,m),smoothstep(12.,0.,z));}`;
const FLATVS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
// 贴一块：uR 目标的宽高，uQ4 左上角和宽高（像素，行从上往下），uU 贴图上取哪一块，uUp 画到屏幕上时行要倒过来
const LAYVS = 'attribute vec2 a;uniform vec2 uR;uniform vec4 uQ4;uniform vec4 uU;uniform float uUp;varying vec2 v;void main(){v=uU.xy+a*uU.zw;vec2 p=(uQ4.xy+a*uQ4.zw)/uR*2.-1.;gl_Position=vec4(p.x,uUp>.5?-p.y:p.y,0.,1.);}';
const LAYFS = 'precision highp float;varying vec2 v;uniform sampler2D uT;uniform float uAl;void main(){gl_FragColor=texture2D(uT,v)*uAl;}';
// 章底下那团影子
const SHADEFS = 'precision highp float;varying vec2 v;uniform vec3 uCo;uniform vec3 uSt;uniform float uAl;void main(){float r=length(v-.5)*2.,a=r<.52?mix(uSt.x,uSt.y,r/.52):r<.8?mix(uSt.y,uSt.z,(r-.52)/.28):mix(uSt.z,0.,min(1.,(r-.8)/.2));a*=uAl;gl_FragColor=vec4(uCo*a,a);}';
// 章：座、杆、柄三张图叠着，每张自己挪、自己歪。三张一起算，淡出去的时候不会透出后面那张
/* 着色器里的注释（写在字符串里会跟着进包，搬出来；「」是它说的那一段的开头）
   「vec2 at(vec2 p,vec4 m,ve」uP4：挪多少、绕着哪一点；uS4：横竖放大、往旁边歪、空 */
const TOOLFS = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec2 v;uniform sampler2D uT;uniform sampler2D uFo;uniform sampler2D uPl;uniform vec4 uP4[3];uniform vec4 uS4[3];uniform vec4 uBx[3];uniform float uAl;
vec4 one(sampler2D t,vec2 u){vec2 a=dFdx(u)*.25,b=dFdy(u)*.25;vec2 e=step(vec2(0.),u)*step(u,vec2(1.));return e.x*e.y*.25*(texture2D(t,u+a*.5+b*1.5)+texture2D(t,u-a*.5-b*1.5)+texture2D(t,u+a*1.5-b*.5)+texture2D(t,u-a*1.5+b*.5));}

vec2 at(vec2 p,vec4 m,vec4 s,vec4 b){vec2 q=p-m.xy-vec2(0.,m.w);q.x-=s.z*q.y;q=q/s.xy+vec2(0.,m.w);return (q-b.xy)/b.zw;}
void main(){vec4 c=one(uT,at(v,uP4[0],uS4[0],uBx[0])),d=one(uFo,at(v,uP4[1],uS4[1],uBx[1])),e=one(uPl,at(v,uP4[2],uS4[2],uBx[2]));c=d+c*(1.-d.a);c=e+c*(1.-e.a);gl_FragColor=c*uAl;}`;
const DUSTVS = 'attribute vec4 a;attribute vec4 b;uniform vec2 uR;varying vec2 v;varying vec4 c;void main(){v=a.zw;c=b;gl_Position=vec4(a.x/uR.x*2.-1.,1.-a.y/uR.y*2.,0.,1.);}';
const DUSTFS = 'precision highp float;varying vec2 v;varying vec4 c;uniform vec3 uBa;uniform vec3 uGr;uniform vec3 uHi;void main(){float r=length(v),a;vec3 k;if(c.y>.5){a=r<.5?mix(1.,.35,r*2.):mix(.35,0.,min(1.,r*2.-1.));k=uBa;}else{a=clamp((1.-r)*c.w+.5,0.,1.);k=c.z>.5?uHi:uGr;}a*=c.x;gl_FragColor=vec4(k*a,a);}';
const UNIT = { uT: 0, uFo: 1, uPl: 2 };

/* ---------- 显卡 ---------- */
// 一张能画、能存成贴图的底。画布传完就放掉
function device(g) {
  if (!g.getExtension('OES_standard_derivatives')) throw new Error('passport: 没有 derivatives');
  const made = { tex: new Set(), buf: [], prog: [] };
  const size = [g.canvas.width, g.canvas.height];
  const program = (vs, fs, names, what) => {
    const p = g.createProgram();
    [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
      const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(`passport ${what}: ${g.getShaderInfoLog(s)}`);
      g.attachShader(p, s); g.deleteShader(s);
    });
    names.forEach((n, i) => g.bindAttribLocation(p, i, n)); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`passport ${what}: ${g.getProgramInfoLog(p)}`);
    g.useProgram(p); const u = {};
    for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i += 1) {
      const q = g.getActiveUniform(p, i), m = q.name.replace('[0]', ''), l = g.getUniformLocation(p, q.name);
      if (q.type === g.SAMPLER_2D) g.uniform1i(l, UNIT[m] || 0); else u[m] = [l, q.type];
    }
    made.prog.push(p); return { p, u };
  };
  const set = (q, u) => { g.useProgram(q.p); for (const n in u) { const l = q.u[n]; if (!l) continue; const v = u[n]; if (l[1] === g.FLOAT) g.uniform1f(l[0], v); else if (l[1] === g.FLOAT_VEC2) g.uniform2fv(l[0], v); else if (l[1] === g.FLOAT_VEC3) g.uniform3fv(l[0], v); else if (l[1] === g.FLOAT_VEC4) g.uniform4fv(l[0], v); else g.uniformMatrix3fv(l[0], false, v); } };
  const bind = (i, t) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); };
  const blank = (w, h, data) => { const t = g.createTexture(); made.tex.add(t); bind(7, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!data); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, data || null); [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); return t; };
  // 二维画布 → 贴图：走 getImageData，小程序和浏览器都认。keep：画布还要接着画
  const tex = (c, keep) => { const { width: w, height: h } = c, d = c.getContext('2d').getImageData(0, 0, w, h).data, t = blank(w, h, new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); if (!keep) freeCanvas(c); return t; };
  const drop = (t) => { if (made.tex.delete(t)) g.deleteTexture(t); };
  const put = ({ A, I }) => { const m = { v: g.createBuffer(), i: g.createBuffer(), n: I.length }; made.buf.push(m.v, m.i); g.bindBuffer(g.ARRAY_BUFFER, m.v); g.bufferData(g.ARRAY_BUFFER, A, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i); g.bufferData(g.ELEMENT_ARRAY_BUFFER, I, g.STATIC_DRAW); return m; };
  const strip = g.createBuffer(); made.buf.push(strip); g.bindBuffer(g.ARRAY_BUFFER, strip); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1, -1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const plain = (tri) => { g.bindBuffer(g.ARRAY_BUFFER, strip); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(tri ? g.TRIANGLES : g.TRIANGLE_STRIP, tri ? 4 : 0, tri ? 3 : 4); };
  const lay = program(LAYVS, LAYFS, ['a'], 'lay');
  // 贴一块。uv 不给就是整张；al 透明度
  const quad = (t, R, rect, al = 1, uv = [0, 0, 1, 1], up = 0) => { bind(0, t); set(lay, { uR: R, uQ4: rect, uU: uv, uAl: al, uUp: up }); plain(); };
  const over = () => { g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); };
  // 画到一张贴图里。行从上往下排，和二维画布的贴图一个方向
  const into = (t, w, h, run) => { const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.viewport(0, 0, w, h); g.disable(g.DEPTH_TEST); g.disable(g.CULL_FACE); g.disable(g.BLEND); run([w, h]); g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(f); return t; };
  // 一段只算一次的着色器：铺满 R
  const once = (fs, what, R, u, m) => { const q = program(FLATVS, fs, ['a'], what); if (m) bind(0, m); set(q, { R, ...u }); plain(1); g.deleteProgram(q.p); made.prog.splice(made.prog.indexOf(q.p), 1); };
  const off = () => { made.tex.forEach((t) => g.deleteTexture(t)); made.tex.clear(); made.buf.forEach((b) => g.deleteBuffer(b)); made.prog.forEach((p) => g.deleteProgram(p)); };
  return { g, size, program, set, bind, blank, tex, drop, put, plain, quad, over, into, once, off };
}

/* ---------- 书的每一片 ---------- */
const TP = 8, TC = 5;                               // 厚：纸 8，壳 5
const bump = (W, H) => (x, v) => { let h = -6 * Math.exp(-v / 12); for (const [s, k] of [[-1, 3.5], [1, 8]]) { const d = Math.hypot(x - s * W / 2, v - H), u = cl(1 - d / (W * .2)); h += k * u * u; } return h; };
// 侧面，直边也多切几刀，软封皮才弯得过去
function rimSoft(w, h, r, h0, h1, n) { const P = [], T4 = Math.PI / 2; for (let i = 0; i <= n; i++) P.push([-w, (h - r) * i / n, -1, 0]); for (let i = 1; i <= 8; i++) { const t = i / 8 * T4; P.push([-w + r - Math.cos(t) * r, h - r + Math.sin(t) * r, -Math.cos(t), Math.sin(t)]); } for (let i = 0; i <= 8; i++) { const t = i / 8 * T4; P.push([w - r + Math.sin(t) * r, h - r + Math.cos(t) * r, Math.sin(t), Math.cos(t)]); } for (let i = n - 1; i >= 0; i--) P.push([w, (h - r) * i / n, 1, 0]); const A = [], I = []; P.forEach(([x, v, a, b], i) => { A.push(x, v, h0, a, b, 0, i, 0, x, v, h1, a, b, 0, i, 1); if (i) { const q = i * 2 - 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }); return { A: new Float32Array(A), I: new Uint16Array(I) }; }
function sheets(put, { W, H, E }, soft) {
  const r = W * .03, f = bump(W, H), n = soft ? 28 : 1, rim = soft ? (...a) => rimSoft(...a, n) : rimOf, uv = (a, b) => [a, b];
  const flat = (w, v0, v1, h, m = 1) => put(gridOf(1, m, (a, b) => [(a - .5) * w, mx(v0, v1, b), h], uv));
  return {
    desk: flat(W * 9, -W * 6, W * 6, -TP - TC),
    page: put(gridOf(28, 44, (a, b) => { const x = (a - .5) * W, v = Math.pow(b, 1.8) * H - 1.4 * (1 - b); return [x, v, f(x, Math.max(0, v))]; }, uv)),
    under: flat(W, 0, H, 0, n), plate: flat(W + E * 2, 0, H + E, -TP, n), front: flat(W + E * 2, 0, H + E, -TP - TC, n), spine: flat(W + E * 2 - 1, -7, 7, -TP - 1),
    block: put(rim(W / 2, H, r, 0, -TP)), shell: put(rim(W / 2 + E, H + E, r + E, -TP, -TP - TC)),
  };
}
// 平放在页上的一样东西 → 网格。x 从左边算，y 是中心
const cardMesh = (put, W, q) => put(gridOf(6, 10, (a, b) => { const x = (a - .5) * q.w, y = (b - .5) * q.h, co = Math.cos(q.r), si = Math.sin(q.r); return [q.x - W / 2 + x * co - y * si, -(q.y + x * si + y * co), q.print ? 1.5 + 5 * b * b + 2.5 * (a - .5) * (a - .5) * 4 * b : 6]; }, (a, b) => [a, b]));
const thingMesh = (put, q, x0, y0) => { const w = q.w + q.pad * 2, h = q.h + q.pad * 2, r = q.rot * RAD, co = Math.cos(r), si = Math.sin(r); return put(gridOf(3, 6, (a, b) => { const x = (a - .5) * w, y = (b - .5) * h; return [x0 + x * co - y * si, q.up ? y0 - (x * si + y * co) : y0 + x * si + y * co, 1.2]; }, (a, b) => [a, b])); };

/* ---------- 画一帧书 ----------
   o：q 翻开了多少、v 镜头（0 合着的样子，1 摊开的样子）、a 上片几度、cam 镜头自己给、mv 整本挪一挪、drop 照片离纸多高、
   leaf 自己翻过去的那一张 {t, k}、leaves 手翻的几张、low 下页是第几张、cast shade 影子、hide 揭走的、lay 清点的东西、dark 桌面暗多少、fall 书在半空 */
function shoot(E, B, F, o) {
  const { g, draw, M } = E, { X } = B, { W, H, E: rim, sw, sh } = B.Z, q = o.q, a = (o.a == null ? mx(180, LIFT, q) : o.a) * RAD, P = o.cam || pose(o.v, a, B.Z), tr = P.tr || [0, 0, 0], ca = Math.cos(a), sa = Math.sin(a), Lt = [-.46, -.62, .636], n0 = P.R.map((r) => r[2]);
  const last = B.last ? B.last() : 1; // 清点是第几个跨页（0 是盖章）：中间有得到的、数、路线卡就往后挪
  const gone = (c) => o.hide != null && (c.id === o.hide || c.of === o.hide), drop = (i) => (o.drop ? o.drop[i] || o.drop[2] : [0, 1]);
  const uA = new Float32Array(8), uQ = new Float32Array(4), uH = new Float32Array([0, 1, 0, 1]);
  B.cards.filter((c) => c.print).forEach((c, i) => { uA.set([c.x - W / 2, c.y, c.w / 2, c.h / 2], i * 4); uQ.set([Math.cos(c.r), Math.sin(c.r)], i * 2); uH.set(drop(i), i * 2); if (gone(c)) uH[i * 2 + 1] = 0; });
  g.viewport(0, 0, E.size[0], E.size[1]); E.over(); g.disable(g.DEPTH_TEST); g.disable(g.CULL_FACE); E.bind(1, E.fo); E.bind(2, E.patch);
  const mv = o.mv || { x: 0, y: 0, k: 1 }, sc = (P.s || mx(F.s0, F.s, o.v)) * mv.k;
  const u = { uM: P.M, uTr: tr, uV: [sw / 2, sh / 2, EYE, sc], uC: P.c ? [P.c[0] + mv.x, P.c[1] + mv.y] : [mx(F.shut[0], F.open[0], o.v) + mv.x, mx(F.shut[1], F.open[1], o.v) + mv.y], uB: [W / 2, H, rim, W * .03], uA, uQ, uO: [ca, sa, sm(.62, 1, q), 1 - sm(.93, 1, q)], uH, uW: [o.sweep, o.shine, o.rain, o.flash == null ? 9 : o.flash], uZ: E.size, uK: [n0[0] * Lt[0] + n0[1] * Lt[1] + n0[2] * Lt[2], o.dim || 0, 0, 0], uD: [0, 0, 0], uLf: NIL, uTw: 0, uLs: FLAT, uSd: 1, uWt: NIL, uBd: 0, uDk: o.dark || 0, uGw: o.glow == null ? NIL.slice(0, 2) : [mx(1.1, -1.1, o.glow), Math.sin(Math.PI * o.glow)], uFa: o.fall || NIL, ...X.light(o, B) };
  const lo = { ...u, uF: [1, 1, 0], uF_low: 1 }, hi = { ...u, uF: [-1, ca, sa], uF_low: 0 }, Lf = o.leaf, Ls = o.leaves || (Lf ? [{ i: 0, t: Lf.t, k: Lf.k, tw: 0 }] : []), low = o.leaves ? o.low : Lf ? 1 : 0, page = (i) => (i ? E.clean : E.sheet), cast = o.cast || FLAT, shut = a > 178 * RAD;
  /* 桌面一直躺平：书在半空时，镜头给的那份位移只给书 */
  const bed = P.desk ? { ...lo, uM: P.desk, uTr: [0, 0, 0] } : lo;
  if (B.moving) { /* 桌面已经由 backdrop 画好了：只把灯和影子乘上去 */ g.blendFunc(g.DST_COLOR, g.ZERO); draw('desk', M.desk, bed, E.white); E.over(); } else draw('desk', M.desk, bed, E.desk);
  const half = (k, t, w) => { draw('side', M.shell, { ...k, uI: X.SH }); draw('plate', M.plate, k); draw('side', M.block, { ...k, uI: X.PG }); if (shut) return; /* 合上了，里面看不见 */ draw('under', M.under, k); draw('page', M.page, { ...k, uWt: w || NIL }, t); };
  const bits = (s, k, up, side, lay = o.lay) => (lay || []).forEach((c) => { if ((c.s === 1 ? last : c.s) === s && c.up === up && c.on > 0 && !gone(c)) draw('card', c.m, { ...k, uFd: 1, uD: [0, -c.lift * .30, side < 0 ? -2.4 - c.lift : c.lift], uSd: side, uA1: c.on, uI1: 0 }, c.t); });
  const cull = (on) => { if (on) g.enable(g.CULL_FACE); else g.disable(g.CULL_FACE); g.cullFace(g.BACK); };
  /* 每一张纸两面都印着东西，跟着纸一起弯。外沿走在前面时背面盖着正面，落在后面时反过来 */
  const leaf = (l) => { const k = { ...lo, uLf: [l.t * RAD, l.k, 1, 0], uTw: (l.tw || 0) / (W / 2), uF_low: 0, uA: new Float32Array(8), uO: NIL };
    const face = () => { if (l.rest) return; const n = { ...k, uF: [1, 1, 0] }; draw('page', M.page, { ...n, uWt: [0, 0, 1, 0] }, page(l.i)); if (o.leaves) { cull(1); bits(l.i, n, 0, 1); cull(0); } };
    const back = () => { const n = { ...k, uF: [-1, 1, 0], uLs: (l.rest && o.shade) || FLAT }; draw('page', M.page, { ...n, uWt: [0, 1, -1, 1] }, page(l.i + 1)); cull(!!o.leaves); bits(l.i + 1, n, 1, -1); cull(0); };
    if (l.k >= 0) { face(); back(); } else { back(); face(); } };
  draw('plate', M.spine, lo);
  half({ ...lo, uLs: cast }, page(low), [o.wet || 0, Lf ? 1 - .34 * sm(150, 20, Lf.t) : 1, 0, 0]);
  if (!shut && (!Lf || Lf.t > 2)) bits(low, { ...lo, uLs: cast }, 0, 1);
  /* 上片：看得见里面就先画壳再画纸；看得见封面就反过来 */
  const turn = (v) => P.R.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), wc = turn(fold(0, H / 2, 0, a)).map((v, i) => (v - tr[i]) * sc), wn = turn([0, sa, ca]), inside = -wn[0] * wc[0] - wn[1] * wc[1] + wn[2] * (EYE - wc[2]) > 0;
  const cards = () => { let n = -1; E.cards.forEach((c, i) => { if (c.print) n += 1; const [up, on] = drop(c.print ? n : 2), e = X.card ? X.card(c, i, o, hi, B) : {}; if (on > 0 && e && !gone(c)) draw('card', c.m, { ...hi, uFd: 1, uD: [0, -up * W * .20, up * 260], uA1: on, uI1: c.print ? o.shine * .34 : o.shine * .12, ...e }, c.tx); }); };
  if (inside) { half(hi, page(0)); if (o.curl > 0) draw('front', M.front, hi, E.front); cards(); Ls.forEach(leaf); } else { cards(); draw('side', M.block, { ...hi, uI: X.PG }); draw('side', M.shell, { ...hi, uI: X.SH }); draw('front', M.front, hi, E.front); }
  return { lo, bits };
}

/* ---------- 章：算一次光影，之后只挪图。从网页 seal.js 搬来 ---------- */
const NT = (() => { const r = random(9173), a = new Float32Array(65536); for (let i = 0; i < 65536; i++) a[i] = r(); return a; })();
const ns = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = i & 255, b = i + 1 & 255, c = (j & 255) << 8, d = (j + 1 & 255) << 8, p = NT[c + a], q = NT[d + a], s = p + (NT[c + b] - p) * u; return s + (q + (NT[d + b] - q) * u - s) * v; };
const fb = (x, y) => ns(x, y) * .55 + ns(x * 2.1 + 7, y * 2.1 + 3) * .3 + ns(x * 4.3 + 1, y * 4.3 + 9) * .15;
const TL = 24 * RAD, SA = Math.sin(TL), CA = Math.cos(TL), LG = [-.46, -.62, .636];
/* 车出来的形状：给一串 [半径, 高]，得到 (半径, 高) 平面上的距离场 */
function lathe(P) { const q = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], hard = b[2] || c[2]; for (let j = 0; j < (hard ? 1 : 7); j++) { const t = j / 7, f = m => hard ? b[m] : .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t); q.push([Math.max(0, f(0)), f(1)]); } } q.push(P[P.length - 1].slice(0, 2));
  const z0 = P[0][1] - 6, z1 = P[P.length - 1][1] + 14, R = Math.max(...P.map(p => p[0])) + 14, W = Math.ceil(R) + 2, H = Math.ceil(z1 - z0) + 2, G = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let m = 1e9, ins = false; const z = z0 + j; for (let k = 0; k < q.length - 1; k++) { const [ax, ay] = q[k], [bx, by] = q[k + 1], ex = bx - ax, ey = by - ay, u = cl(((i - ax) * ex + (z - ay) * ey) / (ex * ex + ey * ey + 1e-9)), D = (i - ax - ex * u) ** 2 + (z - ay - ey * u) ** 2; if (D < m) m = D; if ((ay > z) !== (by > z) && i < ax + (z - ay) / (by - ay) * ex) ins = !ins; } G[j * W + i] = (ins ? -1 : 1) * Math.sqrt(m); }
  return (x, y, z) => { const r = Math.hypot(x, y); let i = r, j = z - z0, o = 0; if (i > W - 2) { o += i - W + 2; i = W - 2.001; } if (j < 0) { o -= j; j = 0; } if (j > H - 2) { o += j - H + 2; j = H - 2.001; } const a = i | 0, b = j | 0, u = i - a, v = j - b, p = b * W + a, s = G[p] + (G[p + 1] - G[p]) * u, t = G[p + W] + (G[p + W + 1] - G[p + W]) * u; return s + (t - s) * v + o * .8; }; }
const FOOT = {arch: (w, b) => (x, y) => { const c = w - b; return y < c ? Math.hypot(x, y - c) - w : Math.max(Math.abs(x) - w, y - b); }, oval: (a, b) => (x, y) => { const k0 = Math.hypot(x / a, y / b), k1 = Math.hypot(x / a / a, y / b / b); return k1 < 1e-6 ? -b : k0 * (k0 - 1) / k1; }, cham: (w, h_, c) => (x, y) => Math.max(Math.abs(x) - w, Math.abs(y) - h_, ((x * y < 0 ? 1 : -1) * (Math.abs(x) + Math.abs(y)) - (w + h_ - c)) * .7071), round: r => (x, y) => Math.hypot(x, y) - r, oct: r => (x, y) => { x = Math.abs(x); y = Math.abs(y); return Math.max(x, y, (x + y) * .70711) - r * .93; }, rect: (w, h_, c) => (x, y) => { const a = Math.abs(x) - w + c, b = Math.abs(y) - h_ + c; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - c; }};
const slabOf = (f, z0, z1, r) => (x, y, z) => { const a = f(x, y) + r, b = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
/* 屋里的光：左上一扇窗，右边一条反光，下面是纸 */
const room = (x, y, z) => { if (z <= .02) return .16 + .3 * cl(-z); const a = x / (z + .25), b = y / (z + .25), win = sm(-1.02, -.86, a) * (1 - sm(-.34, -.2, a)) * sm(-1.05, -.9, b) * (1 - sm(-.3, -.16, b)) * (1 - .55 * (1 - sm(.015, .05, Math.abs(a + .6)))) , str = sm(.62, .8, a) * (1 - sm(1.05, 1.3, a)) * (1 - sm(.5, 1, Math.abs(b))); return .1 + .3 * z * z + win * 2.5 + str * .7; };
/* parts: [{d: 距离函数, box:[x0,y0,x1,y1], mat(p, n, v) → {c, s 光泽, m 金属, e 自发光, r 粗糙}}]，一件一张图 */
async function toolBake(parts, Q, make, rest, lap) { const all = (x, y, z) => { let m = 1e9; for (const p of parts) { const v = p.d(x, y, z); if (v < m) m = v; } return m; };
  const L = []; for (const P of parts) { const [x0, y0, x1, y1] = P.box, W = Math.ceil((x1 - x0) * Q), H = Math.ceil((y1 - y0) * Q), c = make(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), D = im.data, d = P.d, px = 1 / Q; for (let j = 0; j < H; j++) { if (j % 24 === 23) { lap('章'); await rest(); } for (let i = 0; i < W; i++) { const sx = x0 + (i + .5) * px, sy = y0 + (j + .5) * px; let X = sx, Y = sy * CA + SA * 170, Z = -sy * SA + CA * 170, t = 0, best = 1e9, bt = 0, hit = 0; for (let s = 0; s < 70 && t < 260; s++) { const v = d(X, Y - SA * t, Z - CA * t); if (v < best) { best = v; bt = t; } if (v < .03) { hit = 1; break; } t += Math.max(v * .9, .04); } const al = hit ? 1 : 1 - best / px; if (al <= 0) continue; t = hit ? t : bt; Y -= SA * t; Z -= CA * t; const e = .6; let nx = d(X + e, Y, Z) - d(X - e, Y, Z), ny = d(X, Y + e, Z) - d(X, Y - e, Z), nz = d(X, Y, Z + e) - d(X, Y, Z - e), l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const M = P.mat([X, Y, Z], [nx, ny, nz]); if (M.n) { nx += M.n[0]; ny += M.n[1]; nz += M.n[2] || 0; l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
      let sh = 1; { let u = 2.5; for (let s = 0; s < 14 && u < 70; s++) { const v = all(X + nx + LG[0] * u, Y + ny + LG[1] * u, Z + nz + LG[2] * u); sh = Math.min(sh, 5 * v / u); if (sh <= 0) { sh = 0; break; } u += Math.max(v, 2); } } let ao = 0; for (const u of [2, 6, 13]) ao += cl((u - all(X + nx * u, Y + ny * u, Z + nz * u)) / u) * .33; ao = 1 - ao * .85;
      const df = Math.max(0, nx * LG[0] + ny * LG[1] + nz * LG[2]) * mx(.12, 1, sh), vn = ny * SA + nz * CA, f = Math.pow(1 - cl(vn), 4), rx = 2 * vn * nx, ry = 2 * vn * ny - SA, rz = 2 * vn * nz - CA, en = room(rx, ry, rz) * mx(.35, 1, sh) * ao, amb = (.2 + .16 * nz) * ao, hx = LG[0], hy = LG[1] + SA, hz = LG[2] + CA, hl = Math.hypot(hx, hy, hz), sp = Math.pow(cl((nx * hx + ny * hy + nz * hz) / hl), M.p || 40) * sh, o = (j * W + i) * 4; for (let k = 0; k < 3; k++) { const b = M.c[k] / 255, lin = b * b; let v = M.m ? lin * (en * 1.5 + df * .5 + amb * .5) * M.m + lin * (df * .9 + amb) * (1 - M.m) : lin * (df * 1.25 + amb); v += (M.s || 0) * (en * (.045 + .6 * f) + sp * .55) + (M.e ? M.e[k] / 255 : 0); v = v / (1 + v * .28); D[o + k] = 255 * Math.sqrt(cl(v)); } D[o + 3] = 255 * cl(al); } } g.putImageData(im, 0, 0); L.push({c, x: x0, y: y0, w: W / Q, h: H / Q, z: P.neck ? 22 : P.z, up: P.z, neck: P.neck}); } return L; }
const wood = (a, b, sc = 1) => p => { const wx = p[0] + 7 + (ns(p[2] * .05 + 3, p[0] * .04) - .5) * 9, wy = p[1] - 11 + (ns(p[2] * .05, p[1] * .04 + 8) - .5) * 9, r = Math.hypot(wx, wy) * .3 * sc + p[2] * .012 + (ns(wx * .2, wy * .2) - .5) * .7, t = r - Math.floor(r), g = Math.pow(t, 2.2), an = Math.atan2(wy, wx) * 26, po = ns(an, p[2] * .11 + r * 2), k = cl(g * (.3 + .3 * ns(r * 2.3, 4)) + (po - .5) * .55 + .16); return [mx(a[0], b[0], k), mx(a[1], b[1], k), mx(a[2], b[2], k)]; };
const brass = (c, p, k = 10) => { const a = ns(p[0] * .5, p[1] * .5 + p[2]) * k - k / 2 + (ns(p[0] * .05 + 4, p[1] * .05) - .5) * 26; return c.map(v => cl(v + a, 0, 255)); };

// 章挪到哪：h 1 悬着，0 压到纸上。离眼睛近了整个大一点；看得更斜，柄比座错开得更多，还往右边手的方向歪一点
function toolPose(L, h) {
  const u = Math.max(0, h), a = mx(.27, .6, cl(u, 0, 1.4)), k = 1.045 + u * .125, by = 2.5 - u * 62 * a, P4 = [], S4 = [], Bx = [];
  L.forEach((l) => {
    Bx.push(l.x, l.y, l.w, l.h);
    if (l.neck) { const lean = 66 * u * .07, len = 44 * SA, q = 1 + 66 * (a - SA) / len; P4.push(0, by, 0, -l.z * SA); S4.push(k, k * q, -lean / (len * q), 0); } else { const s = k * (1 + l.up * u * .0007); P4.push(l.up * u * .07, by - l.up * (a - SA) * k, 0, -l.z * SA); S4.push(s, s, 0, 0); }
  });
  return { uP4: new Float32Array(P4), uS4: new Float32Array(S4), uBx: new Float32Array(Bx) };
}

/* ---------- 清点的东西：上页是这一趟的小票，下页是拍的照片和掷出的点数。没有的不出现，剩下的自己占满 ----------
   从网页 tally.js、badge.js 的 KEEPS 搬来。站名、线索、道具现在没有数据，那几样没搬 */
const noise = (r, m) => { const N = Float32Array.from({ length: m * m }, r); return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = sm(0, 1, x - X), e = sm(0, 1, y - Y), q = (i, j) => N[((j % m + m) % m) * m + (i % m + m) % m]; return (q(X, Y) * (1 - f) + q(X + 1, Y) * f) * (1 - e) + (q(X, Y + 1) * (1 - f) + q(X + 1, Y + 1) * f) * e; }; };
const fill = (x, im, a, b, w, h, z = 1) => { const k = Math.max(w / im.width, h / im.height) * z, p = w / k, q = h / k; x.drawImage(im, (im.width - p) / 2, (im.height - q) / 2, p, q, a, b, w, h); };
// 影子烘进画布：z 是离纸几像素
function cast(make, tone, c, D, z) { const k = z / .636, x0 = .46 * k, y0 = .62 * k, b = 1.5 + z * .85, m = Math.ceil((Math.max(x0, y0) + b * 2.4) * D), o = make(c.width + 2 * m, c.height + 2 * m), x = o.getContext('2d'); x.shadowColor = tone.shadow(.52 / (1 + z / 46)); x.shadowBlur = b * 1.6 * D; x.shadowOffsetX = x0 * D; x.shadowOffsetY = y0 * D; x.drawImage(c, m, m); freeCanvas(c); return { c: o, pad: m / D }; }
// 一站的小票
function stub(make, tone, shape, im, w, D, seed) { const c = make(w * D, w * 1.2 * D), x = c.getContext('2d'), r = random(seed), W = c.width, H = c.height, e = W * .1; x.fillStyle = tone.paper; shape(x, W, H); x.globalCompositeOperation = 'source-atop'; fill(x, im, e, e, W - 2 * e, H - e * 2); if (tone.letter && letter(make, im)) { /* 拉近一点，纸压深、字压黑，和白边分得开 */ fill(x, im, e, e, W - 2 * e, H - e * 2, 1.7); x.save(); x.globalCompositeOperation = 'multiply'; fill(x, im, e, e, W - 2 * e, H - e * 2, 1.7); x.fillStyle = tone.letter; x.fillRect(e, e, W - 2 * e, H - e * 2); x.restore(); } x.fillStyle = tone.wash; x.fillRect(e, e, W - 2 * e, H - e * 2);
  const d = x.getImageData(0, 0, W, H), f = noise(r, 128); for (let q = 0; q < W * H; q++) { const v = (f(q % W * .8, (q / W | 0) * .11) + f(q % W * .13, (q / W | 0) * .8) - 1) * 15 + (r() - .5) * 7; d.data[q * 4] += v; d.data[q * 4 + 1] += v; d.data[q * 4 + 2] += v; } x.putImageData(d, 0, 0); return c; }
// 照片：米白边的一张
function photo(make, tone, W, k, im, w, h) { const b = W * .025, c = make(w * k, h * k), x = c.getContext('2d'); x.scale(c.width / w, c.height / h); x.fillStyle = tone.white; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; fill(x, im, b, b, w - b * 2, h - b * 2); x.lineWidth = .5; x.strokeStyle = tone.line; x.strokeRect(b, b, w - b * 2, h - b * 2); return c; }
// 贴纸：成品图自己带着卷角和影子，照原来的比例放
function stick({ Z: { W }, make, S }, im) { const w = 97, h = w * im.height / im.width, big = (D) => { const c = make(w * D, h * D); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; }; return { c: big(S * 1.5), id: 'sticker', name: '贴纸', x: Math.min(.85 * W, W - w * .5), y: Math.min(-.19 * W, -w * .64), w, h, r: -6 * RAD, t: 2010, big }; }
// 整张都是字的信纸：很亮，又没什么起伏
function letter(make, im) { const c = make(12, 12), x = c.getContext('2d'); x.drawImage(im, 0, 0, 12, 12); const d = x.getImageData(0, 0, 12, 12).data; let s = 0, q = 0; for (let i = 0; i < 576; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; q += l * l; } s /= 144; freeCanvas(c); return s > 150 && Math.sqrt(Math.max(0, q / 144 - s * s)) < 24; }
// 拍的照片，方的一张里留着四边
function snap(make, tone, im, n) { n = Math.round(n); const c = make(n, n), x = c.getContext('2d'), W = n * .8, H = n * .94, a = (n - W) / 2, b = (n - H) / 2, e = W * .055; x.fillStyle = tone.white; x.fillRect(a, b, W, H); fill(x, im, a + e, b + e, W - 2 * e, H - e * 4.2); return c; }
// 掷出的点数：盖上去的一枚小印
function dieInk(make, ink, v, px, seed) { px = Math.round(px); const c = make(px, px), x = c.getContext('2d'), r = random(seed), h = px / 2, R = px * .43, P = Array.from({ length: 6 }, (_, i) => [h + R * Math.cos(i * Math.PI / 3 - Math.PI / 2), h + R * Math.sin(i * Math.PI / 3 - Math.PI / 2)]), Q = [0, 2, 4].map((i) => [h + (P[i][0] - h) * .6, h + (P[i][1] - h) * .6]); x.strokeStyle = x.fillStyle = ink; x.lineJoin = 'round'; const ln = (l, w, z) => { x.lineWidth = px * w; x.beginPath(); l.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...p)); if (z) x.closePath(); x.stroke(); }; ln(P, .036, 1); ln(Q, .022, 1); Q.forEach((q, i) => { [2 * i, (2 * i + 1) % 6, (2 * i + 5) % 6].forEach((j) => ln([q, P[j]], .016)); });
  x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(h, px * .53, px * .22, 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; x.font = `800 ${px * .36}px "DIN Condensed","DIN Alternate",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(v), h, px * .545);
  const q = x.getImageData(0, 0, px, px), a = noise(r, 64), b = noise(r, 128), k = 160 / px; for (let i = 0; i < px * px; i++) { const u = i % px * k, w = (i / px | 0) * k; q.data[i * 4 + 3] *= (.68 + a(u / 26, w / 26) * .4) * (1 - sm(.72, .84, b(u * .55, w * .55))); } x.putImageData(q, 0, 0); return c; }

// 摆在哪、几点落。只有数：{kind, n 第几个, up, x, y, w, h 左上角和大小, rot 歪几度, at 几点落（从 0 起）, z 离纸多高}。时刻落在 times.js 给的那一段里
const SPAN = 1440, LANDS = 270;
function layout({ w, h, stubs, snaps, dice, seed }) {
  const r = random(seed + 41), pad = Math.round(w * .055), W = w - pad * 2, H = h - pad * 2, gap = 9, L = [], put = (kind, n, up, a, b, x, y, rot, at, z) => L.push({ kind, n, up, w: a, h: b, x, y, rot, at, z });
  let at = 0;
  if (stubs) {
    const dt = Math.min(110, 620 / stubs), big = stubs > 2, rest = big ? stubs - 1 : stubs, bw = big ? Math.min(H / 1.2, W * (stubs > 6 ? .36 : .44)) : 0, Lw = W - (big ? bw + gap * 1.8 : 0); let best = null;
    for (let c = 1; c <= rest; c++) { const q = Math.ceil(rest / c), a = Math.min((Lw - gap * (c - 1)) / c, (H - gap * (q - 1)) / q / 1.2, W * .3); if (!best || a > best.a) best = { a, c, q }; }
    const { a, c, q } = best, bh = bw * 1.2, bot = pad + H - Math.max(0, (H - Math.max(bh, q * a * 1.2 + (q - 1) * gap)) / 2), gx = c > 1 ? Math.min(gap * 1.6, (Lw - c * a) / (c - 1)) : 0, wide = c * a + (c - 1) * gx, x0 = pad + (big ? Math.max(0, W - wide - bw - gap * 1.8) / 2 : (W - wide) / 2);
    for (let i = 0; i < rest; i++) put('stub', i, 1, a, a * 1.2, x0 + (i % c) * (a + gx), bot - (q - Math.floor(i / c)) * a * 1.2 - (q - 1 - Math.floor(i / c)) * gap, (r() - .5) * 3.4, i * dt, 1.6);
    if (big) put('stub', rest, 1, bw, bh, x0 + wide + gap * 1.8, bot - bh, 1.4, rest * dt, 5);
    at = stubs * dt + 130;
  }
  const groups = (snaps ? 1 : 0) + (dice ? 1 : 0), step = groups ? Math.max(150, (SPAN - at) / groups) : 0, base = h - pad, lowH = dice ? H * .64 : H;
  if (snaps) { const k = [1, .78], tot = snaps > 1 ? 1.78 : 1, g = -4, sz = Math.min(lowH, (W - g * (snaps - 1)) / tot); let x = pad + Math.max(0, W - sz * tot - g * (snaps - 1)) / 2; for (let i = 0; i < snaps; i++) { const z = sz * k[i]; put('snap', i, 0, z, z, x, base - z * .97, (i % 2 ? 1 : -1) * (1 + r() * 2), at + i * 80, i ? 2 : 4); x += z + g; } at += step; }
  if (dice) { const z = Math.min(54, W * .34 / (dice > 1 ? 1.7 : 1)), X = pad + W / 2 - z * dice * .45; for (let i = 0; i < dice; i++) put('die', i, 0, z, z, X + (i % 2 ? z * .82 : 0) + i * z * .5, pad - 2 + i * z * .44, (r() - .5) * 26, at + i * 80, 0); }
  const last = Math.max(0, ...L.map((q) => q.at)), k = last > SPAN - 230 ? (SPAN - 230) / last : 1;
  L.forEach((q) => { q.at *= k; });
  return L;
}

/* ---------- 时刻 → 画什么。都是 t 的算式，同一个 t 画出来一模一样 ---------- */
const { pass: PASS, press: PRESS, tally: TALLY, home: HOME } = TIMES;
const SETTLED = 1680;                               // 盖完章几点起一动不动
const LIFT_AT = PRESS.hit + 80, TK = 1 / 3;         // 章只有印的三分之一大，不挡画面
// 从半空落下来：影子一直在它要落的地方，越落越快，碰到桌面顿一下。[x, y, 弧度, 高]
const falling = (t) => { const u = cl((t - PASS.shade) / (PASS.land - PASS.shade)), v = 1 - u * u, g = t - PASS.land; return [-250 * v, -500 * v, -.16 * v + (g > 0 ? .006 * Math.exp(-g / 40) * Math.sin(g / 14) : 0), g > 0 ? (g < 90 ? 4.5 * Math.sin(g / 90 * Math.PI) : 0) : 600 * v]; };
function fallCam(t, Z, F) { const q = falling(t), P0 = pose(0, 0, Z), c = Math.cos(q[2]), s = Math.sin(q[2]), R = P0.R.map((r) => [r[0] * c + r[1] * s, r[1] * c - r[0] * s, r[2]]), j = jolt(t, PASS.land, 55); return { fall: q, cam: { R, M: new Float32Array([0, 1, 2].flatMap((k) => [R[0][k], R[1][k], R[2][k]])), desk: P0.M, s: F.s0, tr: P0.R.map((r) => -(r[0] * q[0] + r[1] * q[1] + r[2] * q[3])), c: F.shut }, mv: { x: 0, y: 5 * j * Math.cos((t - PASS.land) / 22), k: 1 - .007 * j } }; }
// 盖印：影子先落在纸上，章后到；压下去整本往下一沉，上半页弹一下，照片跟着跳。tool {h, x, y, k, o} shade {h, o}
function pressing(t) {
  const { hit, gone } = PRESS, f = seg(t, 230, hit, (q) => q * q * q), g = t - hit, up = seg(t, LIFT_AT, gone, (q) => q * q * (1.7 - .7 * q)), j = jolt(t, hit, 85), c = g > 0 ? j * Math.cos(g / 27) : 0, s = g > 0 ? j * Math.sin(g / 24) : 0, hi = t < hit ? 1 - seg(t, 0, hit, (q) => q * q) : up * 1.4;
  return {
    o: { a: LIFT + 5 * Math.abs(s), drop: g > 0 ? [0, 1, 2].map((i) => [.11 * Math.abs(j * Math.sin(g / (30 + i * 5))), 1]) : null, mv: { x: 0, y: 8 * c, k: 1 - .016 * j } }, g,
    shade: { h: hi, o: t >= gone ? 0 : t < hit ? seg(t, 0, 200) * mx(.62, .95, 1 - hi) : .95 * (1 - up) },
    tool: t < hit ? { h: mx(2.2, 0, f), x: 40 * (1 - f), y: -330 * (1 - f), o: seg(t, 230, 300), k: mx(1.5, 1, f) } : { h: g < 60 ? -.03 : mx(0, 2.8, up), x: 30 * up, y: 7 * c - 420 * up, o: up < 1 ? 1 - seg(up, .6, 1) : 0, k: 1 + .45 * up },
  };
}
const turning = (t, H) => { const u = seg(t, ...TALLY.turn); return u > 0 ? { t: TOP * slope(u), k: u < 1 ? 1.15 * Math.sin(TAU * Math.pow(u, .9)) / H : 0 } : null; };
// 清点的东西落到哪了
const lying = (list, t) => list.map((q) => { const u = seg(t, q.at + TALLY.items[0], q.at + TALLY.items[0] + LANDS); return { ...q, lift: (1 - u * u) * 170, on: seg(u, 0, .16) }; });
// 票夹正中那张票在哪：合上的护照退到它背后
const ticket = (w, h) => { const tw = Math.min(300, 300 * w / 390, (h - 248) / 1.5), th = tw * 1.5; return { x: (w - tw) / 2, y: Math.min(Math.max(h / 2 - th * .478, 148), h - th - 100), w: tw, h: th }; };
// 合上：封面越盖越快，碰到底弹起一点点，停住半拍再走。at 停在第几个跨页（0 是盖章，前面各站是负的，first 是最前面那个）就合在哪，不给就是盖章后面那一个
function closing(t, Z, F, at, first = 0) {
  const c0 = seg(t, 0, HOME.shut), q = 1 - Math.pow(c0, 2.3) * (1.45 - .45 * c0), g = t - HOME.shut, j = jolt(t, HOME.shut, 75), a = mx(180, LIFT, q) - (g > 0 ? 2.2 * Math.sin(seg(g, 0, 150) * Math.PI) : 0), go = seg(t, ...HOME.go, io), k = ticket(Z.sw, Z.sh), s = mx(1, k.w / Z.sw, go);
  return { q, v: 1 - seg(t, 0, HOME.shut + 40, io), a, go, drop: [0, 1, 2].map(() => [0, 1 - sm(12, 70, a)]), leaf: { t: 180 - a - .6, k: 0 }, ...(at != null && { low: at, leaves: at && at > first ? [{ i: at - 1, t: 180 - a - .6, k: 0, tw: 0 }] : [] }), dark: go, mv: { x: (k.x + k.w / 2 - Z.sw / 2 - F.shut[0]) * go, y: (k.y + k.h * .40 - Z.sh / 2 - F.shut[1] * s) * go + 8 * j * Math.cos(Math.max(0, g) / 26), k: s * (1 - .012 * j) } };
}

/* ---------- 一本书 ----------
   o 是 BOOK.md 的 open(o)；X 是这一本的样子：fs 着色器，soft 封皮软不软，tone 颜色，SH PG 壳和纸边，REST 停住时的光，light(o, B) 每帧的灯，card 每张贴上去的怎么动，
   paint(D, B, o) 画好每张贴图，tool 章的几件，bag(list) 清点的东西再加什么，open(t) 掀开那一段，tune(名字, t, o) 改每一帧，dust(名字, t) 灰 */
async function book(o, X) {
  const { gl, trip, make, rest, lap } = o, Z = K.measure(o.sw, o.sh), F = K.fit(Z, K.FOOT), seed = K.seedOf(trip.id), photos = o.photos.slice(0, 2), { tone } = X;
  const E = device(gl), { W, H } = Z, S = Math.min(o.dpr, 3); o.keep(E.off);
  {
    Object.assign(E, { M: sheets(E.put, Z, X.soft), P: {} });
    for (const k in X.fs) E.P[k] = E.program(VS, X.fs[k], ['aP', 'aN', 'aU'], k);
    E.draw = (k, m, u, t) => { const g = gl; if (t) E.bind(0, t); E.set(E.P[k], u); g.bindBuffer(g.ARRAY_BUFFER, m.v); [[3, 0], [3, 12], [2, 24]].forEach(([n, f], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, 32, f); }); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i); g.drawElements(g.TRIANGLES, m.n, g.UNSIGNED_SHORT, 0); };
    lap('着色器'); await rest();
    const B = { Z, X, F, seed, trip, photos, held: null, make: (w, h) => { const c = make(w, h); if (B.held) B.held.push(c); return c; }, rest, lap, S, k: Math.min(S * 2, 2040 / (H * 2)), cards: [], E, moving: !!o.backdrop }; E.white = E.blank(1, 1, new Uint8Array([255, 255, 255, 255]));
    await X.paint(E, B, o);   // 给 E.sheet clean fo patch front desk，B.cards、B.pt
    E.cards = B.cards.map((c) => { const q = { ...c, m: cardMesh(E.put, W, c), tx: E.tex(c.c) }; c.c = null; return q; });
    lap('贴照片'); await rest();

    // 清点
    const mine = photos.map((im, i) => [im, i]).filter(([, i]) => trip.photos[i] && trip.photos[i].mine), art = {
      stub: (q, D) => stub(B.make, tone.stub, X.stub, photos[q.n], q.w, D, seed + q.n * 31), snap: (q, D) => snap(B.make, tone.snap, mine[q.n][0], q.w * D), die: (q, D) => dieInk(B.make, tone.ink, trip.dice[q.n].n, q.w * D, seed + q.n),
    };
    let bag, things; const lay = async () => { bag = layout({ w: W, h: H, stubs: photos.length, snaps: mine.length, dice: trip.dice.length, seed }).map((q) => { const c = art[q.kind](q, S), k = q.z ? cast(B.make, tone, c, S, q.z) : { c, pad: 0 }; return { ...q, id: q.kind + q.n, ...k }; });
    lap('清点的东西'); await rest();
    if (X.bag) bag = X.bag(bag, B);
    const was = things, L = []; for (const q of bag) { L.push({ id: q.id, of: q.of, s: 1, up: q.up, at: q.at, m: thingMesh(E.put, q, ...spot(q)), t: E.tex(q.c) }); if (was) await rest(); } things = L; return was; };
    const spot = (q) => [q.x + q.w / 2 - W / 2, q.up ? H - q.y - q.h / 2 : q.y + q.h / 2]; await lay();
    lap('清点上显卡'); await rest();
    const tool = await toolBake(X.tool(trip), 1.1, make, rest, lap), toolTex = tool.map((l) => { const t = E.tex(l.c); l.c = null; return t; });
    lap('章'); await rest();

    const lays = { shade: E.program(LAYVS, SHADEFS, ['a'], 'shade'), tool: E.program(LAYVS, TOOLFS, ['a'], 'tool') }, dust = X.dust && { p: E.program(DUSTVS, DUSTFS, ['a', 'b'], 'dust'), b: gl.createBuffer() };
    const P1 = pose(1, 0, Z), at1 = (a, b) => { const p = P1.go([SEAL.x * W - W / 2 + a * SEAL.r * W, SEAL.y * H + b * SEAL.r * W, 0], F.s); return [p[0] + F.open[0] + Z.sw / 2, p[1] + F.open[1] + Z.sh / 2]; }, c0 = at1(0, 0), c1 = at1(1, 0), ST = { x: c0[0], y: c0[1], k: Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) * 2 / 144 * TK };
    B.spot = at1;
    const px = E.size[0] / Z.sw, screen = [E.size[0] / px, E.size[1] / px];
    const drawTool = ({ tool: l, shade: q }) => {
      E.over(); gl.disable(gl.CULL_FACE);
      if (q.o > 0) { const z = 190 * ST.k * (1 + q.h * .9), n = { uR: screen, uQ4: [ST.x - z / 2 + 5 + 34 * q.h, ST.y - z / 2 + 7 + 52 * q.h, z, z], uU: [0, 0, 1, 1], uUp: 1, uAl: q.o, uCo: X.shade, uSt: X.shadeStops }; E.set(lays.shade, n); E.plain(); }
      if (l.o > 0) { const s = ST.k * l.k; toolTex.forEach((t, i) => E.bind(i, t)); E.set(lays.tool, { uR: screen, uQ4: [ST.x + l.x - 170 * s, ST.y + l.y - 330 * s, 340 * s, 450 * s], uU: [-170, -330, 340, 450], uUp: 1, uAl: l.o, ...toolPose(tool, l.h) }); E.plain(); }
    };
    const drawDust = (L) => {
      if (!L || !L.length) return;
      const A = new Float32Array(L.length * 48); let n = 0;
      L.forEach((p) => { const e = p.big ? 0 : 1 / px, u = p.r + e, v = p.r * p.q + e, c = Math.cos(p.w), s = Math.sin(p.w); for (const i of [0, 1, 2, 2, 1, 3]) { const a = i & 1 ? 1 : -1, b = i & 2 ? 1 : -1; A.set([p.x + a * u * c - b * v * s, p.y + a * u * s + b * v * c, a * u / p.r, b * v / (p.r * p.q), p.a, p.big, p.hot, Math.max(.5, p.r * p.q * px)], n); n += 8; } });
      E.over(); gl.disable(gl.CULL_FACE); gl.bindBuffer(gl.ARRAY_BUFFER, dust.b); gl.bufferData(gl.ARRAY_BUFFER, A, gl.DYNAMIC_DRAW); E.set(dust.p, { uR: screen, uBa: tone.dust.ball, uGr: tone.dust.grain, uHi: tone.dust.hot }); [0, 1].forEach((i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); }); gl.disableVertexAttribArray(2); gl.drawArrays(gl.TRIANGLES, 0, n / 8);
    };

    /* 书一动不动的那几段：画一次，从屏幕上抄成一张整图，之后只贴图，再画会动的那几样 */
    const held = new Map(), draw = (q) => { if (o.backdrop) o.backdrop(gl); return shoot(E, B, F, { ...X.REST, ...q }); };
    const still = (key, q) => {
      const h = held.get(key);
      if (h && !o.backdrop) { gl.viewport(0, 0, ...E.size); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); E.quad(h.t, E.size, [0, 0, ...E.size]); return h.r; }
      const r = draw(q); if (o.backdrop) return r;
      const t = E.blank(1, 1); E.bind(0, t); gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, ...E.size, 0); held.forEach((v) => E.drop(v.t)); held.clear(); held.set(key, { t, r }); return r;
    };
    const flat = { t: TOP, k: 0 }, { calm } = X; // calm：清点那一段从几点起书就不动了
    const fell = (t) => (t == null || t === Infinity ? done : lying(things, t));
    const scene = (name, t, { at, first, items } = {}) => {
      if (name === 'pass') { if (t < PASS.open[0]) { const c = fallCam(t, Z, F); draw({ ...X.open(0), ...c }); return; } draw(X.open(t)); drawDust(X.dust && X.dust('pass', t, B)); return; }
      if (name === 'press') {
        const p = pressing(t); if (t < PRESS.hit) still('wait', X.press(t, p.o, p.g, B)); else if (t < SETTLED) draw(X.press(t, p.o, p.g, B)); else draw({});
        drawTool(p); drawDust(X.dust && X.dust('press', t, B)); return;
      }
      if (name === 'tally') { const q = X.tune('tally', t, { leaf: turning(t, H) }, B); if (t < calm) { draw({ ...q, lay: lying(things, t) }); return; } const r = still('tally', { leaf: flat }); E.over(); E.bind(1, E.fo); r.bits(1, { ...r.lo, uLf: [TOP * RAD, 0, 1, 0], uF: [-1, 1, 0], uF_low: 0, uA: new Float32Array(8), uO: NIL }, 1, -1, lying(things, t)); r.bits(1, r.lo, 0, 1, lying(things, t)); return; }
      if (t >= HOME.gone) { gl.clearColor(.02, .02, .02, 1); gl.clear(gl.COLOR_BUFFER_BIT); return; }
      const c = closing(t, Z, F, at, first); draw(X.tune('home', t, { ...c, lay: c.a < 120 ? fell(items) : null }, B));
    };
    let done = lying(things, 1e9);
    // 清点那一页的东西重排：备好了才换，旧的放掉。paint() 换那一页的纸
    const again = async (paint) => { B.held = []; try { await paint(); const was = await lay(); done = lying(things, 1e9); was.forEach((q) => E.drop(q.t)); return done; } finally { B.held.forEach((c) => { c.width = c.height = 1; }); B.held = null; } };
    return {
      Z, F, again, cues: { pass: [[PASS.land, 'slam'], ...X.cues], press: [[PRESS.hit, 'slam']] }, scene,
      shot: (p) => { draw({ a: p.a, low: p.low, leaves: p.leaves, cast: p.cast, shade: p.shade, glow: p.glow, hide: p.hide && (p.hide.id || p.hide), lay: fell(p.items) }); },
      get things() { return [...B.cards.filter((c) => c.id).map((c) => ({ id: c.id, s: 0, up: 1, x: c.x - W / 2, y: -c.y, w: c.w, h: c.h, rz: c.r / RAD, z: c.print ? 0 : 2, name: c.name })), ...bag.filter((q) => !q.of).map((q) => { const [x, y] = spot(q); return { id: q.id, s: 1, up: q.up, x, y, w: q.w, h: q.h, rz: q.rot, z: 0, name: q.kind === 'die' ? `掷出 ${trip.dice[q.n].n}` : q.kind === 'snap' ? '拍的照片' : tone.stub.name }; })]; },
      lift: async (id) => { const c = B.cards.find((q) => q.id === id), q = c || bag.find((n) => n.id === id); if (!q) return null; const D = Math.min(1000 / q.w, MAX_SIDE / Math.max(q.w, q.h)); return { canvas: c ? c.big(D) : art[q.kind](q, D), w: q.w, h: q.h }; },
      off: () => { E.off(); if (dust) gl.deleteBuffer(dust.b); },
    };
  }
}

module.exports = { book, device, layout, falling, pressing, closing, turning, lying, ticket, slope, seg, LIB, FALL, TOP, SPAN, tool: { FOOT, slab: slabOf, lathe, wood, brass, ns, fb }, print: { photo, stick } };
