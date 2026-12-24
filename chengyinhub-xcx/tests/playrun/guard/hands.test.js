'use strict';
// node chengyinhub-xcx/tests/playrun/guard/hands.test.js —— 真外壳 + 十种真题组件，在无头浏览器里用两根假手指走一遍。每一样是一件活，几个浏览器并着做，约半分钟。
// XCX=别处的 chengyinhub-xcx：拿那一份代码跑同一套（证明改之前会错）。ONLY=order,match：只跑这几种。JOBS=2：开几个浏览器（不写照核数，最多 4）。PART=1/3：只做三份里的第一份，几份加起来一样不少
// 每种三样，后两样各带一次再来：长按不动照常在手里；第二根落在题上，手里那一下收回去、两根都不算；第二根落在题外面也一样；抬起一根，再按的那根能接着玩。
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const X = path.resolve(process.env.XCX || path.join(__dirname, '../../..')), ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const { buildPage } = require(path.join(X, 'scripts/dice-shot/page.js'));
const PIC = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="#657"/></svg>';

const HAND = () => {
  const G = WebGLRenderingContext.prototype, draw = G.drawArrays; G.drawArrays = function (...a) { if (this.getParameter(this.FRAMEBUFFER_BINDING)) draw.apply(this, a); };   // 不看画面，不画更快
  const on = new Map(), T = (id) => { const f = on.get(id); return new Touch({ identifier: id, target: f.el, clientX: f.p[0], clientY: f.p[1] }); };
  const send = (type, id) => { const f = on.get(id), t = T(id); if (type === 'touchend') on.delete(id); if (!f.off) f.el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: [...on.keys()].map(T), changedTouches: [t] })); };
  // off：落在题外面，题收不到它的按下，只在别人的 touches 里看得到
  window.DOWN = (id, p, off) => { on.set(id, { el: document.elementFromPoint(p[0], p[1]), p, off }); send('touchstart', id); };
  window.MOVE = async (id, P) => { for (const p of P) { on.get(id).p = p; send('touchmove', id); await SHOT.to(SHOT.t + 16); } };
  window.CANCEL = () => { const all = [...on.keys()], f = on.get(all[0]), L = all.map(T); on.clear(); f.el.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: true, touches: [], changedTouches: L })); };
  window.UP = (id, tap) => { const f = on.get(id); send('touchend', id); if (tap && !f.off) f.el.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
  // 图是真的去取，钟是假的：图还在路上就停钟等它，不然机器一忙，图没到就伸手了。开场以后页面里的定时器也是假的，真的先存一份
  const later = window.setTimeout.bind(window), now = performance.now.bind(performance), src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'), road = new Set();
  Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(v) { road.delete(this); if (v) { road.add(this); const off = () => road.delete(this); this.addEventListener('load', off, { once: true }); this.addEventListener('error', off, { once: true }); } src.set.call(this, v); } });
  const here = async () => { for (const t = now(); road.size;) { if (now() - t > 20000) throw new Error('台子没搭好：有图 20 秒还没到'); await new Promise((r) => later(r, 3)); } };
  window.WAIT = async (ms) => { for (const end = SHOT.t + ms; SHOT.t < end;) { await SHOT.to(Math.min(end, SHOT.t + 200)); await here(); } };
  window.TWEEN = (a, b, n) => Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n]);
};
// 每种题（在页面里跑）：path 第一根手指整条路；cut 走到第几点第二根落下；see 现在摆成什么样，收回去以后要和没碰过一样；hot 在手里没有；next 之后一根手指怎么玩；ok 玩成了没有
// 有的还写：grab 第一根抓到的是不是要查的那样东西；sent 第二根落下以前按理已经交了几份（不写是 0）。对不上就是台子没搭好，不算产品的
// 排序的位置照当前排版算：条按在字那一栏的正中，不碰右边工具那一栏；LINE 是捋到这就交的那条线，和 q-order/model.js 的 edge() 同一个式子
const KINDS = {
  choice: { look: 'paper', make: (k) => { const R = k.m.g.rows, x = 200, y = R[0].y0 + 14; return { path: [[x, y], ...TWEEN([x, y], [x, y + R[0].H + R[1].H + R[2].H], 20)], cut: 12, see: () => [k.m.g.a.t, k.m.g.b.t, k.m.g.state], hot: () => k.held === true, next: [TWEEN([x, y], [x, y + R[0].H + R[1].H - 17], 24), TWEEN([x, R[3].y0 + R[3].H - 14], [x, R[3].y0 + R[3].H - 14 - R[3].H + 6], 24)], ok: () => SHOT.live.acts.length === 1 }; } },
  dot: { scene: 'walk-choice-dot', look: 'stardust', make: (k) => { const g = k.scene.g, q = g.o[0], P = []; for (let s = 0; s <= 24; s += 1) { const a = q.a0 + g.need(q) * s / 24; P.push([195 + Math.cos(a) * g.RH, g.C + Math.sin(a) * g.RH]); } return { path: P, cut: 24, see: () => [!!g.held, !!g.at, g.ph], hot: () => !!g.held, next: [P], ok: () => SHOT.live.acts.length === 1 }; } },
  multi: { v1: true, look: 'paper', make: (k) => { const R = k.m.g.rows, y = R[0].y + R[0].H / 2; return { path: [[150, y], ...TWEEN([150, y], [215, y], 8)], cut: 8, far: [150, y + 90], see: () => k.m.picks(), hot: () => k.held === true, next: [[[150, R[1].y + R[1].H / 2]]], ok: () => k.m.picks().join() === '1' }; } },
  multidot: { v1: true, scene: 'multi-open', look: 'survival', make: (k) => { const g = k.scene.g, at = (i) => g.pos(g.o[i]).slice(0, 2); return { path: [at(0), at(0)], cut: 1, see: () => g.o.map((q) => !!q.on), hot: () => !!g.held, next: [[at(1)]], ok: () => g.o.map((q) => +!!q.on).join('') === '0100' }; } },
  image: { look: 'paper', make: (k) => { const ring = (i) => { const r = k.r.m.g.R[i], P = []; for (let a = 0; a <= 46; a += 1) { const t = a / 42 * Math.PI * 2 - 1; P.push([r.x + Math.cos(t) * (r.w + 10), k.top + r.y + Math.sin(t) * (r.h + 10)]); } return P; }; const g = k.r.m.g; return { path: ring(0), cut: 34, see: () => [g.ph, g.pick, g.lens.to], hot: () => k._shellHeld(), next: [ring(1)], ok: () => SHOT.live.acts.length === 1 }; } },
  spell: { look: 'paper', make: (k) => { const m = k.play.model, tile = (i) => { const e = [...document.querySelectorAll('.qs__k')][i].getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]; }, gap = (i) => { const e = [...document.querySelectorAll('.qs__g')][i].getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2 + 26]; }; return { path: [tile(0), ...TWEEN(tile(0), gap(0), 12)], cut: 12, see: () => [m.filled(), !!k.data.ghost], hot: () => !!k.data.ghost || k.data.tiles.some((t) => /scale\(\.95\)/.test(t.style)), next: [[tile(1), ...TWEEN(tile(1), gap(0), 12)]], ok: () => m.filled() === 1 }; } },
  order: { look: 'paper', make: (k) => { const G = k.game, m = G.model, L = G.layout, y = (s) => L.top + (s + 0.5) * L.h, x = (16 + m.g.tool.x - L.cw / 2 - 10) / 2; return { path: [[x, y(0)], ...TWEEN([x, y(0)], [x, y(2)], 14)], cut: 14, grab: () => !!m.g.hold.s, see: () => [m.order(), !!m.g.sel, !!m.g.sent], hot: () => !!m.g.hold, next: [[[m.g.tool.x, m.g.tool.y - 8], ...TWEEN([m.g.tool.x, m.g.tool.y - 8], [m.g.tool.x, m.g.end + 30], 30)]], ok: () => SHOT.live.acts.length === 1 }; } },
  // 捋到一半、还没到线：第二根一来就收回去，不交
  tool: { scene: 'walk-order', look: 'paper', make: (k) => { const m = k.game.model, L = k.game.layout, y0 = m.g.tool.y, LINE = Math.max(y0 + 6, L.top + L.h * 0.8 - 4), a = [m.g.tool.x, y0 - 8], half = [a[0], a[1] + (LINE - y0) * 0.6], end = m.g.end + 30; return { path: [a, ...TWEEN(a, half, 6), ...TWEEN(half, [a[0], end], 20)], cut: 6, grab: () => !!m.g.hold.t, see: () => [m.order(), !!m.g.sent, m.g.front <= L.top + 2], hot: () => !!m.g.hold, next: [[a, ...TWEEN(a, [a[0], end], 30)]], ok: () => SHOT.live.acts.length === 1 }; } },
  // 过了线、已经交了才来第二根：不重交，工具停在原处不再跟手；再拿起来接着捋到底，还是那一份
  past: { scene: 'walk-order', look: 'paper', make: (k) => { const m = k.game.model, L = k.game.layout, T = m.g.tool, y0 = T.y, LINE = Math.max(y0 + 6, L.top + L.h * 0.8 - 4), a = [T.x, y0 - 8], over = [a[0], LINE + 14], end = m.g.end + 30; let at = 0; return { path: [a, ...TWEEN(a, over, 10), ...TWEEN(over, [a[0], end], 20)], cut: 10, sent: 1, grab: () => !!m.g.hold.t, stop: () => { at = T.y; }, see: () => [m.order(), !!m.g.hold, at && Math.round((T.y - at) * 10)], hot: () => !!m.g.hold, next: () => { const p = [T.x, T.y - 8]; return [[p, ...TWEEN(p, [p[0], end], 30)]]; }, ok: () => SHOT.live.acts.length === 1 && !m.g.hold && m.g.auto === 1 }; } },
  match: { look: 'paper', make: (k) => { const m = k.r.m, H = m.g.H || (k.r.boxes().right[1].y - k.r.boxes().right[0].y), Y = (s) => k.top + k.r.y + (s + 0.5) * H, a = [290, Y(0)]; return { path: [a, ...TWEEN(a, [290, Y(2)], 18)], cut: 18, see: () => [m.kept().slots, m.kept().wait.length], hot: () => k._shellHeld(), next: [[[290, Y(0)], ...TWEEN([290, Y(0)], [290, Y(1)], 14), ...Array(14).fill([290, Y(1)]), ...TWEEN([290, Y(1)], [250, Y(1)], 10), ...Array(20).fill([250, Y(1)])]], ok: () => SHOT.live.acts.length === 1 }; } },
  sorting: { look: 'paper', make: (k) => { k._e.model.undemo(); const g = () => k._e.model.G, top = k._rect ? k._rect.top : 0, a = [g().raw[0], g().raw[1] + top], x = 280, y1 = (i) => g().L.rows[i].y1 + top; let y0 = 0; return { path: [a, ...TWEEN(a, [x, y1(0)], 10), ...TWEEN([x, y1(0)], [x, y1(1)], 10), ...TWEEN([x, y1(1)], [x, y1(3)], 14)], cut: 20, stop: () => { y0 = g().raw[1]; }, see: () => [g().ph, !!g().dn, Math.round(y0 && g().raw[1] - y0)], hot: () => !!g().dn, next: () => { const p = [g().raw[0], g().raw[1] + top]; return [[p, ...TWEEN(p, [p[0], y1(3)], 14)]]; }, ok: () => g().raw[1] > y0 + 40 }; } },
  story: { look: 'paper', make: (k) => { const z = k.m.z, o = z.m.o[0], L = o.lines, y = (l) => l.y + o.lh / 2, go = (l) => [[l.x + 4, y(l)], ...TWEEN([l.x + 4, y(l)], [l.x + l.w + 6, y(l)], 60)]; return { path: go(L[0]), cut: 24, see: () => [z.dn, z.st, SHOT.live.acts.length, o.s < 1], hot: () => z.dn, next: L.map(go), ok: () => SHOT.live.acts.length === 1, slow: 1500 }; } },
  table: { v1: true, look: 'survival', make: (k) => { const L = k.L, y = (i) => L.body + L.rows[i].y + L.rows[i].h / 2; return { path: [[60, y(0)], ...TWEEN([60, y(0)], [260, y(0)], 10)], cut: 10, far: [80, y(2)], see: () => [k.m.g.sel, k.m.g.rows.map((r) => !!r.struck)], hot: () => k.held === true, next: [[[80, y(1)]]], ok: () => k.m.g.sel === 1 }; } },
};

