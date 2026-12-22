'use strict';
/**
 * r17-L26 路线走查:把 sql/ 下的种子与迁移按顺序「重放」进一个内存表,只为得到路线拓扑(主题 / 章节 / 站点 / 玩法配置)。
 *
 * 不是 MySQL:只实现这些种子真的用到的语句形态 ——
 *   INSERT … VALUES / INSERT … SELECT(含 FROM 临时表、WHERE NOT EXISTS 守卫)、UPDATE(含 JOIN)、DELETE、
 *   CREATE TEMPORARY TABLE … AS SELECT / (列定义)、DROP TEMPORARY TABLE、断言 SELECT(只求值不落地)。
 * 表达式:字面量、列、+ - * /、比较 / <=> / LIKE / IN / BETWEEN / IS NULL / AND OR NOT / EXISTS / 标量子查询,
 *   函数 REPLACE CONCAT IF IFNULL COALESCE NOW MD5 JSON_SET JSON_REMOVE JSON_EXTRACT JSON_UNQUOTE JSON_VALID LENGTH CHAR_LENGTH TRIM LOWER UPPER。
 * 遇到不认识的语句 / 函数就抛错(build-fixture 会把文件名和语句开头打出来),绝不静默跳过 —— 静默跳过正是这条 harness 要防的东西。
 */
const crypto = require('crypto');

// ---------------------------------------------------------------- tokenizer
const KEYWORDS = new Set(['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'XOR', 'IN', 'IS', 'NULL', 'LIKE', 'BETWEEN', 'EXISTS',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'JOIN', 'INNER', 'LEFT', 'ON', 'AS', 'ORDER', 'BY', 'LIMIT', 'ASC', 'DESC',
  'CREATE', 'TEMPORARY', 'TABLE', 'DROP', 'IF', 'TRUE', 'FALSE', 'DISTINCT', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'IGNORE']);

function tokenize(sql) {
  const out = [];
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i += 1; continue; }
    if (c === '-' && sql[i + 1] === '-' && (sql[i + 2] === ' ' || sql[i + 2] === '\t' || sql[i + 2] === '\n' || sql[i + 2] === '\r' || i + 2 >= n)) {
      while (i < n && sql[i] !== '\n') i += 1; continue;
    }
    if (c === '#') { while (i < n && sql[i] !== '\n') i += 1; continue; }
    if (c === '/' && sql[i + 1] === '*') { const e = sql.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1; let s = '';
      for (;;) {
        if (j >= n) throw new Error('未闭合的字符串');
        const d = sql[j];
        if (d === '\\') {
          const e = sql[j + 1];
          s += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e === '0' ? '\0' : e === 'Z' ? '\x1a' : e === 'b' ? '\b' : e;
          j += 2; continue;
        }
        if (d === c) { if (sql[j + 1] === c) { s += c; j += 2; continue; } break; }
        s += d; j += 1;
      }
      out.push({ t: 'str', v: s }); i = j + 1; continue;
    }
    if (c === '`') { const e = sql.indexOf('`', i + 1); out.push({ t: 'id', v: sql.slice(i + 1, e) }); i = e + 1; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(sql[i + 1] || ''))) {
      let j = i; while (j < n && /[0-9.eE]/.test(sql[j])) j += 1;
      out.push({ t: 'num', v: Number(sql.slice(i, j)) }); i = j; continue;
    }
    if (/[A-Za-z_@$\u0080-\uffff]/.test(c)) {
      let j = i; while (j < n && /[A-Za-z0-9_@$\u0080-\uffff]/.test(sql[j])) j += 1;
      const w = sql.slice(i, j); const up = w.toUpperCase();
      out.push(KEYWORDS.has(up) ? { t: 'kw', v: up } : { t: 'id', v: w }); i = j; continue;
    }
    const three = sql.slice(i, i + 3);
    if (three === '<=>') { out.push({ t: 'op', v: three }); i += 3; continue; }
    const two = sql.slice(i, i + 2);
    if (['<>', '!=', '>=', '<=', ':=', '||', '&&'].includes(two)) { out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('=<>+-*/(),.;%'.includes(c)) { out.push({ t: 'op', v: c }); i += 1; continue; }
    throw new Error('无法识别的字符 ' + JSON.stringify(c));
  }
  return out;
}

/** 按顶层分号切语句;返回 [{ tokens, text }] */
function splitStatements(sql) {
  const toks = tokenize(sql);
  const stmts = []; let cur = [];
  for (const t of toks) {
    if (t.t === 'op' && t.v === ';') { if (cur.length) stmts.push(cur); cur = []; } else cur.push(t);
  }
  if (cur.length) stmts.push(cur);
  return stmts;
}

// ---------------------------------------------------------------- parser
class Parser {
  constructor(tokens) { this.t = tokens; this.i = 0; }
  peek(k = 0) { return this.t[this.i + k]; }
  isKw(v, k = 0) { const x = this.peek(k); return !!x && x.t === 'kw' && x.v === v; }
  isOp(v, k = 0) { const x = this.peek(k); return !!x && x.t === 'op' && x.v === v; }
  isId(k = 0) { const x = this.peek(k); return !!x && x.t === 'id'; }
  next() { return this.t[this.i++]; }
  done() { return this.i >= this.t.length; }
  expectKw(v) { if (!this.isKw(v)) throw new Error('应为 ' + v + ',得到 ' + this.desc()); this.i += 1; }
  expectOp(v) { if (!this.isOp(v)) throw new Error('应为 ' + v + ',得到 ' + this.desc()); this.i += 1; }
  acceptKw(v) { if (this.isKw(v)) { this.i += 1; return true; } return false; }
  acceptOp(v) { if (this.isOp(v)) { this.i += 1; return true; } return false; }
  desc() { const x = this.peek(); return x ? x.t + ':' + String(x.v).slice(0, 30) : '语句结尾'; }
  ident() {
    const x = this.next();
    if (!x || (x.t !== 'id' && !(x.t === 'kw' && !['SELECT', 'FROM', 'WHERE', 'SET', 'ON', 'JOIN', 'VALUES'].includes(x.v)))) throw new Error('应为标识符,得到 ' + (x ? x.v : '结尾'));
    return x.v;
  }

