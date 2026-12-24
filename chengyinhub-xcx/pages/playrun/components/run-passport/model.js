// 护照要的数据。只收两份现成的接口：一局状态（core/run-api.js 的 run）和 /api/play/nodes。
// 没有的一律留空，由画面不画那一格，不拿别的顶上。
const { haversine } = require('../../../../utils/geo.js');

const text = (v) => (v == null ? '' : String(v).trim());
const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const last = (a) => a[a.length - 1] || null;

// 站名前面的序号（「3 · 旧书店」）不要
const place = (name) => text(name).replace(/^\d+\s*[·.、\-－—:：]\s*/, '') || text(name);

// 走过的顺序：按完成时刻；没有时刻的留在作者排的位置
function walked(nodes) {
  const done = nodes.filter((n) => n.done);
  return done.every((n) => Number(n.doneAt) > 0) ? done.slice().sort((a, b) => a.doneAt - b.doneAt) : done;
}

const at = (n) => {
  const p = [Number(n.latitude), Number(n.longitude)];
  return p.every((v) => Number.isFinite(v) && v !== 0) ? p : null;
};

// 走过的站两两之间的直线距离加起来，和通关页那个数同一种算法。有一站没有坐标就不报数
function distance(stops) {
  const p = stops.map(at);
  if (p.length < 2 || p.includes(null)) return '';
  let m = 0;
  for (let i = 1; i < p.length; i += 1) m += haversine(...p[i - 1], ...p[i]);
  return m >= 1e4 ? (m / 1e3).toFixed(0) : (m / 1e3).toFixed(1);
}

// 路线图要的：走过的站，照走的先后，带经纬度；没有的那一站是 null，由画面匀在前后两站之间
const trail = (play, art) => ({ stops: walked(list(play && play.nodes)).map((n) => { const [lat, lng] = at(n) || [null, null]; return { name: place(n.name), pic: n.picUrl || n.imgUrl || '', lat, lng }; }), art: Object.fromEntries(['walkr', 'walkf', 'walkb', 'cheer', 'idle'].map((a) => [a, art(a)])) });

// 没走完、没开掷骰都是 null
function passport(run, play) {
  if (!run || !run.enabled || !run.card) return null;
  const nodes = list(play && play.nodes);
  const stops = walked(nodes);
  const echo = list(run.echo);
  const said = last(echo.filter((e) => e.stop !== 0)) || last(echo);
  const [date] = text(run.card.completedAt).split(' ');
  return {
    id: text(run.sessionId),
    serial: text(run.card.serial),
    date: date.replace(/-/g, '.'),
    year: date.slice(2, 4),
    route: text(play && play.topicName),
    from: stops.length ? place(stops[0].name) : '',
    to: stops.length > 1 ? place(last(stops).name) : '',
    stops: stops.map((n) => ({ name: place(n.name) })), // 照走的先后，前面几页的章写它
    done: stops.length,
    total: run.road && run.road.over ? stops.length : nodes.length, // 分支线走完了，没走的那几支不算没到
    km: distance(stops),
    dice: [run.start, run.mid, run.end].filter(Boolean).map((d) => ({ n: d.n, ok: !!d.ok, crit: !!d.crit })),
    said: said ? text(said.text) : '',
    photos: stops.filter((n) => n.picUrl).map((n) => ({ url: n.picUrl, mine: true }))
      .concat(stops.filter((n) => !n.picUrl && n.imgUrl).map((n) => ({ url: n.imgUrl, mine: false }))),
  };
}

// 票夹里没有现成的一局：自己读。send(url, method, data) 同 createRunApi 的那个，回整个回应体。
// 读不到就抛出去，由打开的那一页说「再试一次」；读到了但没走完是 null
async function load({ send, topicId, activityId }) {
  const q = activityId ? { topicId, activityId } : { topicId };
  const [run, play] = await Promise.all([send('/api/play/check/run/state', 'GET', q), send('/api/play/nodes', 'GET', q)]);
  const bad = [run, play].find((r) => !r || Number(r.code) !== 200);
  if (bad !== undefined) throw bad;
  return passport(run.data, play.data);
}

// 一本书的每一面，从封面往后：封面单独一张硬的；每一趟占一对，上页、下页
const faces = (trips) => [null, { kind: 'cover', trip: trips[0] }].concat(...trips.map((trip) => [{ kind: 'up', trip }, { kind: 'down', trip }]));

module.exports = { passport, trail, load, faces, place };
