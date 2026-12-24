/* 护照底下那张桌面会动。【book-scene】拿现在那张桌面当底图（只画一次），每帧在同一遍着色器里推它、照它，不另开画布、不加图。
   只认三件事：pass.land 落到桌上、home.shut 封面盖到底、home.breath 压出那口气；再加一个一直走的钟。减弱动态：钟不走、什么都不推，就是原来那张。
   BOOK_BG.desk(look, 桌面着色器) → 接好线的桌面着色器；BOOK_BG.uni({...}) → 每帧给它的数 */
const BOOK_BG = (() => {
  const HEAD = `
  uniform vec4 uBg;/* 落下以后几秒、盖到底以后几秒（没到是 -1）、钟、活不活 */uniform vec4 uBr;/* 屏宽、屏高、那口气走到哪 */uniform vec4 uFa;/* 书在半空：x、y、转了多少、离桌多高 */uniform vec4 uMp0;/* 地图那一屏：中心 x、放大、熄到哪、在不在 */uniform sampler2D uPl;
  float bh(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13+p.y);}
  float bn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(bh(i),bh(i+vec2(1.,0.)),f.x),mix(bh(i+vec2(0.,1.)),bh(i+1.),f.x),f.y);}
  /* 离合着的那本多远、往哪边是外面 */
  vec3 away(vec2 p){float r=uB.w+uB.z;vec2 b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5)-r,c=p-vec2(0.,(uB.y+uB.z)*.5),o=c-clamp(c,-b,b);float l=length(o);return vec3(l-r,o/max(l,1e-3));}
  /* 半空那本投下来的影子：越高越大、越淡、越偏；落到底就换成原来那一片 */
  float bgk(vec2 p,float k){if(uFa.w<=0.)return k;float z=uFa.w,h=uB.y+uB.z,c=cos(uFa.z),s=sin(uFa.z);vec2 q=p-uFa.xy-vec2(.723,.975)*z-vec2(0.,h*.5);q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);float r=9.+z*.13,m=.88/(1.+z*.0016)*span(q.x,uB.x+uB.z,r)*span(q.y,h*.5,r);return mix(m,max(k,m),smoothstep(12.,0.,z));}
  /* 被压出去的细东西：从书边往外飞、被空气拖慢、落下来躺住。每层一圈，每格一粒。返回亮度 */
  float specks(vec2 p,float t,float n,float reach,float up,float sz){float s=0.;vec2 c=p-vec2(0.,(uB.y+uB.z)*.5),b=vec2(uB.x+uB.z,(uB.y+uB.z)*.5);for(int j=0;j<6;j++){float J=float(j),v=.45+.13*J,air=min(t,1.5*up*v),z=max(0.,150.*up*v*air-100.*air*air);vec2 q=c+vec2(0.,z*.42);float a=atan(q.y,q.x)/6.28318*n+J*.37,R=length(q);for(int i=-1;i<2;i++){float id=floor(a)+float(i),w=mod(id,n),h=bh(vec2(w,J*7.+3.)),g=bh(vec2(w+31.,J*5.+1.)),th=(id+.2+.6*h-J*.37)/n*6.28318;vec2 d=vec2(cos(th),sin(th));float e=min(b.x/max(abs(d.x),1e-3),b.y/max(abs(d.y),1e-3)),D=e-3.+reach*(.18+.82*g*g)*v*(1.-exp(-t*3.4)),r=sz*(.55+.9*h*h);float l=length(q-d*D);s+=smoothstep(r+.55,r-.35,l)*(.35+.65*g)*step(.18,h);}}return s*smoothstep(0.,.05,t);}
  `;
  /* 一圈波：从书的边上往外走。x 推多少、y 这儿是上坡还是下坡、z 波走到这儿没有 */
  const WAVE = `vec3 wave(float d,float t,float sp,float amp,float dec){if(t<=0.||t>2.6)return vec3(0.);float r=t*sp*(1.-.12*t),w=20.+r*.20,x=(d-r+w*.6)/w,e=exp(-x*x)*exp(-t*dec)*smoothstep(-6.,10.,d+t*60.),a=(d-r)*.125;return vec3(sin(a)*e*amp,cos(a)*e,e);}`;
  const LOOK = {
    /* 星尘：石纹的银线像水面一样慢慢淌，光顺着线走；落下时从书边荡开一圈；合上时细尘被压出去，再落 */
    stardust: {code: WAVE + `
      vec3 bg(vec2 q){vec2 R=uBr.xy,x=q*R;float T=uBg.z;vec2 fl=vec2(bn(x*.0085+vec2(T*.13,3.)),bn(x*.0085+vec2(7.,-T*.11)))-.5+.4*(vec2(bn(x*.021+vec2(9.,T*.17)),bn(x*.021+vec2(-T*.15,2.)))-.5);vec3 a=away(vP.xy),w=wave(a.x,uBg.x,430.,4.6,1.5)+wave(a.x,uBg.y,300.,2.6,2.4)*.8;vec2 of=(fl*15.+a.yz*w.x)*uBg.w;
        vec3 c=texture2D(uT,q+of/R).rgb;float l=dot(c,vec3(.3,.5,.2)),ln=smoothstep(.17,.36,l),ph=bn(x*.0062+vec2(0.,T*.03))*11.+(x.x*.4+x.y)*.006-T*.62,g=pow(.5+.5*sin(ph),5.);
        c+=vec3(.62,.72,.98)*ln*(g*.22+w.z*1.25)*uBg.w;c*=1.+w.y*dot(a.yz,normalize(L.xy))*.46*uBg.w;/* 波峰上那一线冷光 */c+=vec3(.46,.53,.72)*pow(max(w.y,0.),4.)*.085*uBg.w;return c;}
      vec3 bgd(vec3 c){float t=uBg.y;if(t<=0.||t>2.2||uBg.w<=0.)return c;vec3 a=away(vP.xy);if(a.x<-3.||a.x>270.)return c;/* 书底下、飞不到的地方不算 */float s=specks(vP.xy,t,120.,250.,1.,.95),f=1.-smoothstep(.95,2.1,t);float r=150.*(1.-exp(-t*3.)),p=exp(-pow((a.x-r*.7)/(16.+r*.55),2.))*step(0.,a.x)*exp(-t*3.2)*smoothstep(0.,.06,t)*(.35+.9*bn(vP.xy*.03+vec2(0.,-t*2.)));return c+vec3(.80,.86,1.)*(s*f*.66+p*.17);}`},
  };
  /* 地图那一屏的灯一片片熄，桌面从底下透上来 */
  const MAP = `vec3 bgmap(vec3 c,vec2 q){if(uMp0.w<=0.)return c;float m=uMp0.z;vec2 u=(q-.5)*(1.-.05*m)+.5;vec3 p=texture2D(uPl,vec2((u.x-.5)/uMp0.y+uMp0.x,u.y)).rgb;float l=dot(p,vec3(.3,.5,.2)),th=bn(q*uBr.xy*.018)*.6+bn(q*uBr.xy*.06+5.)*.25+.25*l,k=1.-smoothstep(th*.55,th*.55+.42,m);return p*k+c*smoothstep(.12,.9,m)*(1.-k*.75*(1.-m));}`;
  function desk(look, fs) { const k = LOOK[look]; if (!k) return fs; const i = fs.indexOf('void main(){'), j = fs.indexOf('uniform float uDk;'), at = j >= 0 && j < i ? j : i; let s = fs.slice(0, at) + HEAD + (fs.includes('uniform mat3 uM') || !/uM\b/.test(k.code) ? '' : 'uniform mat3 uM;') + k.code + MAP + fs.slice(at);
    s = s.replace(/texture2D\(uT,(q|vec2\(gl_FragCoord\.x\/uZ\.x,1\.-gl_FragCoord\.y\/uZ\.y\))\)\.rgb/, (_, q) => `bg(${q})`); if (!s.includes('=bg(')) throw new Error('book-bg 接不上底图');
const S_ = /c\*=mix\(vec3\(1\.\),(vec3\([^)]*\)),k\);/; if (!S_.test(s)) throw new Error('book-bg 接不上影子'); return s.replace(S_, (_, v) => `k=bgk(vP.xy,k);c=bgmap(c,vec2(gl_FragCoord.x/uZ.x,1.-gl_FragCoord.y/uZ.y));c*=mix(vec3(1.),${v},k);c=bgd(c);`); }
  /* o：{land, shut 过了多少毫秒，没到不写；br 那口气 0～1；clk 钟（毫秒）；still 减弱动态；fall [x, y, 弧度, 高]；map [中心 x, 放大, 熄到哪]} */
  const uni = o => ({uBg: [o.land == null ? -1 : o.land / 1000, o.shut == null ? -1 : o.shut / 1000, (o.still ? 0 : o.clk || 0) / 1000 % 3600, o.still ? 0 : 1], uBr: [ph().offsetWidth, ph().offsetHeight, o.br || 0, 0], uFa: o.fall || [0, 0, 0, 0], uMp0: o.map ? [...o.map, 1] : [0, 1, 1, 0]});
  /* 从半空落下来：先有影子（影子一直在它要落的地方，越来越小、越来越实），再看见书，越落越快，碰到桌面顿一下。返回 [x, y, 弧度, 高] */
  const drop = t => { const {shade, land} = BOOK_T.pass, u = Math.max(0, Math.min(1, (t - shade) / (land - shade))), v = 1 - u * u, g = t - land, b = g > 0 && g < 90 ? 4.5 * Math.sin(g / 90 * Math.PI) : 0; return [-250 * v, -500 * v, -.16 * v + (g > 0 ? .006 * Math.exp(-g / 40) * Math.sin(g / 14) : 0), g > 0 ? b : 600 * v]; };
  return {desk, uni, drop, LOOK, HEAD, WAVE};
})();
