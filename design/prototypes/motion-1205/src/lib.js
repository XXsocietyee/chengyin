/* motion-1205 共用库:弹簧积分器 + 逐帧驱动 + 带速度的拖拽 + 触感 + 机身/抽屉。
   两个原型页内联同一份;test/spring.test.js 在 node 里直接 require 本文件。 */
(function (root) {
  'use strict';

  /* ---------- 弹簧:F = -k(x - to) - c·v,半隐式欧拉,1ms 子步 ---------- */
  function Spring(k, c, m, scale) {
    this.k = k; this.c = c; this.m = m || 1;
    this.x = 0; this.v = 0; this.to = 0; this.done = true;
    var s = scale || 1;            // 量纲:1 = 0..1 的进度;像素弹簧传一步的像素数
    this.restX = s * 5e-4; this.restV = s * 5e-3;
    this._e = null;
  }
  Spring.prototype.set = function (k, c) { this.k = k; this.c = c; return this; };
  Spring.prototype.step = function (dt) {
    if (!(dt > 0)) return this.x;
    var n = Math.ceil(dt / 0.001), h = dt / n, x = this.x, v = this.v, k = this.k, c = this.c, m = this.m, to = this.to;
    for (var i = 0; i < n; i++) { v += ((-k * (x - to) - c * v) / m) * h; x += v * h; }
    this.x = x; this.v = v;
    if (Math.abs(x - to) < this.restX && Math.abs(v) < this.restV) { this.x = to; this.v = 0; this.done = true; }
    else this.done = false;
    return this.x;
  };

  /* 0→1 阶跃(初速 0)的实测:阻尼比、过冲、进入 ±1% 后不再出来的时间 */
  function measure(k, c, m) {
    m = m || 1;
    var s = new Spring(k, c, m); s.x = 0; s.to = 1; s.restX = 0; s.restV = 0;
    var peak = 0, settle = 0, h = 0.001;
    for (var t = h; t <= 3; t += h) {
      s.step(h);
      if (s.x > peak) peak = s.x;
      if (Math.abs(s.x - 1) > 0.01) settle = t;
    }
    return { zeta: c / (2 * Math.sqrt(k * m)), overshoot: Math.max(0, peak - 1), settle: settle };
  }

  /* 静止处给一记初速,让位移峰值正好是 peak(轻推、点赞一跳、角标一跳用) */
  function impulse(k, c, m, peak) {
    var s = new Spring(k, c, m || 1); s.x = 0; s.to = 0; s.v = 1; s.restX = 0; s.restV = 0;
    var top = 0;
    for (var i = 0; i < 3000 && s.v > 0; i++) { s.step(0.001); if (s.x > top) top = s.x; }
    return peak / top;
  }

  /* ---------- 逐帧驱动:一个 rAF 跑所有在动的弹簧 ---------- */
  var active = [], raf = 0, last = 0;
  var now = function () { return (root.performance && performance.now) ? performance.now() : Date.now(); };
  function tick(t) {
    raf = 0;
    var dt = Math.min(0.064, Math.max(0, (t - last) / 1000)); last = t;
    var list = active.slice();
    for (var i = 0; i < list.length; i++) {
      var e = list[i], s = e.s;
      if (s._e !== e) continue;
      s.step(dt);
      e.fn(s.x, s);
      if (s.done && s._e === e) {
        active.splice(active.indexOf(e), 1); s._e = null;
        if (e.end) e.end();
      }
    }
    if (active.length && !raf) raf = root.requestAnimationFrame(tick);
  }
  /* 启动或改道:位置和速度都沿用当前值(可打断) */
  function run(s, fn, end) {
    s.done = false;
    if (!s._e) { s._e = { s: s }; active.push(s._e); }
    s._e.fn = fn; s._e.end = end;
    if (!raf) { last = now(); raf = root.requestAnimationFrame(tick); }
  }
  /* 接住:停在当前位置,速度清零 */
  function stop(s) {
    if (s._e) { var i = active.indexOf(s._e); if (i >= 0) active.splice(i, 1); s._e = null; }
    s.v = 0; s.done = true;
  }

  /* ---------- 机身与环境 ---------- */
  var UI = { W: 390, H: 844, u: 0.52, scale: 1, phone: false, reduced: false };
  function qs(k) {
    try { var m = new RegExp('[?&]' + k + '=([^&]*)').exec(root.location.search); return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; }
  }
  var store = {
    get: function (k, d) { try { var v = root.localStorage.getItem('motion1205.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { root.localStorage.setItem('motion1205.' + k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { root.localStorage.removeItem('motion1205.' + k); } catch (e) {} }
  };
  function fit(frame, cb) {
    function go() {
      var iw = root.innerWidth, ih = root.innerHeight;
      UI.phone = iw <= 520;
      if (UI.phone) { UI.W = iw; UI.H = ih; UI.scale = 1; }
      else { UI.W = 390; UI.H = 844; UI.scale = Math.min(1, (ih - 24) / 844); }
      UI.u = UI.W / 750;
      frame.style.width = UI.W + 'px'; frame.style.height = UI.H + 'px';
      frame.style.transform = UI.scale < 1 ? 'scale(' + UI.scale + ')' : '';
      frame.style.setProperty('--u', UI.u + 'px');
      document.body.classList.toggle('is-phone', UI.phone);
      if (cb) cb(UI);
    }
    root.addEventListener('resize', go);
    go();
  }

  /* ---------- 触感:轻、一次。没有 vibrate 的 iOS 用系统开关的原生触感;都没有就静默 ---------- */
  function haptic() {
    if (UI.reduced) return;
    try {
      if (navigator.vibrate) { navigator.vibrate(8); return; }
      if (!('ontouchstart' in root)) return;
      var l = document.createElement('label'), i = document.createElement('input');
      i.type = 'checkbox'; i.setAttribute('switch', ''); l.style.display = 'none'; l.appendChild(i);
      document.head.appendChild(l); l.click(); document.head.removeChild(l);
    } catch (e) {}
  }

  /* ---------- 拖拽:触摸 + 鼠标,带松手速度(px/ms,取最后 100ms) ---------- */
  function drag(el, h, opt) {
    opt = opt || {};
    var st = null, lastTouch = 0;
    function pt(t) { return { x: t.clientX / UI.scale, y: t.clientY / UI.scale }; }
    function info() {
      var vx = 0, vy = 0, sm = st.sm, n = sm.length, t = now();
      if (n > 1 && t - sm[n - 1].t < 60) {
        var a = sm[0], b = sm[n - 1], dt = b.t - a.t;
        if (dt > 0) { vx = (b.x - a.x) / dt; vy = (b.y - a.y) / dt; }
      }
      return { x: st.x, y: st.y, dx: st.x - st.x0, dy: st.y - st.y0, vx: vx, vy: vy, dur: t - st.t0, target: st.target };
    }
    function begin(e, p, id) {
      st = { id: id, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: now(), sm: [{ x: p.x, y: p.y, t: now() }], target: e.target };
      if (h.start && h.start(info(), e) === false) st = null;
    }
    function moveTo(p, e) {
      st.x = p.x; st.y = p.y;
      var t = now(); st.sm.push({ x: p.x, y: p.y, t: t });
      while (st.sm.length > 2 && t - st.sm[0].t > 100) st.sm.shift();
      if (h.move) h.move(info(), e);
    }
    function finish(e, cancelled) { var i = info(); st = null; if (h.end) h.end(i, !!cancelled, e); }
    function find(list) { for (var i = 0; i < list.length; i++) if (list[i].identifier === st.id) return list[i]; return null; }

    el.addEventListener('touchstart', function (e) {
      lastTouch = now();
      if (st) return;
      var t = e.changedTouches[0]; begin(e, pt(t), t.identifier);
    }, { passive: true });
    el.addEventListener('touchmove', function (e) {
      if (!st) return;
      var t = find(e.changedTouches); if (!t) return;
      if (!opt.scroll && e.cancelable) e.preventDefault();
      moveTo(pt(t), e);
    }, { passive: !!opt.scroll });
    function tEnd(e) {
      lastTouch = now();
      if (!st) return;
      var t = find(e.changedTouches); if (!t) return;
      st.x = pt(t).x; st.y = pt(t).y;
      finish(e, e.type === 'touchcancel');
    }
    el.addEventListener('touchend', tEnd);
    el.addEventListener('touchcancel', tEnd);

    el.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || st || now() - lastTouch < 800) return;
      begin(e, pt(e), 'mouse');
      if (!st) return;
      function mm(ev) { if (st) moveTo(pt(ev), ev); }
      function mu(ev) {
        root.removeEventListener('mousemove', mm); root.removeEventListener('mouseup', mu);
        if (st) { st.x = pt(ev).x; st.y = pt(ev).y; finish(ev, false); }
      }
      root.addEventListener('mousemove', mm); root.addEventListener('mouseup', mu);
    });
  }

  /* ---------- 按压:80ms 压下(临界阻尼,不回弹),松手走 release 弹簧 ----------
     opt: sx/sy 压下时的宽/高比例;spring() 返回 {k,c};css=true 时只切 class,交给 CSS 曲线;tap 回调 */
  var PRESS_K = 6400, PRESS_C = 160;   // 临界阻尼,约 80ms 到位
  function press(el, opt) {
    var p = new Spring(PRESS_K, PRESS_C, 1), sx = opt.sx - 1, sy = opt.sy - 1, target = opt.target || el;
    function paint(v) { target.style.transform = 'scale(' + (1 + sx * v) + ',' + (1 + sy * v) + ')'; }
    function to(v, k, c) {
      if (opt.css || UI.reduced) return;
      p.set(k, c); p.to = v; run(p, paint);
    }
    drag(el, {
      start: function () { el.classList.add('is-down'); to(1, PRESS_K, PRESS_C); },
      move: function (d) { if (Math.abs(d.dx) > 10 || Math.abs(d.dy) > 10) el.classList.remove('is-down'); },
      end: function (d, cancelled) {
        var hit = el.classList.contains('is-down') && !cancelled;
        el.classList.remove('is-down');
        var s = opt.spring(); to(0, s.k, s.c);
        if (hit && opt.tap) opt.tap(d);
      }
    }, { scroll: true });
    return p;
  }

  /* ---------- 抽屉:桌面常驻在机身旁,手机上是角落里的一个小钮 ---------- */
  function drawer() {
    var d = document.getElementById('drawer'), b = document.getElementById('drawerBtn');
    if (!d || !b) return;
    b.addEventListener('click', function () { d.classList.toggle('is-open'); b.setAttribute('aria-expanded', d.classList.contains('is-open')); });
  }
  /* 分段选择:<div data-seg="key"><button data-v="1">…  */
  function seg(el, value, onChange) {
    var btns = el.querySelectorAll('button');
    function paint(v) { for (var i = 0; i < btns.length; i++) btns[i].setAttribute('aria-pressed', String(btns[i].getAttribute('data-v')) === String(v)); }
    for (var i = 0; i < btns.length; i++) btns[i].addEventListener('click', function () { var v = this.getAttribute('data-v'); paint(v); onChange(v); });
    paint(value);
  }

  var api = { Spring: Spring, measure: measure, impulse: impulse, run: run, stop: stop, UI: UI, qs: qs, store: store,
    fit: fit, haptic: haptic, drag: drag, press: press, drawer: drawer, seg: seg, now: now,
    PRESETS: { soft: { k: 260, c: 26 }, standard: { k: 400, c: 30 }, bouncy: { k: 300, c: 20 } } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MotionLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
