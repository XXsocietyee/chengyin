/* ================= v21 · trials: photo → deed, teach by doing, softer loss, daily route + raise, top scrim ================= */
var COACHBAR = false; function PCTOP() { return COACHBAR ? 216 : 96; }
const DEEDS = {};                                            // shop id → { url, n, day }
const area = s => DIST[s.d][0].replace("街区", "");

/* ---------- 1 · the photo you take becomes the deed */
function deedHTML(s, d, big) { const c = catC(s); return `<div class="dd ${big ? "big" : ""}" style="--cc:${c};--ci:${catInk(c)}"><div class="dd-band"><i class="pc-dot"></i>${s.cat}<em>${area(s)}</em></div><div class="dd-ph" style="background-image:url(${d.url})"></div><div class="dd-ft"><b>${esc(s.name)}</b><small>第 ${d.n} 次到访 · 赛季第 ${d.day} 天</small></div></div>`; }
const _doCheckin21 = doCheckin2; doCheckin2 = function (s, url) { const ok = url && url.length > 40 ? url : (s.photo || photo(s)); if (url && url.length > 40) s.photo = url;
  DEEDS[s.id] = { url: ok, n: (DEEDS[s.id]?.n || 0) + 1, day: SEASON.day }; _doCheckin21(s, url);
  $$("#phone .ddfx").forEach(n => n.remove()); const fx = document.createElement("div"); fx.className = "ddfx"; fx.innerHTML = deedHTML(s, DEEDS[s.id], true) + `<span>已收进地契册 · ${Object.keys(DEEDS).length} 张</span>`; $("#phone").appendChild(fx);
  setTimeout(() => fx.classList.add("out"), 1900); setTimeout(() => fx.remove(), 2400);
  if (COACH && COACH.id === s.id) coachStep(2); routeCheck(); };
function deedsSheet() { const n = Object.keys(DEEDS).length, all = G.shops.filter(s => !s.chance); let h = "";
  DIST.forEach((D, k) => { if (!D) return; const L = all.filter(s => s.d === k); if (!L.length) return; const got = L.filter(s => DEEDS[s.id]).length;
    h += `<div class="gsect"><b>${D[0]}</b><span>${got}/${L.length}</span></div><div class="dd-grid">` + L.sort((a, b) => !!DEEDS[b.id] - !!DEEDS[a.id]).map(s => DEEDS[s.id] ? `<button class="dd-cell" data-a="goto" data-id="${s.id}">${deedHTML(s, DEEDS[s.id])}</button>` : `<button class="dd-cell empty" data-a="goto" data-id="${s.id}" style="--cc:${catC(s)}"><i class="pc-dot"></i><b>${esc(s.name)}</b><small>${s.cat} · 还没来过</small></button>`).join("") + `</div>`; });
  openSheet(`<div class="psheet__grab"></div>${X2()}<div class="gscreen ggoals"><div class="gg-head"><small>地契册</small><b>${n} / ${all.length} 张</b><span class="gg-prize">${i3("camera", 22)}每次拍照打卡，你拍的那张照片就是这家店的地契</span></div>${h}</div>`, "full"); }

/* ---------- 3 · softer loss: a shop fades instead of vanishing, and can be bought back at half price for 7 days */
function lapse20(s) { s.lapsedBy = "me"; s.lapsedLv = s.level; s.lapseDay = SEASON.day; s.owner = "house"; s.level = 0; s.inkT0 = performance.now();
  banner(i3("hourglass_not_done", 26), `${s.name} 褪色了`, "15 天没回去 · 7 天内回来可以半价赎回", "", "#8E8E93"); }
