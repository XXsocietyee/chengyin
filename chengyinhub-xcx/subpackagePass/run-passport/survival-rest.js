// 末世停着时的铁皮：满分辨率。会动的只有往下走的水珠，别的一个点都不变，所以先画一张没有水珠的，之后每格铺这一张，再把水珠一颗一颗补上去。
// 每颗按 survival-bg.js 的 run 算出在哪，只画它自己和那道水痕那么大一块；没有水的点一算出来就扔。算水的还是原来那一段。不碰 wx
const { LIB } = require('./print-gl.js');
const BG = require('./survival-bg.js');
const { kit, FLAT } = require('./rest-kit.js');
const HASH = BG.split('\n')[1];
// a：左右哪边、从水痕的头到水珠的底走到几成；b：这一颗在第几列第几格。uL：一格多宽、第几种、钟快多少；uO_：从哪错开。
// 歪歪扭扭的那条中线和 run 里一样算，两边各留一点余地
const VS = `precision highp float;attribute vec2 a;attribute vec2 b;varying vec2 v;uniform vec2 uR;uniform float uAt;uniform vec3 uL;uniform vec2 uO_;${HASH}
void main(){float s=uL.x,T=uAt*uL.z,h=bh(vec2(b.x,uL.y)),v0=T*(.22+.34*h);v0+=.16*sin(v0*7.+h*20.);float u=h*9.-v0,j=floor(uO_.y/s/3.6+u)+b.y,n=bh(vec2(b.x,j)+uL.y*3.),r=.075+.060*fract(n*17.);
float d=mix(-2.32,r*1.2,a.y),y=(j-u+.72)*3.6+d,x=(n-.76)*1.3+.05*sin(y*2.1+n*30.)+.03*sin(y*5.3),w=d>-r*2.6?r+.03:r*.442+.03;
vec2 p=vec2(b.x+clamp(.5+x+a.x*w,0.,1.),y)*s-uO_;v=vec2(p.x/uR.x,1.-p.y/uR.y);gl_Position=n<.52?vec4(2.,2.,0.,1.):vec4(v*2.-1.,0.,1.);}`;
// run、wet、leaf 那些照用；灯和影子不用算，已经烘在 uG 里，记成四分之一
const FS = `precision highp float;varying vec2 v;uniform sampler2D uT;uniform sampler2D uG;uniform sampler2D uH;uniform vec4 uB;uniform float uLt;uniform float uLo;uniform float uS_;vec3 vP;${LIB.match(/const vec3 L=[^;]*;/)[0]}` + BG + `
void main(){vP=vec3(0.);vec2 q=vec2(v.x,1.-v.y),y=q*uBr.xy;float T=uBg.z;if((uS_>.5?run(y+vec2(23.,90.),T*1.25,49.,8.):run(y,T,74.,3.)).z<=0.)discard;vec4 f=uLo>.5?vec4(0.):texture2D(uH,v);if(f.a>.996)discard;
vec3 l=texture2D(uG,v).rgb*4.,c=min(bg(q)*l,1.);if(uLo<.5){dry=1.;c=f.rgb+(c-min(bg(q)*l,1.))*(1.-f.a);}gl_FragColor=vec4(c,1.);}`;
const CUTS = [0, .14, .28, .42, .56, .70, .81, .82, 1]; // 一道水痕切几段，最后一段是水珠
const LAYERS = [[74, 3, 1, 0, 0], [49, 8, 1.25, 23, 90]];

/* E 是书的显卡那一份；last() 这一刻桌面的摆法 [网格, 数, 是不是轻一档]；draw(网格, 数) 照原样画桌面；low 是轻一档那张小的 {R, t}，先画它再铺满 */
function rest(E, { sw, sh }, last, draw, low) {
  const { g } = E, cells = [], spans = LAYERS.map(([s, , , x, y]) => { const from = cells.length / 4, cols = Math.ceil((sw + x) / s) + 1, rows = Math.ceil((sh + y) / s / 3.6) + 2; for (let i = 0; i < cols; i += 1) for (let j = 0; j < rows; j += 1) CUTS.forEach((c, n) => { if (n) [[-1, 0], [1, 0], [-1, 1], [-1, 1], [1, 0], [1, 1]].forEach(([p, q]) => cells.push(p, q ? c : CUTS[n - 1], i, j)); }); return [from, cells.length / 4 - from]; });
  const K = kit(g), drop = K.make(VS, FS), copy = K.make(FLAT, 'precision highp float;varying vec2 v;uniform sampler2D uT;void main(){gl_FragColor=texture2D(uT,v);}'), half = K.size.map((v) => Math.ceil(v / 2)), light = K.box(...half), buf = g.createBuffer(); let still = null, dry = false;
  g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, new Float32Array(cells), g.STATIC_DRAW);
  const uni = (clk, w) => { const [m, u] = last(); return [m, { ...u, uBg: [u.uBg[0], u.uBg[1], clk / 1000 % 3600, w] }]; };
  const plain = (clk) => { const [m, u] = uni(clk, dry ? 2 : 1); if (!last()[2]) { draw(m, u); return; } const { R, t } = low(); K.aside(t, ...R, () => draw(m, { ...u, uZ: R })); K.bind(0, t); K.run(copy, {}); };
  const drops = (clk, coat) => {
    const [, u] = uni(clk, 1); K.bind(0, E.desk); K.bind(7, light); K.bind(6, coat || null); g.disable(g.CULL_FACE); g.useProgram(drop.p); K.set(drop, { uBg: u.uBg, uBr: u.uBr, uLt: u.uLt, uLo: coat ? 0 : 1, uAt: u.uBg[2], uR: [sw, sh] });
    g.bindBuffer(g.ARRAY_BUFFER, buf); g.enableVertexAttribArray(0); g.enableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 16, 0); g.vertexAttribPointer(1, 2, g.FLOAT, false, 16, 8);
    LAYERS.forEach(([s, k, fast, x, y], i) => { if (i && u.uLt > .5) return; K.set(drop, { uL: [s, k, fast], uO_: [x, y], uS_: i }); g.drawArrays(g.TRIANGLES, ...spans[i]); });
  };
  return {
    ready() { const [m, u] = uni(0, 3); K.aside(light, ...half, (R) => draw(m, { ...u, uZ: R })); },
    desk: plain,
    // 停住第三格：没有水珠的那张抄好，以后只补水珠。轻一档的小图也留一张没有水珠的
    settle(clk, { coat, show, lay, grab, keep }) {
      dry = true; try { show(clk); } finally { dry = false; }
      if (!last()[2]) { grab(); keep(); return (t) => { lay(coat); drops(t, coat); }; }
      const { R, t } = low(); if (!still) still = K.box(...R); K.aside(still, ...R, () => { K.bind(0, t); K.run(copy, {}); });
      return (c) => { K.aside(t, ...R, () => { K.bind(0, still); K.run(copy, {}); drops(c); }); K.bind(0, t); K.run(copy, {}); lay(coat, true); };
    },
    off() { K.off(); g.deleteBuffer(buf); },
  };
}

module.exports = { rest };
