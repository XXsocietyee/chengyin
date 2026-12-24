'use strict'
// 故事里的声音和念头。分包到了就混进故事页（dice-run.js _diceGot），没开掷骰的不混。
// 出哪一句由服务器按当时的生命、幸运筛好；这里只记住读过的那一句，退出再进、翻回去、后来血变了都还是它。
// 记在本机这一局里（story-resume.js）：vo[章][哪一处] = { t 字, w 名字, l 亮的, a n o 在哪（spot） }；th.got[key] = 1；th.done[key] = { c 章, a n o 在哪, s 出过了 }
// 还没报给服务器的也记在这一局里：due.h['章|哪一处的 at'] = 块的 key；due.t[念头 key] = 1。报成了就去掉，没成的留着下次带。发请求的是 index.js 的 _syncThoughts
const QUIET = 2000      // 声音出完，宠物再安静这么久
const GATHER = 1500     // 攒这么久报一次
const LUCKY = 4         // 幸运到这么多，窗外那句亮一点
const MID = 0.56        // 想通了那一行放在屏幕高的几成以下
const STOP = ['game', 'kit', 'journeyCheck']   // 还没做完的站：念头不放到它后面

/** 每一项跟在哪一段后面：正文认段落的 key，站认站号，都没有就算前一个的 */
function anchors(items) {
  let a = '0'
  return items.map((it) => { if (it.bk) a = 'k' + it.bk; else if (it.nodeId != null) a = 'n' + it.nodeId; return a })
}
/** 第 i 个空当在哪：{ a 跟在哪一段后面, n 那一段的第几项, o 中间还隔着几行声音念头 } */
function spot(items, i) {
  const at = anchors(items), a = i ? at[i - 1] : '0'
  let o = 0
  while (o < i && items[i - 1 - o].v) o += 1
  return { a, n: items.filter((it, j) => j < i && at[j] === a && !it.v).length - 1, o }
}
/** 上面那个反过来。这一章里没有那一段是 -1 */
function find(items, { a, n, o }) {
  const at = anchors(items), hit = items.map((_, i) => i).filter((i) => at[i] === a && !items[i].v)
  if (!hit.length && a !== '0') return -1
  let i = hit.length && n >= 0 ? hit[Math.min(n, hit.length - 1)] + 1 : 0
  for (let k = 0; k < o && items[i] && items[i].v; k += 1) i += 1
  return i
}
/** 这一章最远读到第几段；没在这台手机上读过是 -1 */
const past = (kept, ch) => { const n = (kept.readMax || {})[ch]; return n >= 0 ? n : -1 }
const thoughtRow = (t, done, old) => ({ kind: 'thought', name: String(t.name || ''), v: { k: (done ? 'd:' : 'g:') + t.key, name: String(t.name || ''), text: done ? '' : String(t.desc || ''), done, old } })

/**
 * 一章的正文 → 声音定好、念头摆好。直接改 items。返回这一次新定下位置的「想通了」{ key: { c, a, n, o } }
 * kept 本机记的；thoughts 服务器给的；ch 哪一章；readAt 屏上最靠上的是第几段，under 屏幕中间那一段下面（spot，没量到不给），past 最远读过第几段（没有都是 -1）；fresh 这一章正在读，可以摆新的「想通了」
 */
