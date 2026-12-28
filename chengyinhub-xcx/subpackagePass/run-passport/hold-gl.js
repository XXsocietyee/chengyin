// 拿在手里的那一样怎么画：底下的书先抄成一张、压暗，揭走的地方留浅印，影子，再是有正反两面的一片。画在书那块画布上，不碰 wx。
// 着色器和格子开书的时候备好（warm 真画一次），拿起来那一下只传两张图。用完把借走的状态还回去
const EYE = 1250, N = 1024; // 眼睛多远；图一律 N 见方，缩得小也不闪
const VS = `attribute vec2 a;uniform vec4 uAt;uniform vec2 uSc;uniform mat3 uR;varying vec2 v;void main(){v=a;vec3 p=uR*vec3((a-.5)*uAt.zw,0.);float w=1.-p.z/${EYE}.;gl_Position=vec4((uAt.xy*w+p.xy)*uSc,0.,w);}`;
// uM：0 抄下来的书，1 浅印，2 影子，3 东西。uG 图往外放大几倍（影子要）。uB 白边占宽、高几成，uWin 图露出几成
const FS = `precision highp float;varying vec2 v;uniform sampler2D uT;uniform float uM,uA,uBk,uG;uniform vec2 uB,uWin,uGl,uTl;uniform vec3 uC;
void main(){vec2 u=(v-.5)*uG+.5;
if(uM<.5){vec3 c=texture2D(uT,vec2(v.x,1.-v.y)).rgb;float r=length((v-vec2(.5,.41))/vec2(.7,.4));gl_FragColor=vec4(c*(1.-uA*.66)*(1.-uA*.34*clamp(r,0.,1.)),1.);return;}
if(uM<1.5){float k=texture2D(uT,u).a*uA;gl_FragColor=vec4(uC*k,k);return;}
if(uM<2.5){float k=0.;for(int i=0;i<4;i++){float f=float(i)*1.571+.6;k+=texture2D(uT,clamp(u+vec2(cos(f),sin(f))*.03,0.,1.),4.5).a;}vec2 e=smoothstep(vec2(.0),vec2(.1),u)*smoothstep(vec2(.0),vec2(.1),1.-u);k*=.25*e.x*e.y*uA;gl_FragColor=vec4(uC*k,k);return;}
if(uBk>.5)u.x=1.-u.x;vec4 c;vec2 q=(u-uB)/(1.-2.*uB);
if(uB.x>0.&&(q.x<0.||q.y<0.||q.x>1.||q.y>1.))c=vec4(uC,1.);else{c=texture2D(uT,.5+(q-.5)*uWin);}
float d=.94+.16*uTl.y-.10*abs(uTl.x),s=(v.x*.8+v.y*.6)-.7+uTl.x*1.5+uTl.y*.6,g=exp(-(s/uGl.y)*(s/uGl.y))*uGl.x+exp(-((s-uGl.y*2.2)/(uGl.y*.4))*((s-uGl.y*2.2)/(uGl.y*.4)))*uGl.x*.5;
c.rgb=c.rgb*d+g*c.a*(1.-c.rgb*.4);gl_FragColor=vec4(min(c.rgb,vec3(c.a)),c.a)*uA;}`;

function createHoldGl(g, { sw, sh }) {
  const p = g.createProgram(), un = {}, made = [], ONE = [1, 0, 0, 0, 1, 0, 0, 0, 1]; let old = null;
  [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]].forEach(([type, src]) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); g.deleteShader(s); });
  g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`passport hold: ${g.getProgramInfoLog(p)}`);
  const buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
  ['uAt', 'uSc', 'uR', 'uT', 'uM', 'uA', 'uBk', 'uG', 'uB', 'uWin', 'uGl', 'uTl', 'uC'].forEach((n) => { un[n] = g.getUniformLocation(p, n); });
  const bare = (mip) => { const t = g.createTexture(); made.push(t); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); [[g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); return t; };
  const drop = (t) => { const i = made.indexOf(t); if (i >= 0) { made.splice(i, 1); g.deleteTexture(t); } };
  // at：[正中 x, 正中 y, 宽, 高]，从屏幕正中算，往下为正
  function quad(t, at, R, o) {
    const q = { uM: 3, uA: 1, uBk: 0, uG: 1, uB: [0, 0], uWin: [1, 1], uGl: [0, 1], uTl: [0, 0], uC: [0, 0, 0], ...o };
    g.bindTexture(g.TEXTURE_2D, t); g.uniform4fv(un.uAt, at); g.uniformMatrix3fv(un.uR, false, R || ONE); ['uM', 'uA', 'uBk', 'uG'].forEach((k) => g.uniform1f(un[k], q[k])); ['uB', 'uWin', 'uGl', 'uTl'].forEach((k) => g.uniform2fv(un[k], q[k])); g.uniform3fv(un.uC, q.uC); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
  const me = {
    N, quad, drop,
    // 借：记下别人的状态。还：放回去
    lend() { if (!old) old = [g.getParameter(g.ACTIVE_TEXTURE), g.getParameter(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL), g.getParameter(g.UNPACK_FLIP_Y_WEBGL)]; g.activeTexture(g.TEXTURE0); if (old.length < 4) old.push(g.getParameter(g.TEXTURE_BINDING_2D)); },
    // 揭起一半上传失败时，还没有 hold 对象可以调用 end。只归还这支画笔自建的贴图。
    back() { if (!old) return; made.splice(0).forEach((t) => g.deleteTexture(t)); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, old[3]); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, old[1]); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, old[2]); g.activeTexture(old[0]); old = null; },
    tex(canvas) { const t = bare(true); try { g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, canvas); g.generateMipmap(g.TEXTURE_2D); return t; } catch (e) { drop(t); throw e; } },
    // 把屏上这一格抄下来
    copy() { const t = bare(false); g.copyTexImage2D(g.TEXTURE_2D, 0, g.RGB, 0, 0, g.drawingBufferWidth, g.drawingBufferHeight, 0); return t; },
    ready() { g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight); g.disable(g.CULL_FACE); g.disable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.useProgram(p); g.activeTexture(g.TEXTURE0); g.uniform1i(un.uT, 0); g.uniform2fv(un.uSc, [2 / sw, -2 / sh]); g.bindBuffer(g.ARRAY_BUFFER, buf); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); },
    // 头一回真用上才现编：开书的时候先画一格看不见的
    warm() { me.lend(); const t = bare(false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); me.ready(); quad(t, [0, 0, 2, 2], null, { uA: 0 }); drop(t); me.back(); },
    off() { made.splice(0).forEach((t) => g.deleteTexture(t)); g.deleteBuffer(buf); g.deleteProgram(p); },
  };
  return me;
}
module.exports = { createHoldGl, N };