const HOW = (process.env.HOW || '长按不动,第二根落在题上,第二根落在题外,先松第一根,系统取消,切后台').split(',');   // 后三样：第二根落下以后先松的是第一根；来电、下拉那种取消；手里拿着时切后台
// 每一样都从头开，互不连累
async function one(b, [name, how], html, out) {
  const K = KINDS[name];
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }), errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.route(/^https?:/, (r) => (/sample\.test/.test(r.request().url()) ? r.fulfill({ body: PIC, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
  await p.goto('file://' + html[K.v1 ? 1 : 0]); await p.evaluate(HAND);
  let bad = '';
  try {
    bad = await p.evaluate(async ([o, src, how]) => {
      await SHOT.open(o); await WAIT(5200);
      const S = SHOT.live, k = S.kid(); k._shellHeld = () => !!S.s._held; const life = (n) => [S.s, k].forEach((c) => c._d.page.forEach((x) => x[n] && x[n].call(c)));
      const M = (0, eval)(`(${src})`)(k), J = (x) => JSON.stringify(x), P = M.path; 
      const clean = J(M.see()), n0 = S.acts.length;
      DOWN(1, P[0]); if (how === '长按不动') {
        await WAIT(1300); if (!M.hot()) return '按住 1.3 秒，手里的掉了';
        await MOVE(1, P.slice(1, M.cut + 1)); if (!M.hot() && S.acts.length === n0) return '长按以后拖不动';
        return '';
      }
      await MOVE(1, P.slice(1, M.cut + 1)); if (!M.hot()) return '台子没搭好：第一根没拿起来';
      const had = n0 + (M.sent || 0); if (M.grab && !M.grab()) return '台子没搭好：第一根抓错了东西'; if (S.acts.length !== had) return `台子没搭好：第二根还没来，已经交了 ${S.acts.length - n0} 份，按理是 ${had - n0}`;
      if (how === '系统取消' || how === '切后台') {
        if (M.stop) M.stop(); if (how === '系统取消') CANCEL(); else life('hide'); await WAIT(60); if (how === '切后台') { await MOVE(1, P.slice(M.cut + 1)); UP(1, true); life('show'); } await WAIT(M.slow || 900);
        if (S.acts.length !== had) return '被打断的那一下交出去了：' + J(S.acts[had].payload.detail || S.acts[had].payload.payload);
        if (J(M.see()) !== clean) return `没收回去：原来 ${clean}，现在 ${J(M.see())}`;
        const next = typeof M.next === 'function' ? M.next() : M.next; for (const Q of next) { DOWN(1, Q[0]); await MOVE(1, Q.slice(1)); await WAIT(33); UP(1); await WAIT(260); }
        await WAIT(300); return M.ok() ? '' : '打断以后再按，玩不动了：' + J(M.see());
      }
      const far = M.far || [330, 800], miss = how === '第二根落在题外'; DOWN(2, miss ? [195, 20] : far, miss); if (miss) await MOVE(1, [P[M.cut]]);
      const say = S.s._held && !M.sent ? '第二根落下，题还当手按着；' : ''; if (M.stop) M.stop();   // 分类的线停在哪算哪，从这里比
      await MOVE(1, P.slice(M.cut + 1).concat([P[P.length - 1]])); if (!miss) await MOVE(2, [[320, 790], [300, 760]]);
      if (how === '先松第一根') { UP(1, true); await WAIT(60); UP(2, true); } else { UP(2, true); await WAIT(60); UP(1, true); } await WAIT(M.slow || 900);
      if (S.acts.length !== had) return say + '被打断的那一下交出去了：' + J(S.acts[had].payload.detail || S.acts[had].payload.payload);
      if (J(M.see()) !== clean) return `${say}没收回去：原来 ${clean}，现在 ${J(M.see())}`;
      // 再来：一根还搭着，另一根抬了再按，照样能玩
      DOWN(1, P[0]); await MOVE(1, P.slice(1, 4)); DOWN(2, far); UP(1); await WAIT(M.slow || 700);
      const next = typeof M.next === 'function' ? M.next() : M.next; for (const Q of next) { DOWN(1, Q[0]); await MOVE(1, Q.slice(1)); await WAIT(33); UP(1); await WAIT(260); }
      await WAIT(300); return M.ok() ? say : say + '抬起一根再按，玩不动了：' + J(M.see());
    }, [{ scene: K.scene || (K.v1 ? `${name}-open` : `walk-${name}`), look: K.look, pal: 'default', w: 390, h: 844 }, K.make.toString(), how]);
  } catch (e) { bad = e.message.split('\n')[0]; }
  if (errs.length) bad = `${bad} 报错 ${errs[0].split('\n').slice(0, 2).join(' ')}`;
  out.push([`${name} · ${how}`, bad]); console.log(bad ? `✗ ${name} · ${how}：${bad}` : `✓ ${name} · ${how}`); await p.close();
}
(async () => {
  const html = ['pages/playrun/components/q-shell', 'tests/playrun/v-1'].map((d, i) => { const f = path.join(os.tmpdir(), `guard-${process.pid}-${i}.html`), h = buildPage(path.join(X, d)); fs.writeFileSync(f, h.html || h); return f; });
  const [part, parts] = (process.env.PART || '1/1').split('/').map(Number), all = Object.keys(KINDS).filter((k) => !ONLY.length || ONLY.includes(k)).flatMap((k) => HOW.map((how) => [k, how]));
  const mine = all.filter((_, i) => i % parts === part - 1), list = mine.slice(), out = [], jobs = Math.min(+process.env.JOBS || Math.min(4, os.cpus().length), mine.length); assert.ok(mine.length, '一样都没挑中');
  await Promise.all(Array.from({ length: jobs }, async () => {
    const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (let k = list.shift(); k; k = list.shift()) await one(b, k, html, out);
    await b.close();
  }));
  html.forEach((f) => fs.unlinkSync(f)); assert.strictEqual(out.length, mine.length, '有的没跑');
  const bad = out.filter((x) => x[1]).length; console.log(`${out.length} 样，错 ${bad}`); assert.strictEqual(bad, 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
