'use strict';
/* 要开浏览器真跑的几条 */
const D = require('./data.js'), { find } = require('./static.js'), C = require('./color.js');
const fs = require('fs'), path = require('path');
const P = D.props, S0 = [390, 844], full = { full: true }, part = { before: 200, after: 300, pad: 24 };
const uniq = (l) => [...new Set(l)], show = (l, n) => uniq(l).slice(0, n || 6).join('；') + (uniq(l).length > (n || 6) ? '……共 ' + uniq(l).length + ' 处' : '');
const all = (l) => Promise.all(l);
const isFull = (k) => k === 'story-ending' || k === 'run-card';
const optOf = (k) => (isFull(k) ? full : part);
const sample = { 'story-pic': D.pic(), 'story-echo': D.echo(), 'story-side': D.side(), 'story-ending': D.ending('whole'), 'run-card': D.card(), 'story-die': D.dot() };

/* ---------- 1 接口 ---------- */
const BRIEF = {   // 任务书要求 demo.js 里至少有的样子
  'story-pic': [['未看过', (d) => d && !d.seen], ['已看过', (d) => d && d.seen], ['减弱动态', (d, p) => p.reduced]],
  'story-echo': [['选图题', (d) => d && d.kind === 'image'], ['文字答案', (d) => d && d.kind === 'text' && d.answer], ['写过的话', (d) => d && d.kind === 'said'], ['没有答案', (d) => d && !d.answer && !d.img && !(d.said && d.said.length)]],
  'story-side': [['idle', (d) => d && d.state === 'idle'], ['opening', (d) => d && d.state === 'opening'], ['done', (d) => d && d.state === 'done'], ['下一章', (d) => d && d.way && d.way.kind === 'next'], ['进结局', (d) => d && d.way && d.way.kind === 'end'], ['收尾', (d) => d && d.way && d.way.kind === 'fin']],
  'story-ending': [['圆满', (d) => d && d.version === 'whole'], ['遗憾', (d) => d && d.version === 'regret'], ['没掷过', (d) => d && !d.version], ['没写过话', (d) => d && !(d.said && d.said.text)]],
  'run-card': [0, 1, 2, 3].map((n) => [n + ' 颗骰子', (d) => d && (d.dice || []).length === n]).concat([['没写过话', (d) => d && !(d.said && d.said.text)]]),
  'story-die': [['入口', (d) => d && d.state === 'idle'], ['打开中', (d) => d && d.state === 'opening'], ['赢', (d) => d && d.die && d.die.ok && !d.die.lucky], ['输', (d) => d && d.die && !d.die.ok], ['幸运', (d) => d && d.die && d.die.lucky], ['结尾那颗', (d) => d && d.kind === 'end']],
};
const NEED = { 'story-pic': ['act'], 'story-echo': [], 'story-side': ['act'], 'story-ending': ['act', 'done'], 'run-card': ['act'], 'story-die': ['act'] };
const JUDGE = /\b(?:total|n|sum|point|points|roll)\b\s*(?:>=|>|<|<=)\s*[\w.]*\bneed\b|\bneed\b\s*(?:<=|<|>|>=)\s*[\w.]*\b(?:total|n|sum)\b|\b(?:n|total|roll)\s*===?\s*20\b|\bversion\s*=\s*[^=,;]*\?|\b(?:ok|lucky|won|win)\s*[:=]\s*[^=;,]*(?:>=|<=|\bneed\b)/;

