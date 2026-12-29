// 句号多选。圆不拨了：点一下就亮着，再点一下灭掉。按了外壳的按钮才算交。
// 对：亮着的几颗并成一颗，再胀破屏幕，后面接单选那一套。错：一起瘪一下、灭掉，一颗都不退场，也不说是哪颗。
const { mix, clamp, ease } = require('../../q-kit/u.js');
const { breath, land } = require('../../q-kit/still.js');
const { opt } = require('./type.js');

const { io } = ease;
const CX = 195;
const HOLD = 0.62;
const MERGE = 0.62;
const BAD = 1.2;
const SHOW = 1.6;
const DARK = '#1c1a18';   /* ds-ok 画布里的材料色 */

/** 亮着是什么颜色：星尘是一盏灯的黄，末世是灯泡的白 */
function lamp(S) { return { b: S.mat === 'survival' ? '#ffe14a' : '#f2b63c', f: DARK }; }   /* ds-ok 画布里的材料色 */

// g 是 Dot 的状态；api = {set, flash, shows, poster, swap, arrange, run, emit, find}
function many(g, o, api) {
  const { S } = g;
  const still = !!o.reduced;
  const m = { state: '', t: 0, busy: false, lost: false, demo: null };
  let verdict = null;
  let label = '';
  let turn = 0;
  let early = false;
  g.o.forEach((q) => { q.on = false; q.lit = 0; });

  const lit = () => g.o.filter((q) => q.on);
  function tell() {
    const s = m.state || (g.ph !== 'play' && g.ph !== 'in') || !lit().length ? '' : m.lost ? '重试' : '提交';
    if (s !== label) { label = s; api.emit('ready', s); }
  }
  const wake = () => { m.busy = true; g.moving = true; };
  const closed = () => m.state || (g.ph !== 'play' && g.ph !== 'in');
  const name = (L) => L.map((q) => q.t).join('、');

  m.down = (p) => {
    api.shows.touch();
    m.demo = null;
    early = false;
    if (closed() || g.held) return false;
    const q = api.find(p);
    if (!q) return false;
    if (g.ph === 'in') api.set('play');
    g.held = q;
    g.at = false;
    g.to = 0;
    m.p = p;
    wake();
    api.emit('busy', true);
    return true;
  };
  m.move = (p) => { if (g.held && Math.hypot(p[0] - m.p[0], p[1] - m.p[1]) > 34) m.up(true); };
  m.up = (cancel) => {
    const q = g.held;
    if (!q) return;
    g.held = null;
    api.emit('busy', false);
    wake();
    if (!cancel) toggle(q);
  };
  function toggle(q) {
    api.shows.touch();
    if (o.data.multi === 'one') g.o.forEach(r => { if (r !== q) { r.on = false; r.lit = 0; } });
    q.on = !q.on;
    q.s.v = q.on ? 3.4 : -2.6;
    m.lost = m.lost && q.on;
    wake();
    if (still) q.lit = q.on ? 1 : 0;
    api.emit('feel', q.on ? 'snap' : 'touch');
    tell();
  }
  m.tap = (i) => { const q = g.o[i]; if (!q || closed() || g.held) return; m.demo = null; early = false; if (g.ph === 'in') api.set('play'); toggle(q); };
  m.demoGo = () => {
    if (g.ph === 'in') { early = true; return true; }
    if (closed() || g.held || m.demo || still || !api.shows.can()) return false;
    const L = g.o.filter((q) => !q.on);
    if (!L.length) return false;
    api.shows.did();
    m.demo = { q: L[turn++ % L.length], t: 0 };
    wake();
    return true;
  };
  m.nudge = () => {
    if (closed() || g.held || m.demo || still) return false;
    const L = g.o.filter((q) => !q.on);
    if (!L.length) return false;
    m.demo = { q: L[turn++ % L.length], t: 0 };
    wake();
    return true;
  };
  m.submit = () => {
    if (closed() || !lit().length) return;
    m.demo = null; g.held = null; verdict = null; m.lost = false; api.shows.done();
    m.state = 'hold'; m.t = 0;
    wake();
    tell();
    api.emit('feel', 'snap');
    api.emit('answer', { indexes: lit().map((q) => q.i) });
  };
  m.receipt = (r, phase) => {
    if (!r) return;
    const news = r.seq > g.seq;
    const lost = r.fail > g.fail;
    g.seq = Math.max(g.seq, r.seq);
    g.fail = Math.max(g.fail, r.fail);
    const over = ['hit', 'good', 'done'].indexOf(g.ph) >= 0 || m.state === 'win';
    if (r.all && !over) {
      const L = r.picks || [];
      if (L.length) g.o.forEach((q) => { q.on = L.indexOf(q.id) >= 0; });
      judged({ ok: true });
    } else if (news && !r.all) judged({ ok: false, text: r.text || '', over: r.over, answers: r.answers || [] });
    else if (m.state === 'hold' && !verdict && (lost || phase === 'play' || phase === 'off')) { m.state = ''; m.lost = true; api.shows.touch(); wake(); tell(); } else if (!r.all && r.text && g.lay.say && g.said !== r.text && g.said !== undefined && !m.state) { g.said = r.text; api.swap(api.arrange(r.text, 0, true)); wake(); }
  };
  function judged(v) {
    g.held = null; m.demo = null;
    if (m.state !== 'hold') { m.state = 'hold'; m.t = HOLD; if (g.ph === 'in') api.set('play'); }
    verdict = v;
    wake();
    tell();
    if (still) api.run(() => !m.state || g.ph === 'done');
  }
  // 几颗并成的那一颗，接下来当成单选里选中的那颗
  function merged(L) {
    const t = name(L);
    const r = Math.min(g.r * 1.5, 150);
    return { i: -1, id: '', t, s: { x: 1, v: 0 }, sw: 0, dead: false, on: true, lit: 0, at: [CX, g.C, r], f: opt(S, t, r * 1.46, r * 1.2, 40, 9.5) };
  }
  m.final = (ids) => { const L = g.o.filter((q) => (ids || []).indexOf(q.id) >= 0); return merged(L.length ? L : g.o.slice(0, 1)); };
  // 并到一起的时候字先淡掉，不叠成一团
  m.ink = () => (m.state === 'win' ? 1 - clamp(m.t / 0.28) : 1);
  m.pos = (q, p) => {
    if (q.at) return q.at;
    let [x, y, r] = p;
    if (m.state === 'win' && q.on) { const u = io(clamp(m.t / MERGE)); x = mix(x, CX, u); y = mix(y, g.C, u); r = mix(r, Math.min(g.r * 1.5, 150), u); } else if (m.state === 'win') r *= 1 - io(clamp(m.t / 0.4));
    if (q.on && !still && (m.state === 'hold' || m.state === 'win')) r *= 1 - 0.05 * (m.state === 'hold' ? land(m.t) : 1 - io(clamp(m.t / MERGE)));   // 交了：按下去一点，停住
    return [x, y, r];
  };

  m.step = (dt) => {
    m.t += dt;
    let on = false;
    if (g.ph === 'play' && early) { early = false; m.demoGo(); }
    if (m.demo) { m.demo.t += dt; if (m.demo.t > 1.1) m.demo = null; on = true; }
    g.breath = m.state === 'hold' && !still ? breath(m.t) : null;
    if (m.state === 'hold') {
      on = true;
      if (verdict && m.t >= (still ? 0.05 : HOLD)) {
        const v = verdict;
        m.t = 0;
        if (S.card && (S.miss || !v.ok)) {
          S.miss = !v.ok;
          api.emit('tone', 0);
        }
        if (v.ok) m.state = 'win';
        else {
          m.state = 'bad';
          m.v = v;
          lit().forEach((q) => { q.on = false; q.s.v = -7; });
          g.said = v.text;
          api.swap(api.arrange(v.text, 0, true), 0.3);
          g.hs.v = -5;
          api.flash();
          api.emit('feel', 'wrong');
        }
        verdict = null;
      }
    } else if (m.state === 'bad') {
      on = true;
      if (m.t > (still ? 0.05 : BAD)) {
        const key = m.v.over ? g.o.filter((q) => m.v.answers.indexOf(q.id) >= 0) : [];
        m.t = 0;
        if (key.length) { m.state = 'show'; key.forEach((q) => { q.on = true; q.s.v = 3; }); } else { m.state = m.v.over ? 'end' : ''; api.emit('settle', { seq: g.seq }); }
      }
    } else if (m.state === 'show') {
      on = true;
      if (m.t > SHOW) { m.state = 'end'; api.emit('settle', { seq: g.seq }); }
    } else if (m.state === 'win') {
      on = true;
      if (m.t > (still ? 0.02 : MERGE)) {
        const pk = merged(lit());
        m.state = 'gone';
        g.o.forEach((q) => { q.dead = true; q.p0 = [CX, g.C, 0, 10]; });
        g.pk = pk;
        g.o0 = pk.at.slice();
        api.poster();
        api.set('hit');
      }
    }
    g.o.forEach((q) => {
      const d = m.demo && m.demo.q === q ? Math.sin(Math.PI * clamp(m.demo.t / 1.1)) * 0.62 : 0;
      const to = m.state === 'win' ? 0 : q.on ? 1 : d;
      const k = still ? 1 : 1 - Math.exp(-dt * (m.state === 'win' ? 7 : 13));
      q.lit += (to - q.lit) * k;
      if (Math.abs(to - q.lit) < 0.004) q.lit = to; else on = true;
    });
    m.busy = on;
  };
  m.tell = tell;
  return m;
}

module.exports = { many, lamp };
