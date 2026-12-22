// L28 · r17 hot player paths load test (k6). Loopback / scratch only — see ci/load/README.md.
//
// One iteration = one synthetic player playing one route end to end:
//   login → route session start (nodes, content-manifest, route-state) → per station:
//   kit start/submit (advanced) → action-context → arrive / answer → help/hints → analytics ingest →
//   polling (route-state, companionLine) → finale (ending, history) → share grid (recap export).
// Each iteration takes a fresh seeded player (ci/load/seed_load.py), so no run state is shared.
//
// Env:
//   PERF_BASE_URL   required, loopback only unless PERF_ALLOW_REMOTE_SCRATCH=1 (never production)
//   PERF_ALLOW_WRITE_LOAD=I_UNDERSTAND_THIS_IS_NOT_PRODUCTION   required (the paths write play facts)
//   LOAD_PROFILE    smoke | peak200 | evening | team   (default smoke)
//   LOAD_VUS        concurrent players for peak200 (default 200)
//   THINK_SCALE     multiplier on think times (default 1; 0 = no think time, pure throughput)
//   CAROL_SHARE     share of players on the carol routes vs the kit route (default 0.7)
//   PLAYER_OFFSET   first seeded player index used by solo runs (default 1); a run must not reuse played players
//   TEAM_OFFSET     first seeded player index used by team runs (default 3001); seed >= TEAM_OFFSET + 4*teams
//   LOAD_L13_PATH   optional GET path for reactive lines once L13 lands, e.g. /api/play/reactive-lines
//   LOAD_OUT        summary JSON path (default /out/summary.json)
import http from 'k6/http';
import { check, fail, sleep, group } from 'k6';
import exec from 'k6/execution';
import { Counter, Rate, Trend } from 'k6/metrics';

const BASE = (__ENV.PERF_BASE_URL || '').replace(/\/$/, '');
const PROFILE = __ENV.LOAD_PROFILE || 'smoke';
const THINK = Number(__ENV.THINK_SCALE === undefined ? 1 : __ENV.THINK_SCALE);
const CAROL_SHARE = Number(__ENV.CAROL_SHARE === undefined ? 0.7 : __ENV.CAROL_SHARE);
const OFFSET = Number(__ENV.PLAYER_OFFSET || 1);
const TEAM_OFFSET = Number(__ENV.TEAM_OFFSET || 3001);
const VUS = Number(__ENV.LOAD_VUS || 200);
const PHONE_BASE = 10028000000;
const KIT_TOPIC = 72800100;
const KIT_NODES = [72800301, 72800302, 72800303, 72800304];
const KIT_COORDS = { 72800301: ['121.475000', '31.232000'], 72800303: ['121.476000', '31.233000'] };
const TEAM_ACTIVITY = 72800500;
const CAROL_TOPICS = [9920001, 9920101, 9920201, 9920301, 9920401, 9920501, 9920601, 9920701,
  9920801, 9920901, 9921001, 9921101, 9921201, 9921301, 9921401, 9921501];
const PROD = ['chengyinhub.com', 'chein.ink', 'aliyuncs.com'];

const bizError = new Rate('biz_error_rate');          // HTTP 200 but AjaxResult code != 200 (unexpected)
const httpFail = new Rate('http_fail_rate');          // non-2xx or transport error
const runsDone = new Counter('player_runs_completed');
const runTime = new Trend('player_run_duration', true);

// Read = GET without side effects; write = state-changing POST. Thresholds = ci/perf/manifest.json.
const T_READ = ['p(95)<300', 'p(99)<800'];
const T_WRITE = ['p(95)<800', 'p(99)<2000'];
const NAMES = ['login', 'play/nodes', 'play/content-manifest', 'play/route-state', 'play/action-context', 'play/arrive',
  'play/answer', 'play/help', 'play/help/use', 'advanced/start', 'advanced/action', 'advanced/state', 'analytics/batch',
  'play/companionLine', 'play/ending', 'play/player-journey', 'team/create', 'team/join', 'team/info', 'L13/reactive'];
const thresholds = {
  'http_req_duration{kind:read}': T_READ,
  'http_req_duration{kind:write}': T_WRITE,
  biz_error_rate: ['rate<0.005'],
  http_fail_rate: ['rate<0.005'],
};
// Per-endpoint trends only appear in the summary when a threshold references them; max>=0 never fails.
for (const n of NAMES) thresholds[`http_req_duration{name:${n}}`] = ['max>=0'];

