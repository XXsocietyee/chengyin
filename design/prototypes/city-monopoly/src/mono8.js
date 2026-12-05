/* ================= v17 · flip cards on the pin, zoom tiers, clear "mine vs theirs", camera stays on the shop you opened ================= */
PEOPLE.me.c = "#FFFFFF";                                   // you are white; gold is only money; colour means store type
const CAT = { 餐厅: "#FF9F0A", 咖啡: "#AC8E68", 烘焙: "#FF8FA3", 酒吧: "#BF5AF2", 书店: "#0A84FF", 小店: "#64D2FF", 地标: "#5E5CE6", 公园: "#30D158", 里弄: "#FF453A" };
const catC = s => s.chance ? "#FFD60A" : CAT[s.cat] || "#8E8E93", catInk = col => { const n = parseInt(col.slice(1), 16), L = (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255; return L > .62 ? "#000" : "#fff"; };

/* 1 · camera: while a card is open, stay on that shop instead of drifting back to you (you stand next to your own shop) */
const _step17 = step2; step2 = function (dt) { if (G.card && !G.sheet && !G.walk) { const s = shopById2(G.card.id); if (s && !G.camGoto) G.camGoto = { x: s.x, y: s.y }; G.holdUntil = Math.max(G.holdUntil || 0, performance.now() + 400); } _step17(dt); placePc(); };
/* frame the shop low on screen so the card can stand on its pin */
focusShop = function (s, ms = 1150) { CAMX.orbit = performance.now(); flyTo({ x: s.x, y: s.y, z: Math.min(2.1, Math.max(1.6, G.cam.z * 1.35)), p: .6, b: -.18, cy: .8 }, ms); };
/* no swiping between shops (buttons only); the background no longer shrinks, so the pin maths is 1:1 */
bindCardDrag = function () {};
pinInPhone = function (s) { const [x, y] = w2s(s.x, s.y); return [x, y - 40]; };

/* 2 · the card: front = who owns it + what this visit costs/earns; tap → flips to "why" */
const PCW = 300, PCH = 312;
function pcPos(s) { const [x, y] = w2s(s.x, s.y), k = isFlat() ? 1 : Math.max(.55, Math.min(1.35, proj(s.x, s.y)[2])), pinTop = y - 60 * k;
  const L = Math.max(12, Math.min(CW - PCW - 12, x - PCW / 2)); let T = pinTop - PCH - 14; const tail = T > PCTOP() && T < CH - PCH; T = Math.max(PCTOP(), Math.min(CH - PCH - 24, T));
  return { L, T, tx: Math.max(28, Math.min(PCW - 28, x - L)), tail }; }
function placePc() { const el = $("#ovl .gcard.pc16"); if (!el || el.classList.contains("lifted")) return; const s = shopById2(el.dataset.id); if (!s) return; const p = pcPos(s), l = p.L.toFixed(1) + "px", t = p.T.toFixed(1) + "px";
  if (el.style.left !== l) el.style.left = l; if (el.style.top !== t) el.style.top = t; el.style.setProperty("--tx", p.tx.toFixed(1) + "px"); el.classList.toggle("notail", !p.tail); }
function ownerOf(s) { if (s.chance) return { cls: "chance", lab: "机会格", ic: i3("glowing_star", 18) };
  if (s.owner === "me") return { cls: "mine", lab: "我的店", ic: i3("crown", 18) };
  if (s.owner === "house") return { cls: "free", lab: "无人持有 · 可以圈下", ic: i3("triangular_flag", 18) };
  const P = PEOPLE[s.owner]; return { cls: "theirs", lab: `${P.n}的店 · 打卡要付租`, ic: avatar(s.owner, 20) }; }
function whyRows(s) { const r = rentOf(s), pr = PRICE[TIER[s.cat] || 1], row = (ic, b, sm) => `<div class="pc-why">${i3(ic, 30)}<span><b>${b}</b><small>${sm}</small></span></div>`;
  if (s.chance) return row("glowing_star", "每天能抽两张机会卡", "奖励城币或声望，机会格不能被圈") + row("coin", "固定奖励 +15 城币", "走到 40 m 内就能抽") + row("game_die", `今天还剩 ${2 - (G.chanceToday || 0)} 张`, "明天再来补满");
  if (s.owner === "me") return row("coin", "别人来打卡，你收租", `每人 +${r} 城币 · 今天 ${visitsOf(s)} 人来过`) + row("hourglass_not_done", `${daysLeft(s)} 天内回来一次`, "7 天不来租金减半，15 天不来就会丢") + row("shield", "有人来抢就赶过去", "45 秒内到店门口掷骰防守");
  if (s.owner === "house") return row("camera", "先拍照打卡", "免费，证明你真的来过") + row("triangular_flag", "再在门口待 60 秒", `花 ✦${pr} 圈下，它就变成你的店`) + row("coin", "以后别人来打卡", `每次都付你 +${BASE[TIER[s.cat] || 1]} 城币租金`);
  const P = PEOPLE[s.owner], need = Math.min(20, Math.max(2, dcOf(s) - (repLv() >= 3 ? 1 : 0)));
  const vn = VN[s.id] || 0; return row("coin", `付 ${visitPrice(s)} 城币租金`, vn >= 2 ? "你是常客 · 租金半价" : `第 ${vn + 1} 次来 · 第 3 次起成常客，租金半价`) + row("glowing_star", "拿 +3 声望", `你现在 ${G.rep} 声望 · 声望越高，玩法越多`) + row("game_die", "声望能帮你抢店", `现在掷骰抢这家的胜率 ${(21 - need) * 5}%`) + row("speech_balloon", "解锁 TA 的留言墙", `看 ${s.wall.length} 条留言，也能贴你的照片`); }
function dealOf(s) { const st = (ic, b, sm, tone = "") => `<span class="pc-st ${tone}">${i3(ic, 26)}<b class="num">${b}</b><small>${sm}</small></span>`;
  if (s.chance) return st("coin", "+15", "抽卡奖励") + st("glowing_star", "+1", "声望", "pos");
  if (s.owner === "me") return st("coin", `+${todayOf(s)}`, "今天收租", "gold") + st("hourglass_not_done", `${daysLeft(s)} 天`, weathered(s) ? "就要失去" : "保有期", weathered(s) ? "neg" : "");
  if (s.owner === "house") return st("triangular_flag", `✦${PRICE[TIER[s.cat] || 1]}`, "圈下价") + st("coin", `+${BASE[TIER[s.cat] || 1]}`, "以后每次收", "gold");
  return st("coin", `−${visitPrice(s)}`, (VN[s.id] || 0) >= 2 ? "常客半价" : "打卡付租金", "neg") + st("glowing_star", "+3", "你得声望", "pos"); }
const CUE = s => s.chance ? "轻点翻面 · 机会格怎么玩" : s.owner === "me" ? "轻点翻面 · 怎么守住这家店" : s.owner === "house" ? "轻点翻面 · 怎么圈下" : "为什么要来打卡？轻点翻面";
function placeCard16(s) { if (!s) return ""; const tmp = document.createElement("div"); tmp.innerHTML = placeCard13(s);
  const main = tmp.querySelector(".gc-main")?.outerHTML || "", rounds = [...tmp.querySelectorAll(".gc-round")].map(b => b.outerHTML).join(""), enter = G.cardEnter || "up", o = ownerOf(s), d = dm(s), p = pcPos(s), flip = G.card && G.card.flip;
  const pics = [s.photo || photo(s), photo(s, 1), photo(s, 2)];
  return `<div class="gcard glass pc16 ${o.cls} ${flip ? "flipped" : ""} ${p.tail ? "" : "notail"} enter-${enter}" role="dialog" aria-label="${esc(s.name)}" data-id="${s.id}" style="left:${p.L}px;top:${p.T}px;--tx:${p.tx}px;--oc:${catC(s)};--oi:${catInk(catC(s))}">
  <div class="pc-in">
    <div class="pc-face pc-front">
      <div class="pc-tag"><i></i><span>${s.chance ? "机会格" : s.cat}</span></div>
      <div class="pc-photo" style="background-image:url(${pics[0]})"><button class="pc-x" data-a="card-x" aria-label="关闭">${gi("x", 13)}</button><div class="pc-name"><span class="pc-own">${o.ic}${o.lab}</span><b>${esc(s.name)}</b><small>${s.chance ? "机会格" : s.cat} · ${DIST[s.d][0]} · ${d} m</small></div></div>
      <div class="pc-deal">${dealOf(s)}</div>${setLine(s)}
      <div class="pc-main">${main}</div>
      <div class="pc-cue"><span class="pc-flipic">↻</span>${CUE(s)}</div>
    </div>
    <div class="pc-face pc-back">
      <div class="pc-bh"><span class="pc-bt"><b>${esc(s.name)}</b><small><i class="pc-dot"></i>${s.chance ? "机会格" : s.cat} · ${o.lab.split(" · ")[0]}${s.level ? ` · ${LV[s.level]} Lv${s.level}` : ""}</small></span><button class="pc-x" data-a="card-x" aria-label="关闭">${gi("x", 13)}</button></div>
      <div class="pc-whys">${whyRows(s)}</div>
      <div class="pc-acts">${rounds}</div>
      <div class="pc-cue"><span class="pc-flipic">↻</span>轻点翻回正面</div>
    </div>
  </div>
  <span class="pc-tail"></span></div>`; }
placeCard = placeCard16;
/* tap the card (not a button) → flip; state lives on G.card so re-renders keep the side you are on */
document.addEventListener("click", e => { const card = e.target.closest("#ovl .gcard.pc16"); if (!card || e.target.closest("button, [data-a]") || card.classList.contains("lifted") || !G.card) return;
  G.card.flip = !G.card.flip; card.classList.toggle("flipped", !!G.card.flip); vib(8); }, true);

/* the check-in pop-up says what you get, not only what you pay */
checkinModal = function (s, run) { const P = PEOPLE[s.owner], r = rentOf(s); return { icon: "camera", title: `在${P.n}的店打卡`, body: `付 ${r} 城币租金（系统转给${P.n}），换来声望和这家店的留言墙。声望越高，越容易抢下别人的店。`, rows: [["coin", "你付", `−${r} 城币`, "neg"], ["glowing_star", "你得", "+3 声望", "pos"], ["speech_balloon", "解锁", `${s.wall.length} 条留言`]], ok: "拍照打卡", run }; };

/* 3 · zoom tiers like a real places map: far = photo dots in the owner's colour, near = sticker tags saying whose shop it is */
function drawFar(g, s, x, y, t) { const own = s.owner === "me", col = catC(s), k = markerScale(s, t), R = (own ? 7.5 : 6) * k, im = s.chance ? null : imgOf(s.photo || photo(s));
  g.save();
  g.beginPath(); g.arc(x, y, R + 2, 0, 7); g.fillStyle = col; g.fill(); g.beginPath(); g.arc(x, y, R, 0, 7); g.closePath();
  if (im) { g.save(); g.clip(); g.drawImage(im, x - R, y - R, R * 2, R * 2); g.restore(); } else { g.fillStyle = s.chance ? "#FFE7A3" : "#D9D9D9"; g.fill(); } g.restore(); }
const STK = new Map();
function sticker(txt, bg, fg) { const key = txt + bg; if (STK.has(key)) return STK.get(key); const c = document.createElement("canvas"), x = c.getContext("2d"), S = 3; if (!x) return null;
  x.font = `800 ${10 * S}px -apple-system, "PingFang SC", sans-serif`; const w = Math.ceil(x.measureText(txt).width / S) + 14, h = 19; c.width = (w + 6) * S; c.height = (h + 6) * S;
  x.scale(S, S); x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = 4; x.shadowOffsetY = 1.5; x.fillStyle = "#fff"; x.beginPath(); x.roundRect ? x.roundRect(3, 2, w, h, 9.5) : x.rect(3, 2, w, h); x.fill(); x.shadowColor = "transparent";
  x.fillStyle = bg; x.beginPath(); x.roundRect ? x.roundRect(4.6, 3.6, w - 3.2, h - 3.2, 8) : x.rect(4.6, 3.6, w - 3.2, h - 3.2); x.fill();
  x.fillStyle = fg; x.font = `800 10px -apple-system, "PingFang SC", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(txt, 3 + w / 2, 2 + h / 2 + .5); const o = { c, w: w + 6, h: h + 6 }; STK.set(key, o); return o; }
MK.white = "#F2F2F7"; const _drawShop17 = drawShop; drawShop = function (g, s, x, y, t) { const red0 = MK.red; MK.red = catC(s); const own = s.owner === "me", sel = G.card && G.card.id === s.id;
  const top = _drawShop17(g, s, x, y, t) ?? y - 40;
  if (cam.z > 1.15 && !sel && !(G.card && !G.sheet)) { const st = sticker(own ? s.cat + " · 我的" : s.cat, catC(s), catInk(catC(s)));
    if (st) { const a = Math.min(1, (cam.z - 1.15) * 4); g.save(); g.globalAlpha *= a; g.translate(x + 13, top + 2); g.rotate(-.13); g.drawImage(st.c, 0, -st.h / 2, st.w, st.h); g.restore(); } }
  MK.red = red0; return top; };
