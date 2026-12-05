let DARK = true;

/* ================= v13 · glass pop-ups · the map shrinks behind them · 3D icons · real photos ================= */
const PH = __PH__, PHC = __PHC__;
const PHOTO_KEY = { "武康大楼": "武康大楼", "上海图书馆": "上海图书馆" };
const CAT_FALLBACK = { 咖啡: "咖啡", 酒吧: "酒吧", 烘焙: "烘焙", 餐厅: "餐厅", 书店: "书店", 小店: "小店", 公园: "公园", 地标: "地标", 里弄: "里弄" };
photo = function (p, seed = 0) { if (!p) return ""; const named = PH[PHOTO_KEY[p.name]], cat = PH[CAT_FALLBACK[p.cat]] || PH["小店"] || [];
  if (named && !seed) return named[0]; const pool = named && seed % 2 ? named.concat(cat) : cat; if (!pool.length) return ""; return pool[Math.abs(Number(p.id) * 7 + seed) % pool.length]; };
const i3 = (n, px = 24, cls = "") => I3[n] ? `<span class="i3 i3-${n} ${cls}" style="width:${px}px;height:${px}px" aria-hidden="true"></span>` : "";

/* ---------- map: glowing star for 机会格, a spinning 3D coin in the rent bubble */
const i3img = n => imgOf(I3[n]);
function drawChance(g, s, x, y, t) { const sel = G.card && G.card.id === s.id, k = sel ? 1.35 : 1, bob = Math.sin(t / 700 + s.x) * 2.4, S = 30 * k, cy = y - 18 * k + bob - (sel ? 5 : 0);
  g.fillStyle = "rgba(0,0,0,.16)"; g.beginPath(); g.ellipse(x, y + 1, 8, 2.6, 0, 0, 7); g.fill();
  const pulse = (Math.sin(t / 420) + 1) / 2, halo = g.createRadialGradient(x, cy, 2, x, cy, S * .95); halo.addColorStop(0, `rgba(255,214,102,${.5 + pulse * .3})`); halo.addColorStop(1, "rgba(255,214,102,0)"); g.fillStyle = halo; g.beginPath(); g.arc(x, cy, S * .95, 0, 7); g.fill();
  const im = i3img("glowing_star"); if (im) { g.save(); g.translate(x, cy); g.rotate(Math.sin(t / 900) * .12); g.drawImage(im, -S / 2, -S / 2, S, S); g.restore(); }
  else { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? S * .23 : S / 2, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(x + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); g.fillStyle = MK.gold; g.fill(); }
  return cy - S / 2; }
const _drawShop13 = drawShop; drawShop = function (g, s, x, y, t) { const top = _drawShop13(g, s, x, y, t);
  if (s.owner === "me" && s._bubble) { const u = uncollected(s), im = i3img("coin"); if (u > 0 && im) { g.save(); g.font = "800 12px -apple-system"; const w = g.measureText(`+${u}`).width + 30, sw = 1 + Math.min(.3, u / 120); g.translate(s._bubble.x, s._bubble.y); g.scale(sw, sw); g.translate(-w / 2 + 12, 0); g.scale(Math.max(.18, Math.abs(Math.cos(t / 260))), 1); g.drawImage(im, -10, -10, 20, 20); g.restore(); } }
  return top; };

