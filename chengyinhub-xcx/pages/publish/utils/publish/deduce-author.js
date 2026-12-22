'use strict';
/* r17 #18 推理 kit 家族的作者端(卷宗 / 证言 / 街道序列):每段两三个多行文本框,本模块负责「文本 ⇄ 服务端配置」。
   段名与字段对齐服务端 DeductionKits(只写服务端已接线的键,不新增接口)。
   ★ 答案(【】里的词、｜后面的证据、序列)只进 advancedConfigJson 由服务端判定;公开投影与试玩都不带(DeductionKits#copyPublic)。
   文本格式(新选玩法时自带一份能玩通的样例,照着改):
   卷宗 词卡:一行一张「文字 人|物|地|时|因 [来源站点号] [传闻]」;句子:一行一句,答案写在【】里。
   证言 证言:一行一句「证言｜追问下文｜戳穿它的证据」,行首 + 表示隐藏句(追问上一句才出现);证据:一行一件「名字 [来源站点号]」。
   街道序列:一行一版「图片地址 北 东 东 南」(方向)或「图片地址 石狮 牌坊 古井」(地标);多版时服务端每局抽一版。 */
const KIND = { 人: 'person', 物: 'object', 地: 'place', 时: 'time', 因: 'motive' };
const DIR = { 北: 'N', 东北: 'NE', 东: 'E', 东南: 'SE', 南: 'S', 西南: 'SW', 西: 'W', 西北: 'NW' };
const flip = (o) => Object.keys(o).reduce((a, k) => { a[o[k]] = k; return a; }, {});
const KIND_ZH = flip(KIND);
const DIR_ZH = flip(DIR);
const lines = (t) => String(t || '').split('\n').map((s) => s.trim()).filter(Boolean);
const words = (s) => s.split(/\s+/);
const node = (w) => (/^[1-9]\d{0,17}$/.test(w || '') ? Number(w) : 0);

const SECTIONS = ['casebook', 'testimony', 'streetSeq'];
const FIELDS = {
  casebook: [{ f: 'title', label: '标题', line: 1 }, { f: 'chips', label: '词卡' }, { f: 'panels', label: '句子' }],
  testimony: [{ f: 'speaker', label: '证人', line: 1 }, { f: 'statements', label: '证言' }, { f: 'evidence', label: '证据' }],
  streetSeq: [{ f: 'prompt', label: '题面', line: 1 }, { f: 'variants', label: '序列' }],
};
const SEED = {
  casebook: { title: '账本去哪了', chips: '王掌柜 人\n李更夫 人\n老井 地\n桥头 地\n铜钥匙 物\n油灯 物', panels: '【王掌柜】在【老井】用【铜钥匙】拿走了账本' },
  testimony: { speaker: '更夫老李', statements: '我三更时一直在桥头打更。｜那晚雾大，啥也看不清。\n我没见过那把铜钥匙。｜钥匙？我哪知道什么钥匙。｜铜钥匙\n+我只是捡了个东西交给了掌柜。', evidence: '铜钥匙\n雾' },
  streetSeq: { prompt: '照着壁画走', variants: '/pages/publish/images/sample-window.svg 北 东 东 南' },
};

