/* 脚边、骰子边上扬起来的一小撮。照原型 play3d.js 的 puff。画在骰子那块画布里，没有 WebGL 就没有。 */
'use strict';
const VS = 'attribute vec4 p;uniform mat4 vp;uniform float k;varying float a;void main(){a=p.w;gl_Position=vp*vec4(p.xyz,1.);gl_PointSize=k*(1.4-p.w*.6)/gl_Position.w;}';
const FS = 'precision mediump float;varying float a;uniform vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,(1.-smoothstep(.1,1.,d))*a*.55);}';
const TONE = { stardust: [0.55, 0.6, 0.8], paper: [0.91, 0.86, 0.73], survival: [0.85, 0.9, 0.96], cyber: [0.3, 0.36, 0.46] };
function puffs(S) {
  const pr = S.gl && S.program(VS, FS); if (!pr) return { add() {}, free() {} };
  const mesh = S.mesh({ attrs: { p: [new Float32Array(4), 4] }, mode: S.gl.POINTS, dynamic: true }), list = []; let k = 0;
  const L = S.add({
    z: 3, step(dt) { for (let i = list.length - 1; i >= 0; i--) { const q = list[i]; q.t += dt; if (q.t > 0.7) { list.splice(i, 1); continue; } q.x += q.v[0] * dt; q.y += q.v[1] * dt; q.z += q.v[2] * dt; q.v[1] -= 3 * dt; } },
    draw(gl, view) { if (!list.length) return; const d = new Float32Array(list.length * 4); list.forEach((q, i) => d.set([q.x, q.y, q.z, 1 - q.t / 0.7], i * 4)); mesh.data('p', d); S.state('mix', false, false); mesh.draw(pr.use().set({ vp: view.matrix(), k: view.f * 2.4 * (S.dpr || 1), c: TONE[S.look] || TONE.stardust })); },
    free() {}
  });
  const r = () => { k = (k * 16807 + 11) % 2147483647; return k / 2147483647; }; k = 77;
  return { add(x, z, n) { for (let i = 0; i < n; i++) list.push({ x: x + (r() - 0.5) * 1.5, y: 0.3, z: z + r() - 0.5, v: [(r() - 0.5) * 5, 1.5 + r() * 2.4, (r() - 0.5) * 4], t: 0 }); }, free() { S.remove(L); mesh.free(); } };
}
module.exports = { puffs };