  statement() {
    if (this.isKw('INSERT')) return this.insert();
    if (this.isKw('UPDATE')) return this.update();
    if (this.isKw('DELETE')) return this.del();
    if (this.isKw('CREATE')) return this.create();
    if (this.isKw('DROP')) return this.drop();
    if (this.isKw('SELECT')) return { kind: 'select', select: this.select() };
    const head = this.peek();
    const w = head && String(head.v).toUpperCase();
    if (['START', 'COMMIT', 'ROLLBACK', 'BEGIN', 'USE'].includes(w)) return { kind: 'noop' };
    if (head && head.t === 'kw' && head.v === 'SET') {
      // SET @var := expr(r17 草稿用它做「前置草稿已执行」闸门,UPDATE … AND @var = 2):求值并记在本文件会话里;SET NAMES 等仍是 noop
      const v = this.t[this.i + 1];
      if (v && v.t === 'id' && String(v.v).startsWith('@') && this.t[this.i + 2] && [':=', '='].includes(this.t[this.i + 2].v)) {
        this.next(); this.next(); this.next();
        return { kind: 'setvar', name: String(v.v).toLowerCase(), e: this.expr() };
      }
      return { kind: 'noop' };
    }
    if (w === 'PREPARE' || w === 'EXECUTE' || w === 'DEALLOCATE') return { kind: 'noop' };   // 条件 DDL(加列)
    if (w === 'ALTER') return { kind: 'noop' };
    throw new Error('不支持的语句:' + (head ? head.v : ''));
  }

  insert() {
    this.expectKw('INSERT'); this.acceptKw('IGNORE'); this.expectKw('INTO');
    const table = this.ident();
    let cols = null;
    if (this.isOp('(')) { this.next(); cols = []; do { cols.push(this.ident()); } while (this.acceptOp(',')); this.expectOp(')'); }
    let source;
    if (this.acceptKw('VALUES')) {
      const rows = [];
      do { this.expectOp('('); const r = []; do { r.push(this.expr()); } while (this.acceptOp(',')); this.expectOp(')'); rows.push(r); } while (this.acceptOp(','));
      source = { kind: 'values', rows };
    } else source = { kind: 'select', select: this.select() };
    if (!this.done()) throw new Error('INSERT 尾部不支持:' + this.desc());
    return { kind: 'insert', table, cols, source };
  }

  tableRef() {
    const name = this.ident();
    let alias = null;
    if (this.acceptKw('AS')) alias = this.ident();
    else if (this.isId()) alias = this.ident();
    return { name, alias: alias || name };
  }

  joins() {
    const out = [];
    for (;;) {
      if (this.isKw('JOIN') || (this.isKw('INNER') && this.isKw('JOIN', 1)) || (this.isKw('LEFT') && this.isKw('JOIN', 1))) {
        const left = this.isKw('LEFT');
        if (!this.isKw('JOIN')) this.next();
        this.expectKw('JOIN');
        let ref;
        if (this.isOp('(')) { // 派生表 JOIN (SELECT … UNION ALL …) g
          this.next(); const sub = this.select(); this.expectOp(')');
          let alias = null; if (this.acceptKw('AS')) alias = this.ident(); else if (this.isId()) alias = this.ident();
          ref = { sub, alias: alias || '_j', name: alias || '_j' };
        } else ref = this.tableRef();
        this.expectKw('ON');
        out.push({ ref, on: this.expr(), left });
      } else break;
    }
    return out;
  }

  update() {
    this.expectKw('UPDATE');
    const ref = this.tableRef();
    const joins = this.joins();
    this.expectKw('SET');
    const sets = [];
    do {
      let col = this.ident(); let qual = null;
      if (this.acceptOp('.')) { qual = col; col = this.ident(); }
      this.expectOp('=');
      sets.push({ qual, col, e: this.expr() });
    } while (this.acceptOp(','));
    const where = this.acceptKw('WHERE') ? this.expr() : null;
    if (!this.done()) throw new Error('UPDATE 尾部不支持:' + this.desc());
    return { kind: 'update', ref, joins, sets, where };
  }

  del() {
    this.expectKw('DELETE'); this.expectKw('FROM');
    const ref = this.tableRef();
    const where = this.acceptKw('WHERE') ? this.expr() : null;
    if (!this.done()) throw new Error('DELETE 尾部不支持:' + this.desc());
    return { kind: 'delete', ref, where };
  }

  create() {
    this.expectKw('CREATE');
    const temporary = this.acceptKw('TEMPORARY');
    if (!this.acceptKw('TABLE')) {
      // CREATE INDEX / VIEW / PROCEDURE …:与路线拓扑无关的 DDL
      return { kind: 'noop' };
    }
    if (this.acceptKw('IF')) { this.expectKw('NOT'); this.expectKw('EXISTS'); }
    const name = this.ident();
    if (this.acceptKw('AS') || this.isKw('SELECT')) return { kind: 'createAs', name, temporary, select: this.select() };
    // 列定义:只认是否有主键 id,内容不解析
    const rest = this.t.slice(this.i).map((x) => String(x.v).toUpperCase()).join(' ');
    this.i = this.t.length;
    return { kind: 'createTable', name, temporary, pk: /PRIMARY KEY/.test(rest) };
  }

  drop() {
    this.expectKw('DROP'); this.acceptKw('TEMPORARY'); this.expectKw('TABLE');
    if (this.acceptKw('IF')) this.expectKw('EXISTS');
    const names = []; do { names.push(this.ident()); } while (this.acceptOp(','));
    return { kind: 'drop', names };
  }

  select() {
    this.expectKw('SELECT'); this.acceptKw('DISTINCT');
    const items = [];
    do {
      if (this.isOp('*')) { this.next(); items.push({ star: true }); continue; }
      if (this.isId() && this.isOp('.', 1) && this.isOp('*', 2)) { const q = this.next().v; this.next(); this.next(); items.push({ star: true, qual: q }); continue; }
      const e = this.expr();
      let alias = null;
      if (this.acceptKw('AS')) alias = this.ident(); else if (this.isId()) alias = this.ident();
      items.push({ e, alias });
    } while (this.acceptOp(','));
    let from = null; let joins = [];
    if (this.acceptKw('FROM')) {
      if (this.isOp('(')) { // 派生表 (SELECT …) x
        this.next(); const sub = this.select(); this.expectOp(')');
        let alias = null; if (this.acceptKw('AS')) alias = this.ident(); else if (this.isId()) alias = this.ident();
        from = { sub, alias: alias || '_d' };
      } else from = this.tableRef();
      joins = this.joins();
    }
    const where = this.acceptKw('WHERE') ? this.expr() : null;
    let order = null;
    if (this.acceptKw('ORDER')) { this.expectKw('BY'); order = []; do { const e = this.expr(); const desc = this.acceptKw('DESC'); this.acceptKw('ASC'); order.push({ e, desc }); } while (this.acceptOp(',')); }
    let limit = null;
    if (this.acceptKw('LIMIT')) limit = this.next().v;
    const sel = { items, from, joins, where, order, limit };
    const w = this.peek();
    if (w && String(w.v).toUpperCase() === 'UNION') {   // SELECT … UNION ALL SELECT …(只支持 ALL:草稿预检里的常量表)
      this.next();
      const all = this.peek(); if (!all || String(all.v).toUpperCase() !== 'ALL') throw new Error('只支持 UNION ALL');
      this.next();
      sel.unionAll = this.select();
    }
    return sel;
  }

