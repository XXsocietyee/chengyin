/* 换页那一下的盖布：一张湿透的票背面从镜头前掠过去，HAND 那一刻正好盖满。
   前半最后一格、盖布、后半第一格都是 draw(HAND)，所以三张是同一张。纸的颜色、棱、水渍、毛边用的就是撕纸那几张底图。 */
const {prog, quad} = require('./survival-gl.js'), {HAND, WET} = require('./survival-time.js');
const VS = 'attribute vec2 aP;void main(){gl_Position=vec4(aP,0.,1.);}';
const FS = `precision highp float;uniform vec2 uPg,uAt;uniform vec3 uK;uniform sampler2D uN,uCr,uSh,uWt,uRg;
void main(){vec2 px=vec2(gl_FragCoord.x,uPg.y*uK.x-gl_FragCoord.y)/uK.x,q=px-uAt,D=vec2(-.86,.51);
/* 两头是撕口：纸芯一条白边，支着短纤维 */float s=dot(q-uPg*.5,D),c=dot(q,vec2(D.y,-D.x));vec4 e1=texture2D(uN,vec2(c*.0021,.31)),e2=texture2D(uN,vec2(c*.013,s*.004));float d=uK.y-abs(s)+(e1.r-.5)*74.+(e2.g-.5)*16.,fb=texture2D(uN,vec2(c*.075,s*.018)).g*.55;float al=smoothstep(-.6,.9,d+max(fb-.2,0.)*22.);if(al<=0.)discard;
/* 底图顺着撕口铺一张，不重复、不对折：u 沿撕口，v 沿走的方向 */vec2 C=vec2(D.y,-D.x),g=vec2(dot(q-uPg*.5,C)/uK.z+.5,s/(uK.y*2.24)+.5);vec4 n1=texture2D(uN,q*.021),n2=texture2D(uN,q*.13),n3=texture2D(uN,vec2(dot(q,vec2(.94,.34))*.011,dot(q,vec2(-.34,.94))*.075));vec3 w=texture2D(uWt,g).rgb;float wa=smoothstep(.95,.45,w.r);
vec2 f=(texture2D(uCr,g).rg*255.-128.)/105.;f=(C*f.x+D*f.y)*2.1+(n1.rg-.5)*.14;vec4 sh=texture2D(uSh,g);vec3 N=normalize(vec3(-f*1.25,1.)),L=normalize(vec3(-.58,-.62,.56)),H=normalize(L+vec3(0.,0.,1.));float df=max(dot(N,L),0.)/.56,sp=pow(max(dot(N,H),0.),30.),rg=texture2D(uRg,g).r;
vec3 p=mix(vec3(.80,.765,.69),vec3(.66,.62,.55),wa)*.80*(.94+.09*n2.g+.05*n1.g);
/* 纤维：一缕缕顺着纸纹 */p*=.97+.08*smoothstep(.50,.75,n3.g);
/* 水渍：深一块，边上一圈更深 */p*=(1.-.13*wa)*(1.-.15*smoothstep(.15,.8,w.b));p=mix(p,vec3(.80,.77,.70),clamp(rg*.42,0.,1.)*(1.-wa*.35));
p*=(.42+.58*min(df,1.7))*mix(.72,1.,sh.g)*mix(.66,1.,sh.b);p+=vec3(.20,.22,.24)*sp*(.16+.5*wa)+vec3(.50,.53,.55)*rg*max(df-.35,0.)*.30;
float lip=1.-smoothstep(3.,9.+8.*n1.g,d);p=mix(p,vec3(.86,.83,.76)*(.80+.28*n2.g),lip);p*=.80;/* 雨夜里的光 */gl_FragColor=vec4(p*al,al);}`;
const make = G => { G.wet = prog(G, VS, FS, ['aP'], '湿纸'); };
/* 走到哪：掠进来、在 HAND 前后慢一拍、再掠出去。单位是整段要走的路 */
const slide = t => { const d = t - HAND, k = d < 0 ? HAND - WET[0] : WET[3] - HAND; return Math.sign(d) * (.86 * Math.pow(Math.min(1.4, Math.abs(d) / k), 1.9) + .14 * Math.min(1.4, Math.abs(d) / k)); };
const on = t => t > WET[0] && t < WET[3], full = t => t >= WET[1] && t <= WET[2];
function draw(G, t, wide) {
  if (!on(t)) return;
  const {gl, W, H} = G, u = G.wet.u, k = (wide || gl.drawingBufferWidth) / W, span = .86 * W + .51 * H, half = span * .5 + 150, far = (span + half * 2 + 150) / 2 * slide(t);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.useProgram(G.wet);
  [['uN', 0], ['uCr', 6], ['uSh', 7], ['uWt', 8], ['uRg', 12]].forEach(([n, i]) => gl.uniform1i(u[n], i)); gl.uniform2f(u.uPg, W, H); gl.uniform2f(u.uAt, -.86 * far, .51 * far); gl.uniform3f(u.uK, k, half, (.51 * W + .86 * H) * 1.04); quad(G);
}
module.exports = {make, draw, on, full, slide, VS, FS};
