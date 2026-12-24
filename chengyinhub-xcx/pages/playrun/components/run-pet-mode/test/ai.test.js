/* 「说点别的」：node test/ai.test.js。先走纯逻辑（每一种结果、每一种离开），再把真组件和真总控装进假的小程序从头走。
   回话全是假的：没有接后端，也没有真的 AI。 */
const assert = require('assert'), path = require('path');
const XCX = path.resolve(__dirname, '../../../../..'), { createEnv } = require(path.join(XCX, 'tests/playrun/pet/lib/host.js')), { createChat, stand, miss, cut, SLOW, LEAST } = require('../ai.js'), W = require('../lines.js'), { speakAs } = require('../../run-pet/pets.js'), space = require('../../run-pet/space.js'), { len } = require('../../run-pet/bubble.js');
const PETS = ['peng', 'douya', 'gudu', 'mashu', 'mian'], KNOWN = new Set(W.all()), LINE = '你走慢点，我好等你。', OK = { ok: true, line: LINE, ai: true, left: 29 }, WHY = ['off', 'limit', 'unsafe', 'slow', 'topic', 'error'];
const list = []; const it = (n, f) => list.push([n, f]);

/* ---------- 纯逻辑 ---------- */
function desk() {
  const d = { now: 0, jobs: [], sent: [], said: [], thinks: 0 };
  d.go = ms => { const end = d.now + ms; for (;;) { const j = d.jobs.filter(q => q.at <= end).sort((a, b) => a.at - b.at)[0]; if (!j) break; d.jobs.splice(d.jobs.indexOf(j), 1); d.now = j.at; j.fn(); } d.now = end; };
  d.chat = createChat({ after: (ms, fn) => { const j = { at: d.now + ms, fn }; d.jobs.push(j); return () => { const i = d.jobs.indexOf(j); if (i >= 0) d.jobs.splice(i, 1); }; }, send: (id, q) => d.sent.push([id, q]), think: () => d.thinks++, done: r => d.said.push([d.now, r]), ctx: () => ({ m: 60 }) }); return d;
}
const ask = (d, text = '今天天气真好') => d.chat.ask({ text, pet: 'peng', stop: 3 });
it('发出去的就四样，字数和空格先收拾好', () => {
  const d = desk(); assert(ask(d, '  今天\n天气真好 ')); assert.deepStrictEqual(d.sent, [[1, { text: '今天 天气真好', pet: 'peng', stop: 3, v: 1 }]]); assert.strictEqual(d.thinks, 1);
  for (const t of ['', '   ', '\n', null, '字'.repeat(61)]) { const e = desk(); assert(!ask(e, t), String(t)); assert(!e.sent.length && !e.said.length && !e.thinks); } const e = desk(); assert(ask(e, '字'.repeat(60)));
});
it('说成了：标着是 AI 说的；太快也先想一下；同一句回两次只说一次', () => {
  const d = desk(); ask(d); d.chat.heard(1, OK); assert(!d.said.length); d.go(LEAST); assert.deepStrictEqual(d.said, [[LEAST, { lines: [LINE], ai: true, do: {} }]]); d.chat.heard(1, OK); d.go(9000); assert.strictEqual(d.said.length, 1); assert(!d.chat.busy);
});
it('没说成的每一种：用现成的台词，不标 AI，一句不新编', () => {
  for (const why of [...WHY, 'net', '没见过的', undefined]) { const d = desk(); for (let i = 0; i < 4; i++) { ask(d); d.go(800); d.chat.heard(i + 1, { ok: false, why }); } assert.strictEqual(d.said.length, 4, why); d.said.forEach(([, r]) => { assert(!r.ai && r.lines.length); r.lines.forEach(t => assert(KNOWN.has(t), t)); }); if (why === 'topic') assert.deepStrictEqual(d.said[0][1].lines, W.answer('answer', {}).lines); else assert(d.said[0][1].lines[0] !== d.said[1][1].lines[0], '总是同一句 ' + why); }
});
it('坏的回话：空的、不是字、没标 ai，都当没说成', () => { for (const r of [null, undefined, {}, { ok: true }, { ok: true, line: '', ai: true }, { ok: true, line: 5, ai: true }, { ok: true, line: LINE }, { ok: 'true', line: LINE, ai: true }, 'x']) { const d = desk(); ask(d); d.go(600); d.chat.heard(1, r); assert(d.said.length === 1 && !d.said[0][1].ai && KNOWN.has(d.said[0][1].lines[0]), JSON.stringify(r)); } });
it('整个三秒：到点就用现成的，回来晚了不插话', () => { const d = desk(); ask(d); d.go(SLOW - 1); assert(!d.said.length); d.go(1); assert.strictEqual(d.said.length, 1); assert.strictEqual(d.said[0][0], 3000); d.chat.heard(1, OK); d.go(9000); assert.strictEqual(d.said.length, 1); });
it('连点只发一句；上一句的回话不会落到下一句头上', () => { const d = desk(); for (let i = 0; i < 10; i++) ask(d); assert.strictEqual(d.sent.length, 1); d.go(SLOW); assert(ask(d, '第二句')); d.go(500); d.chat.heard(1, OK); assert.strictEqual(d.said.length, 1); d.chat.heard(2, OK); assert.strictEqual(d.said.length, 2); });
it('丢掉以后什么都不剩，还能再说', () => { const d = desk(); ask(d); d.chat.drop(); assert(!d.jobs.length); d.chat.heard(1, OK); d.go(9000); assert(!d.said.length); d.chat.drop(); assert(ask(d)); });
it('心里难受的，不管哪种没说成都不拿玩笑接；打的就是那排里的一句，照那一句答', () => {
  for (const why of WHY) assert.deepStrictEqual(miss(why, '我真的不想活了', {}, () => 0).lines, W.answer('sad', {}).lines); assert.deepStrictEqual(miss('slow', '你是谁', { m: 60 }, () => 0).lines, W.answer('who', {}).lines); assert.deepStrictEqual(miss('topic', '还有多远', { m: 60 }, () => 0).lines, ['还有 60 米，我闻到了。']);
});
it('长的拆开说，一个字不少', () => { for (const t of [LINE, '今天的风好大呀，我的帽子差点就飞走了。你也把外套扣好，我们慢慢走不着急。', '字'.repeat(40), '好！', '……']) { const c = cut(t); assert.strictEqual(c.join(''), t); assert(c.length <= 3 && c.every(Boolean), c); const s = cut(t, 8); assert.strictEqual(s.join(''), t); assert(s.every(q => q && len(q) <= 8), s); } assert.strictEqual(cut(LINE).length, 1); assert(cut('给信得过的人打个电话，或者拨 12356，有人会听你说。', 8).some(q => q.includes('12356')), '号码拆开了'); });
it('放得下：六种屏、五只、路上和到站，说到哪一句都没有省略号', async () => {
  for (const [w, h] of [[320, 568], [360, 640], [375, 667], [360, 780], [390, 844], [430, 932]]) for (const pet of PETS) for (const far of [0, 1]) { const x = open({ pet, size: { w, h }, leg: far ? {} : { m: 0, arrived: true } }), t = '今天风好大，我的毛都吹乱了。你走慢点，我好等你，咱们一块儿走吧。'; await x.go(4600); x.say('好大的风'); await x.go(600); let all = '', last = ''; const p = x.self.selectComponent('#pet'); x.heard({ ok: true, ai: true, line: t }); for (let i = 0; i < 200 && all.length < t.length; i++) { const now = p.data.lines.map(q => q.t).join(''); if (now && now !== last && now !== '…') { assert.strictEqual(now, p.data.line, [w, h, pet, far].join()); all += now; } last = now; await x.go(100); } assert.strictEqual(all, t, [w, h, pet, far].join()); clean(x); }
});
it('键盘上面站得下：五种屏，脚在输入框上面，头和气泡在顶上那排下面', () => {
  for (const [w, h, top, kb] of [[320, 568, 66, 253], [375, 667, 66, 260], [390, 844, 93, 336], [430, 932, 105, 346], [360, 640, 66, 270]]) for (const m of ['free', 'arrive']) { const v = space.view(m, w, h), bar = h - kb - 52, p = stand(v, top + 44, bar), q = space.toScreen(v, { x: 0, near: p.near }), feet = q.y - p.sink; assert(feet <= bar - 9, [w, h, m, feet, bar].join()); assert(feet - q.tall - 58 >= top + 40, [w, h, m, 'head', feet - q.tall].join()); assert(q.tall >= 40, [w, h, q.tall].join()); }
});

