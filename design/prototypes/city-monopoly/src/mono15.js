/* ================= v24 · Apple-style navigation icons + tips, native-style search sheet with distances, visitors + friends ================= */
/* line icons drawn to match SF Symbols (the web cannot load the real symbol font; the app will use SF Symbols directly) */
const SFP = { search: `<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.500 4.500"/>`, location: `<path d="M20.500 3.500L3.500 10.800l7.200 2.500 2.500 7.200z"/>`, xmark: `<path d="M6 6l12 12M18 6L6 18"/>`, chev: `<path d="M9 5l7 7-7 7"/>`,
  turn: `<path d="M5 20v-7a4 4 0 0 1 4-4h9M14 5l4 4-4 4"/>`, walk: `<circle cx="13" cy="4.500" r="1.800"/><path d="M9 21l2.500-6-2-3 1-4 3 .5 2 3 3 1M10.500 8l-3 2-1 3M13.500 15l2 2.500.5 3.500"/>`,
  trophy: `<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.500 20h7"/>`, photo: `<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.500" cy="10" r="1.500"/><path d="M4 17l5-4 4 3 3-2 4 3"/>`,
  personplus: `<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M19 8v6M16 11h6"/>`, person2: `<circle cx="8" cy="8" r="3.200"/><path d="M2 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.600"/><path d="M16 14.200a5 5 0 0 1 6 4.800"/>`,
  check: `<path d="M5 12.500l4.500 4.500L19 7"/>`, help: `<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.4-1 1-1 1.700M12 17h.01"/>`, bulb: `<path d="M9.500 18h5M10.500 21h3M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.300 1 2.100h5c0-.8.4-1.600 1-2.100A6 6 0 0 0 12 3z"/>`,
  pin: `<path d="M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>` };