const isLapsed = s => s.owner === "house" && s.lapsedBy === "me" && SEASON.day - s.lapseDay < 7;
const reclaimPrice = s => Math.round(PRICE[TIER[s.cat] || 1] / 2);
const _ownerOf21 = ownerOf; ownerOf = function (s) { return isLapsed(s) ? { cls: "free lapsed", lab: `已褪色 · ${7 - (SEASON.day - s.lapseDay)} 天内半价赎回`, ic: i3("hourglass_not_done", 18) } : _ownerOf21(s); };
const _placeCard21 = placeCard; placeCard = function (s) { let h = _placeCard21(s); if (s && isLapsed(s) && dm(s) <= AT) h = h.replace(/<div class="pc-main">.*?<\/button><\/div>/s, `<div class="pc-main"><button class="gc-main gold" data-a="reclaim" data-id="${s.id}">${i3("triangular_flag", 22, "wob")}赎回 · ✦${reclaimPrice(s)}</button></div>`); return h; };
/* the defend window: a quiet ring, no ticking seconds */
function attackRing() { const el = $(".gattack .ga-ring"); if (el && G.attack) el.style.setProperty("--p", Math.max(0, Math.min(1, (G.attack.until - G.t) / 600)).toFixed(3)); }

/* ---------- 4 · today's route (one of yours, one of theirs, one empty) + raise before a take-over roll */
let TODAY = null;
function todayList() { if (!TODAY) { const by = f => G.shops.filter(s => !s.chance && f(s)).sort((a, b) => dist(START, a) - dist(START, b))[0];
    TODAY = { ids: [by(s => s.owner === "me"), by(s => s.owner !== "me" && s.owner !== "house"), by(s => s.owner === "house" && !isLapsed(s))].filter(Boolean).map(s => s.id), seen: {}, done: false }; }
  return TODAY.ids.map(shopById2); }
const todayDone = s => s.owner === "me" || TODAY.seen[s.id] === "mine" ? !!TODAY.seen[s.id] : !!G.checked[s.id] || !!TODAY.seen[s.id];
function routeCheck() { const L = todayList(); for (const s of L) if (!TODAY.seen[s.id] && (s.owner === "me" ? dm(s) <= AT : G.checked[s.id])) TODAY.seen[s.id] = s.owner === "me" ? "mine" : "in";
  if (!TODAY.done && L.every(s => TODAY.seen[s.id])) { TODAY.done = true; G.chanceToday = (G.chanceToday || 0) - 1; setTimeout(() => { celebrate("wrapped_gift", 12); banner(i3("wrapped_gift", 26), "今日路线走完了", "奖励：今天多抽 1 张机会卡", "+1", "#FFD60A"); render(); }, 2600); } }
function todaySheet() { const L = todayList(), n = L.filter(s => TODAY.seen[s.id]).length, kind = s => s.owner === "me" ? "回自己的店看看" : s.owner === "house" ? "去一家空店打卡" : `去${PEOPLE[s.owner].n}的店打卡`;
  openSheet(`<div class="psheet__grab"></div>${X2()}<div class="gscreen ggoals"><div class="gg-head"><small>今日路线</small><b>${n} / ${L.length} 家</b><span class="gg-prize">${i3("wrapped_gift", 22)}三家都走到：今天多抽 1 张机会卡</span></div>
    <div class="td-list">${L.map(s => `<button class="td-row ${TODAY.seen[s.id] ? "ok" : ""}" data-a="goto" data-id="${s.id}" style="--cc:${catC(s)}"><i class="td-ph" style="background-image:url(${s.photo || photo(s)})"></i><span><b>${esc(s.name)}</b><small><i class="pc-dot"></i>${s.cat} · ${kind(s)} · ${dm(s)} m</small></span><em>${TODAY.seen[s.id] ? "✓" : "去"}</em></button>`).join("")}</div>
    <div class="gfoot">每天早上换三家，都在走路能到的范围里</div></div>`); }
const _deedScreen21 = deedScreen; deedScreen = function (s, stamp, title, text, tags, grey) { if (G.raiseOn) { G.raiseOn = false; if (stamp === "抢下") { s.level = Math.min(3, s.level + 1); tags = [...(tags || []), "加注成功 · 多升一级"]; } else text += " 加注没成，多付了一倍挑战费。"; } return _deedScreen21(s, stamp, title, text, tags, grey); };

