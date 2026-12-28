// 最后一屏放不下的那几句：讲结局的时候先读，不能只剩后半截。按作者原来的段落还回去，不接成一大段。
const model = require('../components/story-ending/model.js');
const { screenOf } = require('../components/story-ending/screen.js');

const size = (t) => String(t).replace(/\s/g, '').length;

function headOf(run, page, who) {
  // 原结局末段已在正文讲过，只把另外给的结尾（含失手原文）拆回正文。
  const m = model.normalize(model.fromRun(run, { ...page, closing: '' }), who);
  if (!m) return [];
  let left = size(model.last({ ...screenOf(), lines: m.lines, version: m.version, die: m.die }).head.join(''));
  const out = [];
  m.lines.join('\n').split('\n').filter((t) => t.trim()).forEach((t) => {
    if (left <= 0) return;
    if (size(t) <= left) { out.push(t.trim()); left -= size(t); return; }
    let s = '';
    Array.from(t).forEach((c) => { if (left > 0) { s += c; left -= size(c); } });
    out.push(s.trim());
  });
  return out;
}

module.exports = { headOf };
