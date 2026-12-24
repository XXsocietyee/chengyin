// 走完 → 护照 → 票夹 → 点「查看记录」再进来
// 用法：ENTER_ART=… ENTER_SITE=… node again.js 外观 输出目录
const L=require('../../artifacts-enter/all/看/lib.js'),J=require('./join.js'),HAVE=require('../../artifacts-gl/看/have.js'),fs=require('fs');
(async()=>{const [look,out]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});const T=await L.open({look,before:HAVE.patch('phone')});await J.over(T);await T.skip(1);
await T.go('/pages/play/index?topicId=1&registrationId=101&entry=ticket');await T.until("(d.dice||{}).scene==='read'",'结局',20000);await T.page("(p._diceTell('ending-bottom'),p._diceGoWallet(),1)");
await T.until("p.route.startsWith('sub')&&d.walletState==='ready'&&d.glassOn",'票夹',20000);await T.skip(0);await T.run(1500);
let seg=[],was=null,still=0;for(let t=0;t<=6000;t+=90){if(t===0)await T.start();else await T.run(90);const s=await T.page("[p.route.slice(0,5),d.order||'',(d.dice||{}).scene||'',!!(d.enterIn&&d.enterIn.on),(()=>{const s=p.selectComponent&&p.selectComponent('#diceStage'),b=s&&s.selectComponent('#run-passport');return b?!!b.data.ready:null})()].join()").catch(()=>'换');const b=await T.shot();fs.writeFileSync(out+'/'+String(t).padStart(5,'0')+'.png',b);const z=seg.at(-1);if(z&&z[0]===s)z[2]=t;else seg.push([s,t,t])}
console.log(look,seg.map(x=>x.join(' ')).join(' | '),T.errors[0]||'');await T.close();process.exit(0)})().catch(e=>{console.log('坏',e.message.slice(0,300));process.exit(1)})
