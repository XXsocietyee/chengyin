// 停着第 1、30、300 格 对 同一刻整屏重画，逐点比；停前最后一格；每格耗时。node rest.js <仓库根> <外观,外观> [dpr] [放图的目录]，SIZE=320x568 NAME=九站 LEVEL=1
const path=require('path'),fs=require('fs'),[,,root,looks,dpr='2',out]=process.argv;process.env.ROOT=root;
const {launch}=require('../chengyinhub-xcx/tests/playrun/passport-full/all/kit.js');
(async()=>{const k=await launch();await Promise.all(looks.split(',').map(async look=>{const {p}=await k.open({look,name:process.env.NAME||'九站',dpr:+dpr,size:(process.env.SIZE||'390x844').split('x').map(Number)});
 const r=await p.evaluate(async({save,level})=>{window.LEVEL=level;const g=gl,w=g.drawingBufferWidth,h=g.drawingBufferHeight,read=()=>{const d=new Uint8Array(w*h*4);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,d);return d},R=[],pics=[];
  const png=d=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),m=x.createImageData(w,h);for(let y=0;y<h;y++)m.data.set(d.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);for(let i=3;i<m.data.length;i+=4)m.data[i]=255;x.putImageData(m,0,0);return c.toDataURL()};
  // 硬边：整屏那张里，上下左右两个点之内亮度差 >=18
  const cmp=(a,b,E)=>{let mx=0,n2=0,n8=0,e2=0,e=0,emx=0,s=0;for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){const q=(y*w+x)*4,L=i=>E[i]+E[i+1]+E[i+2],d=Math.max(Math.abs(a[q]-b[q]),Math.abs(a[q+1]-b[q+1]),Math.abs(a[q+2]-b[q+2]));s+=d;mx=Math.max(mx,d);if(d>2)n2++;if(d>8)n8++;if(Math.abs(L(q-8)-L(q+8))>54||Math.abs(L(q-w*8)-L(q+w*8))>54){e++;emx=Math.max(emx,d);if(d>2)e2++}}return {最大:mx,'>2':n2,'>8':n8,硬边点:e,'硬边>2':e2,硬边最大:emx,均:+(s/w/h).toFixed(3)}};
  for(const [name,C,draw]of [['等盖章',5600+600,c=>book.scene('pass',5600,c)],['清点',14480,c=>go(book.sheets?book.sheets+1:1,{clock:c})]]){
   if(window.LEVEL)book.level=window.LEVEL;if(name==='清点'){const n=book.sheets+1;for(const j of[n-1,n])await fetchSheet(j)}
   book.calm&&book.calm(null);let c=C;draw(c-16);const last=read();const T=[];
   for(let f=1;f<=(window.LAST||300);f++){const t=performance.now();book.calm(()=>draw(c),c);if(f>290){g.finish();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));T.push(performance.now()-t)}
    if(f===1||f===30||f===300){const a=read();
     if(f>4||1){book.calm(null);draw(c);const b=read();R.push([name,f,JSON.stringify(cmp(a,b,b))]);if(f===30)R.push([name,'对停前',JSON.stringify(cmp(a,last,last))]);if(save&&f===30)pics.push([name,png(a),png(b)]);
      if(f<300)for(let i=0;i<5;i++)book.calm(()=>draw(c),c)}}
    c+=16}
   book.calm(null);const U=[];for(let i=0;i<10;i++){const t=performance.now();draw(c+i);g.finish();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4));U.push(performance.now()-t)}
   const med=a=>+a.sort((x,y)=>x-y)[a.length>>1].toFixed(1);R.push([name,'停着一格',med(T),'整屏一格',med(U),'错',g.getError()])}
  return {R,pics}},{save:!!out,level:+process.env.LEVEL||0});
 console.log(look+'\n'+r.R.map(x=>x.join(' ')).join('\n'));if(out)for(const[n,a,b]of r.pics){fs.writeFileSync(path.join(out,`${look}-${n}-停.png`),Buffer.from(a.split(',')[1],'base64'));fs.writeFileSync(path.join(out,`${look}-${n}-动.png`),Buffer.from(b.split(',')[1],'base64'))}
 await p.close()}));await k.close();if(k.errs.length)console.log([...new Set(k.errs)].join('\n').slice(0,900))})().catch(e=>{console.error(e);process.exit(1)});
