/* 选择的五种玩法共用。字面统一成几何粗黑体，不用宋体、书法体；减少动态时没有进场，init 里就要知道 */
JN.face = function (g) { var S = g.S; g.skip = g.x.rm || !g.end.length ? 1 : 0; if (!g.lo && S.mat === 'paper') { S.ff = 'Futura,"Avenir Next","Century Gothic","PingFang SC","Noto Sans SC",sans-serif'; S.w = 700; } return S; };