function scenarios() {
  switch (PROFILE) {
    case 'peak200': // 200 players on the road at once (steady), ramp 2 min, hold 6 min; LOAD_VUS overrides 200
      return { players: { executor: 'ramping-vus', exec: 'playerRun', startVUs: 0, gracefulRampDown: '60s',
        stages: [{ duration: '2m', target: VUS }, { duration: '6m', target: VUS }, { duration: '1m', target: 0 }] } };
    case 'evening': // carol-style evening: arrivals rise from 16:00, spike at dusk (compressed ×~20), team runs mixed in
      return {
        players: { executor: 'ramping-arrival-rate', exec: 'playerRun', startRate: 1, timeUnit: '1s',
          preAllocatedVUs: 150, maxVUs: 400,
          stages: [{ duration: '2m', target: 2 }, { duration: '2m', target: 6 }, { duration: '3m', target: 6 },
            { duration: '2m', target: 1 }] },
        teams: { executor: 'constant-arrival-rate', exec: 'teamRun', rate: 6, timeUnit: '1m', duration: '8m',
          preAllocatedVUs: 10, maxVUs: 30, startTime: '1m' },
      };
    case 'team':
      return { teams: { executor: 'per-vu-iterations', exec: 'teamRun', vus: 25, iterations: 2, maxDuration: '10m' } };
    default:
      return { players: { executor: 'per-vu-iterations', exec: 'playerRun', vus: 5, iterations: 1, maxDuration: '5m' },
        teams: { executor: 'per-vu-iterations', exec: 'teamRun', vus: 1, iterations: 1, maxDuration: '5m', startTime: '5s' } };
  }
}

export const options = {
  scenarios: scenarios(),
  thresholds,
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max', 'count'],
  discardResponseBodies: false,
  noConnectionReuse: false,
};

export function setup() {
  if (!BASE) fail('PERF_BASE_URL is required');
  const host = BASE.replace(/^https?:\/\//, '').split(/[/:]/)[0];
  if (PROD.some((d) => host === d || host.endsWith('.' + d))) fail('PRODUCTION_TARGET_BLOCKED: ' + host);
  const loopback = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host);
  if (!loopback && __ENV.PERF_ALLOW_REMOTE_SCRATCH !== '1') fail('NON_LOOPBACK_TARGET: set PERF_ALLOW_REMOTE_SCRATCH=1 only for an isolated scratch host');
  if (__ENV.PERF_ALLOW_WRITE_LOAD !== 'I_UNDERSTAND_THIS_IS_NOT_PRODUCTION') fail('WRITE_LOAD_LOCKED: set PERF_ALLOW_WRITE_LOAD');
  const r = http.get(BASE + '/actuator/health', { tags: { name: 'health', kind: 'probe' } });
  if (r.status === 0) fail('backend not reachable at ' + BASE);
  return {};
}

