/* 骰子在地上的影子和它照出来的光。贴着地一圈死黑，离了地跟高度走：越高越大、越淡、边越散，顺着光挪开。
   数只有一份，在 run-duel/engine/thud.js 的 shade；和网页 die.js 的 GF 同一条。材质那几份（shader、skin、digits、glyph）不碰。 */
'use strict';
const { shade } = require('../../run-duel/engine/thud.js');
const DIR = { paper: [0.93, 0.37], stardust: [0.96, -0.28], survival: [-0.41, 0.91], cyber: [0.87, -0.5] };   // 影子往哪边倒：x 向右，z 朝着人。和 scene-pic/scene.js 的 sun 同向（那边 d 是往远处）
const GF = 'precision highp float;varying vec2 p;uniform float k,y,so,lt,op;uniform vec3 c,s;uniform vec4 sv;uniform vec2 sw;void main(){float r=length(p);if(r>6.)discard;float sh=max(so*(exp(-r*r/.62)*.75+exp(-r*r/1.5)*.35),min(1.,so*1.9)*exp(-pow(r/.82,5.)))*sw.y;sh=max(sh,min(.85,so*1.7)*sv.w*(1.-smoothstep(1.-sw.x,1.+sw.x,length(p-sv.xy)/(.86*sv.z)))*smoothstep(6.,4.6,r));float z=.75+y,l=z/pow(z*z+r*r,1.5)*.66*smoothstep(4.,1.6,r)*(.25+.75*smoothstep(.45,1.15,r))*k;gl_FragColor=vec4(s*sh+c*l,clamp(sh+l*lt,0.,1.))*op;}';
/* y：离地几个半径 */
const cast = (y, look) => { const S = shade(y / 2), d = DIR[look] || DIR.stardust; return { sv: [d[0] * S.off, d[1] * S.off, S.size, S.ink], sw: [S.soft, S.core] }; };
module.exports = { GF, DIR, cast };