/* ---------- the glass place card (Apple Maps order: title → actions → photos → facts) */
const walkMin = d => Math.max(1, Math.round(d / 80));
const chip = (icon, val, label, tone = "", delay = 0) => `<div class="gc-chip ${tone}"><span class="i3wrap idle" style="animation-delay:${delay}ms">${i3(icon, 34)}</span><b class="num">${val}</b><small>${label}</small></div>`;
const rbtn = (a, id, icon, label, extra = "") => `<button class="gc-round" data-a="${a}" data-id="${id}" ${extra}><span class="gc-rico">${i3(icon, 26)}</span><small>${label}</small></button>`;
function placeCard13(s) { if (!s) return ""; const d = dm(s), here = d <= AT, own = s.owner === "me", house = s.owner === "house", P = PEOPLE[s.owner], chance = !!s.chance, enter = G.cardEnter || "up";
  let main, r1, r2, chips, hint;
  if (chance) {
    main = here ? `<button class="gc-main gold" data-a="chance" data-id="${s.id}">${i3("glowing_star", 22, "wob")}抽一张机会卡</button>` : `<button class="gc-main blue" data-a="route" data-id="${s.id}">${i3("compass", 22)}路线 · ${walkMin(d)} 分钟</button>`;
    r1 = rbtn("route", s.id, "round_pushpin", `${d} m`); r2 = rbtn("card-next", s.id, "game_die", "下一个");
    chips = chip("coin", "+15", "固定奖励", "", 0) + chip("star", "+1", "声望", "violet", 160) + chip("game_die", 2 - (G.chanceToday || 0), "今天剩余", "", 320);
    hint = `${i3("glowing_star", 16)}<span>机会格不能圈，但每天能抽两张卡</span>`; }
  else if (own) { const u = uncollected(s);
    main = here ? `<button class="gc-main gold" data-a="shop" data-id="${s.id}">${i3("house", 22, "wob")}进店看看</button>` : `<button class="gc-main blue" data-a="route" data-id="${s.id}">${i3("compass", 22)}路线 · ${walkMin(d)} 分钟</button>`;
    r1 = u > 0 ? rbtn("collect-card", s.id, "money_bag", `收 +${u}`, `class="gc-round hot"`) : rbtn("shop", s.id, "speech_balloon", `${s.wall.length} 留言`);
    r2 = rbtn("shop", s.id, "framed_picture", "详情");
    chips = chip("coin", `+${todayOf(s)}`, "今天收租", "", 0) + chip("footprints", visitsOf(s), "今天到访", "teal", 160) + chip("hourglass_not_done", `${daysLeft(s)} 天`, weathered(s) ? "就要失去" : "保有期", weathered(s) ? "warn" : "", 320);
    hint = weathered(s) ? `${i3("hourglass_not_done", 16)}<span>${s.lastVisit} 天没来，租金减半。${daysLeft(s)} 天内回来一次就能保住。</span>` : `${i3("crown", 16)}<span>你的地盘 · ${LV[s.level]} Lv${s.level} · 别人来打卡，系统付你租金</span>`; }
  else if (house) { const pr = PRICE[TIER[s.cat] || 1];
    main = here ? (G.checked[s.id] ? `<button class="gc-main gold" data-a="shop" data-id="${s.id}">${i3("triangular_flag", 22, "wob")}圈下 · ✦${pr}</button>` : `<button class="gc-main gold" data-a="checkin" data-id="${s.id}">${i3("camera", 22, "wob")}拍照打卡 · 免费</button>`) : `<button class="gc-main blue" data-a="route" data-id="${s.id}">${i3("compass", 22)}路线 · ${walkMin(d)} 分钟</button>`;
    r1 = rbtn("shop", s.id, "speech_balloon", `${s.wall.length} 留言`); r2 = rbtn("shop", s.id, "framed_picture", "详情");
    chips = chip("triangular_flag", `✦${pr}`, "圈下价", "", 0) + chip("coin", `+${BASE[TIER[s.cat] || 1]}`, "每次到访", "", 160) + chip("speech_balloon", s.wall.length, "留言", "", 320);
    hint = `${i3("triangular_flag", 16)}<span>无人持有 · 先拍照打卡，再在门口待 60 秒圈下</span>`; }
  else { const need = Math.min(20, Math.max(2, dcOf(s) - (repLv() >= 3 ? 1 : 0))), done = G.checked[s.id];
    main = here ? (done ? `<button class="gc-main gold" data-a="shop" data-id="${s.id}">${i3("speech_balloon", 22, "wob")}看留言墙</button>` : `<button class="gc-main gold" data-a="checkin" data-id="${s.id}">${i3("camera", 22, "wob")}拍照打卡 · −${rentOf(s)}</button>`) : `<button class="gc-main blue" data-a="route" data-id="${s.id}">${i3("compass", 22)}路线 · ${walkMin(d)} 分钟</button>`;
    r1 = rbtn("challenge", s.id, "game_die", isProt2(s) ? "保护中" : "抢夺"); r2 = rbtn("shop", s.id, "framed_picture", "详情");
    chips = chip("coin", `−${rentOf(s)}`, "打卡租金", "", 0) + chip("glowing_star", "+3", "声望", "violet", 160) + chip("game_die", `${(21 - need) * 5}%`, "抢夺胜率", "", 320);
    hint = `${avatar(s.owner, 18)}<span>${P.n}的地盘 · 你付的租金由系统转给 TA，你拿声望</span>`; }
  const pics = [s.photo || photo(s), photo(s, 1), photo(s, 2)], owner = chance ? `${i3("glowing_star", 16)}机会格` : house ? `${i3("triangular_flag", 16)}无人持有` : `${avatar(s.owner, 20)}${own ? "我的" : P.n}${s.level ? ` · ${"⌂".repeat(Math.min(3, s.level))}` : ""}`;
  return `<div class="gcard glass enter-${enter}" role="dialog" aria-label="${esc(s.name)}" data-id="${s.id}">
    <div class="gc-top"><div class="gc-ttl"><b>${esc(s.name)}</b><small>${chance ? "机会格" : s.cat} · ${DIST[s.d][0]} · ${d} m</small></div><button class="gc-x" data-a="card-x" aria-label="关闭">${gi("x", 14)}</button></div>
    <div class="gc-acts">${main}${r1}${r2}</div>
    <div class="gc-pics"><div class="gc-pic big" style="background-image:url(${pics[0]})"><span class="gc-owner">${owner}</span></div><div class="gc-pic" style="background-image:url(${pics[1]})"></div><div class="gc-pic" style="background-image:url(${pics[2]})"><em>${s.wall.length}+</em></div></div>
    <div class="gc-chips">${chips}</div>
    <div class="gc-foot"><button class="gc-nav" data-a="card-prev" data-id="${s.id}" aria-label="上一家">‹</button><span class="gc-hint">${hint}</span><button class="gc-nav" data-a="card-next" data-id="${s.id}" aria-label="下一家">›</button></div></div>`; }