// ---------- helpers ----------
function think(min, max) {
  if (THINK > 0) sleep((min + Math.random() * (max - min)) * THINK);
}
function uid() {
  return 'l28-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}
function playerIndex(base) {
  return base + OFFSET + exec.scenario.iterationInTest;
}
// Business codes that are expected outcomes, not failures: wrong answer etc. are passed per call.
function call(method, path, opts) {
  const o = opts || {};
  const params = { headers: Object.assign({}, o.headers || {}), tags: { name: o.name || path.split('?')[0], kind: o.kind || (method === 'GET' ? 'read' : 'write') } };
  if (o.token) params.headers.Authorization = 'Bearer ' + o.token;
  if (o.ip) params.headers['X-Real-IP'] = o.ip;
  let body = null;
  if (o.json !== undefined) { body = JSON.stringify(o.json); params.headers['Content-Type'] = 'application/json'; }
  else if (o.form !== undefined) { body = o.form; }
  const res = http.request(method, BASE + path, body, params);
  const okHttp = res.status >= 200 && res.status < 300;
  httpFail.add(!okHttp, params.tags);
  let data = null;
  try { data = res.json(); } catch (e) { data = null; }
  const code = data && data.code;
  const expected = (o.allow || []).includes(code) || (o.allowMsg && data && o.allowMsg.test(data.msg || ''));
  const okBiz = okHttp && (code === 200 || code === undefined || expected);
  bizError.add(!okBiz, params.tags);
  if (!okBiz && __ENV.LOAD_DEBUG) console.warn(`${params.tags.name} -> ${res.status} ${code} ${data && data.msg}`);
  return data || {};
}

function login(index) {
  const phone = String(PHONE_BASE + index);
  // Distinct loopback-forwarded IP per player: SmsVerificationService caps checks per IP (100 / 5 min).
  const ip = `10.28.${Math.floor(index / 250) % 250}.${(index % 250) + 1}`;
  const r = call('POST', '/api/login/phone', { form: { phone, code: '123456' }, ip, name: 'login', kind: 'write' });
  if (!r.token) return null;
  return { token: r.token, ip, index };
}

function routeStart(p, topicId, activityId) {
  const q = `topicId=${topicId}&activityId=${activityId || 0}`;
  const nodes = call('GET', `/api/play/nodes?${q}`, { token: p.token, name: 'play/nodes' });
  call('GET', `/api/play/content-manifest?${q}`, { token: p.token, name: 'play/content-manifest' });
  call('GET', `/api/play/route-state?${q}`, { token: p.token, name: 'play/route-state' });
  analytics(p, topicId, [['play_start', null]]);
  return (nodes.data && nodes.data.nodes) || [];
}

function analytics(p, topicId, events) {
  const body = { events: events.map(([eventName, nodeId]) => {
    const e = { eventName, idempotencyKey: uid(), bizType: 'topic', bizId: String(topicId), source: 'l28' };
    if (nodeId) e.propertiesJson = JSON.stringify({ nodeId: String(nodeId) });
    return e;
  }) };
  // 30 / 60 s per member limiter: a real client batches, so do we (one batch per station at most).
  call('POST', '/api/analytics/events/batch', { token: p.token, json: body, name: 'analytics/batch' });
}

function ctx(p, topicId, nodeId) {
  const r = call('GET', `/api/play/action-context?topicId=${topicId}&nodeId=${nodeId}`, { token: p.token, name: 'play/action-context' });
  const d = r.data || {};
  return { routeActionId: uid(), expectedRouteVersion: d.expectedRouteVersion || 0, routeSessionId: d.routeSessionId || 0 };
}

function poll(p, topicId) {
  call('GET', `/api/play/route-state?topicId=${topicId}&activityId=0`, { token: p.token, name: 'play/route-state' });
  call('GET', `/api/play/companionLine?topicId=${topicId}`, { token: p.token, name: 'play/companionLine' });
  if (__ENV.LOAD_L13_PATH) call('GET', `${__ENV.LOAD_L13_PATH}?topicId=${topicId}`, { token: p.token, name: 'L13/reactive' });
}

function finale(p, topicId) {
  call('GET', `/api/play/ending?topicId=${topicId}`, { token: p.token, name: 'play/ending' });
  call('GET', `/api/play/route-state?topicId=${topicId}&activityId=0`, { token: p.token, name: 'play/route-state' });
  call('GET', `/api/play/player-journey/report?topicId=${topicId}&activityId=0`, { token: p.token, name: 'play/player-journey', allow: [500, 404, 403] });
  analytics(p, topicId, [['route_finish', null]]);
}

function advancedStart(p, topicId, nodeId) {
  const r = call('POST', '/api/play/advanced/start', { token: p.token, json: { activityId: 0, topicId, nodeId }, name: 'advanced/start' });
  return r.data || null;
}
function advancedAction(p, s, action, payload) {
  return call('POST', '/api/play/advanced/action', { token: p.token, name: 'advanced/action',
    json: { sessionId: s.sessionId, version: s.version, idempotencyKey: uid(), action, payload: payload || {} } });
}

// ---------- carol route: photo kit (author allows skip) at each tree, branch choice at the end ----------
function carolRun(p) {
  const topicId = CAROL_TOPICS[p.index % CAROL_TOPICS.length];
  const nodes = routeStart(p, topicId, 0);
  if (!nodes.length) return false;
  for (const n of nodes) {
    think(3, 10); // walking between trees, compressed
    const s = advancedStart(p, topicId, n.nodeId);
    if (s && s.status === 'RUNNING') {
      const kit = Object.keys(s.playKit || {});
      // The photo AI check is an external channel (not available on scratch); the author-allowed skip runs the same kit path.
      if (kit.includes('photoCheck')) advancedAction(p, s, 'SKIP_SENSOR_STATION', { game: 'photoCheck' });
      else if (kit.includes('branch')) advancedAction(p, s, 'CHOOSE', { optionId: Math.random() < 0.5 ? 'future' : 'past' });
    }
    const c = ctx(p, topicId, n.nodeId);
    call('POST', '/api/play/arrive', { token: p.token, name: 'play/arrive',
      form: Object.assign({ topicId, nodeId: n.nodeId, longitude: n.longitude, latitude: n.latitude, accuracy: '18' }, c) });
    analytics(p, topicId, [['play_arrive_success', n.nodeId], ['stage_enter', n.nodeId]]);
    think(2, 6); // reading the story segment
    poll(p, topicId);
  }
  finale(p, topicId);
  return true;
}

// ---------- kit route: arrive → answer with hint ladder (wrong first sometimes) → coin flip kit → choice ----------
function kitRun(p) {
  const t = KIT_TOPIC;
  routeStart(p, t, 0);
  const [n1, n2, n3, n4] = KIT_NODES;
  think(2, 6);
  call('POST', '/api/play/arrive', { token: p.token, name: 'play/arrive',
    form: Object.assign({ topicId: t, nodeId: n1, longitude: KIT_COORDS[n1][0], latitude: KIT_COORDS[n1][1], accuracy: '15' }, ctx(p, t, n1)) });
  think(2, 5);
  const c2 = ctx(p, t, n2);
  call('GET', `/api/play/help?runId=${c2.routeSessionId}&nodeId=${n2}`, { token: p.token, name: 'play/help' });
  if (Math.random() < 0.5) {
    call('POST', '/api/play/help/use', { token: p.token, name: 'play/help/use',
      json: { runId: Number(c2.routeSessionId), nodeId: n2, level: 1, requestId: uid() } });
    analytics(p, t, [['hint_open', n2]]);
  }
  if (Math.random() < 0.3) {
    call('POST', '/api/play/answer', { token: p.token, name: 'play/answer', allowMsg: /答案不正确|冷却|稍后/,
      form: Object.assign({ topicId: t, nodeId: n2, answer: '错的' }, ctx(p, t, n2)) });
    analytics(p, t, [['wrong_answer', n2]]);
    think(1, 3);
  }
  call('POST', '/api/play/answer', { token: p.token, name: 'play/answer',
    form: Object.assign({ topicId: t, nodeId: n2, answer: '圣诞' }, ctx(p, t, n2)) });
  think(2, 5);
  const s = advancedStart(p, t, n3);
  if (s && s.status === 'RUNNING') advancedAction(p, s, 'FLIP_COIN', {});
  call('GET', `/api/play/advanced/state?sessionId=${s && s.sessionId}`, { token: p.token, name: 'advanced/state', allow: [500, 400] });
  call('POST', '/api/play/arrive', { token: p.token, name: 'play/arrive',
    form: Object.assign({ topicId: t, nodeId: n3, longitude: KIT_COORDS[n3][0], latitude: KIT_COORDS[n3][1], accuracy: '15' }, ctx(p, t, n3)) });
  poll(p, t);
  think(2, 5);
  call('POST', '/api/play/answer', { token: p.token, name: 'play/answer',
    form: Object.assign({ topicId: t, nodeId: n4, answer: 'B' }, ctx(p, t, n4)) });
  analytics(p, t, [['mission_complete', n4]]);
  finale(p, t);
  return true;
}

export function playerRun() {
  const started = Date.now();
  const p = login(playerIndex(0));
  if (!p) return;
  let ok;
  group('run', () => { ok = Math.random() < CAROL_SHARE ? carolRun(p) : kitRun(p); });
  if (ok) { runsDone.add(1); runTime.add(Date.now() - started); }
}

// ---------- team run: 4 players assemble a team for the upcoming session, then each plays the kit route ----------
export function teamRun() {
  const base = TEAM_OFFSET + exec.scenario.iterationInTest * 4; // team players come from a separate seeded range
  const members = [0, 1, 2, 3].map((k) => login(base + k)).filter(Boolean);
  if (members.length < 2) return;
  const lead = members[0];
  const created = call('POST', '/api/team/create', { token: lead.token, name: 'team/create',
    json: { ownerType: 2, ownerId: TEAM_ACTIVITY, maxMembers: 4 } });
  const team = (created.data && created.data.team) || null;
  if (!team) return;
  for (const m of members.slice(1)) {
    think(1, 3);
    call('POST', '/api/team/join', { token: m.token, name: 'team/join', json: { inviteCode: team.inviteCode } });
  }
  for (const m of members) call('POST', '/api/team/info', { token: m.token, name: 'team/info', json: { teamId: team.id } });
  for (const m of members) { kitRun(m); runsDone.add(1); }
}

export function handleSummary(data) {
  const out = __ENV.LOAD_OUT || '/out/summary.json';
  return { [out]: JSON.stringify(data, null, 1), stdout: textSummary(data) };
}

function textSummary(data) {
  const lines = [`profile=${PROFILE} think=${THINK}`];
  const m = data.metrics;
  const fmt = (v) => (v === undefined ? '-' : v.toFixed(1));
  for (const key of Object.keys(m).filter((k) => k.startsWith('http_req_duration{')).sort()) {
    const v = m[key].values;
    lines.push(`${key.padEnd(60)} n=${v.count} p50=${fmt(v.med)} p95=${fmt(v['p(95)'])} p99=${fmt(v['p(99)'])} max=${fmt(v.max)}`);
  }
  for (const k of ['biz_error_rate', 'http_fail_rate']) if (m[k]) lines.push(`${k} = ${(m[k].values.rate * 100).toFixed(3)}%`);
  if (m.player_runs_completed) lines.push(`player_runs_completed = ${m.player_runs_completed.values.count}`);
  if (m.http_reqs) lines.push(`http_reqs = ${m.http_reqs.values.count} (${m.http_reqs.values.rate.toFixed(1)}/s)`);
  return lines.join('\n') + '\n';
}
