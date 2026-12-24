// 最后一屏放不下的那几句：讲结局的时候先读，不能只剩后半截。按作者原来的段落还回去，不接成一大段。
const model = require('../components/story-ending/model.js');
const { screenOf } = require('../components/story-ending/screen.js');

const size = (t) => String(t).replace(/\s/g, '').length;

function headOf(run, page, who) {
  if (!((run.ending || {}).lines || []).length) return [];   // 没有另写的几行，最后一屏用的是原结局的末段，前面已经讲过
  const m = model.normalize(model.fromRun(run, page), who);
  if (!m) return [];
  let left = size(model.last({ ...screenOf(), lines: m.lines, version: m.version, die: m.die, take: m.take }).head.join(''));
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
