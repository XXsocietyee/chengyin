// 服务器给的一局状态 → 这两个组件自己用的名字。合同（contract/dice-run v1）改了，只改这一处。
function read(run) {
  const r = run && typeof run === 'object' ? run : {}, s = r.start || null, c = r.caps || {};
  return {
    on: r.enabled !== false && !!run,
    ver: Number(r.stateVersion) || 0,
    id: r.sessionId == null ? '' : String(r.sessionId),
    phase: r.phase || '',
    lead: (r.say && r.say.lead) || '',
    pet: r.pet || '',
    clue: typeof r.clue === 'string' ? r.clue.trim() : '',
    start: s && { n: Number(s.n), ok: s.ok === true, extra: Math.max(0, Number(s.extra) || 0), base: Number(s.base) || 0 },
    suggest: r.suggest || null,
    stat: r.stat || null,
    caps: { hp: c.hp || 5, sta: c.sta || 10, luck: c.luck == null ? 5 : c.luck },
  };
}

module.exports = { read };
