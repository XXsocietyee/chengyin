/* 两边共用的手势表。api: down(x,y) move(x,y) up() step(n帧) cut(名字) box() → {x,b,h}；坐标按身高算（x 往右，y 往上） */
function GEST(api){const at=(x,y)=>{const b=api.box();return[b.x+x*b.h,b.b-y*b.h]};
const tap=(x,y)=>{const p=at(x,y);api.down(...p);api.step(3);api.up()};
return{
 fur(){let p=at(.02,.4);const mv=(dx,dy)=>{p=[p[0]+dx,p[1]+dy];api.move(...p);api.step(1)},go=(n,dx,dy)=>{for(let i=0;i<n;i++)mv(dx,dy)};const u=api.box().h/182;api.cut('没碰');api.down(...p);api.step(9);api.cut('按住 150 毫秒');go(6,8*u,0);api.cut('往右摸');go(5,3*u,-6*u);api.cut('往上摸');go(16,-7*u,2*u);api.cut('往左摸');go(8,7*u,0);go(8,-7*u,0);api.step(5);api.cut('手停住');go(10,6*u,0);api.cut('接着摸');api.up();api.step(2);api.cut('松手 33 毫秒');api.step(4);api.cut('松手 100 毫秒');api.step(6);api.cut('松手 200 毫秒');api.step(70);api.cut('停稳')},
 head(){tap(.02,.85);[2,3,5,10,40].forEach((n,i)=>{api.step(n);api.cut('点头顶 '+['33','83','170','330','1000'][i]+' 毫秒')})},
 belly(){for(const k of [1,2,3,4]){tap(.1,.45);api.step(4);api.cut('点肚子第 '+k+' 下，66 毫秒');api.step(12);api.cut('第 '+k+' 下，270 毫秒');api.step(20)}},
 foot(){tap(.05,.08);[3,8,10,12,40].forEach((n,i)=>{api.step(n);api.cut('点脚 '+['50','180','350','550','1200'][i]+' 毫秒')})},
 lift(){const p=at(0,.6);api.down(...p);api.step(24);api.cut('按住不动，拎起来');let q=[...p];for(let i=0;i<14;i++){q=[q[0],q[1]-9];api.move(...q);api.step(1)}api.cut('往上提');for(let i=0;i<9;i++){q=[q[0]+12,q[1]];api.move(...q);api.step(1)}api.cut('往右甩');api.step(9);api.cut('停住，还在晃');for(let i=0;i<9;i++){q=[q[0]-12,q[1]];api.move(...q);api.step(1)}api.cut('往左甩');api.step(60);api.cut('晃停');api.up();[8,8,10,14,40].forEach((n,i)=>{api.step(n);api.cut(['松手 130 毫秒','270 毫秒','430 毫秒','670 毫秒','1.3 秒'][i])})},
 toss(){const p=at(0,.6);api.down(...p);api.step(24);let q=[...p];for(let i=0;i<5;i++){q=[q[0]+4,q[1]-14];api.move(...q);api.step(1)}api.up();[4,10,14,16,16,24,60,60].forEach((n,i)=>{api.step(n);api.cut(['扔出去 66 毫秒','230 毫秒','470 毫秒','730 毫秒','1 秒','1.4 秒','2.4 秒','3.4 秒'][i])})}
}}
if(typeof module!=='undefined')module.exports=GEST;
