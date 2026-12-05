/* 弹簧页:三档弹簧放到真实控件上。每个控件左边「CSS 曲线」(WXSS transition 能做到的),右边「真弹簧」(WXS 逐帧积分)。 */
(function () {
  'use strict';
  var L = window.MotionLib, Spring = L.Spring, UI = L.UI;
  var $ = function (id) { return document.getElementById(id); };
  var frame = $('frame');
  var DEF = L.PRESETS, S = L.store.get('sp.S', null) || JSON.parse(JSON.stringify(DEF));
  var sysRM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var RM = L.qs('rm') !== null ? L.qs('rm') === '1' : L.store.get('rm', sysRM);
  var CURVE = { soft: 'cubic-bezier(.3,1.25,.4,1)', standard: 'cubic-bezier(.2,1.4,.5,1)', bouncy: 'cubic-bezier(.34,1.56,.64,1)' };
  var EXIT = 'cubic-bezier(.4,0,1,1)';

  function mk(kind, scale) { var s = new Spring(S[kind].k, S[kind].c, 1, scale); s.kind = kind; return s; }
  /* 改道:沿用当前位置和速度;减少动效时直接到位 */
  function go(s, to, fn, end) {
    var p = S[s.kind]; s.set(p.k, p.c); s.to = to;
    if (RM) { L.stop(s); s.x = to; fn(to, s); if (end) end(); return; }
    L.run(s, fn, end);
  }
  function reflow(el) { void el.offsetWidth; }
  function curScale(el) { try { return new DOMMatrixReadOnly(getComputedStyle(el).transform).a; } catch (e) { return 1; } }
  function blink(el) { el.style.transition = 'none'; el.style.opacity = 0; reflow(el); el.style.transition = 'opacity .15s linear'; el.style.opacity = 1; }
  function std() { return S.standard; }
  function tapOnly(el, fn) { return L.press(el, { css: true, sx: 1, sy: 1, spring: std, tap: fn }); }

  /* ---------- 按钮:压下 1.02 宽 x 0.95 高;整行:均匀 0.98。松手走标准弹簧 ---------- */
  function pill(el, tap) { return L.press(el, { css: el.getAttribute('data-eng') === 'css', sx: 1.02, sy: 0.95, spring: std, tap: tap }); }
  function rowp(el, tap) { return L.press(el, { css: el.getAttribute('data-eng') === 'css', sx: 0.98, sy: 0.98, spring: std, tap: tap }); }
  pill($('btnCss'), L.haptic); pill($('btnSp'), L.haptic);
  rowp($('rowCss'), L.haptic); rowp($('rowSp'), L.haptic);

  /* ---------- 标签栏:图标压到 0.86 再弹回(弹跳档);选中底从 60% 宽长出来 ---------- */
  var ICON = {
    home: ['<path d="M4 10.4 12 4l8 6.4v8.3a1.3 1.3 0 0 1-1.3 1.3h-3.9v-5.2a1.3 1.3 0 0 0-1.3-1.3h-3a1.3 1.3 0 0 0-1.3 1.3V20H5.3A1.3 1.3 0 0 1 4 18.7z" stroke="#F8F8F8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
      '<path d="M11.4 3.2a1 1 0 0 1 1.2 0l8.2 6.5c.25.2.4.5.4.8v8.3a2.2 2.2 0 0 1-2.2 2.2h-4.2a.6.6 0 0 1-.6-.6v-4.7a.8.8 0 0 0-.8-.8h-2.8a.8.8 0 0 0-.8.8v4.7a.6.6 0 0 1-.6.6H5.2A2.2 2.2 0 0 1 3 18.8v-8.3c0-.3.15-.6.4-.8z" fill="#F8F8F8" fill-rule="evenodd" clip-rule="evenodd"/>'],
    roam: ['<circle cx="12" cy="12" r="8.6" stroke="#F8F8F8" stroke-width="1.8"/><path d="m15.2 8.8-1.7 4.7-4.7 1.7 1.7-4.7z" stroke="#F8F8F8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
      '<path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm3.6 5.2a.6.6 0 0 0-.8-.1l-5 1.8a.9.9 0 0 0-.5.5l-1.8 5a.6.6 0 0 0 .8.8l5-1.8a.9.9 0 0 0 .5-.5l1.8-5a.6.6 0 0 0 0-.7z" fill="#F8F8F8" fill-rule="evenodd" clip-rule="evenodd"/>'],
    club: ['<circle cx="9.3" cy="8.4" r="3.4" stroke="#F8F8F8" stroke-width="1.8"/><path d="M3.4 19.6c.6-3.2 3-5 5.9-5s5.3 1.8 5.9 5" stroke="#F8F8F8" stroke-width="1.8" stroke-linecap="round"/><path d="M15.4 5.2a3.3 3.3 0 0 1 0 6.4M17.6 14.8c1.6.6 2.7 2.4 3 4.8" stroke="#F8F8F8" stroke-width="1.8" stroke-linecap="round"/>',
      '<circle cx="9.3" cy="8.4" r="4.3" fill="#F8F8F8"/><path d="M2.5 19.4c.7-3.8 3.5-5.9 6.8-5.9s6.1 2.1 6.8 5.9a.9.9 0 0 1-.9 1.1H3.4a.9.9 0 0 1-.9-1.1z" fill="#F8F8F8"/><path d="M15.4 5.2a3.3 3.3 0 0 1 0 6.4M17.6 14.8c1.6.6 2.7 2.4 3 4.8" stroke="#F8F8F8" stroke-width="1.8" stroke-linecap="round"/>'],
    mine: ['<circle cx="12" cy="8" r="3.9" stroke="#F8F8F8" stroke-width="1.8"/><path d="M4.6 20c.8-3.4 3.8-5.4 7.4-5.4s6.6 2 7.4 5.4" stroke="#F8F8F8" stroke-width="1.8" stroke-linecap="round"/>',
      '<circle cx="12" cy="8" r="4.8" fill="#F8F8F8"/><path d="M3.7 19.8c.9-3.9 4.3-6.1 8.3-6.1s7.4 2.2 8.3 6.1a1 1 0 0 1-1 1.2H4.7a1 1 0 0 1-1-1.2z" fill="#F8F8F8"/>']
  };
  var TABS = [['home', '首页'], ['roam', '漫游'], ['club', '俱乐部'], ['mine', '我的']];
  function svg(inner, cls) { return '<svg class="' + cls + '" viewBox="0 0 24 24" fill="none">' + inner + '</svg>'; }
  function tabbar(root) {
    var css = root.getAttribute('data-eng') === 'css', items = [], on = 0;
    TABS.forEach(function (t, i) {
      var el = document.createElement('div');
      el.className = 'tb__item' + (i === 0 ? ' is-on' : ''); el.setAttribute('role', 'tab'); el.setAttribute('aria-label', t[1]);
      el.innerHTML = '<i class="tb__pill"></i><span class="tb__ic">' + svg(ICON[t[0]][0], 'off') + svg(ICON[t[0]][1], 'on') + '</span><span class="tb__lb">' + t[1] + '</span>';
      root.appendChild(el);
      var it = { el: el, pill: el.querySelector('.tb__pill'), grow: mk('standard') };
      it.grow.x = 1;
      items.push(it);
      L.press(el, { css: css, target: el.querySelector('.tb__ic'), sx: 0.86, sy: 0.86, spring: function () { return S.bouncy; }, tap: function () { select(i); } });
    });
    function select(i) {
      if (i === on) return;
      items[on].el.classList.remove('is-on'); items[i].el.classList.add('is-on'); on = i;
      L.haptic();
      if (css) return;
      var it = items[i]; L.stop(it.grow); it.grow.x = 0.6;
      go(it.grow, 1, function (v) { it.pill.style.transform = 'scaleX(' + v.toFixed(4) + ')'; });
    }
  }
  tabbar($('tbCss')); tabbar($('tbSp'));

  /* ---------- 标签 / 筛选:滑动指示条。前沿走标准弹簧、后沿走软弹簧 —— 走的时候拉长,到了合拢 ---------- */
  function edges(paint) {
    var a = mk('soft', 100), b = mk('standard', 100);
    return {
      a: a, b: b,
      jump: function (l, r) { L.stop(a); L.stop(b); a.x = a.to = l; b.x = b.to = r; paint(l, r); },
      move: function (l, r) {
        var right = (l + r) > (a.to + b.to);
        a.kind = right ? 'soft' : 'standard'; b.kind = right ? 'standard' : 'soft';
        var p = function () { paint(a.x, b.x); };
        go(a, l, p); go(b, r, p);
      }
    };
  }
  var relayout = [];
  function tabs(root, labels) {
    var css = root.getAttribute('data-eng') === 'css', on = 0, els = [];
    labels.forEach(function (t, i) {
      var el = document.createElement('div');
      el.className = 'tab' + (i === 0 ? ' is-on' : ''); el.setAttribute('role', 'tab');
      el.innerHTML = '<span class="tab__t">' + t + '<i>' + t + '</i></span>';
      root.appendChild(el); els.push(el);
      tapOnly(el, function () { select(i); });
    });
    var ind = document.createElement('i'); ind.className = 'tabs__ind'; root.appendChild(ind);
    function paint(l, r) { ind.style.transform = 'translate3d(' + l.toFixed(2) + 'px,0,0) scaleX(' + (Math.max(2, r - l) / 100).toFixed(4) + ')'; }
    var e = edges(paint);
    function span(i) { var t = els[i].querySelector('.tab__t'); return [t.offsetLeft, t.offsetLeft + t.offsetWidth]; }
    function select(i) {
      if (i === on) return;
      els[on].classList.remove('is-on'); els[i].classList.add('is-on'); on = i;
      L.haptic();
      var s = span(i);
      if (RM) { e.jump(s[0], s[1]); blink(ind); return; }
      if (css) { e.jump(s[0], s[1]); return; }
      e.move(s[0], s[1]);
    }
    function place() { var s = span(on), tr = ind.style.transition; ind.style.transition = 'none'; e.jump(s[0], s[1]); reflow(ind); ind.style.transition = tr; }
    relayout.push(place);
  }
  var TAB_LABELS = ['推荐', '附近', '城市定向', '自由探索'];
  tabs($('tabsCss'), TAB_LABELS); tabs($('tabsSp'), TAB_LABELS);

  /* 筛选胶囊:两层圆角裁切相交出一颗两头都圆的药丸,左右沿各走各的弹簧;全程只有 translate */
  function seg(root, labels) {
    var css = root.getAttribute('data-eng') === 'css', on = 0, n = labels.length;
    var spans = labels.map(function (t) { return '<span>' + t + '</span>'; }).join('');
    root.innerHTML = '<div class="seg__base">' + spans + '</div><div class="seg__a"><div class="seg__b"><div class="seg__fill"><div class="seg__base">' + spans + '</div></div></div></div>';
    var A = root.querySelector('.seg__a'), B = root.querySelector('.seg__b'), Fl = root.querySelector('.seg__fill'), W = 0;
    function paint(l, r) {
      A.style.transform = 'translate3d(' + (r - W).toFixed(2) + 'px,0,0)';
      B.style.transform = 'translate3d(' + (l - r + W).toFixed(2) + 'px,0,0)';
      Fl.style.transform = 'translate3d(' + (-l).toFixed(2) + 'px,0,0)';
    }
    var e = edges(paint);
    function span(i) { return [i * W / n, (i + 1) * W / n]; }
    [].forEach.call(root.querySelector('.seg__base').children, function (el, i) {
      el.setAttribute('role', 'tab');
      tapOnly(el, function () {
        if (i === on) return;
        on = i; L.haptic();
        var s = span(i);
        if (RM) { e.jump(s[0], s[1]); blink(A); return; }
        if (css) { e.jump(s[0], s[1]); return; }
        e.move(s[0], s[1]);
      });
    });
    relayout.push(function () {
      W = A.offsetWidth;
      var s = span(on), els = [A, B, Fl];
      els.forEach(function (x) { x.style.transition = 'none'; });
      e.jump(s[0], s[1]); reflow(A);
      els.forEach(function (x) { x.style.transition = ''; });
    });
  }
  var SEG_LABELS = ['全部', '进行中', '已通关', '已过期'];
  seg($('segCss'), SEG_LABELS); seg($('segSp'), SEG_LABELS);

  /* ---------- 开关:原生样子,只有一下触感 ---------- */
  (function () {
    var sw = $('sw');
    function toggle() { sw.setAttribute('aria-checked', sw.getAttribute('aria-checked') !== 'true'); L.haptic(); }
    tapOnly($('swRow'), toggle);
    sw.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); } });
  })();

  /* ---------- 弹窗:0.92 → 1 软弹簧,遮罩 200ms 淡入;退出一律 150ms 淡出 + 缩小,不回弹 ---------- */
  var mo = $('mo'), moCard = $('moCard'), moS = mk('soft');
  function openMo(kind) {
    var calm = kind === 'calm';
    $('moT').textContent = calm ? '删除这张票？' : '加入队伍';
    $('moD').textContent = calm ? '删除后无法恢复' : '夜巡小队 · 3 / 5 人';
    $('moOk').textContent = calm ? '删除' : '加入';
    $('moOk').className = 'btn' + (calm ? ' btn--danger' : '');
    var from = parseFloat(getComputedStyle(moCard).opacity) < 0.05 ? 0.92 : curScale(moCard);   // 退到一半又打开:从当前大小接着走
    L.stop(moS);
    mo.classList.add('is-open');
    if (RM) { moCard.style.transition = ''; return; }
    if (kind === 'spring') {
      moCard.style.transition = 'opacity .15s linear';
      moS.x = from;
      go(moS, 1, function (v) { moCard.style.transform = 'scale(' + v.toFixed(4) + ')'; });
    } else {
      moCard.style.transition = 'none'; moCard.style.transform = 'scale(' + (calm ? Math.max(from, 0.96) : from) + ')'; reflow(moCard);
      /* 平静档(付款 / 删除 / 报错):减速落定,不过冲 */
      moCard.style.transition = calm ? 'transform 220ms cubic-bezier(.22,.61,.36,1), opacity .2s linear' : 'transform 320ms ' + CURVE.soft + ', opacity .15s linear';
      moCard.style.transform = 'scale(1)';
    }
  }
  function closeMo() {
    var cur = curScale(moCard);
    L.stop(moS);
    moCard.style.transition = 'none'; moCard.style.transform = 'scale(' + cur + ')'; reflow(moCard);
    moCard.style.transition = 'transform 150ms ' + EXIT + ', opacity 150ms linear';
    moCard.style.transform = 'scale(.96)';
    mo.classList.remove('is-open');
  }
  pill($('moCss'), function () { openMo('css'); });
  pill($('moSp'), function () { openMo('spring'); });
  rowp($('moCalm'), function () { openMo('calm'); });
  [].forEach.call(mo.querySelectorAll('[data-close]'), function (el) {
    tapOnly(el, function () { if (el.id === 'moOk') L.haptic(); closeMo(); });
  });

  /* ---------- 底部面板:开到一半能接住再扔回去;向上最多过冲 8rpx;松手用手指速度 ---------- */
  var sh = $('sh'), shPanel = $('shPanel'), shMask = $('shMask'), shY = mk('soft', 400), shEng = 'spring', shH = 400, shTimer = 0, shOpt = 0;
  (function () {
    var opts = ['12月6日 周六 14:00', '12月7日 周日 10:00', '12月13日 周六 14:00'];
    $('shOpts').innerHTML = opts.map(function (t, i) {
      return '<div class="sh__opt' + (i === 0 ? ' is-on' : '') + '" role="radio" data-opt="' + i + '"><span>' + t + '</span><svg viewBox="0 0 24 24" fill="none" stroke="#F8F8F8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>';
    }).join('');
  })();
  function shPaint(y) {
    var lim = 8 * UI.u, d = y < 0 ? -lim * Math.tanh(-y / lim) : y;      // 向上软限位 8rpx;面板底色往下多铺了一截,不露缝
    shPanel.style.transform = 'translate3d(0,' + d.toFixed(2) + 'px,0)';
    shMask.style.opacity = Math.max(0, Math.min(1, 1 - y / shH)).toFixed(3);
  }
  function openSh(eng) {
    clearTimeout(shTimer);
    var was = sh.classList.contains('is-open');
    shEng = eng; shH = shPanel.offsetHeight;
    sh.classList.add('is-open');
    if (RM) { shPanel.style.transition = ''; shMask.style.transition = ''; shMask.style.opacity = 1; return; }
    if (eng === 'css') {
      shPanel.style.transition = 'none'; shMask.style.transition = 'none';
      if (!was) { shPanel.style.transform = 'translate3d(0,' + shH + 'px,0)'; shMask.style.opacity = 0; }
      reflow(shPanel);
      shPanel.style.transition = 'transform 320ms ' + CURVE.soft; shMask.style.transition = 'opacity 300ms linear';
      shPanel.style.transform = 'translate3d(0,0,0)'; shMask.style.opacity = 1;
      return;
    }
    shPanel.style.transition = 'none'; shMask.style.transition = 'none';
    if (!was) { L.stop(shY); shY.x = shH; }
    shY.kind = 'soft'; shY.restX = shH * 5e-4; shY.restV = shH * 5e-3;
    go(shY, 0, shPaint);
  }
  function closeSh(v) {
    if (RM) { shMask.style.opacity = 0; sh.classList.remove('is-open'); return; }
    if (shEng === 'css') {
      shPanel.style.transition = 'transform 250ms ' + EXIT; shMask.style.transition = 'opacity 250ms linear';
      shPanel.style.transform = 'translate3d(0,' + shH + 'px,0)'; shMask.style.opacity = 0;
      shTimer = setTimeout(function () { sh.classList.remove('is-open'); }, 260);
      return;
    }
    /* 退出不回弹:同一刚度的临界阻尼,带着手指速度落下去 */
    var k = S.soft.k; shY.set(k, 2 * Math.sqrt(k)); shY.to = shH; if (v != null) shY.v = v;
    L.run(shY, shPaint, function () { sh.classList.remove('is-open'); });
  }
  var shTouch = null;
  L.drag(shPanel, {
    start: function () {
      shTouch = { live: shEng === 'spring' && !RM, moving: !!shY._e };
      if (shTouch.live) { L.stop(shY); shTouch.y0 = shY.x; }             // 开到一半也能接住
    },
    move: function (d) { if (shTouch && shTouch.live) { shY.x = shTouch.y0 + d.dy; shPaint(shY.x); } },
    end: function (d, cancelled) {
      var t = shTouch; shTouch = null; if (!t) return;
      var tap = !cancelled && Math.abs(d.dx) < 8 && Math.abs(d.dy) < 8;
      if (tap && !t.moving) {
        var o = d.target.closest && d.target.closest('[data-opt]');
        if (o) { $('shOpts').children[shOpt].classList.remove('is-on'); shOpt = +o.getAttribute('data-opt'); o.classList.add('is-on'); L.haptic(); }
        else if (d.target.closest && d.target.closest('[data-ok]')) { L.haptic(); closeSh(0); return; }
        if (t.live) { shY.v = 0; openSh('spring'); }
        return;
      }
      if (!t.live) return;
      var v = d.vy * 1000;
      if (v > 500 || (shY.x > shH * 0.4 && v > -200)) closeSh(v);
      else { shY.v = v; openSh('spring'); }
    }
  });
  tapOnly(shMask, function () { closeSh(0); });
  pill($('shCss'), function () { openSh('css'); });
  pill($('shSp'), function () { openSh('spring'); });

  /* ---------- 下拉:从打开它的控件里长出来(0.9 宽 x 0.6 高 → 1,原点在触发点,标准弹簧) ---------- */
  var pop = $('pop'), popCatch = $('popCatch'), popS = mk('standard');
  function popPaint(v) { pop.style.transform = 'scale(' + (0.9 + 0.1 * v).toFixed(4) + ',' + (0.6 + 0.4 * v).toFixed(4) + ')'; }
  function openPop(trigger, eng) {
    var fr = frame.getBoundingClientRect(), tr = trigger.getBoundingClientRect(), sc = UI.scale;
    var left = (tr.left - fr.left) / sc, top = (tr.bottom - fr.top) / sc + 12 * UI.u, w = pop.offsetWidth, h = pop.offsetHeight;
    var up = top + h > UI.H - 16;
    if (up) top = (tr.top - fr.top) / sc - 12 * UI.u - h;
    left = Math.min(left, UI.W - w - 16);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    pop.style.transformOrigin = ((tr.left + tr.width / 2 - fr.left) / sc - left) + 'px ' + (up ? '100%' : '0');
    L.stop(popS);
    pop.style.transition = 'none'; popPaint(0); reflow(pop);
    pop.style.transition = '';
    pop.classList.add('is-open'); popCatch.classList.add('is-open');
    if (RM) return;
    if (eng === 'css') { pop.style.transition = 'transform 380ms ' + CURVE.standard + ', opacity .12s linear'; popPaint(1); }
    else { popS.x = 0; go(popS, 1, popPaint); }
  }
  function closePop() {
    var m; try { m = new DOMMatrixReadOnly(getComputedStyle(pop).transform); } catch (e) { m = { a: 1, d: 1 }; }
    L.stop(popS);
    pop.style.transition = 'none'; pop.style.transform = 'scale(' + m.a + ',' + m.d + ')'; reflow(pop);
    pop.style.transition = 'transform 150ms ' + EXIT + ', opacity 150ms linear, visibility 0s 150ms';
    pop.style.transform = 'scale(.96,.85)';
    pop.classList.remove('is-open'); popCatch.classList.remove('is-open');
  }
  pill($('popCss'), function () { openPop($('popCss'), 'css'); });
  pill($('popSp'), function () { openPop($('popSp'), 'spring'); });
  tapOnly(popCatch, closePop);
  [].forEach.call(pop.children, function (el) { tapOnly(el, function () { L.haptic(); closePop(); }); });

  /* ---------- 轻提示:软弹簧上浮 16rpx;收起照旧(150ms 加速淡出) ---------- */
  var ct = $('ct'), ctS = mk('soft', 8), ctTimer = 0, ctUp = false;
  function toast(eng) {
    clearTimeout(ctTimer);
    var rise = 16 * UI.u, from = ctUp ? (function () { try { return new DOMMatrixReadOnly(getComputedStyle(ct).transform).f; } catch (e) { return 0; } })() : rise;
    L.stop(ctS); ctUp = true;
    if (RM) { ct.style.transition = ''; ct.style.opacity = 1; }
    else if (eng === 'css') {
      ct.style.transition = 'none'; ct.style.transform = 'translate3d(0,' + from + 'px,0)'; reflow(ct);
      ct.style.transition = 'transform 320ms ' + CURVE.soft + ', opacity .15s linear';
      ct.style.transform = 'translate3d(0,0,0)'; ct.style.opacity = 1;
    } else {
      ct.style.transition = 'opacity .15s linear'; ct.style.opacity = 1;
      ctS.x = from; go(ctS, 0, function (y) { ct.style.transform = 'translate3d(0,' + y.toFixed(2) + 'px,0)'; });
    }
    ctTimer = setTimeout(function () {
      ctUp = false; L.stop(ctS);
      ct.style.transition = 'opacity 150ms ' + EXIT + ', transform 150ms ' + EXIT;
      ct.style.opacity = 0; ct.style.transform = 'translate3d(0,' + rise + 'px,0)';
    }, 1800);
  }
  pill($('ctCss'), function () { toast('css'); });
  pill($('ctSp'), function () { toast('spring'); });

  /* ---------- 点赞:弹跳档一跳;取消不跳 ---------- */
  var HEART = 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z';
  function like(el) {
    var css = el.getAttribute('data-eng') === 'css', n = 128, s = mk('bouncy');
    s.x = s.to = 1;
    el.innerHTML = '<span class="like__ic"><svg class="off" viewBox="0 0 24 24" fill="none" stroke="#F8F8F8" stroke-width="1.8" stroke-linejoin="round"><path d="' + HEART + '"/></svg><svg class="on" viewBox="0 0 24 24" fill="#E5484D"><path d="' + HEART + '"/></svg></span><span>' + n + '</span>';
    var ic = el.firstChild, num = el.lastChild;
    el.setAttribute('aria-label', '点赞');
    tapOnly(el, function () {
      var on = el.classList.toggle('is-on');
      num.textContent = on ? ++n : --n;
      if (!on) return;
      L.haptic();
      if (RM) return;
      if (css) {
        ic.style.transition = 'none'; ic.style.transform = 'scale(.7)'; reflow(ic);
        ic.style.transition = 'transform 450ms ' + CURVE.bouncy; ic.style.transform = 'scale(1)';
      } else {
        s.v += L.impulse(S.bouncy.k, S.bouncy.c, 1, 0.3);                // 一记初速:顶到约 1.3 再落回
        go(s, 1, function (v) { ic.style.transform = 'scale(' + v.toFixed(4) + ')'; });
      }
    });
  }
  like($('likeCss')); like($('likeSp'));

  /* ---------- 角标:跳到 1.15 再落定 ---------- */
  function bell(el) {
    var css = el.getAttribute('data-eng') === 'css', n = 3, s = mk('bouncy'), timer = 0;
    s.x = s.to = 1;
    el.innerHTML = '<svg viewBox="0 0 24 24" fill="none"><path d="M18 9.5c0-3.3-2.7-6-6-6s-6 2.7-6 6c0 5.3-2 6.5-2 6.5h16s-2-1.2-2-6.5z" stroke="#F8F8F8" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.3 19.5a2 2 0 0 0 3.4 0" stroke="#F8F8F8" stroke-width="1.7" stroke-linecap="round"/></svg><span class="bell__n">' + n + '</span>';
    var b = el.lastChild;
    el.setAttribute('aria-label', '消息');
    tapOnly(el, function () {
      b.textContent = ++n > 99 ? '99+' : n;
      if (RM) return;
      if (css) {
        clearTimeout(timer);
        b.style.transition = 'transform 90ms cubic-bezier(.22,.61,.36,1)'; b.style.transform = 'scale(1.15)';
        timer = setTimeout(function () { b.style.transition = 'transform 450ms ' + CURVE.bouncy; b.style.transform = 'scale(1)'; }, 90);
      } else {
        L.stop(s); s.x = Math.min(s.x, 1.05);
        s.v = L.impulse(S.bouncy.k, S.bouncy.c, 1, 1.15 - s.x);
        go(s, 1, function (v) { b.style.transform = 'scale(' + v.toFixed(4) + ')'; });
      }
    });
  }
  bell($('bellCss')); bell($('bellSp'));

  /* ---------- 余额数字滚上去(数字不过冲:临界阻尼) ---------- */
  (function () {
    var el = $('bal'), val = 1280, s = new Spring(400, 40, 1, 50);
    s.x = s.to = val;
    function fmt(v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
    pill($('balAdd'), function () {
      val += 50; L.haptic();
      if (RM) { L.stop(s); s.x = val; el.textContent = fmt(val); return; }
      var k = S.standard.k; s.set(k, 2 * Math.sqrt(k)); s.to = val;
      L.run(s, function (v) { el.textContent = fmt(Math.min(v, val)); }, function () { el.textContent = fmt(val); });
    });
  })();

  /* ---------- 抽屉:三档弹簧的刚度 / 阻尼,实时生效 ---------- */
  var NAMES = { soft: '软 · 大面', standard: '标准 · 控件', bouncy: '弹跳 · 小件' };
  function readout(kind) {
    var p = S[kind], m = L.measure(p.k, p.c, 1);
    $('o_' + kind).textContent = 'ζ ' + m.zeta.toFixed(2) + ' · 过冲 ' + (m.overshoot * 100).toFixed(1) + '% · ' + Math.round(m.settle * 1000) + 'ms';
    $('k_' + kind + '_v').textContent = p.k; $('c_' + kind + '_v').textContent = p.c;
    $('k_' + kind).value = p.k; $('c_' + kind).value = p.c;
  }
  $('sliders').innerHTML = Object.keys(NAMES).map(function (kind) {
    return '<div class="sp"><b>' + NAMES[kind] + '</b><br><output id="o_' + kind + '"></output>' +
      '<div class="r"><span>k</span><input type="range" id="k_' + kind + '" min="100" max="600" step="5" aria-label="' + NAMES[kind] + ' 刚度"><em id="k_' + kind + '_v"></em></div>' +
      '<div class="r"><span>c</span><input type="range" id="c_' + kind + '" min="8" max="50" step="0.5" aria-label="' + NAMES[kind] + ' 阻尼"><em id="c_' + kind + '_v"></em></div></div>';
  }).join('');
  Object.keys(NAMES).forEach(function (kind) {
    ['k', 'c'].forEach(function (f) {
      $(f + '_' + kind).addEventListener('input', function () { S[kind][f] = +this.value; L.store.set('sp.S', S); readout(kind); });
    });
    readout(kind);
  });
  $('reset').addEventListener('click', function () { S = JSON.parse(JSON.stringify(DEF)); L.store.del('sp.S'); Object.keys(NAMES).forEach(readout); });
  function applyRM() { frame.classList.toggle('rm', RM); UI.reduced = RM; }
  L.drawer();
  L.seg($('segRM'), RM ? 1 : 0, function (v) { RM = v === '1'; L.store.set('rm', RM); applyRM(); });
  applyRM();
  L.fit(frame, function () { relayout.forEach(function (f) { f(); }); });

  window.__springs = { S: function () { return S; }, openSh: openSh, openMo: openMo, toast: toast, sheetY: function () { return shY.x; } };
})();