/* ---------- 2 · teach by doing: the first check-in is the tutorial */
let COACH = null; const TIPS = {};
function coachDraw(html, tip) { let el = $("#phone .gcoach"); if (!el) { el = document.createElement("div"); el.className = "gcoach"; el.setAttribute("role", "status"); $("#phone").appendChild(el); } el.classList.toggle("tip", !!tip); el.innerHTML = html; COACHBAR = true; }
function coachEnd(save) { COACH = null; COACHBAR = false; $$("#phone .gcoach").forEach(n => n.remove()); if (save) try { localStorage.setItem("cm_coach_v1", "1"); } catch (e) {} }
function coachStep(k) { if (!COACH) return; COACH.step = k; const s = shopById2(COACH.id), P = PEOPLE[s.owner], skip = `<button class="gco-skip" data-a="coach-done">跳过</button>`;
  if (k === 0) coachDraw(`<span class="gco-n">1/3</span><span class="gco-t"><b>走到「${esc(s.name)}」门口</b><small>离你 ${dm(s)} m · 走进 40 m 就能打卡</small></span><button class="gco-go" data-a="coach-walk">带我过去</button>${skip}`);
  if (k === 1) { coachDraw(`<span class="gco-n">2/3</span><span class="gco-t"><b>拍一张照片打卡</b><small>点卡片上的白色按钮「拍照打卡」</small></span>${skip}`); if (!G.card && !G.sheet && !G.camOpen && !G.modal) { G.card = { id: s.id }; render(); } }
  if (k === 2) coachDraw(`<span class="gco-n">3/3</span><span class="gco-t"><b>你拍的照片成了地契</b><small>付了租金给${P.n}，你拿到 +3 声望。再去圈一家空店，等别人来交租。</small></span><button class="gco-go" data-a="coach-done">知道了</button>`); }
function coachStart() { $$("#phone .gintro").forEach(n => n.remove()); const s = G.shops.filter(x => !x.chance && x.owner !== "me" && x.owner !== "house" && !G.checked[x.id]).sort((a, b) => dm(a) - dm(b))[0]; if (!s) return;
  G.sheet = null; G.card = null; G.camOpen = false; G.modal = null; COACH = { id: s.id, step: 0 }; render(); coachStep(dm(s) <= AT ? 1 : 0); }
function tipOnce(key, html) { if (COACH || TIPS[key] || COACHBAR) return; TIPS[key] = 1; coachDraw(`<span class="gco-t">${html}</span><button class="gco-skip" data-a="coach-done">好</button>`, true); setTimeout(() => { if (!COACH && $("#phone .gcoach.tip")) coachEnd(); }, 6500); }
const _render21 = render; render = function () { _render21();
  if (G.card && !G.sheet) { const s = shopById2(G.card.id); if (s && s.owner === "house" && !s.chance && !isLapsed(s)) tipOnce("claim", `<b>这是一家空店</b><small>先免费拍照打卡，再在门口待 60 秒，它就是你的</small>`); }
  else if (!G.sheet && !G.camOpen && !G.modal && pending() > 0) tipOnce("rent", `<b>有人来你的店打卡了</b><small>点店上的金币气泡收租</small>`); };

/* ---------- HUD: route pill beside the goal, deed chip */
const _hud21 = hudHTML; hudHTML = function () { const L = todayList(), n = L.filter(s => TODAY.seen[s.id]).length;
  return _hud21().replace(/<em>剩 \d+ 天<\/em><\/button>/, `</button><button class="ggoal gtoday ${TODAY.done ? "ok" : ""}" data-a="today" aria-label="今日路线">${i3("person_walking", 16)}<span>今日路线</span><b class="num">${n}/${L.length}</b></button>`)
    .replace(/<\/div><\/div>\s*$/, `<button class="gchip" data-a="deeds" aria-label="地契册">${i3("framed_picture", 18)}<b class="num">${Object.keys(DEEDS).length}</b></button></div></div>`); };

