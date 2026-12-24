// 断行乱试：不丢字、不超宽、不留一个字单独成行、不卡。QROOT 指那份代码
const path = require('path'), { lines, len } = require(path.join(process.env.QROOT, 'chengyinhub-xcx/pages/playrun/components/run-duel/engine/bubble.js'))
let s = 7; const r = (n) => (s = (s * 48271) % 2147483647) % n, P = [...'的了吗一二三你我他窗灯海边走来看见，。！？、…「」“”abcXYZ019 .%—~'], squeeze = (t) => t.replace(/\s/g, '')
let lost = 0, wide = 0, lone = 0, slow = 0, n = 0; const eg = {}
for (let i = 0; i < 20000; i++) { const t = Array.from({ length: 1 + r(60) }, () => P[r(P.length)]).join(''), per = 7 + r(14); const a = performance.now(), l = lines(t, per), ms = performance.now() - a; n++; slow = Math.max(slow, ms)
  if (squeeze(l.join('')) !== squeeze(t)) { lost++; eg.lost = eg.lost || [t, per, l] }
  if (l.some((x) => len(x.trim()) > per + 1.01)) { wide++; eg.wide = eg.wide || [t, per, l] }
  if (l.length > 1 && /^[\u4e00-\u9fff]+$/.test(squeeze(t).replace(/[，。！？、…]/g, '')) && l.some((x) => x.replace(/[，。！？、…\s]/g, '').length < 2)) { lone++; eg.lone = eg.lone || [t, per, l] } }
const T = '窗外的雨下了一整夜，灯还亮着。', big = T.repeat(20), a = performance.now(); lines(big, 13); console.log('试', n, '丢字', lost, '超宽', wide, '单字成行', lone, '最慢', slow.toFixed(1) + 'ms', '三百字', (performance.now() - a).toFixed(1) + 'ms', JSON.stringify(eg))