placeCard = placeCard13;

/* ---------- paging between nearby places: ‹ › buttons, or drag the card sideways */
function neighbour(s, dir) { const [sx, sy] = w2s(s.x, s.y); let best = null, bd = 1e9;
  for (const o of G.shops) { if (o.id === s.id) continue; const [ox, oy] = w2s(o.x, o.y), dx = (ox - sx) * dir; if (dx <= 4) continue; const sc = dx + Math.abs(oy - sy) * 1.6; if (sc < bd) { bd = sc; best = o; } }
  if (!best) { const L = G.shops.slice().sort((a, b) => (w2s(a.x, a.y)[0] - w2s(b.x, b.y)[0])); best = dir > 0 ? L[0] : L[L.length - 1]; }
  return best; }
function pageCard(dir) { const s = G.card && shopById2(G.card.id); if (!s) return; const n = neighbour(s, dir); if (!n) return; G.card = { id: n.id }; G.cardEnter = dir > 0 ? "right" : "left"; G.camGoto = { x: n.x, y: n.y + 60 }; G.holdUntil = performance.now() + 3200; n.tapT = performance.now(); vib(8); render(); }
function bindCardDrag(el) { let d = null; const roam = $("#roam");
  el.addEventListener("pointerdown", e => { if (e.target.closest("button")) return; d = { x0: e.clientX, y0: e.clientY, dx: 0, sc: $("#phone").getBoundingClientRect().width / 393 }; el.setPointerCapture?.(e.pointerId); el.classList.add("dragging"); });
  el.addEventListener("pointermove", e => { if (!d) return; d.dx = (e.clientX - d.x0) / d.sc; const k = Math.min(1, Math.abs(d.dx) / 220); el.style.transform = `translateX(${d.dx}px) rotate(${d.dx * .025}deg) scale(${1 - k * .12})`; el.style.opacity = 1 - k * .35; roam.style.setProperty("--drag", k); roam.classList.add("p-drag"); G.dragging = true; });
  const end = () => { if (!d) return; const dx = d.dx; d = null; el.classList.remove("dragging"); roam.classList.remove("p-drag"); roam.style.setProperty("--drag", 0); G.dragging = false;
    if (Math.abs(dx) > 80) { el.style.transition = "transform .22s cubic-bezier(.4,0,1,1), opacity .22s"; el.style.transform = `translateX(${dx > 0 ? 440 : -440}px) rotate(${dx > 0 ? 8 : -8}deg) scale(.86)`; el.style.opacity = 0; setTimeout(() => pageCard(dx > 0 ? -1 : 1), 200); }
    else { el.style.transition = "transform .45s cubic-bezier(.2,1.4,.3,1), opacity .3s"; el.style.transform = ""; el.style.opacity = ""; setTimeout(() => { el.style.transition = ""; }, 460); } };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end); }

