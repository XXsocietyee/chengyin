/* 票夹原型:一排卡,左右两张邻居永远露一点;整排 1:1 跟手,松手是一根从手指速度起步的真弹簧。 */
(function () {
  'use strict';
  var L = window.MotionLib, Spring = L.Spring, UI = L.UI, ALL = window.TICKETS;
  var $ = function (id) { return document.getElementById(id); };
  var frame = $('frame'), stage = $('stage'), rig = $('rig'), deck = $('deck'), counter = $('counter'), startBtn = $('start');
  var strips = [{ el: $('stripL'), row: $('rowL'), side: -1 }, { el: $('stripR'), row: $('rowR'), side: 1 }];
  strips.forEach(function (s) { s.glow = s.el.querySelector('.strip__glow'); });
  var bgs = [$('bg0'), $('bg1')], bgOn = 0;

  /* 规格(rpx,750 宽) */
  var CARD_W = 577, CARD_H = 865, STEP = 560, SIDE_SCALE = 0.86, TURN = 18, DIM = 0.45, STRIP_W = 28, NUDGE = 48;
  var COMMIT_PX = 80, FLICK_PX = 8, FLICK_V = 0.5, STRETCH = 0.25;
  var SOFT = L.PRESETS.soft, STD = L.PRESETS.standard;

  var n = +(L.qs('n') || L.store.get('wl.n', 5)); if (n !== 1 && n !== 2 && n !== 5) n = 5;
  var stripOn = (L.qs('strip') || String(L.store.get('wl.strip', 1))) !== '0';
  var sysRM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var RM = L.qs('rm') !== null ? L.qs('rm') === '1' : L.store.get('rm', sysRM);

  var g = {};                       // 几何(px)
  var pos = 0;                      // 整排位置,单位「步」;第 i 张卡离中心 d = i - pos
  var cur = -1, mode = 'idle', settleTo = 0, hapticIdx = 0, lastBase = null;
  var X = new Spring(SOFT.k, SOFT.c, 1, 290);    // 整排(px)
  var F = new Spring(SOFT.k, SOFT.c, 1);         // 翻面 0..1
  var A = new Spring(SOFT.k, SOFT.c, 1);         // 进场缩放 0..1
  var flipped = false, f = 0, flipSlot = null, timers = [];

  function mod(a, b) { return ((a % b) + b) % b; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function wrap() { return n >= 3; }
  function norm(i) { return wrap() ? mod(i, n) : clamp(i, 0, n - 1); }
  function ticketAt(vi) { return wrap() ? mod(vi, n) : (vi >= 0 && vi < n ? vi : -1); }

  /* ---------- 三张卡(上一张 / 当前 / 下一张),各带左右镜面条里的两份翻转副本 ---------- */
  var GO = '<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.6"><path d="M7 17L17 7M9 7h8v8"/></svg>';
  function cardHtml(back) {
    return '<div class="wc__flip"><div class="wc__face wc__front"><div class="wc__go">' + GO + '</div>' +
      '<div class="wc__t"><span class="wc__b"></span><span class="wc__s"></span><span class="wc__tag"></span></div>' +
      '<div class="wc__im"><i class="wc__img"></i></div><i class="wc__spec"><i class="wc__band"></i></i></div>' +
      (back ? '<div class="wc__face wc__back"><span class="wc__bn"></span><div class="wc__qr">' + window.QR_SVG + '</div><span class="wc__exp"></span></div>' : '') +
      '</div><i class="wc__dim"></i>';
  }
  function makeCard(parent, back, i) {
    var el = document.createElement('div');
    el.className = 'wc'; el.innerHTML = cardHtml(back);
    if (back) { el.setAttribute('role', 'button'); el.tabIndex = 0; el.setAttribute('data-slot', i); }
    parent.appendChild(el);
    return { el: el, front: el.querySelector('.wc__front'), flip: el.querySelector('.wc__flip'), dim: el.querySelector('.wc__dim'),
      spec: el.querySelector('.wc__spec'), band: el.querySelector('.wc__band'), img: el.querySelector('.wc__img') };
  }
  var slots = [];
  for (var i = 0; i < 3; i++) {
    slots.push({ ti: -2, vi: 0, d: 0, real: makeCard($('row'), true, i), m: [makeCard(strips[0].row, false, i), makeCard(strips[1].row, false, i)] });
  }
  function setContent(s, ti) {
    var t = ALL[ti];
    [s.real, s.m[0], s.m[1]].forEach(function (c) {
      c.el.querySelector('.wc__b').textContent = t.title;
      c.el.querySelector('.wc__s').textContent = t.sub;
      c.el.querySelector('.wc__tag').textContent = t.tag || '';
      c.el.querySelector('.wc__go').style.background = t.color;
      c.img.className = 'wc__img cv' + ti;
      c.front.classList.toggle('wc__front--locked', !!t.locked);
    });
    s.real.el.querySelector('.wc__bn').textContent = t.title;
    s.real.el.querySelector('.wc__exp').textContent = t.expiry || '';
  }

  /* ---------- 布局:全部由屏宽推出;矮屏整副卡等比缩小,不压到按钮 ---------- */
  function layout() {
    var u = UI.u, W = UI.W, H = UI.H;
    var navTop = UI.phone ? 56 : 91;
    $('back').style.top = (navTop - 44 + (44 - 64 * u) / 2) + 'px';
    $('title').style.top = navTop + 'px';
    var topLimit = navTop + 88 * u + 8, bottomLimit = H - (58 + 104 + 36) * u - 54 * u;
    var k = Math.min(1, (bottomLimit - topLimit) / (CARD_H * u)), du = u * k;
    g.du = du; g.W = W; g.cw = CARD_W * du; g.ch = CARD_H * du; g.step = STEP * du; g.P = 2700 * du;
    g.top = clamp(H / 2 - 414 * du, topLimit, Math.max(topLimit, bottomLimit - g.ch));
    X.restX = g.step * 5e-4; X.restV = g.step * 5e-3;
    rig.style.setProperty('--u', du + 'px');
    rig.style.transformOrigin = '50% ' + (g.top + g.ch / 2) + 'px';
    deck.style.top = g.top + 'px';
    counter.style.top = (g.top + g.ch + 24 * du) + 'px';
    slots.forEach(function (s) { s.real.el.style.webkitBoxReflect = 'below ' + (12 * du) + 'px linear-gradient(transparent 62%, rgba(255,255,255,.18))'; });
    /* 镜面条:高度取邻居卡在屏幕边缘处的投影高度,镜像轴是条的内侧边 */
    var sw = STRIP_W * du, sideH = g.ch * SIDE_SCALE;
    var edgeLocal = (g.step - W / 2) * Math.sin(TURN * Math.PI / 180);    // 屏幕边缘那一列离观察者更远多少
    var sh = sideH * g.P / (g.P + edgeLocal), st = g.top + (g.ch - sh) / 2;
    strips.forEach(function (s) {
      s.el.style.width = sw + 'px'; s.el.style.top = st + 'px'; s.el.style.height = sh + 'px';
      s.row.style.left = (s.side > 0 ? sw - W / 2 : W / 2) + 'px';
      s.row.style.top = (g.top - st) + 'px';
    });
    g.sw = sw;
    render();
  }

  /* ---------- 每帧:缩放、转角、压暗、高光全部由「离中心多远」推出 ---------- */
  function place(s, d) {
    s.d = d;
    var ad = Math.min(Math.abs(d), 1), cd = clamp(d, -1, 1), sg = d < 0 ? -1 : 1;
    var sc = 1 - (1 - SIDE_SCALE) * ad, rot = -TURN * cd, th = TURN * ad * Math.PI / 180;
    /* 朝中心转过去后,内侧边在透视里会缩进去;补回这段,内侧间距保持 24rpx */
    var hw = g.cw * sc / 2, comp = hw - hw * Math.cos(th) * g.P / (g.P + hw * Math.sin(th));
    var x = d * g.step - sg * comp;
    var tf = 'translate3d(' + x.toFixed(2) + 'px,0,0) perspective(' + g.P.toFixed(0) + 'px) rotateY(' + rot.toFixed(2) + 'deg) scale(' + sc.toFixed(4) + ')';
    var dim = (DIM * ad).toFixed(3), z = ad < 0.5 ? 3 : 2;
    var fade = ad > 0.5 ? 1 - clamp(f * 3, 0, 1) : 1;                    // 翻面时邻居淡出
    var cs = [s.real, s.m[0], s.m[1]];
    for (var i = 0; i < 3; i++) { cs[i].el.style.transform = tf; cs[i].dim.style.opacity = dim; cs[i].el.style.zIndex = z; }
    s.real.el.style.opacity = fade;
    /* 高光带:只在途中出现(sin) */
    var spec = RM ? 0 : Math.sin(Math.PI * ad);
    s.real.spec.style.opacity = spec.toFixed(3);
    /* 走完一步,光带正好从卡的右沿扫到左沿;走到一半时在卡中间、最亮 */
    if (spec > 0.001) s.real.band.style.transform = 'translate3d(' + (((d < 0 ? 1 + d : d) * 1.24 - 0.24) * g.cw).toFixed(1) + 'px,0,0) skewX(-12deg)';
    s.x = x; s.hw = hw;
  }

  function render() {
    var base = Math.round(pos);
    for (var o = -1; o <= 1; o++) {
      var vi = base + o, s = slots[mod(vi, 3)], ti = ticketAt(vi);
      if (s.ti !== ti) {
        s.ti = ti;
        var show = ti >= 0 ? '' : 'none';
        s.real.el.style.display = show; s.m[0].el.style.display = show; s.m[1].el.style.display = show;
        if (ti >= 0) setContent(s, ti);
      }
      s.vi = vi;
      if (ti >= 0) place(s, vi - pos);
    }
    var c = norm(base);
    if (c !== cur) onCentre(c);
    if (base !== lastBase) { lastBase = base; labels(base); }
    /* 镜面条:有卡压到它的取景区才出现;一张卡穿过时最多提亮 20% */
    var nf = 1 - clamp(f * 3, 0, 1), glow = RM ? 0 : 0.2 * Math.sin(Math.PI * Math.abs(pos - base));
    for (var k = 0; k < 2; k++) {
      var st = strips[k], cover = 0, zs = g.W / 2 - 2 * g.sw;
      for (var j = 0; j < 3; j++) {
        var q = slots[j]; if (q.ti < 0) continue;
        var edge = st.side > 0 ? q.x + q.hw : -(q.x - q.hw);
        var inner = st.side > 0 ? q.x - q.hw : -(q.x + q.hw);
        if (inner < g.W / 2) cover = Math.max(cover, clamp((edge - zs) / g.sw, 0, 1));
      }
      st.el.style.opacity = (cover * nf).toFixed(3);
      st.glow.style.opacity = glow.toFixed(3);
    }
  }

  function labels(base) {
    slots.forEach(function (s) {
      var el = s.real.el, t = ALL[s.ti];
      if (!t) return;
      var o = s.vi - base;
      el.removeAttribute('aria-disabled');
      if (o === 0) {
        if (t.locked) { el.setAttribute('aria-label', t.tag + '，' + t.title); el.setAttribute('aria-disabled', 'true'); }
        else el.setAttribute('aria-label', (flipped ? '翻回正面' : '出示入场码') + '，' + t.title);
      } else el.setAttribute('aria-label', (o > 0 ? '下一张票：' : '上一张票：') + t.title);
    });
  }

  function onCentre(c) {
    cur = c;
    bgOn = 1 - bgOn;
    bgs[bgOn].className = 'bg bd' + c + ' vis';
    bgs[1 - bgOn].classList.remove('vis');
    counter.textContent = n > 1 ? (c + 1) + ' / ' + n : '';
    var t = ALL[c];
    startBtn.classList.toggle('off', !!t.locked);
    startBtn.setAttribute('aria-label', '开始游戏：' + t.title);
  }

  /* ---------- 松手 / 点邻居:同一根弹簧,从当前的位置和速度起步 ---------- */
  function settle(target, v) {
    mode = 'settle'; settleTo = target;
    X.set(SOFT.k, SOFT.c); X.x = pos * g.step; X.v = v; X.to = target * g.step;
    var idx = norm(target);
    if (idx !== hapticIdx) { hapticIdx = idx; L.haptic(); }           // 换了当前票:轻轻一下,只在动作完成(松手)时
    L.run(X, function (x) { pos = x / g.step; render(); }, function () { mode = 'idle'; pos = target; render(); });
  }
  /* 减少动效:0.15s 交叉淡入,不动、不转、不扫光 */
  function swap(change) {
    var ghost = document.createElement('div');
    ghost.className = 'ghost'; ghost.appendChild(rig.cloneNode(true));
    change();
    stage.appendChild(ghost);
    void ghost.offsetWidth; ghost.style.opacity = 0;
    setTimeout(function () { if (ghost.parentNode) ghost.parentNode.removeChild(ghost); }, 180);
  }
  function goTo(target) {
    if (!wrap()) target = clamp(target, 0, n - 1);
    if (flipped) return;
    if (RM) {
      if (target === Math.round(pos)) return;
      swap(function () { pos = target; render(); });
      return;
    }
    settle(target, 0);
  }

  /* ---------- 翻面出示入场码(软弹簧;翻着的时候邻居和镜面条淡出、不能滑) ---------- */
  function setFlip(on) {
    var s = slots[mod(Math.round(pos), 3)];
    if (on && ALL[s.ti].locked) return;
    flipped = on; if (on) flipSlot = s;
    lastBase = null;
    if (RM) { swap(function () { f = on ? 1 : 0; paintFlip(); render(); }); L.stop(F); F.x = f; return; }
    F.to = on ? 1 : 0;
    L.run(F, function (v) { f = v; paintFlip(); render(); }, function () { f = F.to; paintFlip(); render(); });
  }
  function paintFlip() {
    if (flipSlot) flipSlot.real.flip.style.transform = f === 0 ? '' : 'perspective(' + g.P.toFixed(0) + 'px) rotateY(' + (180 * f).toFixed(2) + 'deg)';
  }

  /* ---------- 手势 ---------- */
  var touch = null;
  function rubber(raw) {              // 1 张票 / 2 张票的两端:只走手指的 25%
    if (wrap()) return raw;
    var hi = n - 1;
    return raw < 0 ? raw * STRETCH : raw > hi ? hi + (raw - hi) * STRETCH : raw;
  }
  function unrubber(p) { if (wrap()) return p; var hi = n - 1; return p < 0 ? p / STRETCH : p > hi ? hi + (p - hi) / STRETCH : p; }
  function slotOf(target) {
    var el = target && target.closest ? target.closest('.wc[data-slot]') : null;
    return el ? slots[+el.getAttribute('data-slot')] : null;
  }
  L.drag(stage, {
    start: function (d) {
      touch = { slot: slotOf(d.target), rest: mode === 'idle' && !F._e, anchor: mode === 'settle' ? settleTo : Math.round(pos), live: false };
      if (flipped || RM) return;
      L.stop(X);                       // 回弹途中再摸:接住,停在当前位置
      mode = 'drag'; touch.live = true; touch.raw0 = unrubber(pos);
    },
    move: function (d) {
      if (!touch || !touch.live) return;
      pos = rubber(touch.raw0 - d.dx / g.step);
      render();
    },
    end: function (d, cancelled) {
      var t = touch; touch = null;
      if (!t) return;
      var tap = !cancelled && Math.abs(d.dx) < FLICK_PX && Math.abs(d.dy) < FLICK_PX;
      var travel = Math.abs(d.dx), dir = d.dx < 0 ? 1 : -1;
      var commit = !cancelled && (travel > COMMIT_PX || (travel > FLICK_PX && Math.abs(d.vx) > FLICK_V && (d.vx < 0) === (d.dx < 0)));
      if (flipped) { if (tap && t.slot && t.slot === flipSlot) setFlip(false); return; }
      if (RM) {
        if (tap) tapOn(t.slot); else if (commit) goTo(Math.round(pos) + dir);
        return;
      }
      if (tap && t.rest) { mode = 'idle'; pos = t.anchor; render(); tapOn(t.slot); return; }
      var near = Math.round(pos), target = near !== t.anchor ? near : (commit ? t.anchor + dir : t.anchor);
      if (!wrap()) target = clamp(target, 0, n - 1);
      var out = !wrap() && (pos < 0 || pos > n - 1);
      settle(target, -d.vx * 1000 * (out ? STRETCH : 1));
    }
  });
  function tapOn(s) {
    if (!s || s.ti < 0) return;
    var o = s.vi - Math.round(pos);
    if (o === 0) setFlip(true);
    else goTo(s.vi);                   // 点露出来的那张:同一根弹簧把它带到中间
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') goTo(Math.round(pos) + 1);
    else if (e.key === 'ArrowLeft') goTo(Math.round(pos) - 1);
    else if ((e.key === 'Enter' || e.key === ' ') && document.activeElement && document.activeElement.classList.contains('wc')) {
      e.preventDefault();
      var s = slotOf(document.activeElement);
      if (flipped) { if (s === flipSlot) setFlip(false); } else tapOn(s);
    }
  });

  /* ---------- 开始游戏:压扁 → 松手标准弹簧;点下去填满(原页此后进游戏,原型里填满后复位) ---------- */
  L.press(startBtn, { sx: 1.02, sy: 0.95, spring: function () { return STD; }, tap: function () {
    if (startBtn.classList.contains('wl-start--go')) return;
    L.haptic();
    startBtn.classList.add('wl-start--go');
    setTimeout(function () {
      var fill = startBtn.querySelector('.wl-start__fill');
      fill.style.transition = 'none'; startBtn.classList.remove('wl-start--go');
      void fill.offsetWidth; fill.style.transition = '';
    }, 1100);
  } });

  /* ---------- 进场 + 首访轻推 ---------- */
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  function nudge() {
    if (RM || n < 2 || mode !== 'idle' || flipped) return;
    mode = 'settle'; settleTo = Math.round(pos);
    X.set(SOFT.k, SOFT.c); X.x = pos * g.step; X.to = settleTo * g.step;
    X.v = L.impulse(SOFT.k, SOFT.c, 1, NUDGE * g.du);                  // 一记初速:整排往左滑 48rpx 再弹回
    var to = settleTo;
    L.run(X, function (x) { pos = x / g.step; render(); }, function () { mode = 'idle'; pos = to; render(); });
  }
  function arrive() {
    clearTimers(); L.stop(X); L.stop(F); L.stop(A);
    pos = 0; f = 0; F.x = 0; flipped = false; mode = 'idle'; hapticIdx = 0; lastBase = null; cur = -1;
    if (flipSlot) { flipSlot.real.flip.style.transform = ''; flipSlot = null; }
    slots.forEach(function (s) { s.ti = -2; });
    layout();
    stage.classList.remove('in'); startBtn.classList.remove('wl-start--lit');
    void stage.offsetWidth;
    stage.classList.add('in');
    if (RM) { rig.style.transform = ''; return; }
    A.x = 0; A.v = 0; A.to = 1;
    L.run(A, function (v) { rig.style.transform = 'scale(' + (0.94 + 0.06 * v).toFixed(4) + ')'; }, function () { rig.style.transform = ''; });
    timers.push(setTimeout(function () { startBtn.classList.add('wl-start--lit'); }, 350));
    if (n >= 2 && !L.store.get('wl.nudged', false) && L.qs('nudge') !== '0') {
      timers.push(setTimeout(function () { if (mode === 'idle' && !flipped) { L.store.set('wl.nudged', true); nudge(); } }, 350 + 600));
    }
  }

  /* ---------- 抽屉 ---------- */
  function applyFlags() {
    frame.classList.toggle('no-strip', !stripOn);
    frame.classList.toggle('rm', RM);
    UI.reduced = RM;
  }
  L.drawer();
  L.seg($('segN'), n, function (v) { n = +v; L.store.set('wl.n', n); arrive(); });
  L.seg($('segStrip'), stripOn ? 1 : 0, function (v) { stripOn = v === '1'; L.store.set('wl.strip', stripOn ? 1 : 0); applyFlags(); });
  L.seg($('segRM'), RM ? 1 : 0, function (v) { RM = v === '1'; L.store.set('rm', RM); applyFlags(); arrive(); });
  $('replay').addEventListener('click', function () { L.store.del('wl.nudged'); if (mode === 'idle') { L.store.set('wl.nudged', true); nudge(); } });

  applyFlags();
  var first = true;
  L.fit(frame, function () { if (first) { first = false; arrive(); } else layout(); });

  /* 截图 / 自测用的钩子 */
  window.__wallet = { state: function () { return { pos: pos, mode: mode, cur: cur, f: f, flipped: flipped, n: n, g: g, rm: RM }; }, goTo: goTo, flip: setFlip, nudge: nudge };
})();
