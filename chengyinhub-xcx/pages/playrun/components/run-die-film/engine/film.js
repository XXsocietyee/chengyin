/* 只有带放图清单的较量才取分包。画布就绪前绑定本包的物理、画笔，建骰子仍同步。 */
const MIN = .9, LATE = 1.6;
let engine, pending;

function bind(factory) {
  engine = factory({
    geom: require('../../run-die/engine/geom'), roll: require('../../run-die/engine/roll'),
    hand: require('../../run-die/engine/hand'), die: require('../../run-die/engine/die'),
    body: require('../../run-die/engine/body'), sim: require('../../run-die/engine/sim'),
    art: require('./art'), plain: require('./plain'), color: require('../../../skins/color.js'), MIN, LATE
  });
  return engine;
}

function current() {
  if (!engine && typeof require.async !== 'function') bind(require('../../../../../subpackagePass/run-lazy/film.js'));
  return engine;
}

function load() {
  if (engine) return null;
  if (!pending) {
    const job = Promise.resolve().then(() => typeof require.async === 'function'
      ? require.async('../../../../../subpackagePass/run-lazy/film.js').then(factory => pending === result && bind(factory))
      : current());
    const result = job.catch(() => { expire(result); return false; });
    pending = result;
  }
  return pending;
}

// 沿用画布超时。旧请求迟到不能清掉新请求。
function expire(job) { if (pending === job) pending = null; }
const makeFilm = (scene, options) => current().makeFilm(scene, options);
const restFilm = (scene, options) => current().restFilm(scene, options);
module.exports = {load, expire, makeFilm, restFilm, makeDie: makeFilm, restDie: restFilm, MIN, LATE};
