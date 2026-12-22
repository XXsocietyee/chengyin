// 主题列表行的起价:有票种读 minAmout,只有自玩票时读 selfPlayPrice,两者都有取低的那个
// (与后端 PublicContentCatalogServiceImpl.applyPrice 同一规则)。
// 列表接口没有票种时把 minAmout 下发成 0,直接显示会把 ¥29 的路线写成「¥0 起」。
function num(raw) {
  if (typeof raw !== 'number' && (typeof raw !== 'string' || raw.trim() === '')) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** 起价;真免费返回 0,认不出返回 null。 */
function priceFrom(row) {
  if (!row) return null;
  const ticket = num(row.minAmout != null ? row.minAmout : (row.minAmount != null ? row.minAmount : row.price));
  // 自玩票没开售时自玩价是旧值,不算;此时票种又是 0,分不清「免费」和「没有票种」,按认不出处理
  if (row.selfPlay != null && Number(row.selfPlay) !== 1) return ticket || null;
  const solo = num(row.selfPlayPrice);
  if (!solo) return ticket;
  return ticket ? Math.min(ticket, solo) : solo;
}

module.exports = { priceFrom };