async function api(ctx, c) {
  await all(D.NAMES.map(async (k) => {
    if (!ctx.have(k)) return c.none(k); const src = ctx.src(k);
    const ban = find(src, /\b(?:wx|uni)\s*\.\s*(?:request|uploadFile|connectSocket|vibrate\w*)\b/, (s) => s.demo), judge = find(src, JUDGE, (s) => s.demo);
    c.is(!ban.length, k + ' 源码不发请求、不调震动', '', show(ban)); c.is(!judge.length, k + ' 源码不自己算输赢和版本', '', show(judge));
    const r = await ctx.st.run(S0, (p) => p.evaluate(async ([k, props, o]) => {
      const M = window.MINI; await M.go(k, props, o); const me = M.getComp(); if (!me) return { dead: 1, err: M.err() };
      const T = (x) => { const t = x && typeof x === 'object' && 'type' in x ? x.type : x; return t == null ? 'null' : t.name; }, types = {}; Object.keys(me.$m_spec.properties).forEach((q) => { types[q] = T(me.$m_spec.properties[q]); });
      const out = { types, err: M.err(), demo: null, names: [], wx: [], bad: [] };
      const note = (n) => { M.events().forEach((e) => { out.names.push(e.name); if (e.name === 'act' && !(e.detail && e.detail.type)) out.bad.push(n + ' 的 act 没有 type'); if (e.name === 'feel' && !(e.detail && e.detail.name)) out.bad.push(n + ' 的 feel 没有 name'); }); M.LOG.forEach((e) => { if (e.k === 'wx') out.wx.push(e.name); }); M.err().forEach((e) => out.bad.push(n + '：' + e)); };
      let d = null; try { d = M.requireFrom('pages/playrun/components/' + k)('./demo.js'); } catch (e) { out.demoErr = e.message; }
      if (d && d.states) { out.demo = d.states; for (const n of Object.keys(d.states)) { await M.go(k, d.states[n], o); await M.tick(4200); M.main().slice(0, 3).forEach(M.tapAt); await M.tick(900); await M.settle(); note(n); } }
      for (const v of [null, {}]) { M.open(Object.assign({ name: k, props: Object.assign({}, props, { data: v }) }, o)); await M.settle(); await M.tick(600); M.err().forEach((e) => out.bad.push('data=' + JSON.stringify(v) + '：' + e)); }
      return out;
    }, [k, P({ data: sample[k] }), optOf(k)]));
    if (r.dead) return c.is(false, k + ' 挂得上', show(r.err));
    const miss = ['show', 'look', 'pal', 'run', 'reduced', 'data'].filter((q) => !(q in r.types)), obj = ['run', 'data'].filter((q) => r.types[q] && r.types[q] !== 'null');
    c.is(!miss.length && !obj.length, k + ' 属性', 'show look pal run reduced data 都在，对象型是 type: null', (miss.length ? '缺 ' + miss.join('、') + '。' : '') + (obj.length ? obj.join('、') + ' 应写 type: null' : ''));
    if (!r.demo) c.is(false, k + ' demo.js', r.demoErr || '没有导出 states'); else { const st = Object.values(r.demo), no = BRIEF[k].filter(([, f]) => !st.some((p) => { try { return f(p && p.data, p || {}); } catch (_) { return false; } })).map((x) => x[0]); c.is(!no.length, k + ' demo.js 状态', st.length + ' 个状态，任务书要的都有', '缺 ' + no.join('、')); }
    c.is(!r.bad.length && !r.err.length, k + ' 每个状态都挂得上、不报错', '', show(r.err.concat(r.bad)));
    const code = src.filter((s) => !s.demo && !s.md).map((s) => s.code).join('\n'), stat = [...code.matchAll(/triggerEvent\(\s*['"]([\w:-]+)['"]/g)].map((m) => m[1]), odd = uniq(r.names.concat(stat)).filter((n) => !['done', 'act', 'feel'].concat(k === 'story-ending' ? ['overflow'] : []).includes(n)), lack = NEED[k].filter((n) => !r.names.includes(n) && !stat.includes(n));
    c.is(!odd.length && !lack.length, k + ' 事件', '发过 ' + (uniq(r.names.concat(stat)).join(' ') || '（这个组件没有要发的）'), (odd.length ? '多了 ' + odd.join('、') + '。' : '') + (lack.length ? '从没发过 ' + lack.join('、') : ''));
    const net = r.wx.filter((n) => /request|upload|socket|vibrate/i.test(n)); if (net.length) c.is(false, k + ' 跑起来不发请求、不震动', show(net));
  }));
  /* 输赢、版本只认传进来的：给互相打架的数 */
  const sig = (k, props, o) => ctx.st.run(S0, (p) => p.evaluate(async ([k, props, o]) => { const M = window.MINI; await M.go(k, props, o); await M.tick(5000); await M.settle(); const s = new Set(); M.LOG.forEach((e) => { if (e.col) s.add(e.col); }); const cls = []; M.look().split('|').forEach((x) => cls.push(x.split('~')[0])); M.texts().forEach((t) => s.add(t.color)); return JSON.stringify([[...s].sort(), cls]); }, [k, props, o]));
  const two = async (k, mk) => { if (!ctx.have(k)) return; const o = optOf(k), [a, b, x] = await all([[21, 11, true], [1, 22, true], [21, 11, false]].map(([t, n, ok]) => sig(k, P({ reduced: true, data: mk(D.die('end', t, n, ok)) }), o))); c.is(a === b && a !== x, k + ' 输赢只认 ok', '给「总数 1、门槛 22、ok」仍按赢画；给「总数 21、门槛 11、不 ok」仍按输画', a === x ? '赢和输画得一模一样' : '总数一变画法就变，像是自己算的'); };
  await all([two('run-card', (d) => D.card({ dice: [d] })), two('story-die', (d) => D.dot({ state: 'done', die: d })), two('story-ending', (d) => D.ending('whole', { die: d, said: null }))]);
  if (ctx.have('story-ending')) { const t = await ctx.st.run(S0, (p) => p.evaluate(async (props) => { const M = window.MINI; await M.go('story-ending', props, { full: true }); await M.tick(5000); return M.texts().filter((q) => q.o > 0.1).map((q) => q.text); }, P({ reduced: true, data: D.ending('', { die: D.die('end', 17, 22, true) }) }))); c.is(!t.includes('17'), 'story-ending 没给版本就没有骰子', '', '没给 version 却画了骰子 17'); }
  if (ctx.have('story-echo')) { const e = await ctx.st.run(S0, (p) => p.evaluate(async ([a, b]) => { const M = window.MINI; await M.go('story-echo', a, { pad: 24, wait: 400 }); const one = { l: M.labels(), t: M.chars().map((c) => c.c).join(''), c: M.canvases().length }; await M.go('story-echo', b, { pad: 24, wait: 400 }); return { one, two: M.texts().map((t) => t.text).join('') }; }, [P({ data: D.echo() }), P({ data: D.echo({ kind: 'text', said: [], answer: '' }) })]));
    c.is(e.one.l.some((l) => l.includes(D.SAID.text)), 'story-echo 读屏读得出写过的那句', '', '没有一处 aria-label 带着那句话'); c.is([...D.SAID.text].every((x) => e.one.t.includes(x)), 'story-echo 写过的那句画出来了', '', '画面上字不全：' + e.one.t.slice(0, 40)); c.is(!e.one.c, 'story-echo 写完不留常驻画布', '', '还留着 ' + e.one.c + ' 块画布'); c.is(/已完成/.test(e.two) && !/undefined|null/.test(e.two), 'story-echo 没有答案只留「已完成」', e.two, '画面上是「' + e.two + '」'); }
}

/* ---------- 2 图片 ---------- */
const NODRIVE = '不知道滚动位置怎么交给它。在 demo.js 里导出 drive(组件, {y, viewH, scrollTop, scrollHeight, clientHeight, atBottom}) 就能验';
async function pic(ctx, c) {
  if (!ctx.have('story-pic')) return c.none('story-pic');
  const mean = (g, r) => { let s = [0, 0, 0], n = 0; for (let y = 0.1; y < 1; y += 0.1) for (let x = 0.06; x < 1; x += 0.08) { const q = g.at(r.left + r.width * x, r.top + r.height * y); s = s.map((v, i) => v + q[i]); n++; } return s.map((v) => v / n); }, gap = (g, h, r) => { let s = 0, n = 0; for (let y = 0.06; y < 1; y += 0.08) for (let x = 0.06; x < 1; x += 0.08) { const a = g.at(r.left + r.width * x, r.top + r.height * y), b = h.at(r.left + r.width * x, r.top + r.height * y); s += Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]); n++; } return s / n / 3; };
  await all(D.LOOKS.map((look) => ctx.st.run(S0, async (p) => {
    const o = { before: 900, after: 1200, pad: 24 };
    const r = await p.evaluate(async ([props, o]) => {
      const M = window.MINI; await M.go('story-pic', props, o); const hs = new Set(); let how = '', at = -1, half = 0; const rec = () => hs.add(Math.round(M.hostRect().height * 10) / 10); rec();
      const step = async (y) => { M.scrollTo(y); how = M.drive(); await M.tick(32); rec(); };
      for (let y = 0; y <= 1000; y += 25) { const b = M.look(); await step(y); if (M.look() !== b && !M.acts('pic-seen').length) half++; if (at < 0 && M.acts('pic-seen').length) at = y; }
      await M.tick(1500); const first = M.look(), n = M.acts('pic-seen').length; M.clearLog(); let moved = 0;
      for (let i = 0; i < 200; i++) { M.scrollTo([0, 300, 820, 560, 1300, 120][i % 6] + i % 7); M.drive(); await M.tick(16); rec(); if (M.look() !== first) moved++; }
      const w = {}; M.LOG.forEach((e) => { if (['set', 'style', 'anim', 'draw'].includes(e.k)) w[e.k] = (w[e.k] || 0) + 1; }); const again = M.acts('pic-seen').length; M.scrollTo(700); M.drive(); await M.tick(300);
      return { how, at, half, n, again, w, moved, hs: [...hs], err: M.err(), r: M.hostRect(), pid: (M.acts('pic-seen')[0] || {}).detail };
    }, [P({ look, data: D.pic() }), o]);
    if (r.err.length) return c.is(false, look + ' 跑得完', show(r.err));
    c.is(r.hs.length === 1, look + ' 框高不变', r.hs[0] + 'px，200 次来回都一样', '出现过 ' + r.hs.slice(0, 6).join('、') + 'px');
    if (!r.how && r.at < 0) return c.skip(look + ' 来回滚', NODRIVE);
    if (r.at < 0) return c.is(false, look + ' 滑过去能揭完', '滑到底也没发 pic-seen（走的是 ' + r.how + '）');
    c.is(r.half > 0, look + ' 跟着手指一点点揭开', '揭完前变了 ' + r.half + ' 次', '一下子就揭开了'); c.is(r.n === 1 && !r.again, look + ' pic-seen 只发一次', '滚到 ' + r.at + ' 时揭完', '发了 ' + (r.n + r.again) + ' 次');
    c.is(!Object.keys(r.w).length && !r.moved, look + ' 揭开后来回 200 次零重画', '写样式、起动画、落笔、setData 都是 0', JSON.stringify(r.w) + (r.moved ? '，样子变过 ' + r.moved + ' 次' : ''));
    const open = await ctx.st.shot(p); const seen = await p.evaluate(async ([props, o]) => { const M = window.MINI; await M.go('story-pic', props, o); M.scrollTo(700); await M.tick(300); return { r: M.hostRect(), n: M.acts('pic-seen').length }; }, [P({ look, data: D.pic({ seen: true }) }), o]), s2 = await ctx.st.shot(p);
    /* 同一个地方、整个框都在屏里：还没交过滚动位置的，和看过的，两张该差很多 */
    const still = async (data) => { const h = await p.evaluate(async ([props, o]) => { const M = window.MINI; await M.go('story-pic', props, Object.assign({}, o, { before: 610 })); await M.tick(300); return M.hostRect(); }, [P({ look, data }), o]); return [await ctx.st.shot(p), h]; }, [s0, h0] = await still(D.pic()), [s1] = await still(D.pic({ seen: true }));
    const d1 = gap(open, s2, seen.r); c.is(d1 < 4, look + ' 看过的一进来就是揭开的', '和揭完的画面差 ' + d1.toFixed(1) + '／255', '和揭完的画面差 ' + d1.toFixed(1) + '／255');
    const dd = gap(s0, s1, h0); c.is(dd > 12, look + ' 没滑到时是盖着的', '和揭开的画面差 ' + dd.toFixed(0) + '／255', '一开始就露着，和揭开的画面只差 ' + dd.toFixed(1) + '／255');
  })));
  await ctx.st.run(S0, async (p) => { const o = { before: 200, after: 900, pad: 24 }, r = await p.evaluate(async ([props, o]) => { const M = window.MINI; await M.go('story-pic', props, o); M.drive(); await M.tick(1500); return { r: M.hostRect(), err: M.err(), bg: getComputedStyle(M.getStage()).backgroundColor }; }, [P({ look: 'paper', pal: 'yellow', data: D.pic({ src: D.IMG + 'missing.jpg', alt: '' }) }), o]), g = await ctx.st.shot(p), m = mean(g, r.r), dark = C.lum(m) < C.lum(C.parse(r.bg)) * 0.55; c.is(!dark && !r.err.length, '图片加载失败不留黑块', '框里的平均色和底色接近', r.err.length ? show(r.err) : '框里平均色 ' + m.map(Math.round) + '，底色 ' + r.bg); });
  c.always('长图卸掉再装回来', '要接进故事页的 far 机制才有，等 HOOK 接好'); c.always('Skyline worklet 真机滚动', '真机没跑');
}

/* ---------- 3 支线 ---------- */
async function side(ctx, c) {
  if (!ctx.have('story-side')) return c.none('story-side'); const src = ctx.src('story-side');
  const r = await ctx.st.run(S0, (p) => p.evaluate(async ([a, d, q]) => {
    const M = window.MINI, T = d.title, tap = (n) => { const t = M.main().find((x) => x.text.includes(T) || x.label.includes(T)); if (!t) return false; for (let i = 0; i < n; i++) M.tapAt(t); return t; }, N = () => M.acts('open-question');
    await M.go('story-side', a, { before: 200, after: 300, pad: 24 }); const t = tap(5); await M.tick(400); tap(2); await M.tick(300); const one = N().length, pay = N()[0], others = M.main().filter((x) => !(x.text.includes(T) || x.label.includes(T))).map((x) => x.text);
    M.set({ data: Object.assign({}, d, { state: 'opening' }) }); await M.tick(300); tap(3); await M.tick(300); const op = N().length; M.set({ data: Object.assign({}, d, { state: 'idle' }) }); await M.tick(300); tap(2); await M.tick(300); const back = N().length;
    await M.go('story-side', Object.assign({}, a, { data: Object.assign({}, d, { q: { k: 'story', o: [q, q + '二'] }, options: [q, q + '二'] }) }), { before: 200, after: 300, pad: 24 }); const leak = M.texts().some((x) => x.text.includes(q));
    await M.go('story-side', Object.assign({}, a, { data: Object.assign({}, d, { state: 'done', said: { text: '在墨点旁边写上名字' } }) }), { before: 200, after: 300, pad: 24, wait: 600 }); const done = M.chars().map((x) => x.c).join(''), left = M.main().length;
    return { t, one, pay, others, op, back, leak, done, left, lab: M.labels(), err: M.err() };
  }, [P({ data: D.side() }), D.side(), '验收用的假选项']));
  if (r.err.length) c.is(false, '跑得完', show(r.err)); if (!r.t) return c.is(false, '入口点得到', '画面上找不到「纸条上的规矩」这一行可点的字');
  c.is(r.one === 1, '连点只发一次 open-question', '连点 7 下发了 1 次', '连点 7 下发了 ' + r.one + ' 次'); c.is(r.pay && r.pay.detail.payload && r.pay.detail.payload.where === 'side', 'payload 是 {where:"side"}', '', JSON.stringify(r.pay && r.pay.detail));
  c.is(r.op === r.one, 'opening 时点不动', '', '又发了 ' + (r.op - r.one) + ' 次'); c.is(r.back === r.op + 1, '改回 idle 又能点', '', '改回后发了 ' + (r.back - r.op) + ' 次'); c.is(r.t.height >= 44 && r.t.width >= 44, '入口点按区 ≥ 44', Math.round(r.t.width) + '×' + Math.round(r.t.height), Math.round(r.t.width) + '×' + Math.round(r.t.height));
  const opt = find(src, /wx:for="\{\{[^}]*(?:options?|choices?|\bopts?\b)[^}]*\}\}"|type:\s*['"](?:choose|select|pick|answer|submit)|<(?:playkit|q)-[\w-]+/i, (s) => s.demo); c.is(!opt.length && !r.leak && !r.others.length, '组件里没有第二套选项界面', '只有入口那一行能点；塞进去的选项没画出来', show(opt) + (r.leak ? ' 把题目选项画出来了' : '') + (r.others.length ? ' 还有别的能点：' + show(r.others) : ''));
  c.is([...'在墨点旁边写上名字'].every((x) => r.done.includes(x)) && r.done.includes('已领走') && !r.left, '做完换成回声和 gift，入口收起', '', '画面：' + r.done.slice(0, 60) + (r.left ? '；还剩 ' + r.left + ' 处能点' : ''));
  c.is(r.lab.some((l) => l.includes('在墨点旁边写上名字')), '支线写过的那句读屏读得出', '', '没有 aria-label');
  const hook = src.filter((s) => s.md).map((s) => s.raw).join('\n'); c.is(/q-story/.test(hook), 'HOOK.md 写明支线开的是 q-story', '', '没有 HOOK.md，或没提 q-story');
  const base = path.join(ctx.root, 'pages/playrun/components'), qs = fs.readdirSync(base).filter((n) => /^q-.*(story|side|branch)/.test(n)), wired = ['wxml', 'js'].map((e) => path.join(ctx.root, 'pages/play/index.' + e)).filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  if (qs.length > 1) c.is(false, '主线和支线同一个 q-story', '有两套：' + qs.join('、')); else if (!qs.length || !/q-story/.test(wired)) c.skip('主线和支线同一个 q-story', !qs.length ? 'q-story 还没合进来' : '故事页还没接 q-story'); else { const n = (wired.match(/<q-story\b/g) || []).length; c.is(n === 1, '主线和支线同一个 q-story', '故事页里只放了一个', '故事页里放了 ' + n + ' 个'); }
}

/* ---------- 4 到底只前进一次；减弱动态事件不少 ---------- */
async function once(ctx, c) {
  if (!ctx.have('story-side')) c.none('story-side'); else {
    await all([['next', '簿子上的名字'], ['end', '进入结局'], ['fin', D.TAKE]].flatMap(([k, t]) => [false, true].map((reduced) => ctx.st.run(S0, async (p) => {
      const n = k + (reduced ? ' 减弱动态' : ''), r = await p.evaluate(async ([props, t]) => {
        const M = window.MINI, N = () => M.acts('next').length, o = { before: 1200, after: 0, pad: 24 }; await M.go('story-side', props, o); let how = M.drive(), early = 0; const max = M.getStage().scrollHeight - innerHeight;
        for (let y = 0; y < max - 260; y += 40) { M.scrollTo(y); M.drive(); await M.tick(32); } early = N(); for (let y = max - 260; y <= max; y += 20) { M.scrollTo(y); M.drive(); await M.tick(32); }
        for (let i = 0; i < 40; i++) { M.scrollTo(max); how = M.drive(); await M.tick(100); } const one = N(); for (let i = 0; i < 12; i++) { M.scrollTo(i % 2 ? max : max - 200); M.drive(); await M.tick(200); } const more = N();
        await M.go('story-side', props, { before: 100, after: 600, pad: 24, wait: 900 }); const b = M.main().find((x) => x.text.includes(t) || x.label.includes(t)); if (b) for (let i = 0; i < 4; i++) M.tapAt(b); await M.tick(800); return { how, early, one, more, tap: b ? N() : -1, h: b && b.height, err: M.err() };
      }, [P({ reduced, data: D.way(k, t) }), t]);
      if (r.err.length) c.is(false, n + ' 跑得完', show(r.err)); c.is(r.tap === 1 && r.h >= 44, n + ' 点一下就走，连点只走一次', '连点 4 下 next 1 次，高 ' + Math.round(r.h), r.tap < 0 ? '找不到能点的那行字' : 'next 发了 ' + r.tap + ' 次，高 ' + Math.round(r.h));
      if (!r.how && !r.one && !r.early) c.skip(n + ' 滑到底', NODRIVE); else c.is(!r.early && r.one === 1 && r.more <= 7, n + ' 滑到底只前进一次', '没到底 0 次，停稳 4 秒 1 次' + (r.more > 1 ? '；离开再回来 6 趟又发了 ' + (r.more - 1) + ' 次' : ''), '没到底 ' + r.early + ' 次，停稳 4 秒 ' + r.one + ' 次，离开再回来 6 趟共 ' + r.more + ' 次');
    }))));
  }
  const run = (k, data, o) => all([false, true].map((reduced) => ctx.st.run(S0, (p) => p.evaluate(async ([k, props, o]) => { const M = window.MINI; await M.go(k, props, o); for (let y = 0; y <= (o.before || 0); y += 30) { M.scrollTo(y); M.drive(); await M.tick(16); } await M.tick(6500); if (!(k === 'story-side' && M.acts('next').length)) for (const t of M.main()) { M.tapAt(t); await M.tick(700); await M.settle(); } await M.tick(600); return M.events().filter((e) => e.name !== 'feel').map((e) => e.name + (e.detail && e.detail.type ? ':' + e.detail.type : '')).sort(); }, [k, P({ reduced, data }), o]))));
  await all([['story-pic', D.pic(), { before: 700, after: 1200, pad: 24 }], ['story-side', D.side(), part], ['story-ending', D.ending('whole'), full], ['run-card', D.card(), full], ['story-die', D.dot(), part]].map(async ([k, d, o]) => { if (!ctx.have(k)) return c.none(k + ' 减弱动态'); const [a, b] = await run(k, d, o); c.is(a.join() === b.join() && b.length > 0, k + ' 减弱动态事件一个不少', b.join(' '), '平常：' + (a.join(' ') || '无') + '；减弱：' + (b.join(' ') || '无')); }));
}

/* ---------- 5 结局 ---------- */
const flat = (s) => String(s).replace(/\s+/g, '');
async function ending(ctx, c) {
  if (!ctx.have('story-ending')) return c.none('story-ending');
  const bad = { 放不下: [], 滚动: [], 少字: [], 字小: [], 顶上空: [], 慢: [], 次数: [], 串版: [], 空屏: [], 报错: [], 黑带: [] }; let worst = 0, small = 99, over = new Set(), n = 0;
  await all(D.SIZES.flatMap((s) => D.LOOKS.flatMap((look, li) => ['whole', 'regret'].flatMap((v) => [0, 1].filter((x) => !x || li === D.SIZES.indexOf(s) % 4).map((nosaid) => ctx.st.run(s, async (p) => {
    const at = s.join('×') + ' ' + look + ' ' + (v === 'whole' ? '圆满' : '遗憾') + (nosaid ? ' 没写过话' : ''); n++;
    const other = v === 'whole' ? 'regret' : 'whole', run = { end: { ok: v === 'whole' }, endings: { [other]: [D.SECRET[other]] }, [other]: { lines: [D.SECRET[other]] }, win: D.SECRET.whole, lose: D.SECRET.regret, bad: { 她自己来拿: D.SECRET.regret } };
    const r = await p.evaluate(async ([props, take, secret, name]) => {
      const M = window.MINI, H = innerHeight; await M.go('story-ending', props, { full: true, texts: true }); const o = { roll: [], first: -1, blank: 0, run: 0, cut: [], fs: 99 }; const lines = (props.data.lines || []).map((l) => l.replace(/\{pet\}/g, name).replace(/\s/g, ''));
      const got = lines.map(() => 0); const look = () => { const t = M.inView(), whole = t.filter((q) => q.t >= -1 && q.b <= H + 1 && !q.clip).map((q) => q.text).join('').replace(/\s/g, ''); lines.forEach((l, i) => { if (whole.includes(l)) got[i] = 1; }); return t; };
      for (let i = 0; i < 20; i++) { const t = look(); M.scrollers().forEach((x) => o.roll.push(x)); if (M.now() > 600) { o.run = t.length ? 0 : o.run + 1; o.blank = Math.max(o.blank, o.run); } if (o.first < 0) { const b = M.main().find((x) => x.text.includes(take) && x.o > 0.9 && x.top >= 0 && x.bottom <= H + 1); if (b) o.first = M.now(); } await M.tick(400); }
      const t = look(); t.forEach((q) => { if (q.b > H + 1 || q.t < -1 || q.r > innerWidth + 1 || q.l < -1 || q.clip) o.cut.push(q.text.slice(0, 12) + (q.clip ? '（被裁）' : '') + ' ' + Math.round(q.t) + '～' + Math.round(q.b)); if (q.dom && lines.some((l) => l.includes(q.text.replace(/\s/g, '').slice(0, 6)) && q.text.length > 3)) o.fs = Math.min(o.fs, q.fs); });
      const box = t.concat(M.main().map((m) => ({ t: m.top, b: m.bottom }))).filter((q) => q.b > 0); o.top = Math.min(...box.map((q) => q.t)); o.bot = H - Math.max(...box.map((q) => q.b)); M.canvases().forEach((q) => { if (q.o > 0.3 && q.bottom > 0 && q.top < o.top && q.top >= 0 && q.height < H * 0.5) o.top = q.top; });
      const ov = M.acts('overflow').concat(M.events().filter((e) => e.name === 'overflow' || e.name === 'done' && e.detail && e.detail.overflow)).map((e) => JSON.stringify(e.detail)).join('').replace(/\s/g, ''); o.over = ov ? 1 : 0; o.lost = lines.filter((l, i) => !got[i] && !ov.includes(l)); o.done = M.events().filter((e) => e.name === 'done').length;
      const b = M.main().find((x) => x.text.includes(take)); if (b) { for (let i = 0; i < 3; i++) M.tapAt(b); await M.tick(500); M.tapAt(b); await M.tick(300); } o.btn = b ? Math.round(b.height) : 0; o.mem = M.acts('memento').length; o.done2 = M.events().filter((e) => e.name === 'done').length; o.H = H;
      const said = JSON.stringify(M.LOG.filter((e) => ['set', 'console', 'event', 'wx'].includes(e.k))) + M.texts().map((q) => q.text).join('') + M.labels().join(''); o.leak = said.includes(secret); o.logs = M.LOG.filter((e) => e.k === 'console' && lines.some((l) => e.text.replace(/\s/g, '').includes(l))).length; o.err = M.err(); o.bg = getComputedStyle(M.getStage()).backgroundColor; return o;
    }, [P({ look, pal: v === 'whole' ? 'yellow' : 'default', run, data: D.ending(v, nosaid ? { said: null } : {}) }), D.TAKE, D.SECRET[other], '阿蓬']);
    if (r.err.length) bad.报错.push(at + ' ' + r.err[0]); if (r.cut.length) bad.放不下.push(at + '：' + r.cut.slice(0, 2).join('，')); if (r.roll.length) bad.滚动.push(at + '：' + r.roll[0]); if (r.lost.length) bad.少字.push(at + '：看不全「' + r.lost[0].slice(0, 14) + '」'); if (r.fs < 15) bad.字小.push(at + ' ' + r.fs + 'px'); small = Math.min(small, r.fs);
    if (r.top > r.H * 0.45 || r.top - r.bot > r.H * 0.2) bad.顶上空.push(at + '：上面空 ' + Math.round(r.top) + '，下面空 ' + Math.round(r.bot)); if (r.first < 0 || r.first > 4000) bad.慢.push(at + '：' + (r.first < 0 ? '一直点不到' : r.first + 'ms')); worst = Math.max(worst, r.first);
    if (r.done !== 1 || r.done2 !== 1 || r.mem !== 1 || r.btn < 44) bad.次数.push(at + '：done ' + r.done2 + '，memento ' + r.mem + '，按钮高 ' + r.btn); if (r.leak || r.logs) bad.串版.push(at + (r.leak ? ' 出现了另一版的字' : ' 把结局写进了日志')); if (r.blank > (nosaid ? 0 : 1)) bad.空屏.push(at + ' 空了 ' + r.blank * 0.4 + ' 秒'); if (r.over) over.add(s.join('×'));
    if (v === 'whole' && !nosaid) { const g = await ctx.st.shot(p), bg = C.parse(r.bg), dark = []; for (let y = 2; y < Math.min(r.top - 4, r.H); y += 6) { const q = g.at(s[0] / 2, y); if (C.lum(q) < C.lum(bg) * 0.3 && C.lum(bg) > 0.2) dark.push(y); } if (dark.length > 2) bad.黑带.push(at + '：' + dark[0] + '～' + dark[dark.length - 1] + 'px 是黑的'); }
  }))))));
  const T = (k, w, ok) => c.is(!bad[k].length, w, ok || '', show(bad[k], 4)); T('报错', '五种屏 × 四主题 × 两版跑得完', n + ' 种组合'); T('放不下', '一屏放下，不出界、不裁字', '最长文字'); T('滚动', '没有能滚的层'); T('少字', '每一句都看得全，放不下的从 overflow 交回去', over.size ? '用到 overflow 的屏：' + [...over].join('、') : '都没用到 overflow'); T('字小', '正文 ≥ 15px', '最小 ' + small + 'px'); T('顶上空', '顶上不空一大块', '上空不超过屏高 45%，也不比下面多出 20%'); T('黑带', '顶上没有黑带'); T('慢', '到能点「收下」≤ 4 秒', '最慢 ' + worst + 'ms（假时钟）'); T('次数', 'done、memento 各一次，按钮 ≥ 44'); T('串版', '拿不到另一版的字，也不写日志', '把另一版塞进 run，画面、数据、事件、日志里都没有'); T('空屏', '没有空着的一屏', '含没写过话；两屏交接时允许 0.4 秒');
  const q = await ctx.st.run(S0, (p) => p.evaluate(async ([props, take]) => { const M = window.MINI; await M.go('story-ending', props, { full: true }); await M.tick(700); M.touch.tap(innerWidth / 2, innerHeight * 0.3); await M.tick(500); const b = M.main().find((x) => x.text.includes(take)); return { o: b && b.o, done: M.events().filter((e) => e.name === 'done').length }; }, [P({ data: D.ending('whole') }), D.TAKE])); c.is(q.o > 0.9 && q.done === 1, '点一下立刻到最后的样子', '半秒内「收下」已经能点', '点过半秒后「收下」不透明度 ' + (q.o || 0) + '，done ' + q.done + ' 次');
  c.always('杀掉重进直接是最后的样子', '任务书没写页面怎么告诉组件「演过了」，要看 HOOK.md 接线');
}

/* ---------- 6 纪念卡 ---------- */
async function card(ctx, c) {
  if (!ctx.have('run-card')) return c.none('run-card'); const src = ctx.src('run-card'), W1 = '左右' + '拖动';
  const w = find(src, new RegExp(W1 + '|拖一?拖|滑动查看')).concat(find(src, /徽章|\bbadges?\b|class="[^"]*(?:badge|medal)/i)); c.is(!w.length, '没有「' + W1 + '」、没有徽章', '', show(w));
  const bad = { 报错: [], 放不下: [], 滚动: [], 顶上空: [], 按钮: [], 骰子数: [], 压字: [], 文案: [] }; const LONG = { title: '失物招领处最后一夜没有签的那一件', endingName: '她自己来拿走了那盘带子', said: D.SAID40 };
  await all(D.SIZES.flatMap((s, si) => [0, 1, 2, 3].flatMap((n) => [0, 1].map((long) => ctx.st.run(s, async (p) => {
    const look = D.LOOKS[(si + n) % 4], dice = D.D3.slice(0, n), at = s.join('×') + ' ' + n + ' 颗' + (long ? ' 最长字' : ''), data = D.card(Object.assign({ dice }, long ? LONG : n === 2 ? { said: null } : {}));
    const r = await p.evaluate(async ([props, nums, W1]) => { const M = window.MINI, H = innerHeight; await M.go('run-card', props, { full: true }); await M.tick(1500); await M.settle(); const t = M.inView(), b = M.main(), o = { err: M.err(), roll: M.scrollers(), cut: [], b: b.map((x) => [x.text, x.left, x.top, x.right, x.bottom]), dice: [], word: t.some((q) => q.text.includes(W1)) };
      t.forEach((q) => { if (q.b > H + 1 || q.t < -1 || q.l < -1 || q.r > innerWidth + 1 || q.clip) o.cut.push(q.text.slice(0, 14) + (q.clip ? '（被裁）' : '')); }); o.dice = t.filter((q) => nums.includes(q.text)).map((q) => ({ t: q.text, l: q.l, r: q.r, a: q.t, b: q.b, x: q.x, y: q.y })); o.rest = t.filter((q) => !nums.includes(q.text) && !b.some((x) => q.y > x.top && q.y < x.bottom)).map((q) => [q.text, q.l, q.t, q.r, q.b]);
      const box = t.map((q) => [q.t, q.b]).concat(M.images().filter((q) => q.o > 0.3).map((q) => [q.top, q.top + q.height])); o.top = Math.min(...box.map((q) => q[0])); o.bot = H - Math.max(...box.map((q) => q[1]), ...b.map((q) => q.bottom)); o.H = H; o.chars = M.chars().map((q) => q.c).join(''); return o; }, [P({ look, reduced: true, data }), dice.map((d) => String(d.total)).concat(dice.map((d) => String(d.n))), W1]);
    if (r.err.length) bad.报错.push(at + ' ' + r.err[0]); if (r.cut.length) bad.放不下.push(at + '：' + r.cut.slice(0, 3).join('，')); if (r.roll.length) bad.滚动.push(at + '：' + r.roll[0]); if (r.word) bad.文案.push(at); if (r.top > r.H * 0.35 || r.top - r.bot > r.H * 0.2) bad.顶上空.push(at + '：上 ' + Math.round(r.top) + ' 下 ' + Math.round(r.bot));
    const b = r.b.filter((x) => D.ACTIONS.some((a) => x[0].includes(a.text))), low = b.filter((x) => x[4] - x[2] < 44 || x[4] > r.H + 1 || x[2] < 0), lap = b.some((x, i) => b.some((y, j) => j > i && x[2] < y[4] - 1 && y[2] < x[4] - 1 && x[1] < y[3] - 1 && y[1] < x[3] - 1)), hit = r.rest.concat(r.dice.map((d) => [d.t, d.l, d.a, d.r, d.b])).find((t) => b.some((x) => t[4] > x[2] + 1 && t[2] < x[4] - 1 && t[3] > x[1] && t[1] < x[3])); if (b.length !== 3 || low.length || lap || hit) bad.按钮.push(at + '：' + (b.length !== 3 ? '只看到 ' + b.length + ' 个' : low.length ? low[0][0] + ' 高 ' + Math.round(low[0][4] - low[0][2]) + ' 底 ' + Math.round(low[0][4]) : lap ? '互相叠了' : '压到「' + hit[0].slice(0, 8) + '」'));
    if (r.dice.length !== n) bad.骰子数.push(at + '：画出 ' + r.dice.length + ' 颗'); r.dice.forEach((d, i) => { if (r.dice.some((e, j) => j > i && Math.hypot(d.x - e.x, d.y - e.y) < 34)) bad.压字.push(at + ' 骰子叠骰子'); const q = r.rest.find((t) => t[1] < d.r && t[3] > d.l && t[2] < d.b && t[4] > d.a); if (q) bad.压字.push(at + ' ' + d.t + ' 压着「' + q[0].slice(0, 8) + '」'); });
  })))));
  const T = (k, w, ok) => c.is(!bad[k].length, w, ok || '', show(bad[k], 4)); T('报错', '五种屏 × 0～3 颗 × 长短字跑得完', '40 种组合'); T('放不下', '一屏放下，字不出界、不裁'); T('滚动', '没有能滚的层'); T('文案', '画面上没有「' + W1 + '」'); T('顶上空', '顶上不空一大块'); T('按钮', '三个按钮都在屏里，≥ 44，不叠、不压字'); T('骰子数', '给几颗画几颗'); T('压字', '骰子不叠、不压字');
  const pos = await ctx.st.run(S0, (p) => p.evaluate(async ([props, sets]) => { const M = window.MINI, one = async (dice) => { await M.go('run-card', Object.assign({}, props, { data: Object.assign({}, props.data, { dice }) }), { full: true, wait: 200 }); const ns = dice.map((d) => String(d.total)); await M.tick(1200); return M.inView().filter((q) => ns.includes(q.text)).map((q) => ({ t: q.text, x: +q.x.toFixed(1), y: +q.y.toFixed(1), r: +(q.rot || 0).toFixed(3), l: q.l, R: q.r, a: q.t, b: q.b })).concat([{ rest: M.inView().filter((q) => !ns.includes(q.text)).map((q) => [q.text, q.l, q.t, q.r, q.b]) }]); }; const o = []; for (const s of sets) o.push(await one(s)); return o; }, [P({ reduced: true, data: D.card() }), (() => { let v = 7; const rnd = (n) => { v = (v * 16807) % 2147483647; return v % n; }; const l = [D.D3, D.D3]; for (let i = 0; i < 40; i++) l.push(['start', 'mid', 'end'].map((k, j) => D.die(k, 3 + j * 8 + rnd(7), [11, 16, 22][j], !!rnd(2), !rnd(5)))); return l; })()]));
  const key = (l) => JSON.stringify(l.filter((q) => q.t).map((q) => [q.x, q.y, q.r])); c.is(key(pos[0]) === key(pos[1]) && key(pos[0]) !== '[]', '同一局骰子位置每次一样', key(pos[0]), key(pos[0]) + ' 变成 ' + key(pos[1])); c.is(uniq(pos.slice(1).map(key)).length > 10, '点数不同，落的地方不同', uniq(pos.slice(1).map(key)).length + ' 种落法', '41 局只有 ' + uniq(pos.slice(1).map(key)).length + ' 种落法');
  const lap = pos.slice(1).filter((l) => { const d = l.filter((q) => q.t), rest = l[l.length - 1].rest; return d.length !== 3 || d.some((q, i) => d.some((e, j) => j > i && Math.hypot(q.x - e.x, q.y - e.y) < 34) || rest.some((t) => t[1] < q.R && t[3] > q.l && t[2] < q.b && t[4] > q.a)); }).length; c.is(!lap, '随机 40 局骰子不叠、不压字', '', lap + ' 局叠了、压字或少了');
  const pl = await ctx.st.run(S0, (p) => p.evaluate(async () => { const M = window.MINI, dir = 'pages/playrun/components/run-card/', fs = Object.keys(M.F).filter((f) => f.startsWith(dir) && /\.js$/.test(f) && !/(index|demo)\.js$/.test(f)); let f = null; for (const k of fs) { try { const m = M.requireFrom(dir.slice(0, -1))('./' + k.slice(dir.length)); if (typeof m.place === 'function') f = m.place; } catch (_) { /* 不是它 */ } } if (!f) return null; let bad = 0, odd = 0, v = 11; const rnd = (n) => { v = (v * 48271) % 2147483647; return v % n; };
    for (let i = 0; i < 1000; i++) { const d = ['start', 'mid', 'end'].slice(0, 1 + rnd(3)).map((kind, j) => { const n = 1 + rnd(20), total = n + rnd(8), need = [11, 16, 22][j]; return { kind, n, total, need, ok: total >= need, lucky: false }; }); let a, b; try { a = f(d); b = f(d); } catch (e) { return { err: e.message }; } if (!Array.isArray(a) || a.length !== d.length || a.some((q) => !Number.isFinite(q.x) || !Number.isFinite(q.y))) return { err: 'place 返回的不是一串 {x, y}' }; if (JSON.stringify(a) !== JSON.stringify(b)) odd++; if (a.some((q, x) => a.some((e, y) => y > x && Math.hypot(q.x - e.x, q.y - e.y) < ((q.size || 48) + (e.size || 48)) / 2 * 0.95))) bad++; } return { bad, odd }; }));
  if (!pl || pl.err) c.skip('place 随机 1000 组', pl ? pl.err : '没找到导出的 place'); else c.is(!pl.bad && !pl.odd, 'place 随机 1000 组不重叠、同样输入同样结果', '', pl.bad + ' 组重叠，' + pl.odd + ' 组两次不一样');
}

/* ---------- 7 分享图 ---------- */
const shareRun = async ([props, o]) => {
  const M = window.MINI; await M.go('run-card', props, { full: true }); await M.tick(800); await M.settle(); const scr = M.chars(), imgs = M.images().filter((q) => q.o > 0.1), nExp = M.exports.length, b = M.main().find((x) => x.text.includes('生成分享卡')); if (!b) return { err: ['找不到分享按钮'] };
  M.tapAt(b); M.tapAt(b); M.tapAt(b); for (let i = 0; i < 12 && !M.acts('share').length; i++) { await M.tick(300); await M.settle(); } await M.tick(600); await M.settle();
  const ex = M.exports.slice(nExp), big = ex.slice().sort((x, y) => y.width * y.height - x.width * x.height)[0], out = { err: M.err(), n: ex.filter((c) => big && c.width === big.width && c.height === big.height).length, share: M.acts('share').length, scr, imgs: imgs.map((q) => ({ src: q.src, w: q.width, x: q.left + q.width / 2, y: q.top + q.height / 2 })), pay: (M.acts('share')[0] || {}).detail };
  if (!big) return out; out.w = big.width; out.h = big.height; out.pic = M.charsOf(big); out.pimg = big._rec.images.map((q) => ({ src: q.src, w: q.w, x: q.x, y: q.y })); const im = new Image(); await new Promise((r) => { im.onload = im.onerror = r; im.src = big.url; }); const cv = document.createElement('canvas'); cv.width = big.width; cv.height = big.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const a = g.getImageData(0, 0, big.width, big.height).data; let hole = 0, all = 0; for (let y = 0.06; y < 0.95; y += 0.02) for (let x = 0.06; x < 0.95; x += 0.03) { all++; if (a[(Math.floor(y * big.height) * big.width + Math.floor(x * big.width)) * 4 + 3] < 250) hole++; } out.hole = hole / all; if (o && o.url) out.url = big.url; return out;
};
/* 找一个「整体放大 + 平移」，把屏幕上的字对到分享图上，再看每个字差多少 */
function match(r) {
  const cnt = (l) => l.reduce((m, q) => { m[q.c] = (m[q.c] || 0) + 1; return m; }, {}), a = cnt(r.scr), b = cnt(r.pic), diff = uniq(Object.keys(a).concat(Object.keys(b))).filter((k) => a[k] !== b[k]).map((k) => k + ' 屏 ' + (a[k] || 0) + ' 图 ' + (b[k] || 0));
  const one = r.scr.filter((q) => a[q.c] === 1 && b[q.c] === 1).map((q) => [q, r.pic.find((x) => x.c === q.c)]); if (one.length < 4) return { diff, far: ['对得上的字太少'], col: [] };
  const m = (f) => one.reduce((s, p) => s + f(p), 0) / one.length, sx = m((p) => p[0].x), sy = m((p) => p[0].y), X = m((p) => p[1].x), Y = m((p) => p[1].y), k = one.reduce((s, [p, q]) => s + (p.x - sx) * (q.x - X) + (p.y - sy) * (q.y - Y), 0) / one.reduce((s, [p]) => s + (p.x - sx) ** 2 + (p.y - sy) ** 2, 0), to = (q) => [(q.x - sx) * k + X, (q.y - sy) * k + Y], far = [], col = [], used = new Set();
  r.scr.forEach((q) => { const [x, y] = to(q); let g = null, d = 1e9; r.pic.forEach((e, i) => { if (e.c === q.c && !used.has(i)) { const z = Math.hypot(e.x - x, e.y - y); if (z < d) { d = z; g = i; } } }); if (g == null) return; used.add(g); if (d > r.w * 0.025) far.push(q.c + ' 偏 ' + (d / r.w * 100).toFixed(1) + '%'); const u = C.parse(q.color), v = C.parse(r.pic[g].color); if (q.n === 1 && r.pic[g].n === 1 && u && v && Math.max(...[0, 1, 2].map((i) => Math.abs(u[i] - v[i]))) > 24) col.push(q.c + ' 屏 ' + q.color + ' 图 ' + r.pic[g].color); });
  const im = r.imgs.filter((q) => /^https?:/.test(q.src)), lost = im.filter((q) => !r.pimg.some((e) => e.src === q.src)).map((q) => q.src.split('/').pop()); /* 宠物常是序列图里的一格，屏幕上那张整图比露出来的大得多，只比大小相近的 */ im.forEach((q) => { const e = r.pimg.find((x) => x.src === q.src), [x, y] = to(q); if (e && Math.abs(e.w / (q.w * k) - 1) < 0.25 && Math.hypot(e.x - x, e.y - y) > r.w * 0.06) far.push(q.src.split('/').pop() + ' 偏 ' + (Math.hypot(e.x - x, e.y - y) / r.w * 100).toFixed(1) + '%'); }); return { diff, far, col, lost };
}
async function share(ctx, c) {
  if (!ctx.have('run-card')) return c.none('run-card'); ctx.sharePics = [];
  const jobs = D.LOOKS.flatMap((look) => D.PALS.map((pal) => ({ look, pal }))), res = await all(jobs.map(({ look, pal }) => ctx.st.run(S0, (p) => p.evaluate(shareRun, [P({ look, pal, reduced: true, data: D.card() }), { url: ctx.shots }]))));
  const bad = { 出图: [], 尺寸: [], 字: [], 位置: [], 颜色: [], 图: [], 空洞: [], 重复: [] }; let size = '';
  res.forEach((r, i) => { const at = jobs[i].look + '/' + jobs[i].pal; if (r.err.length || !r.share || !r.pic) return bad.出图.push(at + '：' + (r.err[0] || (!r.pic ? '没有导出画布' : '没发 act share'))); if (r.url) ctx.sharePics.push([at, r.url]); size = r.w + '×' + r.h; if (r.w > 1365 || r.h > 1365) bad.尺寸.push(at + ' ' + size); if (r.n !== 1 || r.share !== 1) bad.重复.push(at + '：连点 3 下画了 ' + r.n + ' 张，发了 ' + r.share + ' 次'); if (r.hole > 0.02) bad.空洞.push(at + ' ' + Math.round(r.hole * 100) + '% 是透明的'); const m = match(r); if (m.diff.length) bad.字.push(at + '：' + m.diff.slice(0, 4).join('，')); if (m.far.length) bad.位置.push(at + '：' + m.far.slice(0, 3).join('，')); if (m.col.length) bad.颜色.push(at + '：' + m.col.slice(0, 2).join('，')); if (m.lost && m.lost.length) bad.图.push(at + ' 少了 ' + m.lost.join('、')); else if (!r.pimg.some((q) => /counter/.test(q.src))) bad.图.push(at + ' 没画主题图'); });
  const T = (k, w, ok) => c.is(!bad[k].length, w, ok || '', show(bad[k], 4)); T('出图', '四主题 × 五配色都出得来图', '20 张'); T('尺寸', '尺寸 ≤ 1365', size); T('字', '每一行字、每颗骰子的数和屏幕一样'); T('位置', '每个字的位置和屏幕对得上', '误差都在宽度 2.5% 以内'); T('颜色', '字的颜色和屏幕一样', '叠了好几层的手写字不比颜色'); T('图', '主题图和宠物都画上去了'); T('空洞', '整张画满'); T('重复', '没画好之前连点不重复画');
  const f = await all([{ photo: D.IMG + 'missing.jpg' }, { photo: D.IMG + 'missing.jpg', pet: { id: 'peng', name: '阿蓬', img: D.IMG + 'missing-pet.png', mood: 'sad' } }, { photo: '' }].map((o) => ctx.st.run(S0, (p) => p.evaluate(shareRun, [P({ look: 'paper', pal: 'yellow', reduced: true, data: D.card(o) }), null])))), fb = f.map((r, i) => { if (!r.pic || !r.share) return ['主题图坏', '两张图都坏', '没有主题图'][i] + '：没出图 ' + (r.err[0] || ''); const m = match(r); return m.diff.length || r.hole > 0.02 ? ['主题图坏', '两张图都坏', '没有主题图'][i] + '：' + (m.diff.slice(0, 3).join('，') || '有透明的洞') : ''; }).filter(Boolean); c.is(!fb.length, '图片加载失败仍是完整的一张', '主题图坏、两张都坏、没有主题图，三种都试了', show(fb));
}

/* ---------- 8 对比度 ---------- */
/* 一小格里最常见的亮度，对离它最远的那一小撮 */
function pixel(g, x0, y0, w, h) { const l = []; for (let y = 0.02; y < 1; y += 0.05) for (let x = 0.02; x < 1; x += 0.05) l.push(C.lum(g.at(x0 + w * x, y0 + h * y))); const b = {}; l.forEach((v) => { const e = Math.round(Math.sqrt(v) * 12); (b[e] = b[e] || []).push(v); }); const m = Object.values(b).sort((u, v) => v.length - u.length)[0], base = m[m.length >> 1]; return l.map((v) => (Math.max(v, base) + 0.05) / (Math.min(v, base) + 0.05)).sort((u, v) => v - u)[Math.floor(l.length * 0.015)]; }
async function contrast(ctx, c) {
  const cases = { 'story-pic': [], 'story-echo': [['文字', D.echo({ kind: 'text', answer: '渡口', said: [] })], ['写过的话', D.echo()]], 'story-side': [['入口', D.side()], ['下一章', D.way('next', '簿子上的名字')]], 'story-ending': [['圆满', D.ending('whole')], ['遗憾', D.ending('regret')]], 'run-card': [['三颗', D.card({ dice: [D.D3[0], D.die('mid', 20, 16, true, true), D.D3[2]] })]], 'story-die': [['入口', D.dot()], ['赢', D.dot({ state: 'done', die: D.die('mid', 18, 16, true) })], ['输', D.dot({ state: 'done', die: D.die('mid', 9, 16, false) })], ['幸运', D.dot({ state: 'done', die: D.die('mid', 5, 16, true, true) })]] };
  await all(D.NAMES.filter((k) => cases[k].length).map(async (k) => {
    if (!ctx.have(k)) return c.none(k); const bad = []; let low = [99, ''], lowN = [99, ''], lowH = [99, ''], n = 0, nums = 0, hands = 0;
    await all(D.LOOKS.flatMap((look) => D.PALS.flatMap((pal) => cases[k].map(([name, data]) => ctx.st.run(S0, async (p) => {
      const t = await p.evaluate(async ([k, props, o]) => { const M = window.MINI; await M.go(k, props, Object.assign({ probe: true }, o)); await M.tick(k === 'story-ending' ? 5000 : 900); await M.settle(); const bg = getComputedStyle(M.getStage()).backgroundColor; const l = M.texts().filter((q) => q.o > 0.12 && !q.hide && q.b > 1 && q.t < innerHeight - 1).map((q) => ({ text: q.text, dom: q.dom, o: q.o, color: q.color, l: q.l, r: q.r, t: q.t, b: q.b, under: q.under, fs: q.fs })); M.getComp().host.style.setProperty('-webkit-text-fill-color', 'transparent', 'important'); return { l, bg }; }, [k, P({ look, pal, reduced: true, data }), optOf(k)]);
      const g = await ctx.st.shot(p), bg = C.parse(t.bg), at = look + '/' + pal + ' ' + name, key = {}; t.l.filter((q) => !q.dom).forEach((q) => { const z = q.text + Math.round(q.l / 4) + ',' + Math.round(q.t / 4); key[z] = (key[z] || 0) + 1; });
      const wrote = data.said ? [].concat(data.said).map((q) => q.text).join('') : '', hand = (q) => !q.dom && !!wrote && [...q.text].every((ch) => wrote.includes(ch));
      t.l.forEach((q) => { const f = C.parse(q.color); if (!f || !q.text || hand(q)) return; const num = /^[+＋\-\d./· ]+$/.test(q.text); let r;
        if (q.dom) { const l = []; for (let y = 0.2; y < 1; y += 0.3) for (let x = 0.05; x < 1; x += 0.1) { const b = g.at(q.l + (q.r - q.l) * x, q.t + (q.b - q.t) * y); l.push(C.ratio(C.over(f, b, f[3] * q.o), b)); } l.sort((a, b) => a - b); r = l[Math.floor(l.length * (num ? 0.25 : 0.1))]; } else { if (!q.under && !num) return; const px = pixel(g, q.l, q.t, q.r - q.l, q.b - q.t); if (!q.under) r = px; else if (!num && key[q.text + Math.round(q.l / 4) + ',' + Math.round(q.t / 4)] > 1) return; r = Math.max(px, Math.min(...q.under.map((u) => { const b = C.over(u, bg, u[3]); return C.ratio(C.over(f, b, f[3] * q.o), b); }))); }
        n++; if (num) { nums++; if (r < lowN[0]) lowN = [r, at + '「' + q.text + '」']; } else if (r < low[0]) low = [r, at + '「' + q.text.slice(0, 8) + '」']; if (r < (num ? 3 : 4.5) - 0.005) bad.push(at + '「' + q.text.slice(0, 8) + '」' + r.toFixed(2)); });
      /* 手写字是好几层叠出来的，落笔的颜色不作数，量画完的像素：一个字那一格里最常见的亮度是底，离底最远的那一小撮是笔画。
         一倍屏会把细笔画磨淡，所以看整句的中位 ≥ 4.5，单个字不低于 3 */
      const done = new Set(), hw = []; t.l.filter((q) => hand(q)).forEach((q) => [...q.text].forEach((ch, i, a) => { const w = (q.r - q.l) / a.length, x0 = q.l + w * i, y0 = q.t, h = q.b - q.t, z = ch + Math.round(x0 / 8) + ',' + Math.round(y0 / 8); if (/[，。、；：！？—…·\s]/.test(ch) || done.has(z)) return; done.add(z); const r = pixel(g, x0, y0, w, h); hands++; hw.push([r, ch]); }));
      if (hw.length) { hw.sort((u, v) => u[0] - v[0]); const mid = hw[hw.length >> 1][0]; if (mid < lowH[0]) lowH = [mid, at]; if (mid < 4.495) bad.push(at + ' 手写整句 ' + mid.toFixed(2)); if (hw[0][0] < 3) bad.push(at + ' 手写「' + hw[0][1] + '」' + hw[0][0].toFixed(2)); }
    })))));
    if (!n) return c.is(false, k, '画面上一个字也没量到'); c.is(!bad.length, k + ' 四主题 × 五配色', '量了 ' + n + ' 处。正文最低 ' + (low[0] < 99 ? low[0].toFixed(2) + ' ' + low[1] : '无') + (nums ? '；数字最低 ' + lowN[0].toFixed(2) + ' ' + lowN[1] : '') + (hands ? '；手写字最低 ' + lowH[0].toFixed(2) + ' ' + lowH[1] : ''), show(bad, 6)); if ((k === 'run-card' || k === 'story-die') && !nums) c.is(false, k + ' 骰子上的数字', '没量到一个数字');
  }));
}

/* ---------- 12 五个宠物 ---------- */
async function pets(ctx, c) {
  await all(D.NAMES.map(async (k) => {
    if (!ctx.have(k)) return c.none(k); const src = ctx.src(k), nm = '阿' + '蓬', w = src.filter((s) => !s.md).flatMap((s) => s.code.split('\n').map((l, i) => [s, l, i + 1])).filter(([s, l]) => !s.demo && l.includes(nm)).map(([s, , n]) => s.rel + ':' + n + ' 写死了名字').concat(find(src, /\bpeng\b/, (s) => s.demo).filter((l) => !/value:\s*['"]peng['"]|(?:\|\||\?\?)\s*['"]peng['"]|DEFAULT/.test(l)), find(src, /pet[-_/]?peng|peng[-_/.]\w*\.(?:png|webp|jpg)|\/peng\//)); c.is(!w.length, k + ' 没写死宠物', '', show(w));
    const mk = { 'story-pic': () => D.pic(), 'story-echo': (id, name) => D.echo({}, name), 'story-side': (id, name) => D.side({ state: 'done', said: D.SAID }, name), 'story-ending': (id, name) => { const d = D.ending('whole', { said: null }, name); d.lines = d.lines.slice(1, 2); return d; }, 'run-card': (id, name) => D.card({ pet: { id, name, img: D.IMG + 'pet-' + id + '.png', mood: 'cheer' } }), 'story-die': (id, name) => D.dot({}, name) }[k];
    const r = await all(D.PETS.map(([id, name]) => ctx.st.run(S0, (p) => p.evaluate(async ([k, props, o]) => { const M = window.MINI; await M.go(k, props, o); await M.tick(900); await M.settle(); return { prop: 'pet' in M.getComp().$m_spec.properties, t: M.texts().map((q) => q.text).join(''), im: M.images().filter((q) => q.o > 0.1 && q.width > 4).map((q) => q.src), err: M.err() }; }, [k, P({ pet: id, petName: name, reduced: true, data: mk(id, name) }), optOf(k)]))));
    c.is(r[0].prop, k + ' 收 pet 属性', '', '没有这个属性'); const bad = r.flatMap((x, i) => { const [id, name] = D.PETS[i], o = []; if (x.err.length) o.push(name + ' 报错 ' + x.err[0]); if (k !== 'story-pic' && k !== 'run-card' && !x.t.includes(name)) o.push('没换成' + name); D.PETS.forEach(([q, m]) => { if (q !== id && x.t.includes(m)) o.push('选了' + name + '却写着' + m); }); if (k === 'run-card' && !x.im.some((s) => s.includes('pet-' + id + '.png'))) o.push(name + ' 没上卡'); return o; }); c.is(!bad.length, k + ' 换五个宠物都对', '', show(bad));
  }));
  if (ctx.have('run-card')) { const s = await all(D.PETS.map(([id, name]) => ctx.st.run(S0, (p) => p.evaluate(shareRun, [P({ pet: id, petName: name, reduced: true, data: D.card({ pet: { id, name, img: D.IMG + 'pet-' + id + '.png', mood: 'cheer' } }) }), null])))), no = s.map((r, i) => ((r.pimg || []).some((q) => q.src.includes('pet-' + D.PETS[i][0] + '.png')) ? '' : D.PETS[i][1])).filter(Boolean); c.is(!no.length, '分享图上是选中的那个', '五个都试了', no.join('、') + ' 没画上去'); }
}

/* ---------- 13 主操作和示范 ---------- */
async function hint(ctx, c) {
  const cases = [['story-side', '支线入口', D.side(), 1, part], ['story-side', '下一章', D.way('next', '簿子上的名字'), 1, { before: 700, after: 0, pad: 24, end: 1 }], ['story-ending', '收下', D.ending('whole', { said: null }), 1, full], ['run-card', '翻面', D.card(), 3, full], ['story-die', '骰子', D.dot(), 1, part]];
  await all(cases.map(async ([k, name, data, want, o]) => {
    if (!ctx.have(k)) return c.none(k + ' ' + name);
    const go = (reduced, touch) => ctx.st.run(S0, (p) => p.evaluate(async ([k, props, o, touch]) => { const M = window.MINI; await M.go(k, props, o); const t1 = M.now(); if (o.end) { await M.tick(500); M.scrollTo(1e6); await M.tick(120); } const t0 = M.now(); for (let i = 0; i < 40 && !M.main().length; i++) await M.tick(100); const at = o.end ? t1 : M.now(); if (touch) { await M.tick(1500); const t = M.main()[0]; M.touch.down(o.full ? innerWidth / 2 : t ? t.left + t.width / 2 : innerWidth / 2, o.full ? innerHeight * 0.4 : t ? t.top + t.height / 2 : 300); M.touch.up(1, 1, false); await M.tick(1500); } const from = M.now(); await M.tick(12000); return { moves: M.moves(touch ? from : reduced(props) ? at + 900 : at, 1e9).map((x) => x - (touch ? from : at)), main: M.main().map((x) => ({ text: x.text || x.label, w: x.width, h: x.height, bg: x.bg, o: x.o })), err: M.err(), t0, left: M.acts('next').length }; function reduced(q) { return q.reduced; } }, [k, P({ reduced, data }), o, touch]));
    const [a, b, q] = await all([go(false, false), go(false, true), go(true, false)]); if (name === '翻面') [a, b, q].forEach((r) => { r.main = r.main.filter((x) => x.h < 160 || D.ACTIONS.some((y) => x.text.includes(y.text))); }); if (a.err.length) c.is(false, k + ' ' + name, show(a.err));
    c.is(a.main.length === want, k + ' ' + name + '：能点的只有该点的', a.main.map((x) => x.text).join('、'), '有 ' + a.main.length + ' 处能点：' + a.main.map((x) => x.text.slice(0, 10)).join('、'));
    if (o.end && a.left) return c.is(true, k + ' ' + name + '：停在底部', '停稳就自己往下走了，不用示范');
    /* 一拨一拨地看：隔了 1.5 秒以上没动，算另一拨 */
    const g = []; a.moves.forEach((t) => { const l = g[g.length - 1]; if (l && t - l[1] < 1500) l[1] = t; else g.push([t, t]); }); const two = g[1] && g[1][0] - g[0][1], say = g.map((x) => (x[0] / 1000).toFixed(1) + (x[1] - x[0] > 100 ? '～' + (x[1] / 1000).toFixed(1) : '') + 's').join('、') || '一次也没动';
    c.is(g.length >= 2 && g[0][0] <= 3500 && two >= 3800 && two <= 7000, k + ' ' + name + '：进场示范一次，五秒没动再来一次', '动在 ' + say, '动在 ' + say); const bm = b.moves.filter((x) => x < 3200); c.is(!bm.length, k + ' ' + name + '：一碰就停', '碰过以后 5 秒里没再动' + (b.moves.length ? '，之后重新示范' : ''), '碰过 1.5 秒以后还在 ' + bm.slice(0, 4).map((x) => (x / 1000).toFixed(1) + 's').join('、') + ' 动'); c.is(!q.moves.length, k + ' ' + name + '：减弱动态不示范', '', '减弱动态下还在 ' + q.moves.slice(0, 4).map((x) => (x / 1000).toFixed(1) + 's').join('、') + ' 动');
    if (k === 'run-card') { const s = (x) => { const z = C.parse(x.bg) || [0, 0, 0, 0]; return C.ratio(C.over(z, [10, 10, 10], z[3]), [10, 10, 10]) * x.w * x.h; }, sh = a.main.find((x) => x.text.includes('生成分享卡')), ot = a.main.filter((x) => x !== sh); c.is(sh && ot.every((x) => s(sh) > s(x) * 1.3), 'run-card 三个按钮里分享最显眼', '底色最亮、面积不小', '分享和另外两个分不出主次'); }
  }));
}

/* ---------- 15 正文里的骰子 ---------- */
async function dot(ctx, c) {
  if (!ctx.have('story-die')) return c.none('story-die');
  const r = await ctx.st.run(S0, (p) => p.evaluate(async ([a, d, die]) => {
    const M = window.MINI, o = { before: 1500, after: 900, pad: 24 }, N = (t) => M.acts(t).length, tap = (n) => { const t = M.main()[0]; if (t) for (let i = 0; i < n; i++) M.tapAt(t); return t; };
    const go = async (x, q) => { await M.go('story-die', Object.assign({}, a, { data: Object.assign({}, d, x) }), q || { before: 200, after: 300, pad: 24, wait: 500 }); }; const z = {};
    await go({}, o); await M.tick(800); z.early = N('mid-seen'); M.scrollTo(1100); await M.tick(800); z.seen = N('mid-seen'); for (let i = 0; i < 6; i++) { M.scrollTo(i % 2 ? 1100 : 0); await M.tick(400); } z.seen2 = N('mid-seen');
    await go({}); z.t = tap(5); await M.tick(500); z.roll = N('open-roll'); z.pay = (M.acts('open-roll')[0] || {}).detail; M.set({ data: Object.assign({}, d, { state: 'opening' }) }); await M.tick(300); tap(3); await M.tick(300); z.op = N('open-roll'); M.set({ data: Object.assign({}, d, { state: 'idle' }) }); await M.tick(300); tap(1); await M.tick(300); z.back = N('open-roll');
    await go({ kind: 'end' }); tap(1); await M.tick(500); z.end = (M.acts('open-roll')[0] || {}).detail; const cols = {};
    for (const [n, q] of Object.entries(die)) { await go({ state: 'done', die: q }); await M.tick(500); const num = M.inView().find((t) => t.text === String(q.total) || t.text === String(q.n)); cols[n] = num ? JSON.stringify([num.color, [...new Set(M.LOG.filter((e) => e.col).map((e) => e.col))].sort()]) : ''; z[n] = { num: !!num, miss: M.texts().some((t) => t.text.includes('飘进了柜子')), side: N('side-ready'), roll: (tap(2), await M.tick(400), N('open-roll')) }; }
    z.cols = cols; z.lay = []; for (const text of ['伞', '落在它头上', '她说：「放这儿吧。」', '听得见吗！', d.text, d.text + d.text]) { await go({ text, state: 'done', die: die.赢 }); await M.tick(300); const t = M.inView(), n = t.find((q) => q.text === String(die.赢.total)), l = t.filter((q) => q.dom && q !== n && !/飘进了/.test(q.text)); if (!n || !l.length) { z.lay.push(text.slice(0, 8) + ' 没画出来'); continue; } const tops = []; l.flatMap((q) => q.tops).sort((u, v) => u - v).forEach((y) => { if (!tops.length || y - tops[tops.length - 1] > 5) tops.push(y); }); const fs = l[0].fs, bot = tops[tops.length - 1] + fs * 1.3, gaps = tops.slice(1).map((y, i) => y - tops[i]), h = M.hostRect().height; if (n.y < bot - fs * 2.6 || n.y > bot + fs * 1.4) z.lay.push(text.slice(0, 8) + ' 骰子不在最后一行'); if (gaps.length > 1 && Math.max(...gaps) - Math.min(...gaps) > 3) z.lay.push(text.slice(0, 8) + ' 行距不匀：' + gaps.map(Math.round).join('、')); if (h > tops.length * 48 + 6 || (tops.length === 1 && h > 60)) z.lay.push(text.slice(0, 8) + ' ' + tops.length + ' 行高到 ' + Math.round(h)); }
    z.err = M.err(); return z;
  }, [P({ data: D.dot() }), D.dot(), { 赢: D.die('mid', 18, 16, true), 输: D.die('mid', 9, 16, false), 幸运: D.die('mid', 5, 16, true, true) }]));
  if (r.err.length) c.is(false, '跑得完', show(r.err)); if (!r.t) return c.is(false, '入口点得到', '找不到能点的骰子');
  c.is(r.roll === 1, '连点只发一次 open-roll', '', '连点 5 下发了 ' + r.roll + ' 次'); const f = r.pay && r.pay.payload && r.pay.payload.from; c.is(r.pay && r.pay.payload && r.pay.payload.kind === 'mid' && f && [f.x, f.y, f.w].every(Number.isFinite) && Math.abs(f.x + f.w / 2 - r.t.left - r.t.width / 2) < 30 && Math.abs(f.y - r.t.top) < 40, 'open-roll 带着 kind 和它在屏上的位置', JSON.stringify(f), JSON.stringify(r.pay)); c.is(r.end && r.end.payload && r.end.payload.kind === 'end', '结尾那颗发 kind:"end"', '', JSON.stringify(r.end));
  c.is(r.op === r.roll && r.back === r.op + 1, 'opening 锁住，改回 idle 又能点', '', 'opening 时多发 ' + (r.op - r.roll) + '，改回后发 ' + (r.back - r.op)); c.is(r.t.width >= 44 && r.t.height >= 44, '点按区 ≥ 44', Math.round(r.t.width) + '×' + Math.round(r.t.height), Math.round(r.t.width) + '×' + Math.round(r.t.height)); c.is(!r.early && r.seen === 1 && r.seen2 === 1, 'mid-seen 露出来才发，只发一次', '', '没露出 ' + r.early + '，露出 ' + r.seen + '，来回滑后 ' + r.seen2);
  const w = ['赢', '输', '幸运'].filter((k) => !r[k].num || r[k].roll).map((k) => k + (r[k].num ? ' 掷过了还能再掷' : ' 没留下点数')); c.is(!w.length, '掷完留下点数，不能再掷', '', w.join('；')); c.is(uniq(Object.values(r.cols)).length === 3, '赢、输、幸运三种颜色', '', '有两种画得一样'); c.is(r.输.miss && !r.赢.miss && !r.幸运.miss, '没过才接 miss 那句', '', '赢 ' + r.赢.miss + ' 输 ' + r.输.miss + ' 幸运 ' + r.幸运.miss); c.is(r.赢.side === 1 && r.幸运.side === 1 && !r.输.side, '过了发一次 side-ready', '', '赢 ' + r.赢.side + ' 幸运 ' + r.幸运.side + ' 输 ' + r.输.side); c.is(!r.lay.length, '长短句尾、引号、叹号都排得住', '六种句尾', show(r.lay));
}
module.exports = { api, pic, side, once, ending, card, share, contrast, pets, hint, dot, optOf };