/* ---------- centered confirm pop-up (the map zooms back while it is up) */
function modalHTML2(m) { return `<div class="gm-host"><div class="gm-dim" data-a="modal-x"></div><div class="gmodal glass" role="alertdialog" aria-label="${esc(m.title)}">
  <div class="gm-ic"><span class="gm-glow"></span>${i3(m.icon, 76, "float")}</div><b class="gm-title">${esc(m.title)}</b>${m.body ? `<p class="gm-body">${esc(m.body)}</p>` : ""}
  <div class="gm-rows">${(m.rows || []).map(([ic, l, v, tone], i) => `<div class="gm-row" style="animation-delay:${120 + i * 70}ms">${i3(ic, 26)}<span>${esc(l)}</span><b class="num ${tone || ""}">${esc(v)}</b></div>`).join("")}</div>
  <button class="gm-ok" data-a="modal-ok">${i3(m.okIcon || m.icon, 22)}${esc(m.ok)}</button><button class="gm-no" data-a="modal-x">${esc(m.no || "先不了")}</button></div></div>`; }
function confirmModal(m) { G.modal = m; render(); vib(10); }
function checkinModal(s, run) { const P = PEOPLE[s.owner], r = rentOf(s); return { icon: "camera", title: `在${P.n}的店打卡`, body: "打卡要付这家店的租金。城币由系统转给店主，你拿到声望。", rows: [["coin", "租金", `−${r} 城币`, "neg"], ["glowing_star", "声望", "+3", "pos"], ["speech_balloon", "留言墙", `解锁 ${s.wall.length} 条`]], ok: "拍照打卡", run }; }

/* ---------- celebrations: a big 3D icon + a burst of coins and stars */
function celebrate(icon, n = 14) { $$("#phone .gcele").forEach(x => x.remove()); const el = document.createElement("div"); el.className = "gcele";
  let h = `<span class="gc-big">${i3(icon, 120)}</span>`; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random() * .4, r = 120 + Math.random() * 70; h += `<span class="gburst" style="--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r - 40}px;--r:${Math.round(Math.random() * 540 - 270)}deg;animation-delay:${80 + Math.random() * 120}ms">${i3(i % 3 ? "coin" : "star", 22 + Math.round(Math.random() * 10))}</span>`; }
  el.innerHTML = h; $("#phone").appendChild(el); setTimeout(() => el.remove(), 1700); }
const _deedScreen13 = deedScreen; deedScreen = function (s, stamp, title, text, tags, grey) { _deedScreen13(s, stamp, title, text, tags, grey); if (!grey) setTimeout(() => celebrate(stamp === "升级" ? "chart_increasing" : "crown"), 120); };
const _doCheckin13 = doCheckin2; doCheckin2 = function (s, url) { _doCheckin13(s, url); celebrate(s.owner === "house" ? "triangular_flag" : "glowing_star", 10); };
const _collect13 = collect; collect = function (s) { if (!s._bubble) { const [x, y] = w2s(s.x, s.y); s._bubble = { x, y: y - 60 }; } _collect13(s); celebrate("money_bag", 10); };
const CHANCE_I3 = { "📷": "camera", "❓": "memo", "🔍": "compass", "🎲": "game_die" };
const _chanceDraw13 = chanceDraw; chanceDraw = function (s) { _chanceDraw13(s); const sp = $(".gch-front > span"); if (sp && CHANCE_I3[sp.textContent]) sp.innerHTML = i3(CHANCE_I3[sp.textContent], 64, "float"); const bk = $(".gch-back"); if (bk) bk.firstElementChild?.replaceWith(Object.assign(document.createElement("span"), { innerHTML: i3("glowing_star", 70, "wob") })); };

