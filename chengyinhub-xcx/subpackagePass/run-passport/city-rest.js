// 城市停着时的石板：满分辨率，和 city-bg.js 那一段算出来一样，只是把不动的先烘好、把很糊的先算成小的。不碰 wx。
// 书和桌面一遍合好的那种画法（E.one），桌面亮过头的地方先乘影子再截；分两遍画的先截再乘
// 倒影横着晃多少只看高低，一行算一次；光的明暗、砖缝里走的光都很糊，画成 3 个像素一格的小图，最外一圈正好压在屏边上；砖缝在哪不动，存在石板那张的透明层里
const { BN } = require('./city-bg.js');
const { kit, FLAT } = require('./rest-kit.js');
const SOFT = `precision highp float;varying vec2 v;uniform float uT_;uniform vec2 uR;uniform vec2 uN;${BN}
void main(){vec2 x=(gl_FragCoord.xy-.5)/(uN-1.);x.y=1.-x.y;x*=uR;float T=uT_;gl_FragColor=vec4((bn(vec2(x.x*.018,x.y*.013-T*.42))*.75+bn(vec2(x.x*.05+9.,x.y*.045-T*1.1))*.45)/1.2,bn(vec2(x.x*.011+x.y*.004,x.y*.014-T*.50)),0.,1.);}`;
const GAP = `precision highp float;varying vec2 v;uniform sampler2D uT;uniform vec2 uR;float s(vec2 o){return dot(texture2D(uT,v+o/uR).rgb,vec3(.33));}
void main(){gl_FragColor=vec4(0.,0.,0.,smoothstep(.006,.030,.25*(s(vec2(2.6,0.))+s(vec2(-2.6,0.))+s(vec2(0.,2.6))+s(vec2(0.,-2.6)))-s(vec2(0.))));}`;
// 屏上每一行往旁边挪多少，一行一个点，拆成两个字节存才够细
const SHIFT = `precision highp float;uniform float uT_;uniform vec2 uR;uniform float uH_;${BN}
void main(){float y=(1.-gl_FragCoord.y/uH_)*uR.y,o=((bn(vec2(y*.030-uT_*.85,2.))-.5)*15.+(bn(vec2(y*.085-uT_*1.7,7.))-.5)*3.+10.)/20.*255.;gl_FragColor=vec4(floor(o)/255.,fract(o),0.,1.);}`;
const REST = `precision highp float;varying vec2 v;uniform sampler2D uT;uniform sampler2D uI;uniform vec2 uR;uniform sampler2D uG;uniform sampler2D uH;uniform float uOn;uniform float uK;uniform vec2 uN;
float sat(vec3 c){return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));}
void main(){vec4 f=texture2D(uH,v);if(f.a>.996){gl_FragColor=vec4(f.rgb,1.);return;}vec2 u=vec2(v.x,1.-v.y),w=texture2D(uI,vec2(.5,v.y)).rg;vec4 c=texture2D(uT,u);vec3 d=texture2D(uT,u+vec2(((w.x*255.+w.y)/255.*20.-10.)/uR.x,0.)).rgb;vec2 s=texture2D(uG,(v*(uN-1.)+.5)/uN).rg;float k=smoothstep(.035,.16,max(sat(c.rgb),sat(d)));
vec3 e=mix(c.rgb,d,k)*mix(1.,.52+1.14*s.x,k)+mix(vec3(.78,.86,.16),vec3(.10,.82,.90),smoothstep(.18,.55,v.x))*c.a*uOn*pow(s.y,2.5)*1.54;gl_FragColor=vec4(f.rgb+min(e,uK)*(1.-f.a),1.);}`;

/* E 是 city-gl.js 的 engine。回 desk(钟, 衣服)，给 calm.js 用；off() 放掉自己那几样 */
function rest(E, { sw, sh }) {
  const { g, bind } = E, dim = [Math.ceil(sw / 3) + 1, Math.ceil(sh / 3) + 1];
  const K = kit(g), uR = [sw, sh], soft = K.make(FLAT, SOFT), sway = K.make(FLAT, SHIFT), full = K.make(FLAT, REST), tall = K.size[1], line = K.box(1, tall, g.NEAREST); K.tuck(E.desk, GAP, { uR });
  const small = K.box(...dim); let drawn = -1;
  return {
    desk(clk, coat) {
      const T = clk / 1000 % 3600; if (drawn !== T) { K.aside(small, ...dim, () => K.run(soft, { uT_: T, uR, uN: dim })); K.aside(line, 1, tall, () => K.run(sway, { uT_: T, uR, uH_: tall })); drawn = T; }
      bind(0, E.desk); bind(7, small); bind(1, line); bind(6, coat || E.none); K.run(full, { uR, uN: dim, uOn: E.light < 2.5 ? 1 : 0, uK: E.one ? 9 : 1 }); bind(6, E.soft); bind(1, E.fixed[0]); return !!coat;
    },
    off: K.off,
  };
}

module.exports = { rest };
