'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { create } = require('../../pages/playkit/components/carol-item/model.js');

// 内存三角形。只校验 GPU 调用与生命周期，真实图片在开发者工具核对。
function triangle() {
  const raw = new ArrayBuffer(16 + 3*16 + 3*2 + 2*2*2);
  new Uint16Array(raw).set([0x5943, 0x314d, 3, 2, 2, 2, 3, 0]);
  new Uint16Array(raw,64,3).set([0,1,2]);
  return raw;
}
function device() {
  const log = { frames:0, calls:0, released:0 };
  const gl = new Proxy({
    getProgramParameter: () => true,
    getError: () => 0,
    isContextLost: () => !!log.lost,
    uniform4fv: (_,v) => { log.q = v; },
    uniform1f: (_,v) => { log.distance = v; },
    clear: () => { log.visible=false; },
    drawElements: (_,n) => { assert.equal(n,3); log.calls++; log.visible=true; },
    deleteBuffer: () => { log.released++; }
  }, {get: (t,k) => t[k] || (()=>{})});
  return { log, getContext: () => gl, requestAnimationFrame() { return ++log.frames; }, cancelAnimationFrame() { log.frames--; } };
}
const finger = (x,y) => ({ clientX:x, clientY:y });
const event = (...touches) => ({touches});

test('模型手势绕世界轴叠加，可翻到背后、俯仰，双指缩放有上下界，松手停在任意姿态', () => {
  const canvas = device(), l = canvas.log;
  const view = create(canvas,300,triangle(),assert.fail);
  const a = event(finger(0,0)), b = event(finger(Math.PI*300/3.8,0));
  view.touch(a);
  view.touch(b,true);
  assert.ok(Math.abs(l.q[1]-1)<1e-6);
  view.touch(event(finger(b.touches[0].clientX,64)),true);
  assert.ok(Math.abs(l.q[2])>0.1);
  const pose = l.q;
  view.touch(event(finger(0,0),finger(10,0)));
  view.touch(event(finger(0,0),finger(180,0)),true);
  assert.equal(l.distance,5.39/2.8);
  view.touch(event(finger(0,0),finger(2,0)),true);
  assert.equal(l.distance,5.39/.6);
  assert.deepEqual(l.q,pose);
  view.touch(event(),false,true);
  assert.equal(l.frames,0);
  view.touch(a); view.touch(b,true); view.touch(event(),false,false);
  assert.equal(l.frames,0);
  view.touch(a); view.touch(b,true); view.touch(event(),false,true);
  assert.equal(l.frames,1);
  view.close();
  assert.equal(l.frames,0);
  assert.equal(l.released,2);
});

test('损坏数据拒绝绑定，WebGL 上下文丢失退回帧图', () => {
  const canvas=device();
  const data=triangle();
  assert.throws(()=>create(canvas,200,data.slice(0,-2)),/CYM1/);
  let failed=false;
  const view=create(canvas,200,data,()=>{ failed=true; });
  canvas.log.lost=true;
  view.touch(event(finger(0,0))); view.touch(event(finger(15,5)),true);
  assert.equal(failed,true);
  view.close();
});

test('背包格与剪影不下载模型，切换或退出取消旧下载，过期回包与坏模型不会盖掉保底图', t => {
  const oldComponent=global.Component, oldWx=global.wx;
  t.after(()=>{global.Component=oldComponent;global.wx=oldWx;});
  const reqs=[];
  let def;
  global.Component=d=>{ def=d; };
  global.wx={request(o){ reqs.push(o); return {abort(){o.aborted=true;}}; }};
  require('../../pages/playkit/components/carol-item/index.js');
  const canvas=device();
  const q={select:()=>q, fields:()=>q, exec:f=>f([{node:canvas,width:300}])};
  const x={ ...def.methods, data:{ ...def.data, reducedMotion:true, turn:false, item:'tile' },
    setData(d){Object.assign(this.data,d);},createSelectorQuery:()=>q };
  def.lifetimes.attached.call(x);
  def.lifetimes.ready.call(x);
  x.data.turn=true; x.data.dark=true; x._open();
  assert.equal(reqs.length,0);
  x.data.dark=false; x._open();
  assert.match(reqs[0].url,/items\/mesh-v1\/tile\.bin$/);
  x.data.item='candle';
  def.observers.item.call(x,'candle');
  assert.ok(reqs[0].aborted);
  reqs[0].success({statusCode:200,data:triangle()});
  assert.equal(x.data.live,false);
  reqs[1].success({statusCode:200,data:new ArrayBuffer(2)});
  assert.equal(x.data.live,false);
  assert.ok(x.data.src.endsWith('candle.webp'));
  x._open();
  reqs[2].success({statusCode:200,data:triangle()});
  assert.equal(x.data.live,true);
  assert.equal(canvas.log.visible,true);
  x._open();
  assert.equal(canvas.log.visible,false);
  assert.equal(canvas.log.released,2);
  reqs[3].fail();
  assert.equal(x.data.live,false);
  x._open();
  def.lifetimes.detached.call(x);
  assert.ok(reqs[4].aborted);
  reqs[4].success({statusCode:200,data:triangle()});
  assert.equal(x.data.live,false);
});
