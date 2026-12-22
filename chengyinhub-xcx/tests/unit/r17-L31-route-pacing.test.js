'use strict';
// r17-L31:官方 20 条路线对外的时长 / 里程不能再漂。
// 从 assets/xfer-20261207/maps/<id>.json 的坐标(z17 Web-Mercator 像素 → 经纬度,haversine)复算沿路与站序直线距离,
// 按 docs/contracts/route-pacing.v1.json 的规则核对合同里的 totalMileage / totalTime,
// 再核对 sql/draft_r17_L31_route_pacing.sql 写进 cms_topic 的值与合同一致,详情页 / 游玩页 / iOS 读的是同一列。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '../../..');
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');
const C = JSON.parse(read('docs/contracts/route-pacing.v1.json'));
const SNAP = JSON.parse(read('docs/handoff/official-20-topics-snapshot.json'));
const SQL = read('sql/draft_r17_L31_route_pacing.sql');
const R = C.rules;

const N = 256 * Math.pow(2, 17);
function lngLat(x, y) {
  return [x / N * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) * 180 / Math.PI];
}
function haversine(a, b) {
  const p = Math.PI / 180;
  const h = Math.sin((b[1] - a[1]) * p / 2) ** 2 + Math.cos(a[1] * p) * Math.cos(b[1] * p) * Math.sin((b[0] - a[0]) * p / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}
/** 复算一条路线:沿路 km、站序直线 km、各段 */
function geometry(id) {
  const m = JSON.parse(read('assets/xfer-20261207/maps/' + id + '.json'));
  const pts = m.path.map((p) => lngLat(m.x0 + p[0], m.y0 + p[1]));
  const stops = m.stops.map((s) => lngLat(m.x0 + s[0], m.y0 + s[1]));
  let walk = 0; for (let i = 1; i < pts.length; i++) walk += haversine(pts[i - 1], pts[i]);
  let straight = 0; for (let i = 1; i < stops.length; i++) straight += haversine(stops[i - 1], stops[i]);
  return { walkKm: walk / 1000, straightKm: straight / 1000, bakedKm: m.km };
}
const minutes = (r) => r.totalTime / 60;
const km = (r) => Number(r.totalMileage);

test('合同覆盖快照里全部 20 条官方路线,站数一致', () => {
  assert.equal(Object.keys(C.routes).length, 20);
  for (const t of SNAP) {
    const r = C.routes[t.id];
    assert.ok(r, t.id);
    const nodes = typeof t.nodes === 'string' ? t.nodes.match(/'chapterId'/g).length : t.nodes.length;
    assert.equal(r.stations, nodes, t.id + ' stations');
  }
});

test('复算本身可信:与烘图清单记下的 km 相差 ≤ 0.06 km,合同里的 walkKm / straightKm 就是复算值', () => {
  for (const id of Object.keys(C.routes)) {
    const g = geometry(id);
    assert.ok(Math.abs(g.walkKm - g.bakedKm) <= 0.06, id + ' walk ' + g.walkKm + ' vs baked ' + g.bakedKm);
    assert.ok(Math.abs(g.walkKm - C.routes[id].walkKm) <= 0.01, id + ' walkKm');
    assert.ok(Math.abs(g.straightKm - C.routes[id].straightKm) <= 0.01, id + ' straightKm');
  }
});

test('里程:沿路可信的按沿路(±15% / 0.10 km);路径不可信的不低于站序直线;原型示意布局的必须写明原因', () => {
  for (const [id, r] of Object.entries(C.routes)) {
    const g = geometry(id);
    if (r.basis === 'walk') {
      const tol = Math.max(R.mileageRelTolerance * g.walkKm, R.mileageAbsToleranceKm);
      assert.ok(Math.abs(km(r) - g.walkKm) <= tol, `${id} ${r.name} 里程 ${r.totalMileage} vs 沿路 ${g.walkKm.toFixed(2)}`);
    } else if (r.basis === 'straight') {
      assert.ok(km(r) >= g.straightKm - 0.05 && km(r) <= g.straightKm * R.straightMaxFactor, `${id} ${r.name} 里程 ${r.totalMileage} vs 直线 ${g.straightKm.toFixed(2)}`);
      assert.ok(r.why, id + ' why');
    } else {
      assert.equal(r.basis, 'proto', id);
      assert.ok(r.why, id + ' why');
    }
  }
});

test('时长:分钟 ∈ [里程×15 + 4×站数, 里程×15 + 12×站数],简介写了「A–B 分钟」的落在区间内', () => {
  for (const [id, r] of Object.entries(C.routes)) {
    const walkMin = km(r) * R.walkMinPerKm;
    assert.ok(minutes(r) >= walkMin + R.minStationMin * r.stations, `${id} ${r.name} ${minutes(r)} 分钟太短`);
    assert.ok(minutes(r) <= walkMin + R.maxStationMin * r.stations, `${id} ${r.name} ${minutes(r)} 分钟太长`);
    if (r.descMin) assert.ok(minutes(r) >= r.descMin[0] && minutes(r) <= r.descMin[1], `${id} ${r.name} ${minutes(r)} 不在简介 ${r.descMin.join('–')} 分钟`);
  }
});

test('简介里的数字与快照一致;简介公里数与里程不一致的名单被锁定(文案留给业主,D5)', () => {
  const mismatch = [];
  for (const t of SNAP) {
    const r = C.routes[t.id];
    const k = /约?\s*([0-9.]+)\s*(?:公里|km)/.exec(t.description || '');
    const m = /([0-9]+)\s*[–\-~至]\s*([0-9]+)\s*分钟/.exec(t.description || '');
    assert.equal(r.descKm, k ? k[1] : null, t.id);
    assert.deepEqual(r.descMin, m ? [Number(m[1]), Number(m[2])] : null, t.id);
    if (k && Math.abs(Number(k[1]) - km(r)) > 0.05) mismatch.push(t.id);
  }
  assert.deepEqual(mismatch, C.descKmMismatchOwner.ids);
});

test('SQL 草稿:改了的每条 = 合同新值,WHERE 守卫 = 快照旧值;没改的合同值 = 快照值', () => {
  const ups = {};
  for (const line of SQL.split('\n')) {
    const u = /^UPDATE cms_topic SET (.+?), update_by = 'r17_L31_route_pacing', update_time = NOW\(\) WHERE id = (\d+) AND (.+);$/.exec(line);
    if (!u) continue;
    const kv = (s) => Object.fromEntries(s.split(/,| AND /).map((x) => x.trim().split(/\s*=\s*/)));
    assert.ok(!ups[u[2]], 'dup ' + u[2]);
    ups[u[2]] = { set: kv(u[1]), where: kv(u[3]) };
  }
  for (const t of SNAP) {
    const r = C.routes[t.id]; const u = ups[t.id];
    assert.equal(r.was.totalTime, t.totalTime, t.id); assert.equal(r.was.totalMileage, t.totalMileage, t.id);
    const changed = { time: r.totalTime !== t.totalTime, km: r.totalMileage !== t.totalMileage };
    if (!changed.time && !changed.km) { assert.ok(!u, t.id + ' 不该有 UPDATE'); continue; }
    assert.ok(u, t.id + ' 缺 UPDATE');
    if (changed.time) { assert.equal(Number(u.set.total_time), r.totalTime, t.id); assert.equal(Number(u.where.total_time), t.totalTime, t.id); } else assert.ok(!('total_time' in u.set), t.id);
    if (changed.km) { assert.equal(u.set.total_mileage, r.totalMileage, t.id); assert.equal(u.where.total_mileage, t.totalMileage, t.id); } else assert.ok(!('total_mileage' in u.set), t.id);
  }
  assert.match(SQL, /-- runner: assert=scalar-true/);
  assert.doesNotMatch(SQL, /story_text|description\s*=|radius/i, '只改数据列,不碰文案 / 半径');
});

test('两端同一个数:游玩页出发前先读服务端 totalMileage(/api/play/nodes 加发,与详情页、iOS 同一列)', () => {
  const fly = read('chengyinhub-xcx/pages/play/utils/play-fly.js');
  assert.match(fly, /_routeKm\(\) \{\s*const L = this\._flyLayout; const meta = this\._topicMeta \|\| \{\};\s*const m = parseFloat\(meta\.totalMileage\);\s*if \(m > 0\) return m;/);
  const be = read('chengyinhub-admin/src/main/java/com/chengyinhub/web/service/play/PlayNodeQueryApplication.java');
  assert.match(be, /putRoutePacing\(data, topicForFlow\.getTotalTime\(\), topicForFlow\.getTotalMileage\(\)\)/);
  assert.match(be, /data\.put\("totalTime", totalTimeSec\)/);
  assert.match(be, /data\.put\("totalMileage", totalMileageKm\)/);
});