function lay(items, { kept, thoughts, ch, readAt, under, past, fresh }) {
  const mine = (kept.vo || {})[ch] || {}, th = kept.th || {}, got = th.got || {}, told = th.done || {}, put = {}, used = {}, count = {}
  const at = anchors(items)
  items.forEach((it, i) => {
    const b = it.src; delete it.src
    if (it.kind === 'voice') {
      const who = (b && b.who) || it.who, base = b && b.at ? '@' + b.at : at[i] + '|' + who, n = b && b.at ? 0 : (count[base] = (count[base] || 0) + 1) - 1, k = n ? base + '|' + n : base, pin = mine[k]
      if (used[k]) { it.gone = 1; return }   // 同一处只出一句
      used[k] = 1
      if (pin) { it.text = pin.t; it.who = pin.w }
      it.v = { k, who: it.who, text: it.text, old: !!pin, lit: !!(pin && pin.l) }
      if (b && b.at && b.key) it.v.b = String(b.key)   // 报给服务器的：这一处是哪一块
      if (!pin && b && b.when) it.when = 1
    } else if (it.kind === 'thought') {
      const key = String((b && b.thoughtKey) || ''), t = thoughts.find((x) => String(x.key) === key)
      if (!t) { it.gone = 1; return }
      Object.assign(it, thoughtRow(t, false, !!(got[key] || t.told)))
    }
  })
  const add = (i, it) => { if (i >= 0) items.splice(i, 0, it) }
  // 读过、服务器这次不给了的：还在原处
  Object.keys(mine).filter((k) => !used[k]).forEach((k) => { const p = mine[k]; add(find(items, p), { kind: 'voice', who: p.w, text: p.t, v: { k, who: p.w, text: p.t, old: true, lit: !!p.l } }) })
  thoughts.filter((t) => t.done).forEach((t) => {
    const was = told[t.key], row = items.findIndex((it) => it.v && it.v.k === 'g:' + t.key)
    if (was) { if (String(was.c) === ch) add(find(items, was), thoughtRow(t, true, !!(was.s || t.told))); return }
    if (t.told) return   // 在别的手机上演过了
    if (!fresh) return
    let i
    if (!got[t.key] && row >= 0) i = row + 1   // 还没读到得到的那一行：跟在它下面
    else {
      const stop = items.findIndex((it) => STOP.includes(it.kind)), end = stop < 0 ? items.length : stop
      const mid = under ? find(items, under) : -1
      i = Math.min(end, mid > 0 ? mid : Math.max(1, readAt + 2))
    }
    put[t.key] = Object.assign({ c: ch }, spot(items, i))
    add(i, thoughtRow(t, true, false))
  })
  // 已经读过去的地方，不因为后来血变了又冒出一句
  for (let i = items.length - 1; i >= 0; i -= 1) { const it = items[i]; if (it.gone || (it.when && i < past)) items.splice(i, 1); else delete it.when }
  items.forEach((it, i) => { if (it.v) it.in = true; if (it.kind === 'voice') Object.assign(it.v, spot(items, i)) })   // in：什么时候出由那一行自己管，页面那一层由虚到实的显形不盖在上面
  return put
}

/** 线索里的念头（给的已经是读到过的）。想通给的加值服务器给了才写 */
function clues(thoughts, nameOf, names) {
  return thoughts.map((t) => ({ id: 'thought-' + t.key, name: t.name, content: t.desc || '',
    tag: [t.done && '想通了', ...(t.done && nameOf && Array.isArray(t.bonus) ? t.bonus : []).filter((b) => b && b.k && b.n > 0).map((b) => `${nameOf(b.k, names)} +${b.n}`)].filter(Boolean).join(' · ') }))
}

