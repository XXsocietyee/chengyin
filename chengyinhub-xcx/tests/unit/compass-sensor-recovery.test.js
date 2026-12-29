const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '../..');
const FILE = 'pages/playkit/components/playkit-compass/index';
function host(options={}) {
  let now=1000,id=0,stage;const tasks=new Map(),history=[],handlers=new Set(),starts=[],events=[],toasts=[],stageCalls=[];
  const timer=(fn,ms,repeat)=>{const t={id:++id,fn,due:now+ms,ms,repeat};tasks.set(t.id,t);history.push(t);return t.id;};
  const wx={
    onCompassChange(cb){assert.equal(typeof cb,'function');handlers.add(cb);if(options.listenThrow)throw Error('listen');},
    offCompassChange(cb){handlers.delete(cb);},stopCompass(){},vibrateShort(arg){if(options.rawVibes)options.rawVibes.push(arg);},
    startCompass(arg){starts.push(arg);if(options.syncSuccessThenFail){arg.success();arg.fail();}else if(options.syncSuccessThenThrow){arg.success();throw Error('busy');}else if(options.syncFail)arg.fail();else if(options.startThrow)throw Error('start');else if(!options.asyncStart)arg.success();},
  };
  if(options.missingStart)delete wx.startCompass;if(options.missingListen)delete wx.onCompassChange;if(options.missingOff)delete wx.offCompassChange;if(options.missingStop)delete wx.stopCompass;
  function load(file){let definition;vm.runInNewContext(fs.readFileSync(path.join(ROOT,file+'.js'),'utf8'),{Component:x=>definition=x,require:name=>name === '../../utils/stage-verdict.js' ? require('../../pages/playkit/utils/stage-verdict.js') : name.endsWith('/compass-ref.js')?require('../../pages/playkit/utils/compass-ref.js'):name.endsWith('/sensor-contract.js')?require('../../pages/play/utils/sensor-contract.js'):name.endsWith('/toast.js')?title=>toasts.push(title):name.endsWith('/gk-result.js')?{ok(){},bad(){},reset(){},clearTimers(){}}/* 2026-12-08 kitsB: 原型 gameApi.ok —— 罗盘 done 后出结果行(utils/gk-result.js),这里只测传感器,给空壳 */:{haptic(o) {/* r17-L18 自检:motion.haptic 的同款减动效闸 */if(o&&o.reducedMotion===true)return false;if(options.vibes)options.vibes.push(o);return true;}, ok() {}, bad() {} /* kitsB 1208:判对 / 判错触感收进 utils/judge-haptic.js */,readReducedMotion:()=>false},wx,Date:{now:()=>now},Math,Number,setTimeout:(fn,ms)=>timer(fn,ms,false),clearTimeout:x=>tasks.delete(x),setInterval:(fn,ms)=>timer(fn,ms,true),clearInterval:x=>tasks.delete(x)},{filename:file});return definition;}
  const def=load(FILE),stageDef=load('pages/playkit/components/play-stage/index');
  function instance(d,props){const data={};for(const [key,value]of Object.entries(d.properties))data[key]=value.value;Object.assign(data,JSON.parse(JSON.stringify(d.data)),props);return Object.assign({data,setData(p,cb){Object.assign(data,p);if(cb)cb();}},d.methods);}
  const kit=instance(def,{show:true,target:0,holdSeconds:1,...options.props});
  const keyed=/wx:for="{{stageKeys}}"/.test(fs.readFileSync(path.join(ROOT,FILE+'.wxml'),'utf8'));
  function mount(){const key=kit.data.stageKeys?kit.data.stageKeys[0]:0;const child=instance(stageDef,{show:true,reducedMotion:true});child.triggerEvent=(name,detail)=>{const e={detail,currentTarget:{dataset:{stageKey:key}}};if(name==='run')kit.onRun(e);if(name==='verdict')kit.onVerdict(e);if(name==='back')kit.onClose(e);};const begin=child.begin;child.begin=function(){stageCalls.push('begin');return begin.apply(this,arguments);};stage=child;}
  mount();kit.selectComponent=()=>stage;kit.triggerEvent=(name,detail)=>events.push({name,detail});kit.setData=(p,cb)=>{const key=kit.data.stageKeys&&kit.data.stageKeys[0];Object.assign(kit.data,p);if(keyed&&kit.data.stageKeys&&key!==kit.data.stageKeys[0])mount();if(cb)cb();};
  function tick(ms){const end=now+ms;while(true){const t=[...tasks.values()].filter(t=>t.due<=end).sort((a,b)=>a.due-b.due||a.id-b.id)[0];if(!t)break;now=t.due;if(t.repeat)t.due+=t.ms;else tasks.delete(t.id);t.fn();}now=end;}
  return {kit,def,events,toasts,handlers,starts,tasks,history,stageCalls,tick,get stage(){return stage;},sample(direction,accuracy){for(const cb of [...handlers])cb({direction,accuracy});},continuous(n=15,d=0){for(let i=0;i<n;i++){this.sample(d);tick(100);}},jump(ms){now+=ms;},interrupt(kind){if(kind==='hide')def.pageLifetimes.hide.call(kit);if(kind==='close')kit.onClose();if(kind==='false'){kit.data.show=false;def.observers.show.call(kit,false);}if(kind==='detach')def.lifetimes.detached.call(kit);},resume(kind){if(kind==='hide'&&def.pageLifetimes.show)def.pageLifetimes.show.call(kit);if(kind==='close'||kind==='false'){kit.data.show=true;def.observers.show.call(kit,true);}}};
}
const results=h=>h.events.filter(e=>e.name==='submit'||e.name==='verdict');
for(const kind of ['hide','close','false','detach'])for(const phase of ['starting','running'])test(`${kind} stops ${phase}, retires callbacks, no result`,()=>{
  const h=host({asyncStart:phase==='starting'});h.kit.onStart();if(phase==='running')h.sample(0);const old=h.stage,callbacks=[...h.handlers],timers=h.history.map(t=>t.fn);h.interrupt(kind);
  assert.equal(h.handlers.size,0);assert.equal(h.tasks.size,0);assert.notEqual(h.kit.data.phase,'run');assert.equal(h.kit.data.hasHeading,false);
  h.starts[0].success();h.starts[0].fail();for(const cb of callbacks)cb({direction:0});for(const fn of timers)fn();old.onCountedIn();old.fail(true);h.tick(10000);assert.equal(results(h).length,0);assert.equal(h.handlers.size,0);
});
for(const mode of ['missingStart','missingListen','missingOff','missingStop','syncFail','startThrow','listenThrow','syncSuccessThenFail','syncSuccessThenThrow'])test(`${mode} cannot leave listener/timer or begin stage`,()=>{
  const h=host({[mode]:true});assert.doesNotThrow(()=>h.kit.onStart());h.tick(1500)/* 真机 1219 R4:startCompass 回 fail 先等一小会儿读数,没有才判失败 */;assert.equal(h.stageCalls.length,0);assert.equal(h.handlers.size,0);assert.equal(h.tasks.size,0);assert.equal(results(h).length,0);assert.equal(h.toasts.length,1);
});
test('async success gates real stage; async failure cleans exact listener and permits retry',()=>{
  const h=host({asyncStart:true});h.kit.onStart();assert.equal(h.stageCalls.length,0);h.starts[0].fail();h.tick(1500);assert.equal(h.handlers.size,0);assert.equal(h.tasks.size,0);h.kit.onStart();h.starts[1].success();assert.equal(h.stageCalls.length,1);h.continuous();assert.equal(h.events.filter(e=>e.name==='submit').length,1);
});
for(const direction of [null,false,true,'', '0',[],{},NaN,Infinity,undefined])test(`invalid heading ${String(direction)} does not become zero`,()=>{
  /* 真机 1219 R3:罗盘开成功了只是没有有效读数 ⇒ 不收监听、不说读不到,停在「正在读方向… 转一转手机」 */
  const h=host();h.kit.onStart();h.sample(direction);h.tick(5000);assert.equal(h.kit.data.hasHeading,false);assert.equal(results(h).length,0);assert.equal(h.kit.data.noData,false);assert.equal(h.kit.data.waiting,true);assert.equal(h.handlers.size,1);
});
test('no sample shows no fake zero degrees, first sample timeout enables retry',()=>{
  const h=host();h.kit.onStart();assert.equal(h.kit.data.hasHeading,false);assert.match(fs.readFileSync(path.join(ROOT,FILE+'.wxml'),'utf8'),/wx:elif="{{hasHeading && !done}}"/ /* r7:读不到方向时手动盘面另走 manual,hasHeading 仍只指真读数 */);h.tick(5000);assert.equal(h.kit.data.phase,'run','开成功了没读数:接着读');assert.equal(h.kit.data.noData,false);assert.equal(h.kit.data.waiting,true);assert.equal(h.handlers.size,1);assert.equal(h.events.filter(e=>e.name==='readfail').length,1,'仍报一次,服务端累计跳过门槛');h.tick(20000);assert.equal(h.events.filter(e=>e.name==='readfail'&&!(e.detail&&e.detail.drift)).length,1,'只报一次');assert.equal(h.kit.data.noData,false);h.continuous();assert.equal(h.kit.data.waiting,false);assert.equal(h.events.filter(e=>e.name==='submit').length,1,'第一帧晚到照常收、照常交');
});
/* 真机 1219 R3(夜巡 st5 内嵌罗盘):台面在故事流里没回 run ⇒ 以前每一帧都被丢、5 秒后「这台手机读不到方向」。startCompass 成功就开读 */
test('inline stage that never emits run: frames are accepted as soon as startCompass succeeds',()=>{
  const h=host({asyncStart:true});h.stage.triggerEvent=()=>{};h.kit.onStart();assert.notEqual(h.kit.data.phase,'run','还没开成功不开读');
  h.starts[0].success();assert.equal(h.kit.data.phase,'run','开成功就开读,不等台面那一声');assert.equal(h.events.filter(e=>e.name==='start').length,1);
  h.continuous(15,0);assert.equal(h.kit.data.noData,false);assert.equal(h.kit.data.hasHeading,true);assert.equal(h.events.filter(e=>e.name==='submit').length,1);
});
test('a late run event after the self-start does not restart the attempt',()=>{
  const h=host();let fire;h.stage.triggerEvent=(name,detail)=>{if(name==='run')fire=()=>h.kit.onRun({detail,currentTarget:{dataset:{stageKey:h.kit.data.stageKeys[0]}}});};h.kit.onStart();
  h.sample(0);h.tick(100);h.sample(0);h.tick(100);const held=h.kit._held;fire();assert.equal(h.kit._held,held,'晚到的 run 不清零');assert.equal(h.events.filter(e=>e.name==='start').length,1);
});
test('startCompass itself failing still says 读不到方向',()=>{
  const h=host({syncFail:true});h.kit.onStart();assert.equal(h.kit.data.noData,false,'先等一小会儿读数');h.tick(1500);assert.equal(h.kit.data.noData,true);assert.equal(h.kit.data.waiting,false);
  const g=host({asyncStart:true});g.kit.onStart();g.tick(5000);assert.equal(g.kit.data.noData,true,'startCompass 悬着不回 = 没开起来');
});
/* 真机 1219 R2(K-R2-2):读到过方向之后手机放着不动(安卓不再回调)不判「读不到」—— 留着最后的朝向、提示转一转;静默那段不算保持 */
test('single direction sample cannot complete a hold, and stale _finish cannot bypass sampling',()=>{
  const h=host();h.kit.onStart();h.sample(0);h.tick(1500);assert.equal(results(h).length,0);assert.equal(h.kit.data.noData,false);assert.equal(h.kit.data.stale,true);assert.equal(h.handlers.size,1,'读到过方向:不收监听,等下一帧');h.tick(20000);assert.equal(h.kit.data.noData,false,'放多久都不说「读不到方向」');assert.equal(results(h).length,0);h.kit._finish();assert.equal(results(h).length,0);
});
test('late direction after a missed watchdog gap cannot revive hold',()=>{
  const h=host();h.kit.onStart();h.continuous(5,0);h.jump(1500);h.sample(0);assert.equal(h.kit._held,0,'停过之后保持从头算');assert.equal(results(h).length,0);h.continuous();assert.equal(h.events.filter(e=>e.name==='submit').length,1,'接着读够了照常交');
});
// FXA:罗盘开表只为领 C1 挑战身份 —— 每次真正开跑报一次 start;服务端没新发号时提交仍只带 bearing
test('continuous valid zero samples submit actual zero with nonzero target and exactly one start event',()=>{
  const h=host({props:{target:10,tolerance:15}});h.kit.onStart();h.continuous(15,0);const submit=h.events.filter(e=>e.name==='submit');assert.equal(submit.length,1);assert.equal(submit[0].detail.bearing,0);assert.deepEqual(Object.keys(submit[0].detail),['bearing']);assert.equal(h.events.filter(e=>e.name==='start').length,1);assert.equal(h.handlers.size,0);assert.equal(h.tasks.size,0);h.kit._finish();assert.equal(h.events.filter(e=>e.name==='submit').length,1);
});
test('old fail/change/timer/stage callbacks cannot corrupt a fresh run',()=>{
  const h=host();h.kit.onStart();const old=h.stage,fail=h.starts[0].fail,cb=[...h.handlers][0],timers=h.history.map(t=>t.fn);h.interrupt('hide');h.resume('hide');h.kit.onStart();fail();cb({direction:120,accuracy:'low'});for(const fn of timers)fn();old.onCountedIn();old.fail(true);old.onBack();h.continuous();assert.equal(h.events.filter(e=>e.name==='submit').length,1);
});
test('unknown/numeric accuracy is not invented as precision; low enums remain warnings',()=>{
  for(const accuracy of [undefined,{},0,42,'unknown']){const h=host();h.kit.onStart();h.sample(20,accuracy);h.tick(100);assert.equal(h.kit.data.lowAccuracy,false);}
  const h=host();h.kit.onStart();h.sample(20,'low');h.tick(100);assert.equal(h.kit.data.lowAccuracy,true);
});
test('finished submission ignores late start failures and watchdog callbacks',()=>{
  const h=host();h.kit.onStart();const fail=h.starts[0].fail,timers=h.history.map(t=>t.fn);h.continuous();const before=JSON.stringify(h.kit.data);fail();for(const fn of timers)fn();assert.equal(JSON.stringify(h.kit.data),before);assert.equal(h.toasts.length,0);assert.equal(h.events.filter(e=>e.name==='submit').length,1);
});
// 2026-12-07 业主:与 HTML 原型一致(kitsC):原型没有保持进度环,holdPct 随之去掉
test('finite extreme headings and targets remain finite for all presentation numbers',()=>{
  const h=host({props:{target:-1e308}});h.kit.onStart();h.sample(1e308);h.tick(100);for(const key of ['heading','needleDeg','roseDeg'])assert.ok(Number.isFinite(h.kit.data[key]),key);assert.equal(results(h).length,0);
});
test('authoritative done readback stops a live run without another submission',()=>{
  const h=host();h.kit.onStart();h.sample(0);h.kit.data.done=true;h.def.observers.done.call(h.kit,true);h.tick(5000);h.kit.onStart();assert.equal(h.handlers.size,0);assert.equal(h.tasks.size,0);assert.equal(results(h).length,0);assert.equal(h.starts.length,1);
});
test('invalid direction inside otherwise aligned samples breaks measured hold continuity',()=>{const h=host();h.kit.onStart();h.sample(0);h.tick(100);h.sample(0);assert.ok(h.kit._held>0);h.tick(100);h.sample(null);h.tick(100);h.sample(0);assert.equal(h.kit._held,0);assert.equal(results(h).length,0);});

