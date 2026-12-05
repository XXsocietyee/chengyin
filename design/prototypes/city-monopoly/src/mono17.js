/* ================= v26 · Dynamic Island: navigation, hints and alerts live in the island (after the user's reference) ================= */
/* In the app this is a Live Activity + Dynamic Island. Here the phone frame's island is made live. */
const ISLE = $("#phone .island"); ISLE.id = "island";
const ISL = { open: false, alert: null, coach: null, key: "", navId: null, navTotal: 1, navT0: 0, openUntil: 0, mins: "" };
/* priority: alerts, then guided steps, then navigation, then passing tips */
const islMode = () => ISL.alert ? "alert" : ISL.coach && !ISL.coach.tip ? "coach" : G.route ? "nav" : ISL.coach ? "coach" : null;
function islandDraw() { const mode = islMode(), s = mode === "nav" ? shopById2(G.route.id) : null, key = [mode, ISL.open, ISL.alert && ISL.alert.id, ISL.coach && ISL.coach.html, s && s.id].join("|");
  ISLE.className = "island" + (mode ? " on m-" + mode : "") + (mode && ISL.open ? " open" : "") + (ISL.coach && ISL.coach.tip ? " is-tip" : ""); if (key === ISL.key) return; ISL.key = key; if (!mode) { ISLE.innerHTML = ""; return; }
  if (mode === "alert") { const a = ISL.alert; ISLE.innerHTML = `<button class="is-compact" data-a="isl-toggle" aria-label="${esc(a.title)}"><i class="is-dot" style="background:${a.col || "#3A3A3C"}">${sf("bulb", 13, 2.3)}</i><b>${a.amt || "新消息"}</b></button>
    <div class="is-body is-alert"><span class="is-aic" style="background:${a.col || "#3A3A3C"}">${a.icon}</span><span class="is-atx"><b>${esc(a.title)}</b><small>${esc(a.sub)}</small></span>${a.amt ? `<em class="num">${a.amt}</em>` : ""}</div>`; return; }
  if (mode === "coach") { const c = ISL.coach, n = (c.html.match(/gco-n">([^<]+)</) || [])[1]; ISLE.innerHTML = `<button class="is-compact" data-a="isl-toggle" aria-label="提示"><i class="is-dot" style="background:#FFD60A;color:#000">${sf("bulb", 13, 2.3)}</i><b>${n ? "引导 " + n : "提示"}</b></button><div class="is-body"><div class="gcoach ${c.tip ? "tip" : ""}" role="status">${c.html}</div></div>`; return; }
  const P = PEOPLE[s.owner], c = catC(s), own = s.owner === "me", house = s.owner === "house";
  ISLE.innerHTML = `<button class="is-compact" data-a="isl-toggle" aria-label="导航去${esc(s.name)}，点开看路线"><i class="is-dot" style="background:${c};color:${catInk(c)}">${sf("turn", 13, 2.5)}</i><b class="num" id="isMin"></b></button>
    <div class="is-body is-nav" style="--cc:${c};--ci:${catInk(c)}"><div class="is-head"><div class="is-flap" aria-hidden="true"><span class="fd"><i>0</i></span><span class="fd"><i>0</i></span><em>分钟</em></div>
      <div class="is-tt"><small><i class="pc-dot"></i>导航 · ${s.chance ? "机会格" : s.cat}</small><b id="isTitle">去 ${esc(s.name)}</b><span id="isSub"></span><div class="is-prog"><i><u></u></i><i><u></u></i><i><u></u></i></div></div></div>
      <canvas class="is-map" width="706" height="232" aria-label="路线小地图"></canvas>
      <div class="is-foot">${house ? `<span class="gav" style="width:36px;height:36px;font-size:15px;background:#3A3A3C;color:#fff">空</span>` : avatar(s.owner, 36)}<span><b>${house ? "无人持有" : own ? "你的店" : P.n + "的店"}</b><small>${s.chance ? "到了能抽一张机会卡" : house ? "到了可以圈下" : own ? "回去看看，顺便保住它" : `到了打卡付 ${visitPrice(s)} 城币`}</small></span>
        <button class="is-btn" data-a="route-x" aria-label="结束导航">${sf("xmark", 17, 2.4)}</button><button class="is-btn pri" data-a="route-go" aria-label="开始走">${sf("walk", 19, 2.2)}</button></div></div>`; ISL.mins = ""; islandTick(performance.now()); }
/* per-frame: minutes (flip digits), distance, progress, mini map */
function islandTick(t) { const mode = islMode(); if (ISL.alert && t > ISL.alert.until) { ISL.alert = null; if (!ISL.coach && !(G.route && t < ISL.openUntil)) ISL.open = !!ISL.coach; islandDraw(); return; }
  if (!G.route) ISL.navId = null; if (mode !== "nav" && !(mode === "alert" && G.route && ISL.navId !== G.route.id)) { if (!mode && ISL.key) islandDraw(); return; } const s = shopById2(G.route.id); if (ISL.navId !== s.id) { ISL.alert = null; ISL.navId = s.id; ISL.navTotal = Math.max(40, dm(s)); ISL.navT0 = t; ISL.open = true; ISL.openUntil = t + 5200; islandDraw(); }
  if (ISL.open && ISL.openUntil && t > ISL.openUntil && !G.walk) { ISL.open = false; ISL.openUntil = 0; islandDraw(); } if (G.walk && ISL.openUntil && t > ISL.openUntil) { ISL.open = false; ISL.openUntil = 0; islandDraw(); }
  const d = dm(s), m = walkMin(d), mm = String(Math.min(99, m)).padStart(2, "0"), p = clamp(1 - d / ISL.navTotal, 0, 1), near = d <= AT;
  if (mm !== ISL.mins) { const tiles = ISLE.querySelectorAll(".fd i"); [...mm].forEach((ch, i) => { const el = tiles[i]; if (!el || el.textContent === ch) return; el.textContent = ch; el.animate && el.animate([{ transform: "rotateX(-88deg)", opacity: .2 }, { transform: "rotateX(12deg)", opacity: 1, offset: .7 }, { transform: "rotateX(0)" }], { duration: 420, easing: "cubic-bezier(.2,.9,.3,1)" }); }); ISL.mins = mm; const c = $("#isMin"); if (c) { c.textContent = near ? "到了" : `${m} 分钟`; c.animate && c.animate([{ transform: "translateY(6px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 300, easing: "ease-out" }); } }
  const sub = $("#isSub"), ti = $("#isTitle"); if (sub) { const tx = near ? "就在门口" : `${fmtD(d)} · ${G.walk ? "正在走" : "点右下角开始走"}`; if (sub.textContent !== tx) sub.textContent = tx; } if (ti) { const tx = (near ? "到了 · " : "去 ") + s.name; if (ti.textContent !== tx) ti.textContent = tx; }
  ISLE.querySelectorAll(".is-prog u").forEach((u, i) => { u.style.transform = `scaleX(${clamp(p * 3 - i, 0, 1)})`; });
  if (ISL.open) islandMap(t, s); }
function islandMap(t, s) { const cv2 = ISLE.querySelector(".is-map"), g = cv2 && cv2.getContext("2d"); if (!g || !g.setLineDash || !G.route) return; const W = 353, H = 116, path = G.route.path, c = catC(s); g.setTransform(2, 0, 0, 2, 0, 0);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of [...path, G.me, s]) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const k = Math.min((W - 90) / Math.max(60, x1 - x0), (H - 44) / Math.max(40, y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, X = x => W / 2 + (x - cx) * k, Y = y => H / 2 + 4 + (y - cy) * k, R = Math.max(W / k, H / k) * .6;
  g.fillStyle = "#0E0E10"; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = "round";
  for (const pass of [0, 1]) { g.beginPath(); for (const e of SEGS) { if ((e.c <= 1) !== !!pass) continue; if (e.x1 < cx - R || e.x0 > cx + R || e.y1 < cy - R || e.y0 > cy + R) continue; g.moveTo(X(e.ax), Y(e.ay)); g.lineTo(X(e.bx), Y(e.by)); } g.strokeStyle = pass ? "#2E2E33" : "#222226"; g.lineWidth = pass ? 5 : 3; g.stroke(); }
  /* the route ahead is dotted and draws itself in; the part already walked is a solid glowing line */
  const draw = clamp((t - ISL.navT0) / 900, 0, 1), n = Math.max(2, Math.ceil(path.length * draw)); g.beginPath(); for (let i = 0; i < n; i++) { const p = path[i]; i ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y)); } g.setLineDash([1, 6]); g.strokeStyle = "rgba(245,245,247,.55)"; g.lineWidth = 2.4; g.stroke(); g.setLineDash([]);
  let bi = 0, bd = 1e9; path.forEach((p, i) => { const d = Math.hypot(p.x - G.me.x, p.y - G.me.y); if (d < bd) { bd = d; bi = i; } });
  if (bi > 0 || G.walk) { for (const [w, a] of [[9, .22], [3.4, 1]]) { g.beginPath(); for (let i = 0; i <= bi; i++) { const p = path[i]; i ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y)); } g.lineTo(X(G.me.x), Y(G.me.y)); g.strokeStyle = c; g.globalAlpha = a; g.lineWidth = w; g.stroke(); } g.globalAlpha = 1; }
  const dx = X(s.x), dy = Y(s.y); g.font = "600 10.5px -apple-system, PingFang SC"; const lab = s.name, lw = g.measureText(lab).width + 14, left = dx > W / 2; g.fillStyle = "#1C1C1E"; g.beginPath(); const lx = left ? dx - 12 - lw : dx + 12; g.roundRect ? g.roundRect(lx, dy - 10, lw, 20, 10) : g.rect(lx, dy - 10, lw, 20); g.fill(); g.strokeStyle = "rgba(255,255,255,.14)"; g.lineWidth = 1; g.stroke(); g.fillStyle = "#F5F5F7"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(lab, lx + lw / 2, dy + .5);
  g.beginPath(); g.arc(dx, dy, 7, 0, 7); g.fillStyle = "#F5F5F7"; g.fill(); g.beginPath(); g.arc(dx, dy, 3, 0, 7); g.fillStyle = "#0E0E10"; g.fill();
  const mx2 = X(G.me.x), my2 = Y(G.me.y), pu = (Math.sin(t / 380) + 1) / 2; g.beginPath(); g.arc(mx2, my2, 11 + pu * 4, 0, 7); g.fillStyle = `rgba(${hexRgb(c)},${.25 - pu * .1})`; g.fill(); g.beginPath(); g.arc(mx2, my2, 8, 0, 7); g.fillStyle = "#F5F5F7"; g.fill(); g.beginPath(); g.arc(mx2, my2, 5.5, 0, 7); g.fillStyle = c; g.fill(); }

/* hints and banners now speak through the island */
coachDraw = function (html, tip) { ISL.coach = { html, tip: !!tip }; ISL.alert = null; ISL.open = true; COACHBAR = false; islandDraw(); };
const _coachEnd26 = coachEnd; coachEnd = function (save) { _coachEnd26(save); ISL.coach = null; COACHBAR = false; if (!islMode()) ISL.open = false; else ISL.open = islMode() !== "nav"; islandDraw(); };
let alertN = 0; banner = function (icon, title, sub, amt, col) { ISL.alert = { id: ++alertN, icon, title, sub, amt, col, until: performance.now() + 3600 }; ISL.open = true; islandDraw(); vib(8); };
const _render26 = render; render = function () { _render26(); islandDraw(); };
const _step26 = step2; step2 = function (dt) { _step26(dt); islandTick(performance.now()); };
ISLE.addEventListener("click", e => { if (e.target.closest("[data-a]:not([data-a='isl-toggle'])")) return; if (!islMode()) return; e.stopPropagation(); ISL.open = !ISL.open; ISL.openUntil = 0; vib(6); islandDraw(); });

/* no white marks on the ground: territory street ink and the ring under your shops are gone (ownership is on the pin badge and the card) */
drawInk2 = function () {}; drawInkP = function () {};

window.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p;
  if (k === "isl-nav") { e.stopImmediatePropagation(); previewState2("route"); render(); }
  if (k === "isl-walk") { e.stopImmediatePropagation(); previewState2("route"); render(); setTimeout(() => { if (G.route) act2("route-go", {}); }, 1200); }
  if (k === "isl-hint") { e.stopImmediatePropagation(); previewState2("map"); TIPS.rent = 0; tipOnce("demo" + Date.now(), `<b>有人来你的店打卡了</b><small>点店上的金币气泡收租</small>`); }
  if (k === "isl-alert") { e.stopImmediatePropagation(); previewState2("map"); banner(avatar("zhou", 30), "小周 在你的 巷子面馆 打卡", "去点店上的金币气泡收租", "+7", PEOPLE.zhou.c); } }, true);
