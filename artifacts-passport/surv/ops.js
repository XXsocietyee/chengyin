// 照着色器的字数每个像素要算几下：循环摊开、函数一层层展开、分支都当走到。标量算一下，vec2 三四按宽度算。只是照算，不是量
//   node ops.js
const path = require('path'), { FS } = require(path.resolve(__dirname, '../../chengyinhub-xcx/pages/playrun/components/run-passport/survival-gl.js'));
const BUILT = { texture2D: 4, sin: 4, cos: 4, exp: 4, pow: 8, atan: 12, sqrt: 2, length: 4, normalize: 6, dot: 3, mix: 6, smoothstep: 7, clamp: 2, fract: 2, floor: 1, mod: 4, abs: 0, min: 1, max: 1, step: 1, sign: 1, distance: 5, dFdx: 1, dFdy: 1, fwidth: 2 };
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^#.*$/gm, '');
const block = (s, i) => { let d = 0, j = i; do { if (s[j] === '{') d += 1; if (s[j] === '}') d -= 1; j += 1; } while (d); return j; };
function count(src) {
  const s = strip(src), fn = {}, re = /\b(?:float|vec[234]|void)\s+(\w+)\s*\(([^)]*)\)\s*\{/g; let m;
  while ((m = re.exec(s))) { const e = block(s, m.index + m[0].length - 1); fn[m[1]] = s.slice(m.index + m[0].length, e - 1); re.lastIndex = e; }
  const memo = {}, body = (t) => {
    let n = 0, k; const loop = /for\(int (\w+)=(-?\d+);\1<(\d+);\1\+\+\)/g; let rest = t;
    while ((k = loop.exec(rest))) { const a = k.index + k[0].length, e = rest[a] === '{' ? block(rest, a) : rest.indexOf(';', a) + 1; n += (k[3] - k[2]) * body(rest.slice(a, e)); rest = rest.slice(0, k.index) + rest.slice(e); loop.lastIndex = 0; }
    n += (rest.match(/[-+*/]=?(?![.\d]*[),])/g) || []).length * 1.8;   // 平均宽度按 1.8
    for (const c of rest.matchAll(/\b(\w+)\s*\(/g)) { if (fn[c[1]]) n += call(c[1]); else n += BUILT[c[1]] || 0; }
    return n;
  };
  const call = (f) => (memo[f] == null ? (memo[f] = 0, memo[f] = body(fn[f])) : memo[f]);
  call('main'); return memo;
}
if (require.main === module) for (const k in FS) { const r = count(FS[k]); console.log(k, Math.round(r.main), k === 'desk' ? JSON.stringify(Object.fromEntries(['bg', 'bgd', 'leaf', 'run', 'bead', 'wet', 'specks', 'wave'].map((n) => [n, Math.round(r[n] || 0)]))) : ''); }
module.exports = count;