/* ---------- render: HUD stays on the map; pop-ups live in #ovl so the map can shrink behind them */
let lastOvKey = "", lastOvNorm = "", lastSheetObj = null;
function present() { const r = $("#roam"); if (!r) return; const lightSheet = G.sheet && !G.sheet.dark;
  r.classList.toggle("p-card", !!G.card && !G.sheet && !G.camOpen); r.classList.toggle("p-sheet", !!G.sheet && !G.camOpen); r.classList.toggle("p-dark", !!(G.sheet && G.sheet.dark)); r.classList.toggle("p-modal", !!G.modal); $("#phone").classList.toggle("presenting", !!(G.card || G.sheet || G.modal) && !G.camOpen); }
function render() { const ui = $("#ui"), ov = $("#ovl"); const keepQ = $("#addrq")?.value, inp = $("#ptext")?.value, keepS = $(".psheet")?.scrollTop;
  let h = hudHTML() + searchHTML();
  if (G.route) { const s = shopById2(G.route.id), d = dm(s); h += `<div class="groute glass">${i3("person_walking", 30)}<span><b>步行 ${walkMin(d)} 分钟 · ${d} m</b><small>去 ${esc(s.name)}</small></span><button data-a="route-go">模拟走过去</button><button data-a="route-x" aria-label="结束路线">${gi("x", 16)}</button></div>`; }
  h += `<div class="grail"><button class="gr-btn" data-a="locate" aria-label="回到我的位置">${gi("locate", 22, "#1A1A1A")}</button></div>`;
  if (!G.card && !G.sheet && !G.camOpen && !G.modal) h += cameraButton();
  const att = $(".gattack"); ui.innerHTML = h; if (att) ui.appendChild(att);
  if (!G.dragging) { let o = "", key = "";
    if (G.card && !G.sheet) { key = "card:" + G.card.id; o += placeCard(shopById2(G.card.id)); }
    if (G.camOpen) { key += "|cam"; o += camHTML2(); }
    if (G.sheet) { const same = G.sheet === lastSheetObj; key += "|sheet"; o += `<div class="roam-scene-host" style="position:absolute;inset:0;z-index:800"><div class="pdim is-in ${same ? "still" : ""}" data-a="${G.sheet.dwell ? "op-cancel" : "sheet-close"}"></div><div class="psheet psheet--${G.sheet.v} is-in ${G.sheet.dark || DARK ? "" : "light"} glass ${same ? "still" : ""}">${G.sheet.html}</div></div>`; }
    if (G.modal) { key += "|modal"; o += modalHTML2(G.modal); }
    const norm = o.replace(/ enter-(up|left|right)/, "").replace(/ style="left:[^"]*"/, "").replace(/ notail/, ""), keep = key === lastOvKey && key.startsWith("card:") && !key.includes("|") && !G.cardEnter && norm === lastOvNorm && $("#ovl .gcard");
    if (!keep) { if (key === lastOvKey && G.card && !G.cardEnter) o = o.replace('class="gcard glass', 'class="gcard glass still'); ov.innerHTML = o; }
    lastOvKey = key; lastOvNorm = norm; lastSheetObj = G.sheet; G.cardEnter = null;
    const card = $("#ovl .gcard"); if (card && !card._drag) { card._drag = true; bindCardDrag(card); } }
  $("#sbar").classList.toggle("dark", !DARK && !(G.sheet && G.sheet.dark) && !G.camOpen); $("#capsule").classList.toggle("dark", !DARK && !(G.sheet && G.sheet.dark) && !G.camOpen);
  if (keepQ != null && $("#addrq")) $("#addrq").value = keepQ; if (inp != null && $("#ptext")) $("#ptext").value = inp; if (keepS && $(".psheet")) $(".psheet").scrollTop = keepS;
  if ($("#addrq")) { const q = $("#addrq"); q.focus(); q.oninput = () => { $(".addrlist").innerHTML = searchRows2(q.value); }; }
  if ($("#camc")) camLoop2(); if ($("#m3d")) viewer3d($("#m3d"), shopById2(G.op?.shop)); present(); }

