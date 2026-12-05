/* ================= v25 · invite friends to a shop: a row that expands into a card with a live mini map of who is on the way ================= */
let INV = null;                                             // { s, by, people:[{id, st, path, len, t0, dur}], pick:Set, sent, accepted, open }
const posOf = id => id === "me" ? G.me : id === "lin" ? G.lin : G.rivals[id] || G.me;
const pathLen = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); return L; };
function pathAt(p, f) { const L = pathLen(p) * Math.max(0, Math.min(1, f)); let a = 0; for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y); if (a + d >= L) { const k = d ? (L - a) / d : 0; return { x: p[i - 1].x + (p[i].x - p[i - 1].x) * k, y: p[i - 1].y + (p[i].y - p[i - 1].y) * k }; } a += d; } return p[p.length - 1]; }
function invPerson(id, st) { const from = { ...posOf(id) }, path = [from, ...route(from, { x: INV.s.x, y: INV.s.y })]; return { id, st, path, len: pathLen(path), t0: 0, dur: 0 }; }
const invProg = (p, t) => p.st === "here" ? 1 : p.st === "going" ? Math.min(1, (t - p.t0) / p.dur) : 0;
const invEta = (p, t) => Math.max(1, Math.ceil(walkMin(p.len) * (1 - invProg(p, t))));
function invEl() { let el = $("#phone .ivc"); if (!el) { el = document.createElement("div"); el.className = "ivc"; $("#phone").appendChild(el); } return el; }
function invEnd() { INV = null; $$("#phone .ivc").forEach(n => n.remove()); }
function invDraw() { if (!INV) return; const el = invEl(), s = INV.s, mine = INV.by === "me", host = mine ? "你" : PEOPLE[INV.by].n, going = INV.people.filter(p => p.st !== "invited"), here = INV.people.filter(p => p.st === "here").length;
  el.classList.toggle("open", INV.open); el.style.setProperty("--cc", catC(s));
  const sub = !INV.sent && mine ? "选好友，发出邀请" : going.length ? `${going.length} 人在路上 · ${here} 人到了` : mine ? "等好友回复" : `${host}邀请你一起打卡`;
  const chips = [...FR.friends].map(id => `<button class="iv-chip ${INV.pick.has(id) ? "on" : ""}" data-a="iv-pick" data-id="${id}" aria-pressed="${INV.pick.has(id)}">${avatar(id, 26)}<span>${PEOPLE[id].n}</span><i>${sf("check", 12, 3)}</i></button>`).join("");
  const btn = mine ? (INV.sent ? `<button class="iv-btn done" disabled>${sf("check", 20, 2.6)}</button>` : `<button class="iv-btn" data-a="iv-send" ${INV.pick.size ? "" : "disabled"}>发出邀请${INV.pick.size ? ` · ${INV.pick.size} 人` : ""}</button>`)
    : (INV.accepted ? `<button class="iv-btn done" disabled>${sf("check", 20, 2.6)}</button>` : `<button class="iv-btn" data-a="iv-accept">接受邀请</button>`);
  el.innerHTML = `<button class="iv-row" data-a="iv-toggle" aria-expanded="${INV.open}"><i class="iv-flag">${sf("pin", 16, 2.2)}</i><span><b>${mine ? `邀请好友来 ${esc(s.name)}` : `${host}邀请你去 ${esc(s.name)}`}</b><small>${sub}</small></span><em class="iv-chev">${sf("chev", 14, 2.6)}</em></button>
    <div class="iv-body"><div class="iv-in"><canvas class="iv-map" width="660" height="280"></canvas>
      <div class="iv-tags"><span>${sf("walk", 13, 2.2)}今天</span><span class="c"><i class="pc-dot"></i>${s.cat}</span><span>${sf("person2", 13, 2.2)}一起打卡</span></div>
      ${mine && !INV.sent ? (chips ? `<div class="iv-chips">${chips}</div>` : `<button class="iv-none" data-a="friends">还没有好友 · 先去加好友 ${sf("chev", 13, 2.6)}</button>`) : ""}
      <div class="iv-acts">${btn}<button class="iv-x" data-a="iv-end" aria-label="${mine ? "取消邀请" : "不去了"}">${sf("xmark", 16, 2.4)}</button></div></div></div>`; invPaint(performance.now()); }