const sf = (n, px = 20, w = 1.9) => `<svg class="sf" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SFP[n] || ""}</svg>`;
const CLEAR = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="rgba(235,235,245,.3)"/><path d="M8.500 8.500l7 7M15.500 8.500l-7 7" stroke="#1C1C1E" stroke-width="2" stroke-linecap="round"/></svg>`;
const fmtD = m => m < 1000 ? `${Math.round(m / 5) * 5 || 5} m` : `${(m / 1000).toFixed(1)} km`;

/* ---------- friends */
const FR = { friends: new Set(["lin"]), sent: new Set(), req: ["mika"] };
const players = () => Object.keys(PEOPLE).filter(k => k !== "me" && k !== "house");
const shopsOf = id => G.shops.filter(s => s.owner === id).length;
function frPill(id) { return FR.friends.has(id) ? `<span class="fr-tag">${sf("check", 13, 2.4)}好友</span>` : FR.sent.has(id) ? `<span class="fr-tag">已申请</span>` : `<button class="fr-add" data-a="fr-add" data-id="${id}">${sf("personplus", 15, 2.1)}加好友</button>`; }
function frAdd(id) { if (FR.friends.has(id) || FR.sent.has(id)) return; FR.sent.add(id); vib(8); toast(`已向${PEOPLE[id].n}发送好友申请`);
  setTimeout(() => { if (!FR.sent.has(id)) return; FR.sent.delete(id); FR.friends.add(id); banner(avatar(id, 30), `${PEOPLE[id].n} 通过了你的好友申请`, "现在能在地图上看到彼此", "", PEOPLE[id].c); refreshSheet(); }, 2600); refreshSheet(); }
let SHEETFN = null; function refreshSheet() { if (G.sheet && SHEETFN) { const y = $(".psheet")?.scrollTop; SHEETFN(); if (y && $(".psheet")) $(".psheet").scrollTop = y; } }
function friendsSheet() { SHEETFN = friendsSheet; const rivalAt = id => { const s = G.shops.filter(x => x.owner === id)[0]; return s ? `最近在 ${s.name}` : "还没有店"; };
  const row = (id, sub, right) => `<div class="vs-row">${avatar(id, 40)}<span><b>${PEOPLE[id].n}</b><small>${sub}</small></span>${right}</div>`, others = players().filter(id => !FR.friends.has(id) && !FR.req.includes(id));
  openSheet(`<div class="psheet__grab"></div>${X2()}<div class="gscreen ggoals"><div class="gg-head"><b>好友</b></div>
    ${FR.req.length ? `<div class="gsect"><b>好友申请</b></div><div class="vs-list">${FR.req.map(id => row(id, `${shopsOf(id)} 家店 · 想加你为好友`, `<button class="fr-add pri" data-a="fr-accept" data-id="${id}">接受</button><button class="fr-add" data-a="fr-ignore" data-id="${id}">忽略</button>`)).join("")}</div>` : ""}
    <div class="gsect"><b>我的好友</b><span>${FR.friends.size} 人</span></div><div class="vs-list">${[...FR.friends].map(id => row(id, rivalAt(id), `<span class="fr-tag">${sf("check", 13, 2.4)}好友</span>`)).join("") || `<div class="vs-none">还没有好友</div>`}</div>
    ${others.length ? `<div class="gsect"><b>附近的玩家</b></div><div class="vs-list">${others.map(id => row(id, `${shopsOf(id)} 家店`, frPill(id))).join("")}</div>` : ""}
    <div class="gfoot">好友之间能在地图上看到彼此（对方没有隐身时）</div></div>`, "full"); }

/* ---------- my places: who left their mark on my shops, then the shops */
function visitors() { const out = []; for (const s of mineList()) { for (const p of s.wall) if (p.who !== "me" && PEOPLE[p.who]) out.push({ who: p.who, s, what: "留言", text: p.text, ago: p.ago, fresh: p.unseen });
    for (const h of s.history || []) if (h.who !== "me" && PEOPLE[h.who] && h.who !== "house") out.push({ who: h.who, s, what: h.what || "来过", text: "", ago: h.when }); }
  return out.sort((a, b) => !!b.fresh - !!a.fresh).slice(0, 8); }
assetsSheet = function () { SHEETFN = assetsSheet; const mine = mineList(), V = visitors();
  openSheet(`<div class="psheet__grab"></div>${X2()}<div class="gscreen ggoals"><div class="gg-head as-head"><b>我的地盘</b><button class="fr-add" data-a="friends">${sf("person2", 16, 2)}好友 ${FR.friends.size}${FR.req.length ? `<i class="as-dot"></i>` : ""}</button></div>
    <div class="gstats"><span>${gi("coin", 22)}<b>+${pending()}</b><small>待收租金</small></span><span>${gi("home", 22)}<b>${mine.length}/9</b><small>我的店</small></span><span>${gi("star", 22)}<b>Lv${repLv()}</b><small>声望</small></span></div>
    <div class="gsect"><b>谁来过</b><span>在你店里打卡、留言的人</span></div>
    <div class="vs-list">${V.map(v => `<div class="vs-row">${avatar(v.who, 40)}<span data-a="goto" data-id="${v.s.id}" role="button"><b>${PEOPLE[v.who].n}${v.fresh ? `<i class="as-dot"></i>` : ""}</b><small>在 ${esc(v.s.name)} ${v.what === "留言" ? `留言「${esc(v.text)}」` : v.what} · ${v.ago}</small></span>${frPill(v.who)}</div>`).join("") || `<div class="vs-none">还没有人来过 · 有人打卡后会出现在这里</div>`}</div>
    <div class="gsect"><b>我的店</b><span>还能圈 ${9 - mine.length} 家</span></div>
    <div class="vs-list">${mine.map(s => `<button class="vs-row" data-a="goto" data-id="${s.id}" style="--cc:${catC(s)}"><i class="td-ph" style="background-image:url(${s.photo || photo(s)})"></i><span><b>${esc(s.name)}</b><small><i class="pc-dot"></i>${s.cat} · 今天 +${todayOf(s)} · ${weathered(s) ? `${daysLeft(s)} 天后褪色` : `${daysLeft(s)} 天内回来`}</small></span><em>${sf("chev", 16, 2.2)}</em></button>`).join("")}</div></div>`, "full"); };

/* ---------- search: a sheet from the bottom, grouped results, distance on the right */
const SCOPES = [["all", "全部"], ["mine", "我的"], ["free", "空店"], ["fr", "好友的"]]; let SCOPE = "all";
searchRows2 = function (q) { q = (q || "").trim().toLowerCase(); const hit = p => !q || [p.name, DIST[p.d][0], PEOPLE[p.owner].n, p.cat || "机会格"].some(t => String(t).toLowerCase().includes(q));
  const inScope = p => SCOPE === "all" || (SCOPE === "mine" && p.owner === "me") || (SCOPE === "free" && p.owner === "house" && !p.chance) || (SCOPE === "fr" && FR.friends.has(p.owner));
  const L = G.shops.filter(p => hit(p) && inScope(p)).sort((a, b) => dm(a) - dm(b)).slice(0, 12), P = q ? players().filter(id => PEOPLE[id].n.toLowerCase().includes(q)) : [];
  const own = p => p.chance ? "每天能抽卡" : p.owner === "house" ? "空店" : p.owner === "me" ? "我的店" : PEOPLE[p.owner].n + "的店";
  const rows = L.map((p, i) => `<div class="sr-row" data-a="search-pick" data-id="${p.id}" role="button" style="--cc:${catC(p)};--ci:${catInk(catC(p))};animation-delay:${Math.min(i, 8) * 22}ms"><i class="sr-ic">${sf("pin", 17, 2.1)}</i><span><b>${esc(p.name)}</b><small>${p.chance ? "机会格" : p.cat} · ${own(p)}</small></span><em><b>${fmtD(dm(p))}</b><small>步行 ${walkMin(dm(p))} 分钟</small></em></div>`).join("");
  return (P.length ? `<div class="sr-sec">玩家</div><div class="sr-group">${P.map(id => `<div class="sr-row">${avatar(id, 34)}<span><b>${PEOPLE[id].n}</b><small>${shopsOf(id)} 家店</small></span>${frPill(id)}</div>`).join("")}</div>` : "")
    + (L.length ? `<div class="sr-sec">${q ? "店" : "附近"}</div><div class="sr-group">${rows}</div>` : P.length ? "" : `<div class="vs-none">没有找到「${esc(q)}」<br>试试店名、街区、类型或玩家</div>`); };
searchHTML = function () { if (!G.search) return "";
  return `<div class="sr-host"><div class="sr-dim" data-a="search-x"></div><div class="sr-sheet" role="dialog" aria-label="搜索"><div class="psheet__grab"></div>
    <div class="sr-bar"><label class="sr-field">${sf("search", 17, 2.2)}<input id="addrq" placeholder="店名、街区或玩家" aria-label="搜索" autocomplete="off" enterkeyhint="search"><button class="sr-clear" data-a="sr-clear" aria-label="清除" hidden>${CLEAR}</button></label><button class="sr-cancel" data-a="search-x">取消</button></div>
    <div class="sr-scope" role="tablist">${SCOPES.map(([k, t]) => `<button class="${SCOPE === k ? "on" : ""}" data-a="sr-scope" data-k="${k}" role="tab" aria-selected="${SCOPE === k}">${t}</button>`).join("")}</div>
    <div class="addrlist sr-list">${searchRows2("")}</div></div></div>`; };

/* ---------- tips in the system tip style: icon, title, one line, close */
tipOnce = function (key, html) { if (COACH || TIPS[key] || COACHBAR) return; TIPS[key] = 1; coachDraw(`<i class="tip-ic">${sf("bulb", 22, 1.9)}</i><span class="gco-t">${html}</span><button class="tip-x" data-a="coach-done" aria-label="关闭">${sf("xmark", 14, 2.4)}</button>`, true); setTimeout(() => { if (!COACH && $("#phone .gcoach.tip")) coachEnd(); }, 7000); };

/* ---------- swap navigation icons to the line set */
const _hudPop24 = hudPop; hudPop = function () { _hudPop24(); const pop = $("#phone .gpop"); if (!pop) return; const ic = { today: "walk", goals: "trophy", deeds: "photo" };
  pop.querySelectorAll("button").forEach(b => { const s = b.querySelector(".i3"); if (s && ic[b.dataset.a]) s.outerHTML = `<em class="pop-ic">${sf(ic[b.dataset.a], 20)}</em>`; const ch = b.querySelector("i"); if (ch) ch.innerHTML = sf("chev", 14, 2.4); });
  pop.insertAdjacentHTML("beforeend", `<button data-a="friends"><em class="pop-ic">${sf("person2", 20)}</em><span>好友</span><b class="num">${FR.friends.size}</b><i>${sf("chev", 14, 2.4)}</i>${FR.req.length ? `<u class="as-dot"></u>` : ""}</button>`); };
const _placeCard24 = placeCard; placeCard = function (s) { const h = _placeCard24(s); return h && h.replace(/<span class="i3 i3-compass[^>]*><\/span>(?=路线)/g, sf("turn", 20, 2.2)); };
const _render24 = render; render = function () { _render24(); const loc = $("#ui [data-a='locate']"); if (loc && !loc.querySelector(".sf")) loc.innerHTML = sf("location", 20, 2);
  const se = $("#ui .grail [data-a='search']"); if (se && !se.querySelector(".sf")) se.innerHTML = sf("search", 20, 2.1);
  const q = $("#addrq"); if (q) { const cl = $(".sr-clear"), list = $(".sr-list"); q.oninput = () => { list.innerHTML = searchRows2(q.value); if (cl) cl.hidden = !q.value; }; } };

document.addEventListener("click", e => { const el = e.target.closest("#phone [data-a]"); if (!el) return; const a = el.dataset.a, stop = () => { e.stopImmediatePropagation(); e.preventDefault(); };
  if (a === "friends") { stop(); $$("#phone .gpop-host").forEach(x => x.remove()); return friendsSheet(); }
  if (a === "fr-add") { stop(); frAdd(el.dataset.id); if ($(".sr-list") && $("#addrq")) $(".sr-list").innerHTML = searchRows2($("#addrq").value); return; }
  if (a === "fr-accept") { stop(); FR.req = FR.req.filter(x => x !== el.dataset.id); FR.friends.add(el.dataset.id); vib(10); toast(`你和${PEOPLE[el.dataset.id].n}成为好友了`); return refreshSheet(); }
  if (a === "fr-ignore") { stop(); FR.req = FR.req.filter(x => x !== el.dataset.id); return refreshSheet(); }
  if (a === "sr-scope") { stop(); SCOPE = el.dataset.k; $$(".sr-scope button").forEach(b => { b.classList.toggle("on", b === el); b.setAttribute("aria-selected", b === el); }); $(".sr-list").innerHTML = searchRows2($("#addrq")?.value || ""); return; }
  if (a === "sr-clear") { stop(); const q = $("#addrq"); if (q) { q.value = ""; q.oninput(); q.focus(); } return; }
  if (a === "assets" || a === "ledger" || a === "rep") SHEETFN = null; }, true);
window.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p;
  if (k === "friends") { e.stopImmediatePropagation(); previewState2("map"); friendsSheet(); } }, true);