  // 表达式:优先级 OR < XOR < AND < NOT < 比较 < 加减 < 乘除 < 一元
  expr() { return this.orExpr(); }
  orExpr() { let l = this.xorExpr(); while (this.isKw('OR') || this.isOp('||')) { this.next(); l = { op: 'OR', l, r: this.xorExpr() }; } return l; }
  xorExpr() { let l = this.andExpr(); while (this.acceptKw('XOR')) l = { op: 'XOR', l, r: this.andExpr() }; return l; }
  andExpr() { let l = this.notExpr(); while (this.isKw('AND') || this.isOp('&&')) { this.next(); l = { op: 'AND', l, r: this.notExpr() }; } return l; }
  notExpr() { if (this.acceptKw('NOT')) return { op: 'NOT', e: this.notExpr() }; return this.cmpExpr(); }
  cmpExpr() {
    const l = this.addExpr();
    for (;;) {
      const x = this.peek();
      if (x && x.t === 'op' && ['=', '<>', '!=', '<', '>', '<=', '>=', '<=>'].includes(x.v)) { this.next(); return { op: x.v, l, r: this.addExpr() }; }
      if (this.isKw('IS')) { this.next(); const neg = this.acceptKw('NOT'); if (this.acceptKw('NULL')) return { op: neg ? 'ISNOTNULL' : 'ISNULL', e: l }; const v = this.next().v; return { op: 'IS', e: l, v, neg }; }
      let neg = false;
      if (this.isKw('NOT') && (this.isKw('IN', 1) || this.isKw('LIKE', 1) || this.isKw('BETWEEN', 1))) { this.next(); neg = true; }
      if (this.acceptKw('LIKE')) { const r = { op: 'LIKE', l, r: this.addExpr() }; return neg ? { op: 'NOT', e: r } : r; }
      if (this.acceptKw('BETWEEN')) { const a = this.addExpr(); this.expectKw('AND'); const b = this.addExpr(); const r = { op: 'BETWEEN', e: l, a, b }; return neg ? { op: 'NOT', e: r } : r; }
      if (this.acceptKw('IN')) {
        this.expectOp('(');
        let r;
        if (this.isKw('SELECT')) { r = { op: 'INSUB', e: l, sub: this.select() }; } else { const list = []; do { list.push(this.expr()); } while (this.acceptOp(',')); r = { op: 'IN', e: l, list }; }
        this.expectOp(')');
        return neg ? { op: 'NOT', e: r } : r;
      }
      return l;
    }
  }
  addExpr() { let l = this.mulExpr(); while (this.isOp('+') || this.isOp('-')) { const op = this.next().v; l = { op, l, r: this.mulExpr() }; } return l; }
  mulExpr() { let l = this.unary(); while (this.isOp('*') || this.isOp('/') || this.isOp('%')) { const op = this.next().v; l = { op, l, r: this.unary() }; } return l; }
  unary() { if (this.acceptOp('-')) return { op: 'NEG', e: this.unary() }; if (this.acceptOp('+')) return this.unary(); return this.primary(); }
  primary() {
    const x = this.peek();
    if (!x) throw new Error('表达式提前结束');
    if (x.t === 'num') { this.next(); return { lit: x.v }; }
    if (x.t === 'str') { this.next(); return { lit: x.v }; }
    if (x.t === 'kw' && x.v === 'NULL') { this.next(); return { lit: null }; }
    if (x.t === 'kw' && x.v === 'TRUE') { this.next(); return { lit: 1, kwBool: true }; }
    if (x.t === 'kw' && x.v === 'FALSE') { this.next(); return { lit: 0, kwBool: false }; }
    if (x.t === 'kw' && x.v === 'EXISTS') { this.next(); this.expectOp('('); const sub = this.select(); this.expectOp(')'); return { op: 'EXISTS', sub }; }
    if (x.t === 'kw' && x.v === 'CASE') {
      this.next(); let base = null; if (!this.isKw('WHEN')) base = this.expr();
      const whens = []; while (this.acceptKw('WHEN')) { const w = this.expr(); this.expectKw('THEN'); whens.push({ w, t: this.expr() }); }
      const els = this.acceptKw('ELSE') ? this.expr() : { lit: null }; this.expectKw('END');
      return { op: 'CASE', base, whens, els };
    }
    if (x.t === 'op' && x.v === '(') {
      this.next();
      if (this.isKw('SELECT')) { const sub = this.select(); this.expectOp(')'); return { op: 'SUB', sub }; }
      const e = this.expr(); this.expectOp(')'); return e;
    }
    if (x.t === 'id' || (x.t === 'kw' && (x.v === 'IF' || x.v === 'LEFT' || x.v === 'REPLACE'))) {
      this.next();
      if (String(x.v).toUpperCase() === 'CAST' && this.isOp('(')) {
        this.next(); const e = this.expr(); this.expectKw('AS'); const type = String(this.next().v).toUpperCase();
        if (this.acceptOp('(')) { this.next(); this.expectOp(')'); }
        this.expectOp(')');
        return { fn: 'CAST', args: [e], type };
      }
      if (this.isOp('(')) {
        this.next(); const args = []; const distinct = this.acceptKw('DISTINCT');
        if (!this.isOp(')')) { do { if (this.isOp('*')) { this.next(); args.push({ lit: '*' }); } else args.push(this.expr()); } while (this.acceptOp(',')); }
        this.expectOp(')');
        return { fn: String(x.v).toUpperCase(), args, distinct };
      }
      if (this.acceptOp('.')) { const col = this.ident(); return { col, qual: x.v }; }
      if (String(x.v).startsWith('@')) return { uvar: String(x.v).toLowerCase() };   // 未 SET 过的会话变量为 NULL
      return { col: x.v };
    }
    throw new Error('表达式里不认识的 ' + x.t + ':' + x.v);
  }
}

