// 纸本停着时的绒布：满分辨率，和 paper-bg.js、paper-gl.js 那一段算出来一样。不动的先烘好：绒面的细纹存在绒布那张的透明层里，书的影子画成小一半的一张。
// 每个点只剩取三次图、算一道慢慢扫过的光。不碰 wx
const { BN } = require('./paper-bg.js');
const { kit, FLAT } = require('./rest-kit.js');
const NAP = `precision highp float;varying vec2 v;uniform vec2 uR;${BN}
void main(){vec2 x=v*uR;gl_FragColor=vec4(0.,0.,0.,bn(x*vec2(.9,.16))*.5+bn(x*vec2(.23,1.1)+7.)*.5);}`;
const REST = `precision highp float;varying vec2 v;uniform sampler2D uT;uniform sampler2D uG;uniform sampler2D uH;uniform float uAt;uniform float uOn;
void main(){vec4 f=texture2D(uH,v);if(f.a>.996){gl_FragColor=vec4(f.rgb,1.);return;}vec2 q=vec2(v.x,1.-v.y);vec4 c=texture2D(uT,q);float b=dot(q,vec2(.82,.40))-uAt;c.rgb*=1.+uOn*(exp(-b*b/.045)*(.22+.20*c.a)-.05);
c.rgb*=mix(vec3(1.),vec3(.20,.10,.22),texture2D(uG,v).r);gl_FragColor=vec4(f.rgb+min(c.rgb,1.)*(1.-f.a),1.);}`;

/* E 是书的显卡那一份；last() 这一刻桌面的摆法 [网格, 数, 贴图]；draw 照原样画桌面 */
function rest(E, { sw, sh }, last, draw) {
  const { g } = E, K = kit(g), q = K.make(FLAT, REST), half = K.size.map((v) => Math.ceil(v / 2)), shade = K.box(...half), none = K.box(1, 1); K.tuck(E.desk, NAP, { uR: [sw, sh] }); K.aside(none, 1, 1, () => { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); });
  return {
    ready() { const [m, u, t] = last(); K.aside(shade, ...half, (R) => draw('desk', m, { ...u, uBg: [...u.uBg.slice(0, 3), 2], uZ: R }, t)); },
    desk(clk, coat) { const [, u] = last(), T = clk / 1000 % 3600; K.bind(0, E.desk); K.bind(7, shade); K.bind(6, coat || none); K.run(q, { uAt: .55 + .62 * Math.sin(T * .70 - 1.9), uOn: u.uBr[2] > 2.5 ? 0 : 1 }); return !!coat; },
    off: K.off,
  };
}

module.exports = { rest };
