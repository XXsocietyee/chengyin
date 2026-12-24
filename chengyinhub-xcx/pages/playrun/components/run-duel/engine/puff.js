/* 脚边、骰子边上扬起来的一小撮。照原型 play3d.js 的 puff。画在骰子那块画布里，没有 WebGL 就没有。 */
'use strict';
const VS = 'attribute vec4 p;uniform mat4 vp;uniform float k;varying float a;void main(){a=clamp(.7-p.w*1.2,0.,1.);gl_Position=vp*vec4(p.xyz,1.);gl_PointSize=k*(.8+p.w*2.6)/gl_Position.w;}';
const FS = 'precision mediump float;varying float a;uniform vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,(d<.35?mix(1.,.55,d/.35):mix(.55,0.,clamp((d-.35)/.65,0.,1.)))*a);}';
/* tone：地面的亮处 [r,g,b]，0～255，尘是从地上扬起来的 */
function puffs(S, tone) {
  const c = tone.map(v => v / 255);
  const pr = S.gl && S.program(VS, FS); if (!pr) return { add() {}, free() {} };
  const mesh = S.mesh({ attrs: { p: [new Float32Array(4), 4] }, mode: S.gl.POINTS, dynamic: true }), list = []; let k = 0;
  const L = S.add({
    z: 3, step(dt) { for (let i = list.length - 1; i >= 0; i--) { const q = list[i]; q.t += dt; if (q.t > 0.6) { list.splice(i, 1); continue; } q.v[1] -= 7 * dt; q.x += q.v[0] * dt; q.y = Math.max(0.2, q.y + q.v[1] * dt); q.z += q.v[2] * dt; } },
    draw(gl, view) { if (!list.length) return; const d = new Float32Array(list.length * 4); list.forEach((q, i) => d.set([q.x, q.y, q.z, q.t], i * 4)); mesh.data('p', d); S.state('mix', false, false); mesh.draw(pr.use().set({ vp: view.matrix(), k: view.f * (S.dpr || 1), c })); },
    free() {}
  });
  const r = () => { k = (k * 16807 + 11) % 2147483647; return k / 2147483647; }; k = 77;
  return { add(x, z, n) { for (let i = 0; i < n; i++) list.push({ x: x + (r() - 0.5) * 1.5, y: 0.3, z: z + r() - 0.5, v: [(r() - 0.5) * 5, 1.5 + r() * 2.4, (r() - 0.5) * 4], t: 0 }); }, free() { S.remove(L); mesh.free(); } };
}
/* ---------- 砸地溅起来的：月砂、纸屑、锈渣、水点。怎么飞、多少颗在 thud.js，这里只画。
   一次画完：前一半是地上的小影子，后一半是颗粒，都受同一个光，没有一颗自己发光。和网页 thud.js 是同一段着色器 ---------- */
