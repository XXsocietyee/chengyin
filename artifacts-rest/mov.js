// node mov.js <root> <look>：动着的格子一张一个哈希
const [,,root,look]=process.argv;process.env.ROOT=root;const {launch}=require('../chengyinhub-xcx/tests/playrun/passport-full/all/kit.js');
(async()=>{const k=await launch(),{p}=await k.open({look,name:'全有',dpr:1});const r=await p.evaluate(async()=>{const g=gl,w=g.drawingBufferWidth,h=g.drawingBufferHeight,d=new Uint8Array(w*h*4),H=[],hash=(n)=>{g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,d);let x=2166136261;for(let i=0;i<d.length;i++)x=Math.imul(x^d[i],16777619);H.push(n+' '+(x>>>0))};
for(const[n,a]of Object.entries({pass:[0,500,1000,1100,1500,1800,2200,2500,3000,3400,3800,4500,5600],press:[0,300,540,600,700,900,1500],tally:[0,300,900,1500,2400,3420],home:[0,200,440,600,900,1200,1500,1900]}))for(const t of a){book.scene(n,t);hash(n+t)}
for(let i=0;i<=book.sheets+1;i++){for(const j of[i-1,i])if(j>=0&&j<=book.sheets+1)await fetchSheet(j);go(i);hash('页'+i);book.shot({a:7,low:i,leaves:[{i:i-1,t:90,k:.2,tw:0}],cast:[0,1,0],shade:[0,1,0],clock:15000});hash('翻'+i)}
return H});console.log(r.join('\n'));await k.close();if(k.errs.length)console.log(k.errs.slice(0,3))})();
