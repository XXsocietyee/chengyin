'use strict';
// 子组件的 data 里，要从一局状态和故事页资料（page）拼出来的那几份。接口见各组件的 HOOK.md。
const last = (list) => list[list.length - 1] || null;

// 支线的剧情选择，转成外壳认的 kit。steps 是数组时只有现在这一步（#584），旧格式是整份步骤加 start。q-shell/side.js（dice/m5-0）合进来以后换成它的 sideKit。
// 别的题型由故事页用现有的 pickPlayKit 转好，放在 question 的 kit 里带进来
function side(run, d) {
  const q = run.side && run.side.question;
  if (!q || d.kit || !q.config.steps) return d;
  const { config } = q;
  const step = (Array.isArray(config.steps) ? config.steps[0] : { id: config.start, ...config.steps[config.start] }) || {};
  const kit = {
    type: 'branch', nodeId: 'side', sessionId: 'side', version: run.side.tries, title: step.title || config.title || run.side.title, body: step.body || step.text || '',
    stepId: step.id, ended: run.side.done, failureSeq: 0, options: (step.options || []).map((o) => ({ id: o.id, t: o.label || o.text })),
  };
  return { ...d, kit, name: run.side.title };
}

function card(run, page) {
  const { ending } = run;
  const echo = run.echo || [];
  return {
    actions: [{ type: 'share', text: '分享' }, { type: 'again', text: '再走一条线' }, { type: 'record', text: '这一趟的记录' }],
    ...page.card,
    dice: [run.start, run.mid, run.end].filter(Boolean),
    serial: run.card ? run.card.serial : '',
    date: run.card ? run.card.completedAt : '',
    said: last(echo.filter((e) => e.stop !== 0)),
    sideSaid: last(echo.filter((e) => e.stop === 0)),
    closing: last(ending.lines) || (page.ending || {}).closing || '',
  };
}

// 服务器那一段路叫 paper 的，组件叫 carry
function leg(m) { return m.leg && m.leg.paper && !m.leg.carry ? { ...m, leg: { ...m.leg, carry: m.leg.paper } } : m; }

function dress(part, run, page = {}) {
  const d = part.data;
  if (part.name === 'run-duel') return { ...d, icons: page.icons || {} };
  if (part.name === 'run-points' || part.name === 'run-ball') return { ...d, ...(page.ball && part.name === 'run-ball' ? page.ball : {}) };
  if (part.name === 'q-shell') return d.stop === 0 ? side(run, d) : d;
  if (part.name === 'run-pet-mode') return leg({ ...page.petMode, ...d });
  if (part.name === 'run-pet') return { ...page.petAt, ...d };
  if (part.name === 'story-ending') return { ...page.ending, ...d };
  if (part.name === 'run-card') return { ...card(run, page), ...d };
  return d;
}

module.exports = { dress };
