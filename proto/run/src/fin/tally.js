/* 清点那两页上的东西。【F3b】现在是占位
   TALLY.fill(T, {w, h, rm}) → {top, bottom, frame(t, dur), title(t)}：top / bottom 是上下两页的内容（各 w×h），pass.js 把它们放进护照；title(t) 返回这一刻标题写什么（护照上方那行大字） */
const TALLY = {fill(T, o) { const a = h('div', {}), b = h('div', {}); a.append('邮票 ' + T.stops.length); b.append('道具 ' + T.items.length); return {top: a, bottom: b, frame() {}, title: () => T.name}; }};