/* the mini map: real streets around the shop, dotted routes, avatars with minutes left, a counter on the flag */
function invPaint(t) { const cv = $("#phone .ivc .iv-map"); if (!cv || !INV) return; const g = cv.getContext("2d"); if (!g || !g.setLineDash) return; const W = 330, H = 140, s = INV.s; g.setTransform(2, 0, 0, 2, 0, 0);
  let R = 220; for (const p of INV.people) if (p.st !== "invited") R = Math.max(R, Math.min(900, Math.max(Math.abs(p.path[0].x - s.x), Math.abs(p.path[0].y - s.y) * (W / H)) * 1.18));
  const k = W / 2 / R, X = x => W / 2 + (x - s.x) * k, Y = y => H / 2 + 6 + (y - s.y) * k;
  g.fillStyle = "#101012"; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = "round";
  for (const [kind, f] of MAP.green) { g.beginPath(); for (let i = 0; i + 1 < f.length; i += 2) i ? g.lineTo(X(f[i]), Y(f[i + 1])) : g.moveTo(X(f[i]), Y(f[i + 1])); g.closePath(); g.fillStyle = kind === "w" ? "#12263A" : "#13241A"; g.fill(); }
  for (const pass of [0, 1]) { g.beginPath(); for (const e of SEGS) { if ((e.c <= 1) !== !!pass) continue; if (e.x1 < s.x - R * 1.1 || e.x0 > s.x + R * 1.1 || e.y1 < s.y - R || e.y0 > s.y + R) continue; g.moveTo(X(e.ax), Y(e.ay)); g.lineTo(X(e.bx), Y(e.by)); } g.strokeStyle = pass ? "#3C3C42" : "#2A2A2E"; g.lineWidth = pass ? 4 : 2.4; g.stroke(); }
  const act = INV.people.filter(p => p.st !== "invited"), cnt = act.filter(p => invProg(p, t) >= 1).length;
  for (const p of act) { const f = invProg(p, t); if (f >= 1) continue; const col = p.id === "me" ? "#FFFFFF" : PEOPLE[p.id].c; g.beginPath(); for (let i = 0; i <= 24; i++) { const q = pathAt(p.path, f + (1 - f) * i / 24); i ? g.lineTo(X(q.x), Y(q.y)) : g.moveTo(X(q.x), Y(q.y)); } g.setLineDash([1, 5]); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); g.setLineDash([]); }
  const fx = X(s.x), fy = Y(s.y), pulse = cnt && INV._bump && t - INV._bump < 500 ? 1 + Math.sin((t - INV._bump) / 500 * Math.PI) * .25 : 1;
  g.beginPath(); g.arc(fx, fy, 13 * pulse, 0, 7); g.fillStyle = "#F5F5F7"; g.fill(); g.beginPath(); g.arc(fx, fy, 10.5 * pulse, 0, 7); g.fillStyle = catC(s); g.fill();
  g.fillStyle = catInk(catC(s)); g.font = "800 11px -apple-system"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("⚑", fx, fy + .5);
  if (cnt) { g.beginPath(); g.arc(fx + 11, fy - 10, 7.5, 0, 7); g.fillStyle = "#F5F5F7"; g.fill(); g.fillStyle = "#000"; g.font = "800 10px ui-rounded, -apple-system"; g.fillText(cnt, fx + 11, fy - 9.5); }
  for (const p of act) { const f = invProg(p, t); if (f >= 1) continue; const q = pathAt(p.path, f), x = Math.max(16, Math.min(W - 16, X(q.x))), y = Math.max(16, Math.min(H - 22, Y(q.y))), pop = Math.min(1, (t - p.t0) / 300), r = 12 * (f > .93 ? (1 - f) / .07 : 1) * (.5 + .5 * pop), col = p.id === "me" ? "#FFFFFF" : PEOPLE[p.id].c;
    g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.fillStyle = "#F5F5F7"; g.fill(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); g.fillStyle = p.id === "me" ? "#000" : "#fff"; g.font = `800 ${Math.round(r * .95)}px -apple-system, "PingFang SC"`; g.fillText(PEOPLE[p.id].s, x, y + .5);
    if (f < .9) { const lab = `${invEta(p, t)} 分钟`; g.font = "700 9.5px -apple-system, PingFang SC"; const w = g.measureText(lab).width + 10; g.fillStyle = "#000"; g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y + r + 1, w, 14, 7) : g.rect(x - w / 2, y + r + 1, w, 14); g.fill(); g.fillStyle = "#fff"; g.fillText(lab, x, y + r + 8.5); } } }
function invTick(t) { if (!INV) return; let changed = false; for (const p of INV.people) if (p.st === "going" && t - p.t0 >= p.dur) { p.st = "here"; INV._bump = t; changed = true; vib(10); if (p.id !== "me") toast(`${PEOPLE[p.id].n} 到 ${INV.s.name} 了`); }
  if (changed) { const all = INV.people.filter(p => p.st !== "invited"); if (all.length && all.every(p => p.st === "here") && INV.sent !== "met") { if (INV.by === "me") { INV.sent = "met"; banner(i3("party_popper", 26), "人齐了", `${all.length} 位好友到了 ${INV.s.name} · 一起打卡吧`, "", catC(INV.s)); } } invDraw(); }
  if (INV && INV.open) invPaint(t); }
