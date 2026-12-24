#!/usr/bin/env node
'use strict'
// 并样式的核对：同值声明并成一条选择器列表以后，每个元素最后吃到的声明要和并之前一模一样。
// 用法：node scripts/wxss-merge-check.js --base <ref> [wxss…]（不给文件就比受影响的全部页面和组件，连 @import 一起摊平）
//
// 怎么算「一模一样」：把样式表拆成一条条「@ 规则环境 + 单个选择器 + 属性 + 值」，然后要求
//   ① 新旧两边的条目是同一批。少掉的只许是旧表里同一选择器、同一属性后面又写了一遍而盖掉的，或者类名在这份样式管得到的模板和脚本里拼不出来的；
//   ② 任何两条会打架的声明（属性重叠、权重相同、值不同），只要有元素可能同时吃到，先后次序不许变。
// 权重不同的两条，谁赢和先后无关；两条都满足，层叠结果就逐条相同，不用一个组合一个组合地渲染。
// 「可能同时吃到」按全仓 wxml 算：每个元素能带的类名 = 写死的 + 表达式里能算出来的字面量 + 拼接的前后缀；
//   整段都是变量的元素，当作能带上 js / wxs 里出现过的任何类名。宁可多报，不漏报。祖先条件一律当作能同时成立。
// 摊平后多出来的条目，只许带着别的组件独有的类名（那个词在别处的模板和脚本里一次都没有）。
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const { stripJsComments } = require('./lib/package-graph.js')
const ROOT = path.resolve(__dirname, '..')

