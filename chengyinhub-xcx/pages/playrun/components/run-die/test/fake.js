/* 测试用的假钟和假显卡：显卡只数东西建了几个、拆了几个 */
function clock() { let t = 0, id = 0; const q = new Map(); return {now: () => t, raf(f) { q.set(++id, f); return id; }, caf(i) { q.delete(i); }, get pending() { return q.size; }, run(ms) { t += ms; const a = [...q.values()]; q.clear(); a.forEach(f => f(t)); }}; }
function canvas() {
  const live = {}, n = k => live[k] = (live[k] || 0), C = {FLOAT: 1, FLOAT_VEC2: 2, FLOAT_VEC3: 3, FLOAT_VEC4: 4, FLOAT_MAT4: 5, FLOAT_MAT3: 6, SAMPLER_2D: 7}; let id = 0;
  const gl = new Proxy({}, {get(o, k) {
    if (k in C) return C[k]; let m;
    if (typeof k === 'string' && (m = /^create(\w+)$/.exec(k))) return () => { n(m[1]); live[m[1]]++; return {id: ++id}; };
    if (typeof k === 'string' && (m = /^delete(\w+)$/.exec(k))) return () => { live[m[1]]--; };
    if (k === 'isContextLost') return () => !!me.lost; if (k === 'getExtension') return () => ({}); if (k === 'getShaderParameter') return () => true; if (k === 'getError') return () => 0;
    if (k === 'getProgramParameter') return (p, a) => a === 'LINK_STATUS' ? true : a === 'ACTIVE_UNIFORMS' ? 0 : 0;
    return /^[A-Z_0-9]+$/.test(String(k)) ? k : () => 0;
  }});
  const me = {width: 0, height: 0, live, lost: false, getContext: () => gl};
  return me;
}
module.exports = {clock, canvas};
