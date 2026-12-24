'use strict'
// 验收台那张大网页里，第几行是哪个文件。给数调用、量占用的脚本用；哪些行是验收台自己的（拼页面、假钟）也在这里分。
const path = require('path')
module.exports = (html, dir) => {
  const lines = html.split('\n'), head = lines.findIndex((l) => l.startsWith('return {root:')), at = lines.findIndex((l) => l.startsWith('return {root:')), files = JSON.parse(/files:(\[.*?\])/.exec(lines[head])[1]).map((f) => path.relative(dir, f)), starts = []
  for (let i = at + 1; i < lines.length && starts.length < files.length; i++) if (/^(?:"c\d+":.*)?[,[]*function\(module,exports,require,wx,/.test(lines[i]) || /\[function\(module,exports,require,wx,/.test(lines[i])) starts.push(i + 1)
  if (starts.length !== files.length) throw new Error('网页里的文件数对不上 ' + starts.length + '/' + files.length)
  /** 行号 → 文件；验收台自己的给空 */
  return (n) => { if (n < starts[0]) return ''; let a = 0, b = starts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (starts[m] <= n) a = m; else b = m - 1 } return files[a] }
}
