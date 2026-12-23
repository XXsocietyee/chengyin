/* 假时钟：定时器、动画帧、日期都归它管，几秒的戏几毫秒跑完，而且每次一样。 */
class Clock {
  constructor(step = 16) { this.now = 1e6; this.step = step; this.q = new Map(); this.id = 1; this.errors = []; this.onTick = []; }
  set(fn, ms, every, args = [], raf) { const id = this.id++; this.q.set(id, { id, fn, at: this.now + Math.max(0, +ms || 0), every, args, raf }); return id; }
  count(kind) { return [...this.q.values()].filter(t => !t.own && (kind === 'raf' ? t.raf : kind === 'timer' ? !t.raf : true)).length; }
  async drain() { for (let i = 0; i < 6; i++) await null; }
  run(t) { try { t.fn(...(t.raf ? [this.now - 1e6] : t.args)); } catch (e) { this.errors.push(e); } }
  async tick(ms = this.step) {
    const end = this.now + ms;
    for (let guard = 0; guard < 5000; guard++) {
      let n = null; for (const t of this.q.values()) if (t.at <= end && (!n || t.at < n.at || t.at === n.at && t.id < n.id)) n = t;
      if (!n) break;
      this.now = Math.max(this.now, n.at);
      if (n.every != null) n.at = this.now + Math.max(4, n.every); else this.q.delete(n.id);
      this.run(n); await this.drain();
    }
    this.now = end; await this.drain(); for (const f of this.onTick) f(this.now);
  }
  async wait(ms) { for (let left = ms; left > 0; left -= this.step) await this.tick(Math.min(left, this.step)); }
  /* 一直等到 fn 说行，或者超时 */
  async until(fn, max = 8000) { for (let t = 0; t <= max; t += this.step) { if (fn()) return t; await this.tick(); } return -1; }
  own(fn, ms) { const id = this.set(fn, ms); this.q.get(id).own = 1; return id; }
  globals() {
    const c = this, D = class extends Date { constructor(...a) { a.length ? super(...a) : super(c.now); } static now() { return c.now; } };
    return {
      setTimeout: (f, ms, ...a) => c.set(f, ms, null, a), clearTimeout: id => { c.q.delete(id); }, clearInterval: id => { c.q.delete(id); },
      setInterval: (f, ms, ...a) => c.set(f, ms, ms || 0, a), Date: D, performance: { now: () => c.now - 1e6 },
      requestAnimationFrame: f => c.set(f, 16, null, [], 1), cancelAnimationFrame: id => { c.q.delete(id); }
    };
  }
}
module.exports = { Clock };