// ---------------------------------------------------------------- evaluation
function truthy(v) { if (v == null) return null; if (typeof v === 'number') return v !== 0; if (typeof v === 'boolean') return v; const n = Number(v); return Number.isNaN(n) ? false : n !== 0; }
function num(v) { if (v == null || v === '') return v == null ? null : 0; const n = Number(v); return Number.isNaN(n) ? 0 : n; }
function cmp(a, b) {
  a = plain(a); b = plain(b);
  if (a == null || b == null) return null;
  const na = typeof a === 'number' || (typeof a === 'string' && a.trim() !== '' && !Number.isNaN(Number(a)) && typeof b === 'number');
  const nb = typeof b === 'number' || (typeof b === 'string' && b.trim() !== '' && !Number.isNaN(Number(b)) && typeof a === 'number');
  if (na && nb) { const x = Number(a); const y = Number(b); return x < y ? -1 : x > y ? 1 : 0; }
  const x = String(a); const y = String(b);
  // MySQL 默认排序规则大小写不敏感;种子里的守卫都是精确中文 / 英文值,这里按不敏感比
  const lx = x.toLowerCase(); const ly = y.toLowerCase();
  return lx < ly ? -1 : lx > ly ? 1 : 0;
}
function likeToRegex(p) {
  let r = '^';
  for (let i = 0; i < p.length; i += 1) {
    const c = p[i];
    if (c === '\\' && i + 1 < p.length) { r += p[i + 1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); i += 1; }
    else if (c === '%') r += '[\\s\\S]*';
    else if (c === '_') r += '[\\s\\S]';
    else r += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(r + '$', 'i');
}

function jsonPath(path) {
  if (typeof path !== 'string' || !path.startsWith('$')) throw new Error('JSON 路径不支持:' + path);
  const parts = []; const re = /\.("([^"]+)"|[A-Za-z0-9_$\u0080-\uffff]+)|\[(\d+|\*)\]/g; let m; let last = 1;
  re.lastIndex = 1;
  while ((m = re.exec(path)) !== null) {
    if (m.index !== last) throw new Error('JSON 路径不支持:' + path);
    parts.push(m[3] === '*' ? '[*]' : m[3] != null ? Number(m[3]) : (m[2] != null ? m[2] : m[1]));
    last = re.lastIndex;
  }
  if (last !== path.length) throw new Error('JSON 路径不支持:' + path);
  return parts;
}
/** JSON 函数的结果在 MySQL 里是 JSON 类型,不是字符串:嵌套进别的 JSON 函数时按值放进去,落表时才变成文本 */
/** MySQL 输出 JSON 文本的格式:「, 」「: 」分隔,对象键按(长度, 字节序)排序 —— 种子里 MD5(JSON_EXTRACT(…)) 守卫按这个算 */
function mysqlJson(v) {
  if (v === null || v === undefined) return 'null';
  if (Array.isArray(v)) return '[' + v.map(mysqlJson).join(', ') + ']';
  if (typeof v === 'object') {
    const keys = Object.keys(v).sort((a, b) => { const la = Buffer.byteLength(a); const lb = Buffer.byteLength(b); if (la !== lb) return la - lb; return Buffer.compare(Buffer.from(a), Buffer.from(b)); });
    return '{' + keys.map((k) => JSON.stringify(k) + ': ' + mysqlJson(v[k])).join(', ') + '}';
  }
  return JSON.stringify(v);
}
class JsonVal { constructor(v) { this.v = v; } toString() { return mysqlJson(this.v); } }
const plain = (v) => (v instanceof JsonVal ? mysqlJson(v.v) : v);
function parseJsonCol(v) { if (v == null) return null; if (v instanceof JsonVal) return v.v; if (typeof v === 'object') return v; try { return JSON.parse(v); } catch (e) { return undefined; } }
const jsonArg = (v) => (v instanceof JsonVal ? JSON.parse(JSON.stringify(v.v)) : v);
function jsonGet(doc, parts) { let cur = doc; for (const p of parts) { if (cur == null || typeof cur !== 'object') return undefined; cur = cur[p]; } return cur; }
/** 带 [*] 的路径:收集所有命中值(MySQL 返回数组,一个都没有返回 NULL) */
function jsonGetAll(doc, parts) {
  let cur = [doc];
  for (const p of parts) {
    const nx = [];
    for (const c of cur) {
      if (c == null || typeof c !== 'object') continue;
      if (p === '[*]') { if (Array.isArray(c)) nx.push(...c); } else if (c[p] !== undefined) nx.push(c[p]);
    }
    cur = nx;
  }
  return cur;
}
function jsonSet(doc, parts, value) {
  let cur = doc;
  for (let i = 0; i < parts.length - 1; i += 1) { const p = parts[i]; if (cur[p] == null || typeof cur[p] !== 'object') return; cur = cur[p]; }
  cur[parts[parts.length - 1]] = value;
}
function jsonRemove(doc, parts) {
  let cur = doc;
  for (let i = 0; i < parts.length - 1; i += 1) { cur = cur && cur[parts[i]]; if (cur == null || typeof cur !== 'object') return; }
  const k = parts[parts.length - 1];
  if (Array.isArray(cur) && typeof k === 'number') cur.splice(k, 1); else if (cur) delete cur[k];
}

class Db {
  constructor() { this.tables = new Map(); this.pk = new Map(); this.now = '2026-12-22 00:00:00'; }
  table(name, create) {
    const k = name.toLowerCase();
    if (!this.tables.has(k)) { if (!create) return []; this.tables.set(k, []); }
    return this.tables.get(k);
  }
  hasTable(name) { return this.tables.has(name.toLowerCase()); }
  snapshot() { const m = new Map(); for (const [k, rows] of this.tables) m.set(k, rows.map((r) => Object.assign({}, r))); return { m, pk: new Map(this.pk) }; }
  restore(s) { this.tables = s.m; this.pk = s.pk; }

