'use strict';
// 假的 wx.createWebAudioContext：钟手动走；每一声、每次改音量都记下来，任意一刻算得出还有几声在响
function fake() {
  const F = { made: 0, closed: 0, now: 0, starts: [], outs: [], state: 'running', resumed: 0 };
  const param = (v) => {
    const ev = [], p = { value: v, ev };
    Object.assign(p, {
      setValueAtTime: (x, t) => { ev.push(['set', x, t]); }, linearRampToValueAtTime: (x, t) => { ev.push(['line', x, t]); },
      exponentialRampToValueAtTime: (x, t) => { if (!(x > 0)) throw new RangeError('指数不能到 0'); ev.push(['exp', x, t]); }, cancelScheduledValues: (t) => { for (let i = ev.length - 1; i >= 0; i -= 1) if (ev[i][2] >= t) ev.splice(i, 1); },
    });
    return p;
  };
  const node = (kind, o) => Object.assign({ kind, to: null, connect(x) { this.to = x; return x; }, disconnect() { this.to = null; } }, o);
  const ctx = {
    get currentTime() { return F.now; }, sampleRate: 44100, destination: { kind: 'dest' }, get state() { return F.state; },
    resume() { F.resumed += 1; return Promise.reject(new Error('不让响')); }, close() { F.closed += 1; return Promise.reject(new Error('关不掉')); },
    createGain: () => node('gain', { gain: param(1) }), createBiquadFilter: () => node('filter', { frequency: param(0), Q: param(1) }),
    createBuffer: (c, n) => ({ data: new Float32Array(n), getChannelData() { return this.data; } }),
    createOscillator: () => node('osc', { frequency: param(440), start(t) { F.starts.push({ at: t, osc: this }); }, stop(t) { this.end = t; } }),
    createBufferSource: () => node('sand', { start(t) { F.starts.push({ at: t, osc: this }); }, stop(t) { this.end = t; } }),
  };
  F.wx = { createWebAudioContext() { F.made += 1; return ctx; } };
  // 顺着线找到最后那个总音量，同一个总音量算一声
  const outOf = (n) => { while (n.to && n.to.kind !== 'dest') n = n.to; return n; };
  /** 一声一行：什么时候起、起音的频率、最响、什么时候没 */
  F.notes = () => {
    const m = new Map();
    F.starts.forEach(({ at, osc }) => {
      const out = osc.out || (osc.out = outOf(osc)), env = osc.env || (osc.env = (() => { let n = osc; while (n.kind !== 'gain') n = n.to; return n.gain; })());
      const v = Math.max(...env.ev.map((e) => e[1])), end = Math.max(...env.ev.map((e) => e[2])), cut = out.gain.ev.filter((e) => e[1] === 0).map((e) => e[2]);
      const q = m.get(out) || { at, hz: osc.kind === 'osc' ? osc.frequency.ev[0][1] : 0, wave: osc.type, v: 0, to: 0 };
      q.v += v; q.to = Math.max(q.to, end); if (cut.length) q.to = Math.min(q.to, ...cut); m.set(out, q);
    });
    return [...m.values()].sort((a, b) => a.at - b.at);
  };
  /** 最挤的那一刻几声 */
  F.most = () => { const L = F.notes(); return Math.max(0, ...L.map((x) => L.filter((y) => y.at <= x.at && y.to > x.at).length)); };
  return F;
}
module.exports = { fake };