const build = {
  casebook(t, prev) {
    const by = {};
    const chips = lines(t.chips).slice(0, 24).map((l, i) => {
      const [label, k, ...rest] = words(l);
      const c = { id: 'c' + (i + 1), label, kind: KIND[k] || 'object' };
      if (node(rest[0])) c.fromNode = node(rest.shift());
      if (rest.length) c.rumor = rest.join(' ');
      return (by[label] = c);
    });
    const panels = lines(t.panels).slice(0, 3).map((l, i) => {
      const blanks = [];
      const answer = {};
      const text = l.replace(/【([^】]*)】/g, (m, w) => {
        const id = 'b' + (blanks.length + 1);
        const c = by[w.trim()] || {};
        blanks.push({ id, accepts: c.kind ? [c.kind] : [] });
        answer[id] = c.id || '';
        return '{' + id + '}';
      });
      return { id: 'p' + (i + 1), text, blanks, answer };
    });
    return Object.assign({}, prev, { enabled: true, title: String(t.title || '').trim(), chips, panels });
  },
  testimony(t, prev) {
    const evidence = lines(t.evidence).slice(0, 12).map((l, i) => {
      const [label, n] = words(l);
      return node(n) ? { id: 'e' + (i + 1), label, fromNode: node(n) } : { id: 'e' + (i + 1), label };
    });
    const statements = [];
    const accept = [];
    lines(t.statements).slice(0, 8).forEach((l, i) => {
      const [text, press, ev] = l.replace(/^\+/, '').split('｜').map((x) => x.trim());
      const s = { id: 't' + (i + 1), text };
      const prior = statements[i - 1];
      if (press) s.press = press;
      if (l[0] === '+' && prior) { s.hidden = true; prior.unlocks = (prior.unlocks || []).concat(s.id); }
      statements.push(s);
      const e = evidence.find((x) => x.label === ev);
      if (e) accept.push({ statement: s.id, evidence: e.id });
    });
    return Object.assign({}, prev, { enabled: true, speaker: Object.assign({}, prev.speaker, { name: String(t.speaker || '').trim() }), statements, evidence, accept });
  },
  streetSeq(t, prev) {
    const rows = lines(t.variants).slice(0, 3).map(words);
    const steps = [].concat(...rows.map((r) => r.slice(1)));
    const heading = steps.length > 0 && steps.every((x) => DIR[x]);
    const icons = [];
    const iconId = (label) => (icons.find((x) => x.label === label) || icons[icons.push({ id: 'i' + (icons.length + 1), label }) - 1]).id;
    const variants = rows.map((r, i) => ({ id: 'v' + (i + 1), pictogram: r[0], answer: r.slice(1).map((x) => (heading ? DIR[x] : iconId(x))) }));
    const out = Object.assign({}, prev, { enabled: true, prompt: String(t.prompt || '').trim(), mode: heading ? 'heading' : 'tap', variants, directions: steps.some((x) => (DIR[x] || '').length > 1) ? 8 : 4, icons });
    delete out[heading ? 'icons' : 'directions'];
    return out;
  },
};

/** 已有配置 → 文本框内容(打开旧模板时回填) */
function texts(a) {
  const out = {};
  const cb = (a && a.casebook) || {};
  const ts = (a && a.testimony) || {};
  const sq = (a && a.streetSeq) || {};
  const label = (rows) => (rows || []).reduce((m, r) => { m[r.id] = r.label; return m; }, {});
  const join = (rows, fn) => (rows || []).map(fn).join('\n');
  if (cb.chips) {
    const by = label(cb.chips);
    out.casebook = { title: cb.title || '', chips: join(cb.chips, (c) => [c.label, KIND_ZH[c.kind], c.fromNode, c.rumor].filter(Boolean).join(' ')),
      panels: join(cb.panels, (p) => String(p.text || '').replace(/\{([\w-]+)\}/g, (m, b) => '【' + (by[(p.answer || {})[b]] || '') + '】')) };
  }
  if (ts.statements) {
    const ev = label(ts.evidence);
    out.testimony = { speaker: (ts.speaker || {}).name || '',
      statements: join(ts.statements, (s) => (s.hidden ? '+' : '') + [s.text, s.press, ev[((ts.accept || []).find((x) => x.statement === s.id) || {}).evidence]].map((x) => x || '').join('｜').replace(/｜+$/, '')),
      evidence: join(ts.evidence, (e) => [e.label, e.fromNode].filter(Boolean).join(' ')) };
  }
  if (sq.variants) {
    const icon = label(sq.icons);
    out.streetSeq = { prompt: sq.prompt || '', variants: join(sq.variants, (v) => [v.pictogram].concat((v.answer || []).map((x) => (sq.mode === 'tap' ? icon[x] : DIR_ZH[x]) || x)).join(' ')) };
  }
  return out;
}

/** 文本框改了 → 这一段的新配置(其余标量字段如次数 / 奖励分原样保留) */
function toConfig(section, t, prev) { return build[section](t || {}, prev || {}); }
function seed(section, prev) { return toConfig(section, SEED[section], prev); }

module.exports = { SECTIONS, FIELDS, SEED, texts, toConfig, seed };