/** 混进故事页。resume = pages/play/utils/story-resume.js */
function into(page, resume) {
  const scope = () => page._runSessionScope(), read = () => resume.read(scope()), known = () => (page._routeState && page._routeState.thoughts) || []
  if (page._voiceLay) return   // 换成按钮版以后又拿到了骰子：已经混过
  const was = { prior: page._priorChapters, pos: page._saveReadingPos, panels: page._dicePanels, hide: page._suspendForeground, free: page._diceFree }
  const on = () => page.data.dice.on
  const fly = {}   // 正在路上的：不再发第二份
  let gather = 0
  /** 这一局还没报、也不在路上的 → { at 哪一局, h, t, tag 认在路上的那几条 } */
  function owing() {
    const at = scope(), d = resume.read(at).due || {}, tag = JSON.stringify(at), free = (part) => Object.keys(d[part] || {}).filter((k) => !fly[tag + part + k])
    return { at, tag, all: d, h: free('h'), t: free('t') }
  }
  const some = (o) => o.h.length + o.t.length > 0
  function later() { if (!gather) gather = setTimeout(() => { gather = 0; if (on()) page._syncThoughts([], null, true) }, GATHER) }
  /** 要走了：还没发的立刻发 */
  function flush() { clearTimeout(gather); gather = 0; if (on() && some(owing())) page._syncThoughts([], null, 'now') }
  function owe(part, more) { const due = read().due || {}; later(); return { due: Object.assign({}, due, { [part]: Object.assign({}, due[part], more) }) } }
  /** 这一次请求带上哪些（index.js _syncThoughts）。没有就是 null；sent(请求) 等它的结果 */
  page._voiceMarks = function () {
    const o = owing(), heard = {}, ids = []
    if (!on() || !some(o)) return null
    o.h.forEach((k) => { const at = k.slice(k.indexOf('|') + 1); if (!(at in heard)) { heard[at] = o.all.h[k]; ids.push(['h', k]) } })   // 两章里同名的一处，下一次再带
    o.t.forEach((k) => ids.push(['t', k]))
    const body = Object.assign({}, ids.length > o.t.length ? { heard } : null, o.t.length ? { told: o.t } : null), land = (on) => ids.forEach(([p, k]) => { if (on) fly[o.tag + p + k] = 1; else delete fly[o.tag + p + k] })
    return { body, sent(post) {
      land(true)
      post.then((r) => {
        land(false)
        if (!r || Number(r.code) !== 200 || !r.data) return
        const due = resume.read(o.at).due
        if (!due) return
        const left = { h: Object.assign({}, due.h), t: Object.assign({}, due.t) }
        ids.forEach(([p, k]) => { delete left[p][k] })
        resume.patch(o.at, { due: left })
        if (!page._playDisposed && some(owing())) later()
      }, () => land(false))
    } }
  }
  page._suspendForeground = function () { flush(); return was.hide.call(this) }
  page._diceFree = function () { flush(); return was.free.call(this) }   // 卸载：这时页面还没作废
  /** 几处一起定下来 */
  function pin(list) {
    const kept = read(), ch = String((page.data.chapter || {}).id), vo = Object.assign({}, kept.vo), mine = Object.assign({}, vo[ch]), n = Object.keys(mine).length, news = {}
    list.forEach(({ v, lit }) => { if (!mine[v.k] && v.b) news[ch + '|' + v.k.slice(1)] = v.b; if (!mine[v.k]) mine[v.k] = Object.assign({ t: v.text, w: v.who, a: v.a, n: v.n, o: v.o }, lit ? { l: 1 } : null) })
    if (Object.keys(mine).length > n) { vo[ch] = mine; resume.patch(scope(), Object.assign({ vo }, Object.keys(news).length ? owe('h', news) : null)) }
  }
  const mark = (part, key, value) => { const th = read().th || {}; resume.patch(scope(), { th: Object.assign({}, th, { [part]: Object.assign({}, th[part], { [key]: value }) }) }) }

  /** 正文铺好了、还没写到页面上（index.js openChapterFull） */
  page._voiceLay = function (items, readOnly) {
    if (!on()) return
    if (some(owing())) later()   // 上回没报成的
    const kept = read(), ch = String((page.data.chapter || {}).id), pos = kept.pos || {}
    const put = lay(items, { kept, thoughts: known(), ch, readAt: String(pos.chapterId) === ch ? pos.i : -1, under: this._under && this._under.c === ch ? this._under : null, past: past(kept, ch), fresh: !readOnly && !(page.data.chapter || {}).ending })
    Object.keys(put).forEach((k) => mark('done', k, put[k]))
    if (Object.keys(put).length && this._bagAgain) this._bagAgain()   // 「本局线索」那一行也写上「想通了」
  }
  page._priorChapters = function (readOnly) {
    const list = was.prior.call(this, readOnly)
    if (on() && list.length) { const kept = read(); list.forEach((c) => { if (!c.items.length) return; lay(c.items, { kept, thoughts: known(), ch: String(c.id), readAt: -1, past: past(kept, String(c.id)) < 0 ? -1 : 1e9, fresh: false }); c.items.forEach((it, k) => { it.k = k; if (it.v) it.v.old = true }) }) }
    return list
  }
  /** 屏幕中间读到哪一段：等着想通的时候才量。最靠上的那段压在顶栏底下，不能拿来用。Skyline 不在屏的行不回话，一行问一次 */
  function middle(from) {
    if (!known().some((t) => !t.done)) return
    const list = page.data.chapterParas, ch = String((page.data.chapter || {}).id), line = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).windowHeight * MID
    let best = -1
    list.slice(from, from + 14).forEach((p, k) => page.createSelectorQuery().select('#' + (p.nodeId ? 'chapter-game-' + p.nodeId : 'chapter-block-' + p.i)).boundingClientRect((q) => {
      const i = from + k
      if (!q || q.top > line || i <= best || page.data.chapterParas !== list) return
      best = i
      const body = list.slice(0, i + 1).filter((x) => x.kind !== 'cover')   // 章首图是后来才插进去的，不算
      page._under = Object.assign({ c: ch }, spot(body, body.length))
    }).exec())
  }
  /** 划得快、没停在上面的也算读过 */
  page._saveReadingPos = function (line) {
    was.pos.call(this, line)
    if (on() && line && !this._chapterReadCursor) pin((this.data.chapterParas || []).filter((p) => p.kind === 'voice' && p.v && !p.v.old && p.i < line.i).map((p) => ({ v: p.v })))
    if (on() && line && !this._chapterReadCursor) middle(line.i)
  }
  page._dicePanels = function (run) {
    was.panels.call(this, run)
    const s = (run && run.stat) || {}
    if (on()) this._diceSet({ low: s.hp === 1, lit: s.luck >= LUCKY })
  }
  /** 读到过的念头。背包「线索」页后半（play-topbar.js loadClueBook）只给这几个 */
  page._voiceRead = function (list) {
    const got = (read().th || {}).got || {}
    return (list || []).filter((t) => got[t.key] || t.told)
  }
  /** 「本局线索」那张卡：后面接上读到过的念头。背包那一页的念头归 panel-items/book，这里不往背包里放 */
  page._voiceWith = function (list) {
    if (!this._bagRun) return list
    const mine = clues(this._voiceRead(known()), this._bagRun.panel.nameOf, (this.data.themeBag || {}).names)
    return mine.length ? (list || []).concat(mine) : list
  }
  /** 哪一行开始出了 */
  page._voiceHeard = function ({ k, lit, ms }) {
    const i = (this.data.chapterParas || []).findIndex((p) => p.v && p.v.k === k), p = this.data.chapterParas[i]
    if (!p || p.v.old || this._playDisposed) return
    if (p.kind === 'voice') { if (this._dicePet) this._dicePet.hush(ms + QUIET); if (!this._chapterReadCursor) pin([{ v: p.v, lit }]) } else {
      const key = k.slice(2), t = known().find((x) => String(x.key) === key) || {}
      if (p.v.done) { mark('done', key, Object.assign({}, ((read().th || {}).done || {})[key], { s: 1 })); resume.patch(scope(), owe('t', { [key]: 1 })) }
      else { mark('got', key, 1); this._showGains([{ g: p.v.name.slice(0, 1), t: '获得 ' + p.v.name, s: t.desc || '' }]); if (this._bagAgain) this._bagAgain() }
    }
    this.setData({ ['chapterParas[' + i + '].v']: Object.assign({}, p.v, { old: true }, lit ? { lit: true } : null) })
  }
}

module.exports = { into, lay, spot, find, clues, QUIET, LUCKY }
