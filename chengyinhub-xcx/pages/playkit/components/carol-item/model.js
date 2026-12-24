'use strict';
// CYM1: 原始三角面和法线，初始姿态预乘到模型上。16 字节顶点包括位置、明暗、法线、光泽与 UV。
// 数据不包含可执行内容。RGB565 图集直接传显卡，带透明火焰的烛台用 RGBA8。
const vertex = `
attribute vec4 p,n;
attribute vec2 uv;
uniform vec4 q;
uniform float d;
varying vec3 normal;
varying vec4 mat;
vec3 turn(vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  vec3 x=turn(p.xyz);
  normal=turn(n.xyz);
  mat=vec4(uv*8.,p.w,n.w);
  gl_Position=vec4(4.705*x.xy,-.5*x.z,d-x.z);
}`;
const fragment = `
precision mediump float;
uniform sampler2D art;
varying vec3 normal;
varying vec4 mat;
void main(){
  vec4 c=texture2D(art,mat.xy);
  if(c.a<.02)discard;
  vec3 N=normalize(normal);
  float k=max(0.,dot(N,vec3(-.44,.58,.69)));
  float rim=max(0.,dot(N,vec3(.69,.41,-.6)));
  float spec=pow(max(0.,dot(N,vec3(-.24,.315,.918))),22.);
  vec3 light=vec3(.67)+vec3(.65,.56,.46)*k+vec3(.31,.4,.62)*rim;
  // 只有围巾织物 UV 跨越多次循环，末端红线落在较深的纱线带。
  float dye=step(1.,mat.y)*(1.-smoothstep(.43,.72,mat.z));
  vec3 rgb=c.rgb*mat.z*light*mix(vec3(1.),vec3(1.55,.5,.47),dye)+(.1+.4*mat.w)*spec;
  vec3 high=max(rgb-.81,0.);
  rgb=min(rgb,vec3(.81))+high/(1.+5.*high);
  if(mat.w<0.)rgb=c.rgb;
  gl_FragColor=vec4(rgb*c.a,c.a);
}`;

// 屏幕空间增量左乘，不受水平角度或仰角限制。
function rotate([a,b,c,d], x, y) {
  const s = Math.sin(x/2), t = Math.cos(x/2), u = Math.sin(y/2), v = Math.cos(y/2);
  const i=t*a+s*c, j=t*b+s*d, k=t*c-s*a, l=t*d-s*b;
  return [v*i+u*l,v*j-u*k,v*k+u*j,v*l-u*i];
}

function create(canvas, width, data, fallback) {
  const h = new Uint16Array(data, 0, 8);
  const w=h[3], height=h[4], rgba=h[5]===4, count=h[6]+65536*h[7];
  const start=16+16*h[2], offset=start+2*count;
  if (h[0]!==0x5943 || h[1]!==0x314d || !h[2] || !count || count%3 || !w || !height ||
      data.byteLength!==offset+w*height*(rgba?4:2)) throw Error('CYM1');
  const indices=new Uint16Array(data,start,count);
  let solid=count;
  if (rgba) {
    // 透明外焰不能先写入深度挡住内焰和光晕；透明三角面由打包器排在末尾。
    const attr=new Int8Array(data,16,start-16);
    while (solid && attr[16*indices[solid-1]+11]<0) solid-=3;
  }
  canvas.width = canvas.height = Math.min(900, Math.ceil(width*2));
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
  const prog=gl.createProgram(), tex=gl.createTexture(), vb=gl.createBuffer(), ib=gl.createBuffer();
  let frame, dead=false, prev, speed, rot=[0,0,0,1], zoom=1;
  const shader = (type, source) => {
    const s=gl.createShader(type);
    gl.shaderSource(s,source); gl.compileShader(s); gl.attachShader(prog,s); gl.deleteShader(s);
  };
  function stop() {
    if (frame) canvas.cancelAnimationFrame(frame);
    frame=speed=null;
  }
  // gone:组件拆了,画布不会再用,画笔也还掉(同一块画布再要,拿到的还是还掉的那支)
  function close(gone) {
    dead=true; stop();
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.useProgram(null); gl.deleteProgram(prog); gl.deleteTexture(tex);
    gl.deleteBuffer(vb); gl.deleteBuffer(ib);
    if (gone) { const x=gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    canvas.width = canvas.height = 1;
  }
  let q, d;
  function draw() {
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform4fv(q,rot);
    gl.uniform1f(d,5.39/zoom);
    gl.drawElements(gl.TRIANGLES,solid,gl.UNSIGNED_SHORT,0);
    if (solid<count) {
      gl.depthMask(false);
      gl.drawElements(gl.TRIANGLES,count-solid,gl.UNSIGNED_SHORT,solid*2);
      gl.depthMask(true);
    }
    if (gl.getError() || gl.isContextLost()) throw Error('WebGL');
  }
  try {
    shader(gl.VERTEX_SHADER,vertex); shader(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw Error('shader');
    gl.useProgram(prog);
    q=gl.getUniformLocation(prog,'q'); d=gl.getUniformLocation(prog,'d');
    gl.bindBuffer(gl.ARRAY_BUFFER,vb);
    gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(data,16,start-16),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    for (const [name,n,type,at] of [['p',4,gl.SHORT,0],['n',4,gl.BYTE,8],['uv',2,gl.UNSIGNED_SHORT,12]]) {
      const loc=gl.getAttribLocation(prog,name);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,n,type,true,16,at);
    }
    gl.bindTexture(gl.TEXTURE_2D,tex);
    const mode=rgba?gl.RGBA:gl.RGB;
    gl.texImage2D(gl.TEXTURE_2D,0,mode,w,height,0,mode,rgba?gl.UNSIGNED_BYTE:gl.UNSIGNED_SHORT_5_6_5,
      rgba?new Uint8Array(data,offset):new Uint16Array(data,offset));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    // 毛线纹样沿围巾连续重复，其余图集不循环
    if (w!==512 || height!==512) for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0,0,canvas.width,canvas.height);
    draw();
  } catch (e) { close(); throw e; }

  function paint() {
    try { draw(); } catch (e) { fallback(); }
  }
  function glide() {
    if (dead || !speed) return;
    const now=Date.now(), dt=Math.min(50,now-prev.time);
    prev.time=now;
    rot=rotate(rot,speed[0]*dt,speed[1]*dt);
    speed=speed.map(n=>n*Math.exp(-dt/550));
    if (Math.abs(speed[0])+Math.abs(speed[1])>.00003) frame=canvas.requestAnimationFrame(glide);
    paint();
  }
  function touch(e, move, release) {
    if (dead) return;
    const [a,b]=e.touches || [], time=Date.now();
    if (!a && release && speed && time-prev.time<120) {
      prev.time=time;
      frame=canvas.requestAnimationFrame(glide);
      return;
    }
    stop();
    if (!a) { prev=null; return; }
    const x=a.clientX, y=a.clientY, span=b?Math.hypot(x-b.clientX,y-b.clientY):0;
    if (move && prev) {
      if (span && prev.span) zoom=Math.min(2.8,Math.max(.6,zoom*span/prev.span));
      else if (!span && !prev.span) {
        const k=3.8/Math.max(200,width), dx=(x-prev.x)*k, dy=(y-prev.y)*k;
        rot=rotate(rot,dx,dy);
        speed=[dx,dy].map(v=>v/Math.max(8,time-prev.time));
      }
      paint();
    }
    prev={x,y,span,time};
  }
  return {touch,close};
}

module.exports={create};