  /** env:{ alias → row };解析列时先看限定名,再在所有 alias 里找唯一一个有这列的 */
  col(env, node) {
    if (node.qual) {
      const row = env.rows[node.qual] || env.rows[node.qual.toLowerCase()];
      if (!row) { if (env.outer) return this.col(env.outer, node); throw new Error('未知表别名 ' + node.qual); }
      return row[node.col] === undefined ? null : row[node.col];
    }
    for (const a of Object.keys(env.rows)) { const row = env.rows[a]; if (row && Object.prototype.hasOwnProperty.call(row, node.col)) return row[node.col]; }
    if (env.outer) return this.col(env.outer, node);
    return null;
  }

  ev(node, env) {
    if (Object.prototype.hasOwnProperty.call(node, 'lit')) return node.lit;
    if (node.col) return this.col(env, node);
    if (node.uvar) return this.vars && Object.prototype.hasOwnProperty.call(this.vars, node.uvar) ? this.vars[node.uvar] : null;
    if (node.fn) return this.fn(node, env);
    switch (node.op) {
      case 'OR': { const a = truthy(this.ev(node.l, env)); if (a === true) return 1; const b = truthy(this.ev(node.r, env)); if (b === true) return 1; return a === null || b === null ? null : 0; }
      case 'AND': { const a = truthy(this.ev(node.l, env)); if (a === false) return 0; const b = truthy(this.ev(node.r, env)); if (b === false) return 0; return a === null || b === null ? null : 1; }
      case 'XOR': { const a = truthy(this.ev(node.l, env)); const b = truthy(this.ev(node.r, env)); return a === null || b === null ? null : (a !== b ? 1 : 0); }
      case 'NOT': { const a = truthy(this.ev(node.e, env)); return a === null ? null : (a ? 0 : 1); }
      case '=': { const c = cmp(this.ev(node.l, env), this.ev(node.r, env)); return c === null ? null : (c === 0 ? 1 : 0); }
      case '<>': case '!=': { const c = cmp(this.ev(node.l, env), this.ev(node.r, env)); return c === null ? null : (c !== 0 ? 1 : 0); }
      case '<': { const c = cmp(this.ev(node.l, env), this.ev(node.r, env)); return c === null ? null : (c < 0 ? 1 : 0); }
      case '>': { const c = cmp(this.ev(node.l, env), this.ev(node.r, env)); return c === null ? null : (c > 0 ? 1 : 0); }
      case '<=': { const c = cmp(this.ev(node.l, env), this.ev(node.r, env)); return c === null ? null : (c <= 0 ? 1 : 0); }
      case '>=': { const c = cmp(this.ev(node.l, env), this.ev(node.r, env)); return c === null ? null : (c >= 0 ? 1 : 0); }
      case '<=>': { const a = this.ev(node.l, env); const b = this.ev(node.r, env); if (a == null && b == null) return 1; if (a == null || b == null) return 0; return cmp(a, b) === 0 ? 1 : 0; }
      case 'ISNULL': return this.ev(node.e, env) == null ? 1 : 0;
      case 'ISNOTNULL': return this.ev(node.e, env) != null ? 1 : 0;
      case 'IS': { const a = truthy(this.ev(node.e, env)); const want = node.v === 'TRUE'; const r = a === want ? 1 : 0; return node.neg ? 1 - r : r; }
      case 'LIKE': { const a = this.ev(node.l, env); const p = this.ev(node.r, env); if (a == null || p == null) return null; return likeToRegex(String(p)).test(String(a)) ? 1 : 0; }
      case 'BETWEEN': { const a = this.ev(node.e, env); const lo = this.ev(node.a, env); const hi = this.ev(node.b, env); const c1 = cmp(a, lo); const c2 = cmp(a, hi); if (c1 === null || c2 === null) return null; return c1 >= 0 && c2 <= 0 ? 1 : 0; }
      case 'IN': { const a = this.ev(node.e, env); if (a == null) return null; for (const x of node.list) if (cmp(a, this.ev(x, env)) === 0) return 1; return 0; }
      case 'INSUB': { const a = this.ev(node.e, env); if (a == null) return null; const rows = this.runSelect(node.sub, env); for (const r of rows) { const v = r.values[0]; if (cmp(a, v) === 0) return 1; } return 0; }
      case 'EXISTS': return this.runSelect(node.sub, env).length ? 1 : 0;
      case 'SUB': { const rows = this.runSelect(node.sub, env); return rows.length ? rows[0].values[0] : null; }
      case 'CASE': {
        for (const w of node.whens) {
          const hit = node.base ? cmp(this.ev(node.base, env), this.ev(w.w, env)) === 0 : truthy(this.ev(w.w, env)) === true;
          if (hit) return this.ev(w.t, env);
        }
        return this.ev(node.els, env);
      }
      case '+': { const a = this.ev(node.l, env); const b = this.ev(node.r, env); return a == null || b == null ? null : num(a) + num(b); }
      case '-': { const a = this.ev(node.l, env); const b = this.ev(node.r, env); return a == null || b == null ? null : num(a) - num(b); }
      case '*': { const a = this.ev(node.l, env); const b = this.ev(node.r, env); return a == null || b == null ? null : num(a) * num(b); }
      case '/': { const a = this.ev(node.l, env); const b = this.ev(node.r, env); return a == null || b == null || num(b) === 0 ? null : num(a) / num(b); }
      case '%': { const a = this.ev(node.l, env); const b = this.ev(node.r, env); return a == null || b == null || num(b) === 0 ? null : num(a) % num(b); }
      case 'NEG': { const a = this.ev(node.e, env); return a == null ? null : -num(a); }
      default: throw new Error('不支持的运算 ' + node.op);
    }
  }

