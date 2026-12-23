/* 票夹。【卡片手感】现在是占位，照 mp 的票夹排好了位置。
   WALLET.make(root, {trip, done}) → {el, card(正中那张票的元素，位置大小 = FIN.hand().ticket), around(u)：0 票夹全在，1 除了那张票都退下去, set({ry,rx,...})：侧转, kill()}
   WALLET.show({done})：整屏的票夹，点「开始游戏」就进 */
const WALLET = (() => {
  async function make(root, o) {
    const T = o.trip || FIN.trip(), k = FIN.hand(), el = h('div', {class: 'wlt'}), bg = h('img', {class: 'wlt-bg', src: T.cover, alt: ''}), dim = h('i', {class: 'wlt-dim'}), ttl = h('div', {class: 'wlt-t', text: '票夹'}), card = h('div', {class: 'wlt-c'}, h('img', {src: T.cover, alt: ''}), h('div', {class: 'wlt-ct'}, o.done ? h('em', {text: '已通关'}) : null, h('b', {text: T.name}), h('span', {text: '城市定向'}))), side = [['radio', -1], ['postcard', 1]].map(([n, d]) => { const e = h('div', {class: 'wlt-c wlt-n'}, h('img', {src: 'assets/sample/' + n + '.jpg', alt: ''})); e._d = d; return e; }), go = h('button', {class: 'wlt-go', type: 'button', text: o.done ? '查看记录' : '开始游戏'});
    [card, ...side].forEach(e => Object.assign(e.style, {left: k.ticket.x + 'px', top: k.ticket.y + 'px', width: k.ticket.w + 'px', height: k.ticket.h + 'px', borderRadius: k.ticket.r + 'px'})); Object.assign(go.style, {left: k.start.x + 'px', top: k.start.y + 'px'});
    el.append(bg, dim, ttl, ...side, card, go); root.append(el);
    if (o.done) { const c = await SEAL.print(T, {color: '#fff', px: 360}); c.className = 'wlt-seal'; card.append(c); }
    const w = {el, card, go, around(u) { bg.style.opacity = 1 - u; dim.style.opacity = 1 - u; ttl.style.opacity = go.style.opacity = 1 - u; side.forEach(e => { e.style.transform = `perspective(780px) translateX(${e._d * (k.ticket.w * 1.04 + u * 90)}px) scale(.86) rotateY(${e._d * 18}deg)`; e.style.opacity = .55 * (1 - u); }); }, set(q) { FIN.put(card, q); }, kill() { el.remove(); }}; w.around(0); return w;
  }
  async function show(o = {}) { clearLayers(); setLook(S.fam, S.pal); ph().classList.remove('light-sb'); const s = screen('wlt-scr'), w = await make(s, o); w.go.onclick = () => { if (w.busy) return; w.busy = 1; vibrate(12); if (o.done) return recapSheet(), w.busy = 0; FIN.enter(w, o.open || (() => showRoute())); }; return w; }
  return {make, show};
})();