// ---- 样式表 → 条目 ----
function rules(src) {
  const s = src.replace(/\/\*[\s\S]*?\*\//g, ' '), out = [], at = []
  let buf = '', q = '', depth = 0, rule = null
  const decl = () => {
    const k = buf.indexOf(':')
    if (k > 0) {
      let v = buf.slice(k + 1).trim().replace(/\s+/g, ' ')
      const imp = /\s*!\s*important$/i.test(v); if (imp) v = v.replace(/\s*!\s*important$/i, '')
      const p = buf.slice(0, k).trim(); rule.decls.push({ p: p.startsWith('--') ? p : p.toLowerCase(), v, imp })
    } else if (buf.trim()) throw new Error('不是声明：' + buf.trim().slice(0, 60))
    buf = ''
  }
  for (const c of s) {
    if (q) { buf += c; if (c === q) q = ''; continue }
    if (c === '"' || c === "'") { q = c; buf += c; continue }
    if (c === '(') depth++
    if (c === ')') depth--
    if (depth) { buf += c; continue }
    if (c === '{') {
      const h = buf.trim().replace(/\s+/g, ' '); buf = ''
      if (rule) throw new Error('规则里又开了规则：' + h)
      if (h[0] === '@' && !/^@font-face/i.test(h)) at.push(h)
      else { rule = { at: at.join(' > '), sel: split(h), decls: [] }; out.push(rule) }
    } else if (c === '}') { if (rule) { decl(); rule = null } else { if (!at.length) throw new Error('多了一个 }'); at.pop(); buf = '' } } else if (c === ';') { if (rule) decl(); else { if (/@import/.test(buf)) out.push({ at: at.join(' > '), sel: [], decls: [], imp: buf.trim() }); buf = '' } } else buf += c
  }
  if (rule || at.length || q || depth) throw new Error('有没闭合的块')
  return out
}
function split(h) {
  const r = []; let b = '', d = 0
  for (const c of h) { if (c === '(' || c === '[') d++; if (c === ')' || c === ']') d--; if (c === ',' && !d) { r.push(b); b = '' } else b += c }
  r.push(b); return r.map((x) => x.trim().replace(/\s*([>+~])\s*/g, ' $1 ').replace(/\s+/g, ' '))
}
const specCache = new Map(), subjCache = new Map()
function spec(sel) {
  if (!specCache.has(sel)) {
    const s = sel.replace(/:not\(/g, ' ').replace(/\)/g, ' '), n = (re) => (s.match(re) || []).length
    const pe = n(/::[\w-]+/g), t = s.replace(/::[\w-]+/g, ''), pc = (t.match(/:[\w-]+/g) || []).length
    const bare = t.replace(/:[\w-]+(\([^)]*\)?)?/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/[.#][\w-]+/g, ' ')
    specCache.set(sel, n(/#[\w-]+/g) * 1e6 + (n(/\.[\w-]+/g) + pc + n(/\[/g)) * 1e3 + (bare.match(/[a-zA-Z][\w-]*/g) || []).length + pe)
  }
  return specCache.get(sel)
}
/** 选择器最后一节：要求元素自己带的类名、不许带的类名、伪元素 */
function subject(sel) {
  if (!subjCache.has(sel)) {
    const last = sel.replace(/\([^)]*\)/g, (m) => m.replace(/\s/g, '')).split(/ (?:[>+~] )?/).pop()
    const no = [...last.matchAll(/:not\(\.([\w-]+)\)/g)].map((m) => m[1]), t = last.replace(/:not\([^)]*\)/g, '')
    subjCache.set(sel, { yes: [...t.matchAll(/\.([\w-]+)/g)].map((m) => m[1]), no, pe: (t.match(/::?(before|after)|::[\w-]+/) || [''])[0].replace('::', ':') })
  }
  return subjCache.get(sel)
}

const fam = (p) => p.replace(/^-webkit-/, '')
const SIDE = /^(top|right|bottom|left)$/
/** 两个属性会不会互相改写（简写与它的分项、带前缀的同名属性都算） */
function overlap(a, b) {
  if (a.startsWith('--') || b.startsWith('--')) return a === b
  a = fam(a); b = fam(b)
  if (a.startsWith('border') && b.startsWith('border')) return a.includes('radius') === b.includes('radius')
  if (a === b || a === 'all' || b === 'all' || a.startsWith(b + '-') || b.startsWith(a + '-')) return true
  if (a.startsWith('inset') || b.startsWith('inset')) return (SIDE.test(a) || a.startsWith('inset')) && (SIDE.test(b) || b.startsWith('inset'))
  const has = (x, y) => (a === x && y.test(b)) || (b === x && y.test(a))
  return has('font', /^line-height$/) || has('gap', /-gap$/) || has('grid-gap', /gap$/) || has('flex-flow', /^flex-(direction|wrap)$/) || has('grid-area', /^grid-/) || has('grid', /^grid/)
    || (/^place-/.test(a) || /^place-/.test(b)) || has('word-wrap', /^overflow-wrap$/) || has('columns', /^column-/) || has('text-decoration', /^text-/) || has('white-space', /^text-wrap/)
}

// ---- 元素可能带的类名 ----
const ANY = '\u0000'
/** 表达式能算出来的字符串；ANY = 算不出的一段 */
function outputs(e) {
  e = e.trim()
  const peel = (x) => { while (x[0] === '(' && close(x, 0) === x.length - 1) x = x.slice(1, -1).trim(); return x }
  e = peel(e)
  const top = (ops) => { let d = 0, q = ''; for (let i = 0; i < e.length; i++) { const c = e[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue } if (c === '"' || c === "'" || c === '`') { q = c; continue } if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (!d) for (const o of ops) if (e.startsWith(o, i)) return [i, o] } return null }
  let k = top(['?'])
  if (k) { let d = 0, q = '', n = 0; for (let i = k[0] + 1; i < e.length; i++) { const c = e[i]; if (q) { if (c === q) q = ''; continue } if (c === '"' || c === "'") { q = c; continue } if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; else if (!d && c === '?') n++; else if (!d && c === ':') { if (n) n--; else return [...outputs(e.slice(k[0] + 1, i)), ...outputs(e.slice(i + 1))] } } return [ANY] }
  k = top(['||']); if (k) return [...outputs(e.slice(0, k[0])), ...outputs(e.slice(k[0] + 2))]
  k = top(['&&']); if (k) return ['', ...outputs(e.slice(k[0] + 2))]
  if (top(['==', '!=', '<', '>'])) return ['', 'true', 'false']
  if (e[0] === '!') return ['true', 'false']
  k = top(['+']); if (k) { const a = outputs(e.slice(0, k[0])), b = outputs(e.slice(k[0] + 1)); return a.flatMap((x) => b.map((y) => x + y)) }
  if (/^'[^']*'$|^"[^"]*"$/.test(e)) return [e.slice(1, -1)]
  if (/^\d+$/.test(e)) return [e]
  return [ANY]
}
function close(x, i) { let d = 0, q = ''; for (; i < x.length; i++) { const c = x[i]; if (q) { if (c === q) q = ''; continue } if (c === '"' || c === "'") q = c; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c) && !--d) return i } return -1 }
function tokens(val) {
  // 不同表达式各自取值；同一个词里的多段才相乘
  const words = []; let cur = ['']
  const flush = () => { cur.forEach((w) => w && words.push(w)); cur = [''] }
  val.split(/(\{\{[\s\S]*?\}\})/).forEach((seg) => {
    if (seg.startsWith('{{')) {
      const outs = [...new Set(outputs(seg.slice(2, -2)))], glued = new Set()
      for (const o of outs) { const ps = o.split(/\s+/); if (ps.length === 1) glued.add(o); else { glued.add(ps[0]); glued.add(ps[ps.length - 1]); ps.forEach((w) => w && words.push(w)) } }
      cur = cur.flatMap((c) => [...glued].map((o) => c + o))
      if (cur.length > 4000) cur = [ANY]
    } else seg.split(/(\s+)/).forEach((t) => { if (/^\s+$/.test(t)) flush(); else if (t) cur = cur.map((c) => c + t) })
  })
  flush(); return [...new Set(words)]
}
function model(root = ROOT, only = null) {
  const els = [], where = new Map(), heads = [], js = new Set(), pats = new Set(), ext = new Set(), passed = new Set()
  const note = (p, s) => {
    const d = path.dirname(p)
    for (const w of new Set(s.match(/[A-Za-z_][\w-]*/g) || [])) { if (!where.has(w)) where.set(w, new Set()); where.get(w).add(d) }
    for (const m of s.matchAll(/([A-Za-z_][\w-]*[-_])(?:\{\{|['"`]|\$\{)/g)) heads.push([m[1], d])
  }
  const walk = (d) => {
    for (const f of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
      if (/^(node_modules|tests|scripts|docs|artifacts|\..*)$/.test(f.name)) continue
      const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else take(p)
    }
  }
  const take = (p) => {
    {
      if (/\.(js|wxs)$/.test(p)) {
        const s = stripJsComments(fs.readFileSync(path.join(root, p), 'utf8')); note(p, s)
        for (const m of s.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) m[2].split(/\s+/).forEach((w) => { if (/^[\w-]+$/.test(w)) { js.add(w); if (/[-_]$/.test(w)) pats.add(w) } else if (/^[\w-]*\$\{/.test(w)) { const h = w.split('${')[0]; if (h) pats.add(h) } })
        for (const m of s.matchAll(/externalClasses\s*:\s*\[([^\]]*)\]/g)) (m[1].match(/[\w-]+/g) || []).forEach((w) => ext.add(w))
      } else if (p.endsWith('.wxml')) {
        const s = fs.readFileSync(path.join(root, p), 'utf8').replace(/<!--[\s\S]*?-->/g, ''); note(p, s)
        for (const m of s.matchAll(/<[a-zA-Z][\w-]*((?:\s+[^\s"'=<>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*\/?>/g)) {
          const ws = []
          for (const a of m[1].matchAll(/([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
            const v = a[2] === undefined ? a[3] : a[2]
            if (/^(class|hover-class)$/.test(a[1]) || a[1].startsWith('class:')) ws.push(...tokens(v), ...(a[1].startsWith('class:') ? [a[1].slice(6)] : []))
            else if (/class|cls/i.test(a[1])) { ws.push(...tokens(v)); tokens(v).forEach((w) => passed.add(w)) } else for (const q of v.matchAll(/'([\w\s-]+)'/g)) q[1].split(/\s+/).forEach((w) => js.add(w))
          }
          if (ws.length) els.push({ f: p, ws })
        }
      }
    }
  }
  if (only) only.forEach(take); else walk('.')
  // 整段变量、外部传进来的类名：当作什么都能带
  const seen = new Map()
  for (const e of els) {
    const exact = new Set(), pre = new Set(); let any = false
    for (const w of e.ws) { if (w === ANY || !w.replace(/\u0000/g, '')) any = true; else if (w.includes(ANY)) pre.add(w); else { exact.add(w); if (ext.has(w)) any = true } }
    const key = any + '|' + [...exact].sort().join(' ') + '|' + [...pre].sort().join(' ')
    if (!seen.has(key)) seen.set(key, { any, exact, re: [...pre].map((w) => { const [a, ...b] = w.split(ANY); return [a, b[b.length - 1]] }) })
  }
  const list = [...seen.values()], anyHas = (c) => js.has(c) || passed.has(c) || [...pats].some((x) => c.startsWith(x))
  const anyC = new Map(), can = new Map(), memo = new Map()
  const free = (c) => { if (!anyC.has(c)) anyC.set(c, anyHas(c)); return anyC.get(c) }
  /** 能带上类 c 的元素编号 */
  const holders = (c) => {
    if (!can.has(c)) { const s = new Set(); list.forEach((e, i) => { if (e.exact.has(c) || (e.any && free(c)) || e.re.some(([a, b]) => c.length > a.length + b.length && c.startsWith(a) && c.endsWith(b))) s.add(i) }); can.set(c, s) }
    return can.get(c)
  }
  return {
    size: list.length,
    /** 选择器里有没有一个类名只属于某一个目录（别的目录的模板、脚本里没有这个词，也拼不出来）；有就给那个目录 */
    only(sel) {
      for (const [, c] of sel.replace(/:not\([^)]*\)/g, '').matchAll(/\.([\w-]+)/g)) {
        const d = where.get(c); if (!d || d.size !== 1) continue
        const own = [...d][0]; if (!heads.some(([h, at]) => at !== own && h.length > 2 && c.startsWith(h))) return own
      }
      return ''
    },
    dead: (c) => !holders(c).size && !free(c), free, any: list.some((e) => e.any),
    /** 有没有元素可能同时是两个选择器的主体 */
    both(a, b) {
      if (a === b) return true
      const key = a < b ? a + '\n' + b : b + '\n' + a
      if (!memo.has(key)) {
        const x = subject(a), y = subject(b)
        const go = x.pe === y.pe && !x.yes.some((c) => y.no.includes(c)) && !y.yes.some((c) => x.no.includes(c)) && (() => {
          const cs = [...new Set([...x.yes, ...y.yes])]; if (cs.length < 2) return true
          const sets = cs.map(holders).sort((p, q) => p.size - q.size)
          for (const i of sets[0]) if (sets.every((s) => s.has(i))) return true
          return false
        })()
        memo.set(key, go)
      }
      return memo.get(key)
    },
  }
}

/** 一份页面 / 组件样式管得到的模板和脚本：自己的、它引的，加上它用到的（逐层往下）组件里放样式进去的那些 */
function scope(f, root = ROOT) {
  const out = new Set(), seen = new Set(), read = (p) => fs.readFileSync(path.join(root, p), 'utf8')
  const find = (from, q, exts) => { const p = q.startsWith('/') ? q.slice(1) : path.posix.join(path.posix.dirname(from), q); return exts.map((e) => p + e).find((x) => { try { return fs.statSync(path.join(root, x)).isFile() } catch (e) { return false } }) }
  const take = (p) => {
    if (!p || out.has(p)) return
    out.add(p); const s = read(p)
    for (const m of s.matchAll(/require(?:\.async)?\(\s*['"`]([^'"`]+)|<(?:import|include|wxs)\b[^>]*?src\s*=\s*["']([^"']+)/g)) take(find(p, m[1] || m[2], ['', '.js', '.wxs', '.wxml', '/index.js']))
  }
  const comp = (base, own) => {
    if (seen.has(base)) return
    seen.add(base)
    const js = find('', base, ['.js']), json = find('', base, ['.json']), open = /apply-shared|addGlobalClass\s*:\s*true|externalClasses|["']shared["']|page-/
    if (own || (js && open.test(read(js))) || (json && open.test(read(json)))) { take(js); take(find('', base, ['.wxml'])) }
    if (json) Object.values(JSON.parse(read(json)).usingComponents || {}).forEach((q) => { const c = find(base + '.json', q, ['.json', '/index.json']); if (c) comp(c.replace(/\.json$/, ''), false) })
  }
  comp(f.replace(/\.wxss$/, ''), true)
  return [...out].filter((p) => /\.(js|wxs|wxml)$/.test(p))
}

/** 这份样式管得到的地方拼不出类 c；有整段变量的元素时，别处脚本里有这个词也算可能传进来 */
function gone(f, M) { const m = model(ROOT, scope(f)); return (c) => m.dead(c) && !(m.any && M.free(c)) }

// ---- 比较 ----
function entries(src) {
  const out = []
  rules(src).forEach((r, ri) => r.sel.forEach((sel) => r.decls.forEach((d, di) => out.push({ at: r.at, sel, p: d.p, v: d.v, imp: d.imp, o: ri * 1000 + di }))))
  return out
}
const id = (e) => [e.at, e.sel, e.p, e.v, e.imp].join('\u0001')
const imports = (s) => rules(s).filter((r) => r.imp).map((r) => r.imp).join('\n')
const refs = (f, s) => [...s.replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/@import\s+["']([^"']+)["']/g)].map((m) => (m[1].startsWith('/') ? m[1].slice(1) : path.posix.join(path.posix.dirname(f), m[1])))
/** 把 @import 引进来的摊平；read(路径) 给文件内容 */
function flat(f, read, seen = []) {
  if (seen.includes(f)) return ''
  return (seen.length && !read(f) ? '' : read(f)).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/@import\s+["']([^"']+)["']\s*;/g, (_, p) => flat(p.startsWith('/') ? p.slice(1) : path.posix.join(path.posix.dirname(f), p), read, [...seen, f]))
}
/** 返回问题清单；空 = 层叠结果相同 */
function compare(before, after, M, dir, dead = M.dead) {
  const bad = []
  if (!dir && imports(before) !== imports(after)) bad.push('@import 变了')
  // 同一条目写了几遍，只有最后一遍算数
  const last = (list) => { const m = new Map(); list.forEach((e) => m.set(id(e), e)); return m }
  const A = last(entries(before)), B = last(entries(after)), over = new Map(), frames = (e) => /^@(-webkit-)?keyframes|^@font-face/.test(e.at) || /^@font-face/.test(e.sel)
  for (const e of A.values()) { const k = [e.at, e.sel, e.p].join('\u0001'); if (!over.has(k)) over.set(k, []); over.get(k).push(e) }
  for (const [k, e] of B) if (!A.has(k) && !(dir && !['', dir].includes(M.only(e.sel)))) bad.push(`多了 ${e.at} ${e.sel} { ${e.p}: ${e.v} }`)
  for (const [k, e] of A) {
    if (B.has(k)) continue
    const beaten = over.get([e.at, e.sel, e.p].join('\u0001')).some((x) => x.o > e.o && Math.floor(x.o / 1000) !== Math.floor(e.o / 1000) && (x.imp || !e.imp) && B.has(id(x)))
    const gone = !frames(e) && [...e.sel.replace(/:not\([^)]*\)/g, '').matchAll(/\.([\w-]+)/g)].some((m) => M.dead(m[1]) || dead(m[1]))
    if (!beaten && !gone) bad.push(`少了 ${e.at} ${e.sel} { ${e.p}: ${e.v} }`)
  }
  const list = [...A.entries()].filter(([k]) => B.has(k)).map(([k, e]) => ({ ...e, n: B.get(k).o, s: spec(e.sel), f: frames(e) }))
  const byProp = new Map(); list.forEach((e) => { const k = e.p.startsWith('--') ? e.p : ''; if (!byProp.has(k)) byProp.set(k, []); byProp.get(k).push(e) })
  let pairs = 0
  for (const g of byProp.values()) {
    const kinds = new Map(); g.forEach((e) => { if (!kinds.has(e.p)) kinds.set(e.p, []); kinds.get(e.p).push(e) })
    const ks = [...kinds.keys()]
    ks.forEach((p, i) => ks.slice(i).forEach((q) => {
      if (!overlap(p, q)) return
      for (const a of kinds.get(p)) for (const b of kinds.get(q)) {
        if ((a.o < b.o) === (a.n < b.n) || a === b || a.s !== b.s || a.imp !== b.imp || (p === q && a.v === b.v)) continue
        if ((a.f || b.f) && (a.at !== b.at || a.sel !== b.sel)) continue
        pairs++
        if (M.both(a.sel, b.sel)) bad.push(`先后换了：${a.sel} { ${a.p}: ${a.v} } 与 ${b.sel} { ${b.p}: ${b.v} }`)
      }
    }))
  }
  return { bad, entries: B.size, pairs }
}

function main() {
  const args = process.argv.slice(2), i = args.indexOf('--base'), ref = i < 0 ? 'HEAD' : args.splice(i, 2)[1]
  const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 })
  const changed = new Set(git('status', '--porcelain', '-uall', '--', '.').split('\n').map((l) => l.slice(3)).concat(git('diff', '--name-only', '--relative', ref, '--', '.').split('\n')).map((f) => f.replace(/^chengyinhub-xcx\//, '')).filter((f) => f.endsWith('.wxss')))
  const known = new Set(git('ls-tree', '-r', '--name-only', ref, '--', '.').split('\n')), cache = new Map()
  const old = (p) => { if (!cache.has(p)) cache.set(p, known.has(p) ? git('show', `${ref}:./${p}`) : ''); return cache.get(p) }
  const now = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
  const isFile = (p) => { try { return fs.statSync(path.join(ROOT, p)).isFile() } catch (e) { return false } }
  // 真正生效的是页面 / 组件那一份连同它引进来的；改过的分片跟着引它的一起比
  const roots = git('ls-files', '-co', '--exclude-standard', '--', '*.wxss').split('\n').filter((f) => fs.existsSync(path.join(ROOT, f)) && (f === 'app.wxss' || fs.existsSync(path.join(ROOT, f.replace(/wxss$/, 'js')))))
  const files = args.length ? args : roots.filter((f) => { const seen = new Set(); const go = (p) => changed.has(p) || (!seen.has(p) && isFile(p) && !!seen.add(p) && refs(p, now(p)).some(go)); return go(f) })
  const M = model(); let n = 0
  for (const f of files) {
    const r = compare(flat(f, old), flat(f, now), M, path.dirname(f), gone(f, M))
    n += r.bad.length; console.log(`${r.bad.length ? '✗' : '✓'} ${f}：${r.entries} 条声明，换过先后又碰不上的 ${r.pairs} 对`); r.bad.slice(0, 40).forEach((x) => console.log('    ' + x))
  }
  console.log(n ? `不一样：${n} 处` : `${files.length} 份样式表，层叠结果都没变`); process.exitCode = n ? 1 : 0
}
if (require.main === module) main()
module.exports = { gone, scope, refs, flat, rules, spec, subject, overlap, model, compare, tokens }