  fn(node, env) {
    const a = (i) => this.ev(node.args[i], env);
    const all = () => node.args.map((x) => this.ev(x, env));
    switch (node.fn) {
      case 'NOW': case 'CURRENT_TIMESTAMP': case 'SYSDATE': return this.now;
      case 'REPLACE': { const s = plain(a(0)); const f = plain(a(1)); const t = plain(a(2)); if (s == null || f == null || t == null) return null; return String(s).split(String(f)).join(String(t)); }
      case 'CONCAT': { const v = all().map(plain); return v.some((x) => x == null) ? null : v.map(String).join(''); }
      case 'CONCAT_WS': { const v = all(); const sep = v.shift(); return sep == null ? null : v.filter((x) => x != null).map(String).join(String(sep)); }
      case 'IF': return truthy(a(0)) === true ? a(1) : a(2);
      case 'IFNULL': { const x = a(0); return x == null ? a(1) : x; }
      case 'COALESCE': { for (const x of node.args) { const v = this.ev(x, env); if (v != null) return v; } return null; }
      case 'MOD': { const x = a(0); const y = a(1); return x == null || y == null || num(y) === 0 ? null : num(x) % num(y); }
      case 'ABS': { const x = a(0); return x == null ? null : Math.abs(num(x)); }
      case 'ROUND': { const x = a(0); if (x == null) return null; const d = node.args[1] ? num(a(1)) : 0; const f = Math.pow(10, d); return Math.round(num(x) * f) / f; }
      case 'NULLIF': { const x = a(0); return cmp(x, a(1)) === 0 ? null : x; }
      case 'MD5': { const x = plain(a(0)); return x == null ? null : crypto.createHash('md5').update(String(x)).digest('hex'); }
      case 'LENGTH': { const x = a(0); return x == null ? null : Buffer.byteLength(String(x)); }
      case 'CHAR_LENGTH': { const x = a(0); return x == null ? null : Array.from(String(x)).length; }
      case 'TRIM': { const x = a(0); return x == null ? null : String(x).trim(); }
      case 'LOWER': { const x = a(0); return x == null ? null : String(x).toLowerCase(); }
      case 'UPPER': { const x = a(0); return x == null ? null : String(x).toUpperCase(); }
      case 'COUNT': case 'SUM': case 'MAX': case 'MIN': {
        const group = env.group;
        if (!group) throw new Error(node.fn + ' 只能出现在 SELECT 里(聚合)');
        const star = node.args[0] && node.args[0].lit === '*';
        const vals = star ? group.map(() => 1) : group.map((g) => plain(this.ev(node.args[0], g))).filter((v) => v != null);
        if (node.fn === 'COUNT') return node.distinct ? new Set(vals.map((v) => String(v))).size : vals.length;
        if (!vals.length) return null;
        if (node.fn === 'SUM') return vals.reduce((x, y) => x + num(y), 0);
        return vals.reduce((x, y) => (cmp(y, x) * (node.fn === 'MAX' ? 1 : -1) > 0 ? y : x));
      }
      case 'JSON_VALID': { const x = a(0); if (x == null) return null; return parseJsonCol(x) === undefined ? 0 : 1; }
      case 'JSON_EXTRACT': { const doc = parseJsonCol(a(0)); if (doc == null) return null; if (doc === undefined) throw new Error('JSON_EXTRACT 遇到非法 JSON'); const parts = jsonPath(String(plain(a(1))));
        if (parts.includes('[*]')) { const all2 = jsonGetAll(doc, parts); return all2.length ? new JsonVal(all2) : null; }
        const v = jsonGet(doc, parts); return v === undefined ? null : new JsonVal(v); }
      case 'JSON_LENGTH': { const x0 = a(0); if (x0 == null) return null; let doc = x0 instanceof JsonVal ? x0.v : parseJsonCol(x0); if (doc === undefined) throw new Error('JSON_LENGTH 遇到非法 JSON');
        if (node.args.length > 1) { doc = jsonGet(doc, jsonPath(String(plain(a(1))))); if (doc === undefined) return null; }
        if (doc instanceof JsonVal) doc = doc.v;
        return Array.isArray(doc) ? doc.length : (doc && typeof doc === 'object' ? Object.keys(doc).length : 1); }
      case 'JSON_UNQUOTE': { const x0 = a(0); if (x0 == null) return null; if (x0 instanceof JsonVal) return typeof x0.v === 'string' ? x0.v : JSON.stringify(x0.v); const x = x0; try { const v = JSON.parse(x); return typeof v === 'string' ? v : x; } catch (e) { return x; } }
      case 'JSON_SET': case 'JSON_REPLACE': case 'JSON_INSERT': {
        const raw = a(0); const doc = parseJsonCol(raw); if (doc == null) return null; if (doc === undefined) throw new Error(node.fn + ' 遇到非法 JSON');
        const copy = JSON.parse(JSON.stringify(doc));
        for (let i = 1; i + 1 < node.args.length; i += 2) {
          const parts = jsonPath(String(plain(this.ev(node.args[i], env)))); const vNode = node.args[i + 1];
          let v = this.ev(vNode, env);
          v = jsonArg(v);
          if (vNode.kwBool === true) v = true; else if (vNode.kwBool === false) v = false;
          const exists = jsonGet(copy, parts) !== undefined;
          if (node.fn === 'JSON_REPLACE' && !exists) continue;
          if (node.fn === 'JSON_INSERT' && exists) continue;
          jsonSet(copy, parts, v);
        }
        return new JsonVal(copy);
      }
      case 'JSON_REMOVE': {
        const doc = parseJsonCol(a(0)); if (doc == null) return null; if (doc === undefined) throw new Error('JSON_REMOVE 遇到非法 JSON');
        const copy = JSON.parse(JSON.stringify(doc));
        for (let i = 1; i < node.args.length; i += 1) jsonRemove(copy, jsonPath(String(plain(this.ev(node.args[i], env)))));
        return new JsonVal(copy);
      }
      case 'JSON_OBJECT': { const o = {}; for (let i = 0; i + 1 < node.args.length; i += 2) { const vn = node.args[i + 1]; let v = jsonArg(this.ev(vn, env)); if (vn.kwBool !== undefined) v = vn.kwBool; o[plain(this.ev(node.args[i], env))] = v; } return new JsonVal(o); }
      case 'JSON_ARRAY': return new JsonVal(node.args.map((vn) => { const v = jsonArg(this.ev(vn, env)); return vn.kwBool !== undefined ? vn.kwBool : v; }));
      case 'JSON_ARRAY_APPEND': {
        const doc = parseJsonCol(a(0)); if (doc == null) return null; const copy = JSON.parse(JSON.stringify(doc));
        for (let i = 1; i + 1 < node.args.length; i += 2) {
          const parts = jsonPath(String(plain(this.ev(node.args[i], env)))); const v = jsonArg(this.ev(node.args[i + 1], env));
          const target = parts.length ? jsonGet(copy, parts) : copy;
          if (Array.isArray(target)) target.push(v); else if (target !== undefined) jsonSet(copy, parts, [target, v]);
        }
        return new JsonVal(copy);
      }
      case 'JSON_MERGE_PATCH': {
        const merge = (t, p) => { if (p === null || typeof p !== 'object' || Array.isArray(p)) return p; const o = (t && typeof t === 'object' && !Array.isArray(t)) ? Object.assign({}, t) : {}; for (const [k, v] of Object.entries(p)) { if (v === null) delete o[k]; else o[k] = merge(o[k], v); } return o; };
        let acc; for (let i = 0; i < node.args.length; i += 1) { const v = parseJsonCol(this.ev(node.args[i], env)); if (v === undefined) throw new Error('JSON_MERGE_PATCH 遇到非法 JSON'); if (v === null && i === 0) return null; acc = i === 0 ? v : merge(acc, v); }
        return new JsonVal(acc);
      }
      case 'JSON_TYPE': {
        const x = a(0); if (x == null) return null; const v = parseJsonCol(x);
        if (v === undefined) throw new Error('JSON_TYPE 遇到非法 JSON');
        if (v === null) return 'NULL'; if (Array.isArray(v)) return 'ARRAY'; if (typeof v === 'object') return 'OBJECT';
        if (typeof v === 'string') return 'STRING'; if (typeof v === 'boolean') return 'BOOLEAN'; return Number.isInteger(v) ? 'INTEGER' : 'DOUBLE';
      }
      case 'JSON_SEARCH': {
        // 只实现本仓用到的 JSON_SEARCH(doc, 'one', '值', NULL, '$[*].键'):返回第一个命中元素的路径
        const doc = parseJsonCol(a(0)); if (doc == null) return null;
        const want = plain(a(2)); const scope = node.args[4] ? String(plain(a(4))) : null;
        const m = scope && /^\$\[\*\]\.([A-Za-z0-9_]+)$/.exec(scope);
        if (String(plain(a(1))).toLowerCase() !== 'one' || !m || !Array.isArray(doc)) throw new Error('JSON_SEARCH 只支持 one + $[*].键');
        const i = doc.findIndex((el) => el && typeof el === 'object' && typeof el[m[1]] === 'string' && el[m[1]] === want);
        return i < 0 ? null : new JsonVal('$[' + i + '].' + m[1]);
      }
      case 'CAST': {
        const x = a(0); if (x == null) return null;
        if (node.type === 'JSON') { const v = parseJsonCol(x); if (v === undefined) throw new Error('CAST AS JSON 遇到非法 JSON'); return new JsonVal(v); }
        if (node.type === 'UNSIGNED' || node.type === 'SIGNED' || node.type === 'DECIMAL') return num(plain(x));
        return String(plain(x));
      }
      default: throw new Error('不支持的函数 ' + node.fn);
    }
  }

