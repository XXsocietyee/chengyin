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

module.exports = { pending, invalidate, forget };