/* ---------- 真组件 ---------- */
const DIR = 'pages/playrun/components/run-pet-mode/index', RUN = { v: 1, enabled: true, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [] }, LEG = { thing: 'clock', part: 'hand', play: 'strike', stop: 3, m: 200, m0: 300, got: true, carry: 'card' };
function open(o = {}) {
  const e = createEnv({ root: XCX, size: o.size }), i = e.make(DIR, { show: true, look: o.look || 'paper', reduced: !!o.reduced, run: { ...RUN, pet: o.pet || 'peng' }, data: { leg: o.leg === null ? null : { ...LEG, ...o.leg }, anchor: 1, chat: o.chat !== false, art: { base: 'x' }, over: !!o.over } });
  const x = { e, i, self: i.self, go: ms => e.clock.wait(ms), cls: c => i.find(n => String(n.at.class || '').split(/\s+/).includes(c)), asks: () => x.cls('rm__ask').map(n => n), sent: () => i.events.filter(q => q.n === 'act' && q.d.type === 'pet.chat').map(q => q.d.payload), bub: () => { const p = i.self.selectComponent('#pet'); return p ? { line: p.data.line, tag: p.data.tag } : { line: '', tag: '' }; } };
  const words = n => (n.kids || []).map(q => q.text != null ? q.text : words(q)).join(''); x.other = () => i.find(n => n.at.bindtap === 'chatOpen')[0]; x.words = words;
  x.type = t => x.self.chatInput({ detail: { value: t } }); x.keys = h => x.self.chatKeys({ detail: { height: h } }); x.send = () => i.fire(x.cls('rm__send')[0], 'tap'); x.say = t => { i.tap(x.other()); x.type(t); x.send(); }; x.heard = r => x.self.heard(x.sent().at(-1).id, r); return x;
}
const clean = x => assert(!x.e.errors.length, x.e.errors.map(q => q.stack || q).join('\n'));
it('开关关着：没有那一格，别的一样不变', async () => { const a = open({ chat: false }), b = open(); await a.go(3000); await b.go(3000); assert(!a.other() && b.other()); { const ids = x => x.asks().map(n => n.at['data-id']), B = ids(b); assert(B.length >= ids(a).length); assert.strictEqual(B.at(-1), 'chat', '不在最后'); } assert(!a.cls('rm__type').length); a.self.chatOpen(); assert(!a.self.data.typing); clean(a); clean(b); });
it('五只各走一遍：点开、打字、想、说、标着；没说成的不标；玩家的字不留在画面上', async () => {
  for (const pet of PETS) {
    const x = open({ pet }); await x.go(3000); x.i.tap(x.other()); assert(x.cls('rm__in').length && x.cls('rm__send').length); const f = x.cls('rm__in')[0].at; assert.strictEqual(f['adjust-position'], false); assert.strictEqual(+f.maxlength, 60); x.send(); assert(!x.sent().length, '空的也发了'); x.type('今天天气真好'); x.send(); x.self.chatSend();
    assert.deepStrictEqual(x.sent(), [{ id: 1, text: '今天天气真好', pet, stop: 3, v: 1 }]); assert(!x.self.data.typing && !x.cls('rm__in').length); assert(!JSON.stringify(x.self.data).includes('今天天气真好')); assert.deepStrictEqual(x.bub(), { line: '…', tag: '' });
    await x.go(700); x.heard(OK); assert.deepStrictEqual(x.bub(), { line: LINE, tag: 'AI 生成' }); await x.go(6000); assert(x.bub().tag === '' || x.bub().line === '');
    x.say('再说一句'); await x.go(700); x.heard({ ok: false, why: 'topic' }); assert.deepStrictEqual(x.bub(), { line: speakAs('我知道也不说。', pet), tag: '' }); await x.go(6000); clean(x);
  }
});
it('「…」一直露到它开口；三秒没回自己接上，晚到的不插话', async () => { const x = open(); await x.go(3000); x.say('在干嘛呢'); await x.go(2900); assert.strictEqual(x.bub().line, '…'); await x.go(150); const t = x.bub(); assert(t.line && t.line !== '…' && !t.tag); x.heard(OK); assert.deepStrictEqual(x.bub(), t); clean(x); });
it('收起的每一种：点别处、返回、键盘收了；返回先收输入框，再按才离开', async () => {
  const x = open(); await x.go(3000); const up = () => { x.i.tap(x.other()); assert(x.self.data.typing); x.keys(336); assert(x.self.data.lift > 0, JSON.stringify([x.self.data.lift, x.self.data.typing, x.e.errors.map(String)])); }, down = () => { assert(!x.self.data.typing && !x.self.data.sink && x.other()); };
  up(); x.i.tap(x.cls('rm__away')[0]); down(); up(); assert.strictEqual(x.self.back(), true); down(); assert(x.cls('rm').length && !x.i.events.some(q => q.n === 'done')); up(); x.keys(0); x.keys(300); await x.go(400); assert(x.self.data.typing, '换输入法被当成收了'); x.keys(0); await x.go(400); down(); assert.strictEqual(x.self.back(), true); assert(!x.cls('rm').length); assert(!x.sent().length); clean(x);
});
it('离开的每一种：藏页面、退出、返回、开始玩、又点了别的，都不插话，不留计时器', async () => {
  const far = { m: 0, arrived: true }; const WAYS = { hide: x => x.i.page('hide'), show: x => x.i.props({ show: false }), back: x => x.self.back(), play: x => x.self.start(), ask: x => { x.i.tap(x.asks()[0]); } };
  for (const k of Object.keys(WAYS)) { const x = open({ leg: far }); await x.go(5000); x.say('你好呀'); await x.go(500); WAYS[k](x); x.heard(OK); if (k === 'hide') { await x.go(4000); x.i.page('show'); } await x.go(1000); assert.notStrictEqual(x.bub().line, LINE, k); assert(!x.bub().tag, k); if (/show|back/.test(k)) assert.strictEqual(x.e.clock.count(), 0, k + ' 还有计时器'); clean(x); }
  for (const k of ['hide', 'show', 'play']) { const x = open({ leg: far }); await x.go(5000); x.i.tap(x.other()); x.keys(300); x.type('打到一半'); WAYS[k](x); assert(!x.self.data.typing && !x.self.data.typed, k); clean(x); }
});
it('小游戏里没有这一格，玩完也没有', async () => { const x = open({ leg: { m: 0, arrived: true } }); await x.go(5000); assert(x.other()); x.self.start(); assert(!x.other()); x.self.chatOpen(); assert(!x.self.data.typing); clean(x); });
it('打字时它退到键盘上面，说完回到家门口；没有站、走完一章、减弱动态也照样', async () => {
  for (const o of [{}, { leg: { m: 0, arrived: true } }, { leg: null }, { leg: null, over: true }, { reduced: true }, { size: { w: 320, h: 568 } }]) { const x = open(o); await x.go(9000); x.i.tap(x.other()); const kb = o.size ? 253 : 336; x.keys(kb); await x.go(3500); const at = x.self.tell('at'); { const h = o.size ? 568 : 844, v = require('../../run-pet/space.js').view(x.self.data.mode, x.self.w, x.self.h), foot = v.hor + (v.foot - v.hor) * at.near - x.self.data.sink; assert(at.near < .8 && foot <= h - kb - 44 + 1, '脚在输入框底下 ' + JSON.stringify([o, at, foot])); } x.type('你好'); x.send(); await x.go(600); x.heard(OK); assert(x.bub().tag && x.bub().line === (o.size ? '你走慢点，' : LINE), JSON.stringify([o, x.bub()])); /* 小屏一句一句说 */ let home = 0; for (let i = 0; i < 60 && !home; i++) { await x.go(100); home = x.self.near(); } assert(home, JSON.stringify([o, x.self.tell('at')])); assert.strictEqual(x.sent()[0].stop, o.leg === null ? 0 : 3); clean(x); }
});
it('能点的都念得出来', async () => { const x = open(); await x.go(3000); x.i.tap(x.other()); assert.strictEqual(x.cls('rm__in')[0].at['aria-label'], '跟阿蓬说'); assert.strictEqual(x.cls('rm__away')[0].at['aria-label'], '收起输入框'); assert.strictEqual(x.cls('rm__send')[0].at['aria-role'], 'button'); assert.strictEqual(x.cls('rm__send')[0].at['hover-class'], 'none'); x.type('好'); assert.strictEqual(x.cls('rm__send')[0].at['hover-class'], 'rm-press'); clean(x); });
module.exports = { list };
if (require.main === module) (async () => { let bad = 0; for (const [n, f] of list) { try { await f(); console.log('过\t' + n); } catch (e) { bad++; console.log('没过\t' + n + '\t' + String(e.stack || e).split('\n').slice(0, 4).join(' | ')); } } process.exit(bad ? 1 : 0); })();