  /** 返回 [{ values:[…], row:{列:值}, env }] */
  runSelect(sel, outer) {
    const head = this.runSelectOne(sel, outer);
    if (!sel.unionAll) return head;
    const names = sel.items.map((it, i) => it.alias || (it.e && it.e.col) || ('c' + (i + 1)));
    const tail = this.runSelect(sel.unionAll, outer).map((r) => {   // UNION ALL:列名取第一段,按位置对齐
      const row = {}; names.forEach((nm, i) => { row[nm] = r.values[i]; });
      return { values: r.values, row, env: r.env };
    });
    return head.concat(tail);
  }

  runSelectOne(sel, outer) {
    let envs;
    if (!sel.from) envs = [{ rows: {}, outer }];
    else {
      let base;
      if (sel.from.sub) base = this.runSelect(sel.from.sub, outer).map((r) => ({ rows: { [sel.from.alias]: r.row }, outer }));
      else base = this.table(sel.from.name).map((r) => ({ rows: { [sel.from.alias]: r }, outer }));
      envs = base;
      for (const j of sel.joins) {
        const right = j.ref.sub ? this.runSelect(j.ref.sub, outer).map((r) => r.row) : this.table(j.ref.name);
        const next = [];
        for (const e of envs) {
          let hit = false;
          for (const r of right) {
            const ne = { rows: Object.assign({}, e.rows, { [j.ref.alias]: r }), outer };
            if (truthy(this.ev(j.on, ne)) === true) { next.push(ne); hit = true; }
          }
          if (!hit && j.left) next.push({ rows: Object.assign({}, e.rows, { [j.ref.alias]: {} }), outer });
        }
        envs = next;
      }
    }
    if (sel.where) envs = envs.filter((e) => truthy(this.ev(sel.where, e)) === true);
    const hasAgg = (n) => !!n && typeof n === 'object' && (['COUNT', 'SUM', 'MAX', 'MIN'].includes(n.fn)
      || ['l', 'r', 'e', 'a', 'b'].some((k) => hasAgg(n[k])) || (Array.isArray(n.args) && n.args.some(hasAgg)) || (Array.isArray(n.list) && n.list.some(hasAgg)));
    if (sel.items.some((it) => it.e && hasAgg(it.e))) {
      const genv = Object.assign({}, envs[0] || { rows: {}, outer }, { group: envs });
      const values = sel.items.map((it) => plain(this.ev(it.e, genv)));
      const row = {}; sel.items.forEach((it, i) => { row[it.alias || ('c' + (i + 1))] = values[i]; });
      return [{ values, row, env: genv }];
    }
    if (sel.order) {
      envs = envs.slice().sort((x, y) => {
        for (const o of sel.order) { const c = cmp(this.ev(o.e, x), this.ev(o.e, y)); if (c) return o.desc ? -c : c; }
        return 0;
      });
    }
    if (sel.limit != null) envs = envs.slice(0, sel.limit);
    return envs.map((e) => {
      const values = []; const row = {};
      for (const it of sel.items) {
        if (it.star) {
          const aliases = it.qual ? [it.qual] : Object.keys(e.rows);
          for (const al of aliases) { const r = e.rows[al] || {}; for (const k of Object.keys(r)) { row[k] = r[k]; values.push(r[k]); } }
        } else {
          const v = this.ev(it.e, e);
          values.push(v);
          row[it.alias || (it.e.col || ('c' + values.length))] = v;
        }
      }
      return { values, row, env: e };
    });
  }

  insertRow(table, row) {
    const rows = this.table(table, true);
    const key = table.toLowerCase();
    if (row.id != null && (this.pk.get(key) || rows.some((r) => r.id != null)) ) {
      if (rows.some((r) => r.id != null && cmp(r.id, row.id) === 0)) {
        const err = new Error('主键冲突 ' + table + '.id=' + row.id); err.duplicate = true; throw err;
      }
    }
    if (row.id == null && rows.length && rows.every((r) => typeof r.id === 'number')) row.id = Math.max(...rows.map((r) => r.id)) + 1;
    rows.push(row);
  }

