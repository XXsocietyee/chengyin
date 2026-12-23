(async()=>{const post=(n,b)=>fetch('/'+n,{method:'POST',body:b});try{
const run=async(ms,x)=>{for(let i=0;i<ms;i+=1000/60){VC.step(1000/60);if(i%200<17)await VC.real(x||8)}};
await VC.real(600);await run(1500);RP.set(0,'paper','default');await run(300);RP.go('mid','');await run(2600);const d=document.querySelector('.dz');d&&d.remove();document.getElementById('ph').classList.remove('dz-on');openWalk({pet:true,play:false});await run(4500,20);
const cv=document.querySelector('.pm__3d'),r=cv.getBoundingClientRect();
const grab=()=>{const c=document.createElement('canvas');c.width=cv.width;c.height=cv.height;c.getContext('2d').drawImage(cv,0,0);return c};
VC.step(16);await post('full.png',grab().toDataURL());await post('info.json',JSON.stringify({w:cv.width,h:cv.height,cw:cv.offsetWidth,ch:cv.offsetHeight,r:[r.left,r.top,r.width,r.height],errs:VC.errs.slice(0,8)}));
if(window.PLAN)await PLAN({cv,grab,run,post});}catch(e){await post('info.json',JSON.stringify({err:e.message+' '+e.stack,errs:VC.errs.slice(0,8)}))}
await post('done.txt','x'+Math.random())})();