/* ---------- per frame: coach progress, today's route, attack ring; top scrim keeps pins and street names out from under the clock and title */
let tick21 = 0; const _step21 = step2; step2 = function (dt) { _step21(dt); if (++tick21 % 20) return; routeCheck(); attackRing();
  if (COACH && COACH.step === 0 && !G.walk && dm(shopById2(COACH.id)) <= AT) coachStep(1); };
const _loop21 = loop2; loop2 = function (t) { _loop21(t); const g = ctx; if (!g || !g.createLinearGradient) return; g.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (COACH && COACH.step === 0) { const s = shopById2(COACH.id), [x, y] = w2s(s.x, s.y), p = (t / 1100) % 1; g.strokeStyle = `rgba(255,255,255,${1 - p})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y - 22, 20 + p * 30, 0, 7); g.stroke(); }
  if (G.camOpen) return; const gr = g.createLinearGradient(0, 0, 0, 170); gr.addColorStop(0, `rgba(${TH.haze},.97)`); gr.addColorStop(.5, `rgba(${TH.haze},.72)`); gr.addColorStop(1, `rgba(${TH.haze},0)`); g.fillStyle = gr; g.fillRect(0, 0, CW, 170); };

/* ---------- actions + previews */
document.addEventListener("click", e => { const el = e.target.closest("#phone [data-a]"); if (!el) return; const a = el.dataset.a, s = el.dataset.id ? shopById2(el.dataset.id) : null, stop = () => { e.stopImmediatePropagation(); e.preventDefault(); };
  if (a === "deeds") { stop(); return deedsSheet(); } if (a === "today") { stop(); return todaySheet(); }
  if (a === "coach-done") { stop(); return coachEnd(true); }
  if (a === "coach-walk") { stop(); const t = shopById2(COACH.id); G.card = null; startRoute(t); setTimeout(() => { if (G.route) act2("route-go", {}); }, 900); return; }
  if (a === "raise" && s) { stop(); G.raise = !G.raise; return challengeSheet2(s); }
  if (a === "reclaim" && s) { stop(); const pr = reclaimPrice(s); if (G.coins < pr) return toast("城币不够"); return confirmModal({ icon: "triangular_flag", title: `赎回${s.name}`, body: "它褪色还不到 7 天，可以半价拿回来，等级也保留。", rows: [["coin", "花费", `−${pr} 城币`, "neg"], ["house", "等级", `${LV[s.lapsedLv]} Lv${s.lapsedLv}`], ["hourglass_not_done", "保有期", "重新 15 天"]], ok: "赎回",
    run: () => { G.coins -= pr; const lv = s.lapsedLv; claimIt(s); s.level = lv; s.lapsedBy = null; G.card = null; celebrate("triangular_flag", 12); deedScreen(s, "赎回", "拿回来了", `${s.name}又是你的了。15 天内回来一次，它就一直是你的。`, [`−${pr} 城币`, "等级保留"]); } }); } }, true);
window.addEventListener("click", e => { const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p;
  if (k !== "coach" && k !== "theme-dark" && k !== "theme-light" && k !== "fps" && COACHBAR) coachEnd();
  if (k === "coach") { e.stopImmediatePropagation(); previewState2("map"); coachStart(); }
  if (k === "deeds") { e.stopImmediatePropagation(); previewState2("map"); if (!Object.keys(DEEDS).length) G.shops.filter(s => !s.chance).slice(0, 5).forEach((s, i) => DEEDS[s.id] = { url: s.photo || photo(s), n: 1 + i % 3, day: SEASON.day - i }); deedsSheet(); }
  if (k === "today") { e.stopImmediatePropagation(); previewState2("map"); todaySheet(); }
  if (k === "raise") { e.stopImmediatePropagation(); previewState2("challenge"); G.raise = true; const s = shopById2(G.shops.find(x => x.owner !== "me" && x.owner !== "house" && !x.chance && dm(x) <= AT)?.id); if (s) challengeSheet2(s); } }, true);