  exec(stmt) {
    switch (stmt.kind) {
      case 'noop': return { changed: 0 };
      case 'setvar': { const v = this.ev(stmt.e, { rows: {} }); (this.vars || (this.vars = {}))[stmt.name] = v; return { changed: 0 }; }
      case 'select': this.runSelect(stmt.select, null); return { changed: 0, select: true };
      case 'createTable': this.tables.set(stmt.name.toLowerCase(), []); if (stmt.pk) this.pk.set(stmt.name.toLowerCase(), true); return { changed: 0 };
      case 'createAs': { const rows = this.runSelect(stmt.select, null).map((r) => { const o = {}; for (const k of Object.keys(r.row)) o[k] = plain(r.row[k]); return o; }); this.tables.set(stmt.name.toLowerCase(), rows); return { changed: rows.length }; }
      case 'drop': for (const n of stmt.names) { this.tables.delete(n.toLowerCase()); this.pk.delete(n.toLowerCase()); } return { changed: 0 };
      case 'insert': {
        let produced;
        if (stmt.source.kind === 'values') produced = stmt.source.rows.map((r) => r.map((e) => this.ev(e, { rows: {} })));
        else produced = this.runSelect(stmt.source.select, null);
        let n = 0;
        for (const p of produced) {
          let row;
          if (stmt.cols) {
            const vals = Array.isArray(p) ? p : p.values;
            if (vals.length !== stmt.cols.length) throw new Error('INSERT 列数与值数不一致:' + stmt.table);
            row = {}; stmt.cols.forEach((c, i) => { row[c] = plain(vals[i]); });
          } else {
            if (Array.isArray(p)) throw new Error('INSERT … VALUES 没有列清单:' + stmt.table);
            row = {}; for (const k of Object.keys(p.row)) row[k] = plain(p.row[k]);
          }
          this.insertRow(stmt.table, row); n += 1;
        }
        return { changed: n };
      }
      case 'update': {
        const base = this.table(stmt.ref.name);
        let n = 0;
        // 先算出命中的(行, env),再统一写(MySQL 单表 UPDATE 逐行求值;本仓的多列 SET 不互相依赖新值,除了 id = id + K 这种自引用,逐列按旧值算)
        const hits = [];
        for (const r of base) {
          let envs = [{ rows: { [stmt.ref.alias]: r } }];
          for (const j of stmt.joins) {
            const right = j.ref.sub ? this.runSelect(j.ref.sub, null).map((r) => r.row) : this.table(j.ref.name); const nx = [];
            for (const e of envs) for (const rr of right) { const ne = { rows: Object.assign({}, e.rows, { [j.ref.alias]: rr }) }; if (truthy(this.ev(j.on, ne)) === true) nx.push(ne); }
            envs = nx;
          }
          const env = envs.find((e) => !stmt.where || truthy(this.ev(stmt.where, e)) === true);
          if (env) hits.push({ r, env });
        }
        for (const { r, env } of hits) {
          const vals = stmt.sets.map((s) => {
            if (s.qual && s.qual !== stmt.ref.alias && s.qual !== stmt.ref.name) throw new Error('只支持更新主表的列:' + s.qual + '.' + s.col);
            return this.ev(s.e, env);
          });
          // MySQL 单表 UPDATE 的 SET 从左到右生效、后面的赋值看得见前面的新值;本仓语句没有依赖这条的写法,按旧值一次写入
          stmt.sets.forEach((s, i) => { r[s.col] = plain(vals[i]); });
          n += 1;
        }
        return { changed: n };
      }
      case 'delete': {
        const rows = this.table(stmt.ref.name);
        const keep = rows.filter((r) => !(!stmt.where || truthy(this.ev(stmt.where, { rows: { [stmt.ref.alias]: r } })) === true));
        const n = rows.length - keep.length;
        if (this.hasTable(stmt.ref.name)) this.tables.set(stmt.ref.name.toLowerCase(), keep);
        return { changed: n };
      }
      default: throw new Error('内部:未知语句 ' + stmt.kind);
    }
  }
}

/** 解析整份 SQL 文件 → 语句数组(每条带文本开头,出错时好定位) */
function parseFile(text) {
  return splitStatements(text).map((tokens) => {
    const head = tokens.slice(0, 8).map((x) => String(x.v)).join(' ');
    const p = new Parser(tokens);
    const stmt = p.statement();
    return Object.assign(stmt, { head });
  });
}

/**
 * 把一个文件跑进 db。runner: requires=transaction / START TRANSACTION 的文件出错整份回滚并报出;
 * 断言 SELECT … AS assertion_ok 求值为 0 视同 runner 的断言失败(整份回滚)。
 */
function applyFile(db, text, label) {
  const transactional = /--\s*runner:\s*requires=transaction/.test(text) || /^\s*START TRANSACTION/im.test(text);
  const assertPositive = /--\s*runner:\s*assert=rowcount-positive/.test(text);
  let stmts;
  try { stmts = parseFile(text); } catch (e) { throw new Error(label + ' 解析失败:' + e.message); }
  const before = transactional ? db.snapshot() : null;
  const report = { file: label, statements: stmts.length, zeroRowUpdates: [], rolledBack: null, changed: 0 };
  for (const s of stmts) {
    try {
      if (s.kind === 'select' && s.select.items.length === 1 && s.select.items[0].alias && /assert/i.test(s.select.items[0].alias)) {
        const v = db.runSelect(s.select, null)[0];
        if (!v || truthy(v.values[0]) !== true) { const err = new Error('断言不成立:' + s.head); err.assertion = true; throw err; }
        continue;
      }
      const r = db.exec(s);
      report.changed += r.changed || 0;
      if ((s.kind === 'update' || s.kind === 'delete') && r.changed === 0) report.zeroRowUpdates.push(s.head);
    } catch (e) {
      if (transactional && (e.duplicate || e.assertion)) { db.restore(before); report.rolledBack = e.message; return report; }
      throw new Error(label + ' 执行失败[' + s.head + ']:' + e.message);
    }
  }
  if (assertPositive && report.zeroRowUpdates.length) report.assertPositiveMisses = report.zeroRowUpdates.length;
  return report;
}

module.exports = { tokenize, splitStatements, Parser, Db, parseFile, applyFile };
