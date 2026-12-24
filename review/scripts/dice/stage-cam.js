// 镜头：emit('cam', 往前, 往旁边) 实际走到哪。QROOT 指那份代码
const fs = require('fs'), path = require('path'), f = path.join(process.env.QROOT, 'chengyinhub-xcx/pages/playrun/components/run-duel/engine/stage.js')
console.log(fs.readFileSync(f, 'utf8').split('\n').filter((l) => /^\s+cam: \{/.test(l)).join('\n'))
const m = /cam: (\{ _: \(.*?\})( \},|,)/.exec(fs.readFileSync(f, 'utf8')); console.log('DO 传参顺序：第二个名字找不到就 _(…参数, 第二个名字)')