/* ---------- actions added in v13 (run before the older handlers) */
document.addEventListener("click", e => { const el = e.target.closest("#phone [data-a]"); if (!el || el.disabled) return; const a = el.dataset.a, s = el.dataset.id ? shopById2(el.dataset.id) : null, stop = () => { e.stopImmediatePropagation(); e.preventDefault(); };
  if (a === "modal-x") { stop(); G.modal = null; return render(); }
  if (a === "modal-ok") { stop(); const m = G.modal; G.modal = null; render(); return m && m.run && m.run(); }
  if (a === "card-prev") { stop(); return pageCard(-1); } if (a === "card-next") { stop(); return pageCard(1); }
  if (a === "collect-card" && s) { stop(); return collect(s); }
  if (a === "card-x") { stop(); G.card = null; return render(); }
  if (a === "checkin" && s && !s.chance && s.owner !== "me" && s.owner !== "house" && !G.checked[s.id] && dm(s) <= AT) { stop(); return confirmModal(checkinModal(s, () => act2("checkin", { id: s.id }))); }
  if (a === "cam") { const n = nearest(), t = n.d <= AT ? n.s : null; if (t && !t.chance && t.owner !== "me" && t.owner !== "house" && !G.checked[t.id]) { stop(); return confirmModal(checkinModal(t, () => onCam())); } }
  if (a === "shield" && s) { stop(); return confirmModal({ icon: "shield", title: `给${s.name}开护盾`, body: "护盾期间别人不能掷骰抢夺这家店。", rows: [["coin", "花费", "−60 城币", "neg"], ["hourglass_not_done", "保护", "+12 小时", "pos"]], ok: "开护盾", run: () => act2("shield", { id: s.id }) }); }
  if (a === "offer-send" && s) { stop(); const amt = Math.round(valueOf(s) * (G.offerPick || 1.6)); return confirmModal({ icon: "envelope", title: "发出收购报价", body: `${PEOPLE[s.owner].n}同意后，${s.name}归你。24 小时没答复就自动作废，城币退回。`, rows: [["money_bag", "报价", `✦${amt}`], ["hourglass_not_done", "等待", "24 小时"], ["house", "店铺", s.name]], ok: "发出报价", run: () => act2("offer-send", { id: s.id }) }); }
}, true);

/* side panel: any preview clears the pop-up first; extra previews for v13 */
window.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; G.modal = null; G.cardEnter = null; const k = b.dataset.p;
  if (k === "modal") { e.stopImmediatePropagation(); previewState2("at-rival"); const n = nearest(); G.card = { id: n.s.id }; G.modal = checkinModal(n.s, () => act2("checkin", { id: n.s.id })); render(); }
  if (k === "celebrate") { e.stopImmediatePropagation(); celebrate("crown"); }
  if (k === "page") { e.stopImmediatePropagation(); previewState2("tap-rival"); render(); setTimeout(() => pageCard(1), 700); } }, true);

/* photo credits in the side panel */
{ const ul = $("#credits"); if (ul) ul.innerHTML = PHC.map(c => `<li><a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.title)}</a> · ${esc(c.artist)} · ${esc(c.license)}</li>`).join("") + `<li>3D icons: <a href="https://github.com/microsoft/fluentui-emoji" target="_blank" rel="noopener">Microsoft Fluent Emoji</a> · MIT</li>`; }

/* init */
G = seed2(); G.shops.forEach(s => { if (s.cat === "公园") { s.chance = true; s.owner = "house"; s.level = 0; } }); mineList().forEach(s => G.ledger.filter(l => l.shop === s.id && l.done).forEach(l => l.collected = true));
mapFit(mapEl); render(); zoomTo2(17, 1400); requestAnimationFrame(t => { last = t; loop2(t); });
