// 三个小图形：心、闪电、星。轮廓照网页 STAT_IC，圆弧换成曲线；里面撒的点照网页 open.js 的 glyph() 算好的，一个字母是 48 格里的第几格。
const A = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKL';
/* box：48 格里占的左、右、上、下；d：24 的框里，M L C Z 四种笔画 */
const SHAPE = {
  hp: { box: [9, 38, 12, 40], d: [['M', 12, 20.5], ['C', 12, 20.5, 4.5, 15.9, 4.5, 10.3], ['C', 4.569, 8.55, 5.692, 7.016, 7.34, 6.423], ['C', 8.988, 5.829, 10.831, 6.295, 12.0, 7.6], ['C', 13.169, 6.295, 15.012, 5.829, 16.66, 6.423], ['C', 18.308, 7.016, 19.431, 8.55, 19.5, 10.3], ['C', 19.5, 15.9, 12, 20.5, 12, 20.5], ['Z']] },
  sta: { box: [10, 37, 6, 41], d: [['M', 13.5, 2.5], ['L', 5, 13.5], ['L', 10.5, 13.5], ['L', 9.5, 21.5], ['L', 19, 10], ['L', 13, 10], ['Z']] },
  luck: { box: [8, 39, 7, 37], d: [['M', 12, 3], ['L', 14.4, 8.6], ['L', 20.5, 9.2], ['L', 15.9, 13.2], ['L', 17.3, 19.2], ['L', 12, 16], ['L', 6.7, 19.2], ['L', 8.1, 13.2], ['L', 3.5, 9.2], ['L', 9.6, 8.6], ['Z']] },
};
const DOTS = {
  hp26: 'gcqCCictsdzt9jhzvyydaomeBobfmDewClvcnpulglqwtrgqlunj',
  hp40: 'gcqCCictsdzt9jhzvyydaomeBobfmDewClvcjBjdddxwtApeAfahArmphksmnvtsisxkmkshgpfhlywq',
  hp46: 'gcqCCictsdzt9jhzvyydaomeBobfmDewClvcjBjdddxwtApeAfahAroE9mbrBqppwlipmvgjlkrkuqtuvgiumzdmlqom',
  sta26: 'q6kCAlaqjfsukqskkwpdwpfkfqpyphq9mbnBosnmjmnvsphoxmlj',
  sta40: 'q6kCAlaqjfsukqskkwpdwpfkfqpyphq9mbnBkzxkusdnlthiynrwo8qolkgnnqnwpljnmetprrlhwmou',
  sta46: 'q6kCAlaqjfsukqskkwpdwpfkfqpyphq9mbnBkzxkusdnlthiynrwo8jFkdpfdqqqljnniltpoknvrnumnrhompmgqtgm',
  luck26: 'n7eACk8ixBsgfpovvqihxijywwlcfvdiqccmnonijrklrpsxstsl',
  luck40: 'n7eACk8ixBsgfpovvqihxijywwlcfvdiqccmsyp9zmxom9gswtkeuzmotlhmmjqrjuogqjsujqrmBipn',
  luck46: 'n7eACk8ixBsgfpovvqihxijywwlcfvdiqccmsyp9zmxom9gswtkeuzreAialqxpooikmtllqkursorhktugmspolmgwm',
};
Object.keys(SHAPE).forEach(k => { const q = SHAPE[k], b = q.box; q.x = (b[0] + b[1] + 1) / 4; q.y = (b[2] + b[3] + 1) / 4; q.s = Math.max(b[1] - b[0], b[3] - b[2]) / 2; });
const kept = {};
/** m 个点在图形里的位置，正中是 0，整个图形长 1 */
function dots(k, m) {
  const id = k + m;
  if (kept[id]) return kept[id];
  const t = DOTS[id], b = SHAPE[k].box, s = SHAPE[k].s * 2, o = [];
  for (let i = 0; i < t.length; i += 2) o.push([(A.indexOf(t[i]) - (b[0] + b[1]) / 2) / s, (A.indexOf(t[i + 1]) - (b[2] + b[3]) / 2) / s]);
  return (kept[id] = o);
}
function trace(c, k) {
  c.beginPath();
  SHAPE[k].d.forEach(q => { if (q[0] === 'M') c.moveTo(q[1], q[2]); else if (q[0] === 'L') c.lineTo(q[1], q[2]); else if (q[0] === 'C') c.bezierCurveTo(q[1], q[2], q[3], q[4], q[5], q[6]); else c.closePath(); });
}
module.exports = { SHAPE, dots, trace };