// DOC2 FXA:罗盘开跑时报一次 start(服务端 START_CHALLENGE 发号),之后新发的号随方位交;旧号不交。
test('compass submits the attemptId issued after this run started, never the stale one',()=>{
  const { serverPayload, serverAction } = require('../../pages/play/utils/playkit-view.js');
  const plain=x=>JSON.parse(JSON.stringify(x)); // vm 里造的对象跨 realm,按值比
  assert.equal(serverAction('compass','start'),'START_CHALLENGE');
  assert.deepEqual(serverPayload('compass','start',{}),{game:'compass'});
  const h=host({props:{target:10,tolerance:15,attemptId:11}});h.kit.onStart();h.continuous(1,10);
  assert.equal(h.events.filter(e=>e.name==='start').length,1);
  h.kit.data.attemptId=44;                       // START_CHALLENGE 回包刷新 kit.attemptId
  h.continuous(15,10);
  const detail=h.events.find(e=>e.name==='submit').detail;
  assert.deepEqual(plain(detail),{bearing:10,attemptId:44});
  assert.deepEqual(plain(serverPayload('compass','submit',detail)),{bearing:10,attemptId:44});
  const stale=host({props:{target:10,tolerance:15,attemptId:11}});stale.kit.onStart();stale.continuous(16,10);
  assert.deepEqual(plain(stale.events.find(e=>e.name==='submit').detail),{bearing:10},'开跑时手里的旧号不随方位交');
});

