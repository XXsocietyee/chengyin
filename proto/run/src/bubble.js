/* 宠物说一句话。框是浏览器随字撑开的；这里管断行、字号和放不下时拆成几句：最多四行，字看着不小于 13，前一句停够读完的时间再换，点一下提前换，一个字都不少。
   TALK(气泡, 话, {ms 最后一句停多久、0 一直留着, room 最多多高, put(字, 后面还有没有) 露出来, hide() 收起来}) → 比一句说完多花几毫秒。规则和小程序是同一份代码（src/talk） */
const TALK = (() => {
  const n = v => parseFloat(v) || 0, sc = e => { const v = e ? getComputedStyle(e).scale : ''; return n(v) || 1; };
  const box = (e, room) => { e.style.fontSize = ''; const c = getComputedStyle(e), k = sc(e) * sc(e.closest('.pt')), size = n(c.fontSize), lh = (n(c.lineHeight) || size * 1.4) / size, px = n(c.paddingLeft) + n(c.paddingRight), py = n(c.paddingTop) + n(c.paddingBottom), P = e.offsetParent || ph(), max = c.maxWidth === 'none' ? (e.closest('.is-low') ? 300 : 230) / k : /%/.test(c.maxWidth) ? P.offsetWidth * n(c.maxWidth) / 100 : n(c.maxWidth) || Math.min(270, ph().offsetWidth - 28); return {least: 13 / k, size, lh, px, py, max: Math.min(max, (ph().offsetWidth - 24) / k), room: room || 1e4}; };
  function one(e, t, room) {
    WRAP.pen(); const b = box(e, room), top = Math.max(b.size, b.least), list = []; for (let z = top; z > b.least + .01; z--) list.push(z); list.push(b.least);
    const lay = (s, z, k) => { const l = TALKING.lines(s, (b.max - b.px - 2) / z, 4); return k && (l.length > 4 || l.length * z * b.lh + b.py > b.room) ? null : {l, z}; }; return {...TALKING.page(t, list, (s, z) => lay(s, z, 1), (s, z) => lay(s, z, 0)), lh: b.lh};
  }
  const stop = e => { clearTimeout(e._bt); e._go = null; e.classList.remove('is-more', 'is-skip'); };
  function talk(e, t, o) {
    stop(e); t = String(t); let extra = 0; for (let r = t; r;) { const q = one(e, r, o.room); r = q.rest; if (r) extra += TALKING.read(q.text); }
    const go = left => { const q = one(e, left, o.room), more = !!q.rest; e._go = more ? () => go(q.rest) : null; o.put(q.l.join('\n'), more); e.textContent = q.l.join('\n'); e.style.fontSize = q.z + 'px'; e.style.lineHeight = q.lh; e.classList.toggle('is-more', more); clearTimeout(e._bt); if (more) e._bt = setTimeout(() => e._go && e._go(), TALKING.read(q.text)); else if (o.ms) e._bt = setTimeout(o.hide, o.ms); };
    go(t); return extra;
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.is-more'); if (b && b._go) { e.stopPropagation(); e.preventDefault(); b._go(); } }, true);
  /* 故事角落和做题的那只：说话的方法是宠物模式那份文件给的，出来一只就接上一只 */
  const dressed = () => { const p = PET.p; if (!p || !p.say || p._fit) return; p._fit = 1; const say = p.say, b = p.el.querySelector('.pt__bub'); p.say = (t, ms, act) => { if (p.el.classList.contains('is-tuck')) return 0; return talk(b, t, {ms: 0, put: (s, more) => { b._mine = 1; say(s, more ? 6e5 : ms, more ? null : act); b._mine = 0; }, hide() {}}); };
    /* 别处把它收起来了（收起、离开这一题），后面几句就不说了 */ new MutationObserver(() => { if (!b.classList.contains('on') && b._go) stop(b); }).observe(b, {attributes: true, attributeFilter: ['class']}); };
  new MutationObserver(dressed).observe(document.body, {childList: true, subtree: true}); dressed();
  return Object.assign(talk, {stop});
})();
/* 气泡里的数字单独包一层好上色；能点的那句句尾加一颗箭头。各处照旧只写 textContent，这里在画出来之前接手 */
(() => {
  const B = '.pm__bub,.pt__bub,.msg:not(.me)';
  const dress = e => {
    if (!e.querySelector('.bub-n')) [...e.childNodes].forEach(n => { if (n.nodeType !== 3 || !/\d/.test(n.data)) return; n.replaceWith(...n.data.split(/(\d+(?:\.\d+)?)/).filter(Boolean).map(t => /^\d/.test(t) ? h('b', {class: 'bub-n', text: t}) : t)); });
    if (e.matches('.is-act,.od-tip') && e.textContent && !e.querySelector('.bub-go')) e.append(h('i', {class: 'bub-go', 'aria-hidden': 'true'}));
  };
  new MutationObserver(rs => rs.forEach(r => { if (r.target.matches(B)) dress(r.target); else r.addedNodes.forEach(n => n.nodeType === 1 && n.matches('.msg:not(.me),.od-tip') && dress(n)); })).observe(document.body, {childList: true, subtree: true});
})();
