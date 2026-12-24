// 录这几种题的整条路，开着掷骰。用法：node film.js --tool <M7-n 那份检出>/chengyinhub-xcx/tests/playrun/m7-n --kind image|choice|story --look stardust --film 目录 [--only web|mini] [--proto 目录]
// 选择题照外观分：星尘、末世是圆形句号，纸本、城市是竹简。先录网页再录小程序。拼片子用 pack.js
'use strict'
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const Q = path.join(__dirname, '../m7-q/shoot.js'), RUNTIME = path.join(__dirname, '../../../scripts/dice-shot/runtime.js')
const at = process.argv.indexOf('--kind'), kind = process.argv.splice(at, 2)[1], look = process.argv[process.argv.indexOf('--look') + 1]
process.env.FILM_HANDS = path.join(__dirname, 'hands.js')
process.argv.push('--state', { image: '选图', choice: /stardust|survival/.test(look) ? '选择句号' : '选择竹简', story: '剧情' }[kind] + '-整条路')
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('截图工具变了，找不到：' + a.slice(0, 60)); return s.replace(a, () => b) }
// 截图工具没有组件的 this.animate：题面让字要用，照文档补上，只在内存里（和 m7-r/shots.js 同一处）
const read = fs.readFileSync; fs.readFileSync = (f, ...a) => (f === RUNTIME ? swap(read(f, 'utf8'), '    Object.assign(self, def.methods);', "    self.animate = (sel, fr, ms) => { find(inst, sel).forEach((e) => { e.animate(fr.map((k) => ({ offset: k.offset, opacity: k.opacity, easing: k.ease })), { duration: ms }); }); }; self.clearAnimation = () => {};\n    Object.assign(self, def.methods);") : read(f, ...a))
const m = new Module(Q, module); m.filename = Q; m.paths = module.paths; m._compile(read(Q, 'utf8'), Q)
