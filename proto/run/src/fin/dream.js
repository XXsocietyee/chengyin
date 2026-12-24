/* 入梦：同一张票，五种进法。一版一个文件 dream-a.js … dream-e.js，登记到 DREAM.of。接口见 DREAM.md。【finale 组长】 */
const DREAM = {name: {in: '卷进去', fly: '飞进去', c: '走进画'}, of: {}, pick: null,
  /* 飞进去：四套主题四种飞法，一套一个文件 fly-<主题>.js，登记到 DREAM.of['fly-<主题>']，规矩见 FLY.md */
  get: look => DREAM.of[DREAM.pick === 'fly' || DREAM.pick === 'in' ? DREAM.pick + '-' + look : DREAM.pick || 'in-' + look] || null,   /* 没指定就走这套主题定稿的「卷进去」；还没接进来的主题返回 null，照旧走 MORPH */
  /* 手指和倾斜：一直更新，画的时候读。x、y 是屏幕里的位置，vx、vy 每秒多少像素，hold 按了多少毫秒 */
  hands(el) {
    const t = {x: ph().offsetWidth / 2, y: ph().offsetHeight / 2, down: false, vx: 0, vy: 0, hold: 0, moved: 0, tx: 0, ty: 0}; let at = 0, lx = 0, ly = 0, lt = 0, sx = 0, sy = 0;
    const p = e => { const b = el.getBoundingClientRect(), k = el.offsetWidth / b.width; return [(e.clientX - b.left) * k, (e.clientY - b.top) * k]; };
    const mv = e => { const [x, y] = p(e), n = FIN.clk == null ? performance.now() : FIN.clk, d = Math.max(8, n - lt); t.vx = (x - lx) / d * 1000; t.vy = (y - ly) / d * 1000; [lx, ly, lt] = [x, y, n]; t.x = x; t.y = y; if (t.down) t.moved = Math.max(t.moved, Math.hypot(x - sx, y - sy)); else { t.tx = (x / el.offsetWidth - .5) * 2; t.ty = (y / el.offsetHeight - .5) * 2; } };
    el.addEventListener('pointerdown', e => { mv(e); t.down = true; t.moved = 0; [sx, sy] = [t.x, t.y]; at = FIN.clk == null ? performance.now() : FIN.clk; try { el.setPointerCapture(e.pointerId); } catch (_) {} }); el.addEventListener('pointermove', mv);
    const up = () => { if (!t.down) return; t.down = false; if ((FIN.clk == null ? performance.now() : FIN.clk) - at < 220 && t.moved < 8) t.tap && t.tap(); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { t.down = false; });
    const tl = e => { if (e.gamma == null) return; t.tx = clamp(e.gamma / 30, -1, 1); t.ty = clamp((e.beta - 45) / 30, -1, 1); }; addEventListener('deviceorientation', tl);
    t.tick = n => { t.hold = t.down ? n - at : 0; if (n - lt > 80) { t.vx *= .8; t.vy *= .8; } }; t.off = () => removeEventListener('deviceorientation', tl); return t;
  }};
addEventListener('keydown', e => { if (e.key === 'Escape' && FIN.run && FIN.run.back && FIN.run.back()) e.preventDefault(); });
/* 截图用：时间由脚本拨。start 停在第 0 毫秒；to(ms) 一帧一帧走到那一刻（底下那一屏是真的，要给它真时间）；t = [毫秒, x, y, 按着没有] 的列表，代替手指 */
/* 换封面试：真产品里封面是创作者随便传的一张图，每一版都要对这四张成立 */
DREAM.cov = {'': 'assets/dream/cover.jpg', portrait: 'assets/dream/any/portrait.jpg', poster: 'assets/dream/any/poster.jpg', shop: 'assets/dream/any/shop.jpg'};
DREAM.film = {async start(k, look, pal, hands) { const go = document.querySelectorAll('.twp button'); FIN.clk = null; RP.set(0, look || 'stardust', pal || ''); RP.go('dream-' + k, ''); for (let i = 0; i < 100 && !document.querySelector('.wlt-go'); i++) await sleep(50); await sleep(1800); this.h = (hands || []).slice(); this.t = 0; FIN.clk = 1000; FIN._f = null; document.querySelector('.wlt-go').click(); for (let i = 0; i < 200 && !FIN._f; i++) await sleep(20); return !!FIN._f; },
  async to(ms) { while (this.t < ms && FIN._f) { this.t += 1000 / 60; FIN.clk = 1000 + this.t; while (this.h.length && this.h[0][0] <= this.t) { const [, x, y, d] = this.h.shift(), l = document.querySelector('.fin-l'); if (l) { const b = l.getBoundingClientRect(), k = b.width / l.offsetWidth, ev = n => l.dispatchEvent(new PointerEvent(n, {bubbles: true, pointerId: 1, clientX: b.left + x * k, clientY: b.top + y * k})); if (d && !this.d) ev('pointerdown'); else if (!d && this.d) ev('pointerup'); ev('pointermove'); this.d = d; } } const f = FIN._f; FIN._f = null; f(); await sleep(document.querySelector('.wlt') ? 0 : 12); } return !!document.querySelector('.fin-l'); },
  end() { FIN.clk = null; const f = FIN._f; FIN._f = null; f && f(); }};