/* 真机 1219 R4(消失的她 st2 内嵌):表盘在转、卡上却一直「这台手机读不到方向」—— 罗盘已被顶栏雷达开着,卡的 startCompass 回 fail / 不回。
   收到读数就是开起来了;读数来了就清掉读不到;两处共用一个开关,谁关都不掐另一个 */
test('startCompass fails but frames arrive: reading proceeds, never 读不到方向',()=>{
  const h=host({asyncStart:true});h.kit.onStart();h.starts[0].fail({errMsg:'startCompass:fail'});h.tick(300);
  h.continuous(15,0);assert.equal(h.kit.data.noData,false);assert.equal(h.kit.data.hasHeading,true);assert.equal(h.kit.data.phase==='run'||h.events.some(e=>e.name==='submit'),true);
  assert.equal(h.events.filter(e=>e.name==='submit').length,1,'对准保持照常交');assert.equal(h.toasts.length,0);assert.equal(h.events.filter(e=>e.name==='readfail').length,0);
});
test('startCompass never calls back but frames arrive: reading proceeds',()=>{
  const h=host({asyncStart:true});h.kit.onStart();assert.notEqual(h.kit.data.phase,'run');
  h.sample(0);assert.equal(h.kit.data.phase,'run','第一帧读数就开读');h.tick(100);h.continuous(15,0);
  assert.equal(h.kit.data.noData,false);assert.equal(h.events.filter(e=>e.name==='submit').length,1);
});
test('startCompass "already started" fail counts as success',()=>{
  const h=host({asyncStart:true});h.kit.onStart();h.starts[0].fail({errMsg:'startCompass:fail compass is already started'});
  h.tick(6000);assert.equal(h.kit.data.noData,false);assert.equal(h.kit.data.waiting,true,'开着只是没读数:转一转');h.continuous(15,0);assert.equal(h.events.filter(e=>e.name==='submit').length,1);
});
test('compass-ref: one shared start/stop between the top-bar radar and the kit',()=>{
  const ref=require('../../pages/playkit/utils/compass-ref.js');const calls=[];let pend=null;
  const w={startCompass(o){calls.push('start');pend=o;},stopCompass(){calls.push('stop');}};
  const a=[],b=[];ref.start(w,{success:()=>a.push('ok')});ref.start(w,{success:()=>b.push('ok')});
  assert.deepEqual(calls,['start'],'第二个用的人不再真开');pend.success();assert.deepEqual([a,b],[['ok'],['ok']]);
  const c=[];ref.start(w,{success:()=>c.push('ok')});assert.deepEqual(c,['ok'],'已经开着直接回成功');assert.deepEqual(calls,['start']);
  ref.stop(w);ref.stop(w);assert.deepEqual(calls,['start'],'还有人在用不真关');ref.stop(w);assert.deepEqual(calls,['start','stop']);
  ref.start(w,{});const late=pend;ref.stop(w);late.success();ref.start(w,{success:()=>calls.push('ok2')});assert.equal(calls.filter(x=>x==='start').length,3,'关过之后旧的成功回调不算数');
  assert.equal(ref._alreadyOn({errMsg:'startCompass:fail already started'}),true);assert.equal(ref._alreadyOn({errMsg:'startCompass:fail'}),false);
});
test('top-bar radar uses the shared switch instead of raw startCompass/stopCompass',()=>{
  const js=fs.readFileSync(path.join(ROOT,'pages/play/utils/play-topbar.js'),'utf8');
  assert.doesNotMatch(js,/wx\.startCompass|wx\.stopCompass/);assert.match(js,/compassRef\.start\(wx\)/);assert.match(js,/compassRef\.stop\(wx\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT,FILE+'.js'),'utf8'),/wx\.startCompass\(|wx\.stopCompass\(/);
});
/* r17-L18(G2 honourable):压进容差那一帧轻震一次;在圈里不重复震,出圈再进隔够 1.2s 才再震 */
test('lock-on haptic fires once on entering tolerance, not every frame',()=>{
  const vibes=[],rawVibes=[];const h=host({vibes,rawVibes,props:{holdSeconds:30}});h.kit.onStart();
  h.continuous(5,90);assert.equal(vibes.length,0,'没对准不震');
  h.continuous(5,0);assert.equal(vibes.length,1,'对准那一帧震一次');assert.equal(vibes[0].type,'light');
  h.continuous(5,0);assert.equal(vibes.length,1,'一直对准不连震');
  h.continuous(20,90);h.continuous(3,0);assert.equal(vibes.length,2,'出圈后再进再震一次');
  assert.equal(rawVibes.length,0,'走 motion.haptic,不裸调 wx.vibrateShort');
});
/* r17-L18 自检:锁定轻震也是动效,减动效下不震 */
test('lock-on haptic is silent under reduced motion',()=>{
  const vibes=[],rawVibes=[];const h=host({vibes,rawVibes,props:{holdSeconds:30,reducedMotion:true}});h.kit.onStart();
  h.continuous(5,90);h.continuous(5,0);
  assert.equal(vibes.length,0);assert.equal(rawVibes.length,0);
});
