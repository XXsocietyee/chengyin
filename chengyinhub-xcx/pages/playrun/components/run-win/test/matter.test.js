/* 光推开的四套材质（L1-095）：真的把着色器编出来、画一格、比像素。没有浏览器就跳过 */
'use strict';
const test = require('node:test'), A = require('node:assert/strict'), S = require('../engine/shaders.js');
let chromium = null; try { chromium = require('playwright').chromium; } catch (e) { /* 没装 */ }
const cut = (s, a, b) => { const i = s.indexOf(a); return s.slice(i, s.indexOf(b, i)); };
/* 只取「那一圈碰到什么」那一段，正上方往下看：半径 24，画 48×48 个单位 */
const only = k => { const g = S.of(S.GROUND_FS, k); return `precision highp float;\n#define look ${k}\nvarying vec2 v;${cut(g, 'float H(vec2 p)', 'uniform sampler2D')}${cut(g, 'float gon(', 'uniform vec4 ring')}void main(){vec2 q=v*24.;float r=floor(q.y/3.),m=mod(r,2.);vec2 c=vec2((floor(q.x/4.5+m*.5)+.5-m*.5)*4.5,(r+.5)*3.);vec2 o=touch(vec2(14.,1.),seed(q,q),length(q),c);gl_FragColor=vec4(o.x*.5,o.y,0.,1.);}`; };
test('尘圈、剪纸、掀雪、石板：四套各是各的样子，都编得出来', { skip: !chromium && '没有浏览器' }, async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage(), all = [0, 1, 2, 3].flatMap(k => [[S.FULL_VS, S.of(S.GROUND_FS, k), 'g'], [S.FAN_VS, S.of(S.FAN_FS, k)]].concat(k % 2 ? [] : [[S.of(S.DUST_VS, k), S.of(S.DUST_FS, k)]]));
    const [bad, px] = await p.evaluate(([vs, frag, all]) => {
      const N = 192, c = document.createElement('canvas'); c.width = c.height = N; const gl = c.getContext('webgl'), sh = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return gl.getShaderParameter(h, gl.COMPILE_STATUS) ? h : gl.getShaderInfoLog(h); };
      const bad = all.flatMap(q => [sh(gl.VERTEX_SHADER, q[0]), sh(gl.FRAGMENT_SHADER, q[1])]).filter(x => typeof x === 'string'), buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      return [bad, frag.map(f => { const h = sh(gl.FRAGMENT_SHADER, f); if (typeof h === 'string') { bad.push(h); return []; } const g = gl.createProgram(); gl.attachShader(g, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(g, h); gl.linkProgram(g); gl.useProgram(g); const at = gl.getAttribLocation(g, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); const d = new Uint8Array(N * N * 4); gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, d); return Array.from({ length: N * N }, (_, i) => d[i * 4]); })];
    }, [S.FULL_VS, [0, 1, 2, 3].map(only), all]);
    A.deepEqual(bad, []); const mean = a => a.reduce((s, v) => s + v, 0) / a.length; px.forEach((a, k) => A.ok(mean(a) > 6, k + ' 没有光'));
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) A.ok(mean(px[i].map((v, n) => Math.abs(v - px[j][n]))) > 8, `${i} 和 ${j} 一个样`);
    /* 一块石板里面一样亮；尘是碎的，不是匀的一圈 */
    const at = (a, x, z) => a[Math.floor((z + 24) * 4) * 192 + Math.floor((x + 24) * 4)]; let tiles = 0; for (let r = -7; r < 7; r++) { const m = (r % 2 + 2) % 2; for (let c = -4; c < 4; c++) { const x = (c - m * .5) * 4.5, v = [[.5, .5], [4, .5], [.5, 2.5], [4, 2.5]].map(q => at(px[3], x + q[0], r * 3 + q[1])); if (v.every(n => n !== undefined)) { A.ok(Math.max(...v) - Math.min(...v) <= 1, '石板里不匀 ' + v); if (v[0] > 20) tiles++; } } } A.ok(tiles >= 6);
    const ring = [...Array(90).keys()].map(i => at(px[0], Math.cos(i / 14.3) * 13.5, Math.sin(i / 14.3) * 13.5)); A.ok(Math.max(...ring) - Math.min(...ring) > 50, '尘圈太匀');
  } finally { await b.close(); }
});