const { pool, POOL } = require('./thud.js'), { DIR } = require('../../run-die/engine/shadow.js');
const TV = 'attribute vec3 p;attribute vec4 a,b;uniform mat4 vp;uniform float k;uniform vec3 low;varying vec4 v;varying vec3 c;varying float ro,pz;void main(){gl_Position=vp*vec4(p,1.);v=vec4(a.x,a.y,b.x,b.y);ro=b.z;float s=max(1.5,a.w*(a.x>2.5&&a.x<3.5?1.+b.x*2.2:1.)*k/gl_Position.w);gl_PointSize=s;pz=2./s;c=low;}';
const TF = `precision highp float;varying vec4 v;varying vec3 c;varying float ro;uniform vec2 lt;uniform vec3 key;uniform float lite;varying float pz;
float H(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
void main(){vec2 p=(gl_PointCoord-.5)*2.;p.y=-p.y;float k=v.x,al=v.y,A=0.;vec3 C=c;float px=pz;
if(k>8.5){float d=length(p*vec2(1.,2.4));A=(1.-smoothstep(.25,1.,d))*al;gl_FragColor=vec4(c*.10,A);return;}
float s=sin(ro),o=cos(ro);vec2 q=mat2(o,-s,s,o)*p;
if(k<.5){float w=.86+.14*sin(atan(q.y,q.x)*3.+ro*5.),d=length(p)/w;A=1.-smoothstep(1.-px*1.5,1.,d);C=c*v.w*mix(.45+1.9*clamp(dot(p,lt)*.75+.3,0.,1.),.42+.62*clamp(dot(p,lt)*.75+.35,0.,1.),lite)+key*.07*v.w*(1.-lite);}
else if(k<1.5){float f=abs(cos(ro*1.7)),an=atan(q.y,q.x);vec2 e=q/vec2(1.,max(.2,.8*f));float w=.74+.17*sin(an*2.+v.w*40.)+.07*sin(an*3.+v.w*90.)+.025*sin(an*13.+v.w*50.);A=1.-smoothstep(w-px*2.5,w,length(e));float ed=smoothstep(w-.22,w-.04,length(e));C=mix(c*2.1+vec3(.05,.04,.028),min(vec3(1.),c*1.04+.03),lite)*v.w*(.62+.5*f)*(1.+.28*ed*(1.-lite));}
else if(k<2.5){float d=max(max(dot(q,vec2(0.,-1.))*1.5,dot(q,vec2(.86,.5))*1.25),dot(q,vec2(-.80,.6))*1.4);A=1.-smoothstep(.9-px*2.,.9,d);float fa=step(q.x*.7,q.y);C=mix(vec3(.30,.145,.075),vec3(.17,.155,.145),step(1.05,v.w))*v.w*(.45+1.35*fa)*mix(1.25,1.,lite)+c*.35*fa;}
else if(k<3.5){vec2 e=vec2(q.x,q.y*(1.+v.z*4.4));e.y*=1.+.35*q.x;float d=length(e),b=clamp(dot(p,lt)*.8+.45,0.,1.);A=(1.-smoothstep(.55,1.,d))*(.42+.52*b*b);C=mix(c*.6,mix(c*2.,key,.62),b)*v.w+key*(1.-smoothstep(.0,.3,length(e-lt*.3)))*.8;}
else{float d=length(p);A=exp(-d*d*3.2)*(1.-smoothstep(.7,1.,d))*.42;C=c*mix(1.4,1.03,lite)+vec3(.03)*(1.-lite);}
gl_FragColor=vec4(C,clamp(A*al,0.,1.));}`;
const NAME = { stardust: 'sand', paper: 'scrap', survival: 'rust', cyber: 'drop' }, KEY = { stardust: [0.8, 0.89, 1], paper: [1, 0.91, 0.78], survival: [1, 0.84, 0.67], cyber: [0.66, 0.83, 1] };
/* 真的地面图上量的：同一套里，地面比「地面的亮处」暗几成。[深底, 白底] */
const DEEP = { stardust: [0.75, 0.8], paper: [0.55, 0.96], survival: [0.9, 0.55], cyber: [0.8, 0.7] };
/* low：地面的亮处 0～255；pal 哪种配色 */
function thuds(S, look, tone, pal) {
  const deep = (DEEP[look] || DEEP.stardust)[pal === 'white' ? 1 : 0], low = tone.map(v => v * deep);
  const pr = S.gl && S.program(TV, TF), P = pool(77), none = { P, hit: () => 0, calm() {}, free() {} }; if (!pr) return none;
  const F = P.F, D = P.d, dir = DIR[look] || DIR.stardust, name = NAME[look] || 'sand', c = low.map(v => v / 255), lite = clamp(((0.3 * low[0] + 0.59 * low[1] + 0.11 * low[2]) / 255 - 0.42) * 6), h0 = Math.hypot(dir[0] * 0.75, 0.66), lt = [-dir[0] * 0.75 / h0, 0.66 / h0];
  const p = new Float32Array(POOL * 6), a = new Float32Array(POOL * 8), b = new Float32Array(POOL * 8), mesh = S.mesh({ attrs: { p: [p, 3], a: [a, 4], b: [b, 4] }, mode: S.gl.POINTS, dynamic: true });
  const L = S.add({
    z: 3, step(dt) { if (P.n) P.step(dt); }, free() {},
    draw(gl, view) {
      const n = P.n; if (!n) return;
      for (let i = 0; i < n; i++) {
        const q = i * F, y = D[q + 1], z = D[q + 8], k = D[q + 10], al = P.alpha(i), h = y / 2; let j = i * 3, r = i * 4;
        p[j] = D[q] + dir[0] * y * 0.4; p[j + 1] = 0.05; p[j + 2] = D[q + 2] + dir[1] * y * 0.4; a[r] = 9; a[r + 1] = k === 4 ? 0 : al * (k === 3 ? 0.3 : 0.55) / (1 + h * 2.2); a[r + 3] = z * (1.5 + h * 1.2);
        j += n * 3; r += n * 4; p[j] = D[q]; p[j + 1] = y + z * 0.5; p[j + 2] = D[q + 2]; a[r] = k; a[r + 1] = al; a[r + 3] = z * (k === 4 ? 1 + D[q + 6] * 2.6 : 1);
        b[r] = k === 3 ? Math.min(1, Math.hypot(D[q + 3], D[q + 4]) / 14) : 0; b[r + 1] = D[q + 9]; b[r + 2] = k === 3 ? Math.atan2(D[q + 4], D[q + 3]) : D[q + 11];
      }
      mesh.data('p', p.subarray(0, n * 6)); mesh.data('a', a.subarray(0, n * 8)); mesh.data('b', b.subarray(0, n * 8)); S.state('mix', true, false);
      mesh.draw(pr.use().set({ vp: view.matrix(), k: view.f * (S.dpr || 1), low: c, lt, key: KEY[look] || KEY.stardust, lite }));
    }
  });
  return { P, hit: q => P.hit(name, q.i, q.k, q.x, q.z, q.R || 2.05, name === 'rust' ? q.wet || 0 : 0), calm: () => P.calm(), free() { S.remove(L); mesh.free(); } };
}
const clamp = v => Math.max(0, Math.min(1, v));
module.exports = { puffs, thuds };
