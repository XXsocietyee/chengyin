/* 全页共用一台「印刷机」：一次只有一张画布在画，画完存成静态图，画布马上收掉。
   同一句同一套样子再出现时直接拿图。 */
const shots = new Map();
const KEEP = 24;
let tail = Promise.resolve();

const get = (k) => shots.get(k) || null;
function put(k, v) {
  shots.delete(k);
  shots.set(k, v);
  while (shots.size > KEEP) shots.delete(shots.keys().next().value);
}
const drop = (k) => shots.delete(k);
/* 排队：前一个画完（或失败）才轮到下一个；一个卡住最多等 ms */
function turn(job, ms) {
  const p = tail.then(() => new Promise((ok) => {
    const t = setTimeout(() => ok(null), ms || 4000);
    Promise.resolve().then(job).then((v) => { clearTimeout(t); ok(v); }, () => { clearTimeout(t); ok(null); });
  }));
  tail = p;
  return p;
}

module.exports = { get, put, drop, turn };
