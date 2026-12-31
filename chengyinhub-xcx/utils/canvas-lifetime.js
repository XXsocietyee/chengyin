// 原生接口可能不回、迟回或重复回。桥上只留一张可清空的票，作废也结清调用方的 Promise。
const jobs = new WeakMap();

function deliver(ticket, value) {
  const finish = ticket.finish;
  if (!finish) return;
  ticket.finish = null;
  finish(value);
}
const relay = ticket => value => deliver(ticket, value);

function pending(owner, done) {
  let list = jobs.get(owner);
  if (!list) jobs.set(owner, list = new Set());
  const ticket = { finish(value) { list.delete(ticket); done(value); } };
  list.add(ticket);
  return relay(ticket);
}

function invalidate(owner) {
  const list = jobs.get(owner);
  if (list) {
    jobs.delete(owner);
    for (const ticket of list) deliver(ticket);
  }
}

function forget(owner) {
  invalidate(owner);
  owner._canvasNode = null;
}

// 只在节点仍挂着时排帧。失焦时 canvas RAF 可能停发，沿用题壳的时钟补拍。
// 取消和正常完成都清空回调，原生层迟来的 RAF 不会再持有组件。
function afterFrames(clock, canvas, count, done) {
  let stop, raf, id;
  let ticket;
  const drop = () => {
    if (stop) stop();
    if (raf && id != null && raf.caf) raf.caf(id);
    stop = id = null;
  };
  const end = () => {
    ticket.finish = null;
    drop();
    if (raf) raf.free();
  };
  if (canvas && clock.frames) raf = clock.frames(canvas);
  if (!raf) {
    ticket = { finish: done };
    stop = clock.after(16 * count, relay(ticket));
    return end;
  }
  const next = () => {
    drop();
    if (!count--) { end(); done(); return; }
    ticket = { finish: next };
    const tick = relay(ticket);
    id = raf.raf(tick);
    stop = clock.after(48, tick);
  };
  next();
  return end;
}

const beats = {
  after(ms, fn) { const id = setTimeout(fn, ms); return () => clearTimeout(id); },
  frames(canvas) {
    if (typeof canvas.requestAnimationFrame !== 'function' || typeof canvas.cancelAnimationFrame !== 'function') return null;
    return {
      raf: fn => canvas.requestAnimationFrame(fn),
      caf: id => canvas.cancelAnimationFrame(id),
      free() {},
    };
  },
};

// 同一个位置必须换节点时，旧画布已停画、作废并释放。先空出旧槽，再另起一拍挂新节点。
function replaceCanvas(cv, remove, mount) {
  let active = true;
  let stop = afterFrames(beats, cv, 2, () => {
    // 在旧节点仍有效时预订下一拍。撤下后不再访问它，等提交和帧都到了才挂新节点。
    let committed = false, frame = false;
    const start = () => {
      if (!active || !committed || !frame) return;
      active = false;
      mount();
    };
    if (!cv || !beats.frames(cv)) {
      // 没有可取消的帧回调，等视图层确认撤下，再到下一次渲染调度挂回。
      remove(() => {
        if (!active) return;
        const next = () => { frame = true; start(); };
        committed = true;
        if (typeof wx !== 'undefined' && wx.nextTick) wx.nextTick(next);
        else stop = beats.after(0, next);
      });
      return;
    }
    const ticket = { finish() { cancel(); frame = true; start(); } };
    const tick = relay(ticket);
    const cancel = beats.after(16, tick);
    stop = () => { cancel(); ticket.finish = null; };
    if (cv && cv.requestAnimationFrame) cv.requestAnimationFrame(tick);
    remove(() => { committed = true; start(); });
  });
  return () => { active = false; stop(); };
}

module.exports = { pending, invalidate, forget, afterFrames, beats, replaceCanvas };
