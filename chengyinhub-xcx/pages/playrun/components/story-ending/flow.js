/* 结局的先后和计时。纯状态机：时间由外面传进来，事件从返回值里拿。
   写完那句 → 停一下 → 自己带到最后一屏 → 一句一句出来 → 能点「收下」。从头到能点 ≤ 4 秒。 */
const HINT_MS = 5000;     // 五秒没碰，再示范一次
const REST_MS = 600;      // 到底以后停过这么久，再往上推一下也算收下（原型 way）
const LINE_IN = 420;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function timeline(o) {
  const n = o.chars || 0, m = o.lines || 0;
  if (o.reduced) return { lead: 0, write: 0, hold: 1800, drift: 0, line: Array(m).fill(0), take: 0, ready: 0 };
  const lead = 120, write = n ? clamp(n * 75, 600, 1400) : 0, drift = 600, from = o.solo ? 340 : 80   /* 那句话退干净了，下一屏的字才出来 */;
  const line = Array.from({ length: m }, (_, i) => from + i * 160);
  const take = (m ? line[m - 1] : from) + 200;
  return { lead, write, hold: 650, drift, line, take, ready: take + 300 };
}

/* o = { tl, solo, last, still } → 一次演出。每个动作返回事件名数组：drift done memento */
function create(o) {
  const tl = o.tl, s = { at: '', cut: false, ready: false, took: false, user: false, hint: 0, wrote: false };
  let t0 = 0, leaveAt = null, readyAt = null, hintAt = null;
  const end = o.last ? 'last' : 'gone';

  const settle = (now, out) => { s.ready = true; readyAt = now; hintAt = o.last ? now + 300 : null; out.push('done'); };
  function leave(now, out) {
    s.at = end; leaveAt = null; hintAt = null;
    if (s.ready) { hintAt = now + HINT_MS; return; }
    out.push('drift');
    readyAt = now + (o.last ? tl.ready : tl.drift);
  }
  function finish(now, out) {
    if (s.at === 'solo') leave(now, out);
    s.cut = true; s.wrote = true;
    if (!s.ready) settle(now, out);
  }
  return {
    s,
    start(now) {
      const out = [];
      t0 = now;
      if (o.still) { s.at = end; s.cut = true; s.wrote = true; settle(now, out); return out; }
      if (o.solo) { s.at = 'solo'; leaveAt = now + tl.lead + tl.write + tl.hold; } else { s.at = end; readyAt = now + (o.last ? tl.ready : 0); }
      return out.concat(this.tick(now));
    },
    tick(now) {
      const out = [];
      if (s.at === 'solo' && leaveAt !== null && now >= leaveAt) leave(now, out);
      if (s.at === end && !s.ready && readyAt !== null && now >= readyAt) settle(now, out);
      if (hintAt !== null && now >= hintAt && !s.took) { s.hint++; hintAt = now + HINT_MS; }
      return out;
    },
    /* 下一次要看表的时刻；没有就是 null */
    due() {
      const a = [s.at === 'solo' ? leaveAt : null, s.at === end && !s.ready ? readyAt : null, s.took ? null : hintAt].filter((v) => v !== null);
      return a.length ? Math.min.apply(null, a) : null;
    },
    /* 写到哪里 0→1 */
    ink(now) { return s.wrote || !tl.write ? 1 : clamp((now - t0 - tl.lead) / tl.write, 0, 1); },
    /* 手碰到了：自己不再往下带，以玩家为准 */
    touch(now) { if (s.at === 'solo') { leaveAt = null; } s.user = true; if (s.at === 'solo' || s.ready) hintAt = now + HINT_MS; return []; },
    tap(now) { const out = []; if (!s.ready || s.at === 'solo') finish(now, out); return out; },
    swipe(up, now) {
      const out = [];
      if (up && s.at === 'solo') leave(now, out);
      else if (up && s.at === 'last' && s.ready && now - readyAt > REST_MS) return this.take(now);
      else if (!up && s.at === 'last' && o.solo && s.ready) { s.at = 'solo'; s.cut = true; s.wrote = true; hintAt = now + HINT_MS; }
      return out;
    },
    take(now) {
      const out = [];
      if (s.took || !o.last) return out;
      if (!s.ready) finish(now, out);
      s.took = true; hintAt = null; out.push('memento');
      return out;
    },
  };
}

module.exports = { HINT_MS, REST_MS, LINE_IN, timeline, create };