function invGo(p, i = 0) { p.st = "going"; p.t0 = performance.now(); p.dur = 6500 + i * 1800 + Math.min(4000, p.len * 3); }
function confetti(from) { const host = $("#phone"), r = from.getBoundingClientRect(), pr = host.getBoundingClientRect(), sc = pr.width / 393, cx = (r.left + r.width / 2 - pr.left) / sc, cy = (r.top - pr.top) / sc, cols = ["#FF9F0A", "#0A84FF", "#BF5AF2", "#30D158", "#FF453A", "#FFD60A", "#F5F5F7"];
  for (let i = 0; i < 34; i++) { const c = document.createElement("i"); c.className = "iv-cf"; c.style.cssText = `left:${cx}px;top:${cy}px;background:${cols[i % cols.length]};width:${4 + i % 3 * 2}px;height:${3 + i % 2 * 3}px`; host.appendChild(c); if (!c.animate) { c.remove(); continue; }
    const a = -Math.PI / 2 + (Math.random() - .5) * 2.4, v = 70 + Math.random() * 130, dx = Math.cos(a) * v, dy = Math.sin(a) * v;
    c.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: `translate(${dx}px,${dy}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: .45 }, { transform: `translate(${dx * 1.25}px,${dy + 150}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }], { duration: 1200 + Math.random() * 500, easing: "cubic-bezier(.2,.7,.4,1)" }).onfinish = () => c.remove(); } }
function invStart(s, by = "me") { $$("#phone .gpop-host").forEach(x => x.remove()); G.card = null; G.sheet = null; INV = { s, by, people: [], pick: new Set(by === "me" && FR.friends.size === 1 ? [...FR.friends] : []), sent: false, accepted: false, open: by === "me" };
  if (by !== "me") { const others = [...FR.friends].filter(id => id !== by).slice(0, 2); INV.people = [invPerson(by, "going"), ...others.map(id => invPerson(id, "going"))]; INV.people.forEach((p, i) => { invGo(p, i); p.t0 -= 1200 + i * 900; }); }
  render(); invDraw(); }
function invBusy(btn, then) { btn.disabled = true; btn.innerHTML = `<span class="iv-dots"><i></i><i></i><i></i></span>`; setTimeout(() => { if (!INV) return; vib([10, 40, 20]); then(); invDraw(); const b = $("#phone .ivc .iv-btn"); if (b) confetti(b); }, 800); }

const _step25 = step2; step2 = function (dt) { _step25(dt); if (INV) invTick(performance.now()); };
const _placeCard25 = placeCard; placeCard = function (s) { const h = _placeCard25(s); if (!h || !s || s.chance) return h; const t = document.createElement("div"); t.innerHTML = h; const acts = t.querySelector(".pc-back .pc-acts"); if (!acts) return h;
  acts.insertAdjacentHTML("beforeend", `<button class="gc-round iv-in-card" data-a="invite" data-id="${s.id}"><span class="gc-rico">${sf("personplus", 20, 2.1)}</span><small>邀请</small></button>`); return t.innerHTML; };
document.addEventListener("click", e => { const el = e.target.closest("#phone [data-a]"); if (!el) return; const a = el.dataset.a, stop = () => { e.stopImmediatePropagation(); e.preventDefault(); };
  if (a === "invite") { stop(); return invStart(shopById2(el.dataset.id)); }
  if (!INV) return;
  if (a === "iv-toggle") { stop(); INV.open = !INV.open; vib(6); return invDraw(); }
  if (a === "iv-end") { stop(); return invEnd(); }
  if (a === "iv-pick") { stop(); const id = el.dataset.id; INV.pick.has(id) ? INV.pick.delete(id) : INV.pick.add(id); vib(6); return invDraw(); }
  if (a === "iv-send") { stop(); return invBusy(el, () => { INV.sent = true; INV.people = [...INV.pick].map(id => invPerson(id, "invited")); INV.people.forEach((p, i) => setTimeout(() => { if (!INV || !INV.people.includes(p)) return; invGo(p, i); toast(`${PEOPLE[p.id].n} 接受了邀请 · ${walkMin(p.len)} 分钟到`); invDraw(); }, 1500 + i * 1400)); }); }
  if (a === "iv-accept") { stop(); return invBusy(el, () => { INV.accepted = true; const me = invPerson("me", "going"); INV.people.push(me); invGo(me, 0); me.dur = 14000; setTimeout(() => { if (!INV) return; INV.open = false; invDraw(); if (dm(INV.s) > AT) startRoute(INV.s); }, 2600); }); } }, true);
window.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p; if (k !== "invite-send" && k !== "invite-in" && INV && !["theme-dark", "theme-light", "fps"].includes(k)) invEnd();
  if (k === "invite-send") { e.stopImmediatePropagation(); previewState2("map"); FR.friends.add("zhou"); invStart(G.shops.find(s => !s.chance && s.owner === "house") || G.shops[0]); }
  if (k === "invite-in") { e.stopImmediatePropagation(); previewState2("map"); FR.friends.add("zhou"); invStart(G.shops.filter(s => !s.chance && s.owner !== "me").sort((a, b) => dm(b) - dm(a)).find(s => dm(s) < 420) || G.shops[1], "lin"); } }, true);
