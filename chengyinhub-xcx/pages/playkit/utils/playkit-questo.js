// 按 pages/play/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
/**
 * Questo 新玩法的玩家端字段搬运(UG-01 逐字猜词 / UG-02 图片选项 / UG-03·04 指认结案)。
 * r2 b2-ug-10:谜面翻转(MIRROR/REVERSE)已整体删除,题面一律原样呈现。
 *
 * 只做「服务端事实 → 组件 props」:不判对错、不存答案、不推断提前或成功。
 * 判定、机会、结局段、提前结案全部来自服务端回包(施工清单 UG-01..04、§27.9)。
 */

/** 选项图只认能直接显示的地址:https 或站内路径。media-asset:/http:/data: 一律不出图,只留文字。 */
/** 作者在选项文案里自己写了「A 」「A.」「A、」「（A）」时去掉,界面已经画了字母(否则「A A 许禾自述」)。
 *  只去与本行字母相同的前缀;去完没有字就原样保留。 */
function stripOptionKey(text, key) {
  const raw = String(text == null ? '' : text);
  const k = String(key || '').trim();
  if (!/^[A-Za-z]$/.test(k)) return raw;
  const rest = raw.replace(new RegExp('^\\s*[(（]?' + k + '(?:[)）.．、:：]\\s*|\\s+)', 'i'), '');
  return rest.trim() ? rest : raw;
}
/** 码点切分:补充平面字符各占一格(UG-01 验收④)。 */
function codePoints(text) {
  return Array.from(String(text || ''));
}
/**
 * 逐字猜词提交载荷(服务端三种形状之一)。整词框有字就交整词;否则交全部可编辑槽位。
 * 可编辑 = 非预填、非分隔符;要求每格都有字,缺格返回 null(按钮不亮,不发半截)。
 */
function hangmanPayload(slots, typed, word) {
  const whole = String(word || '').trim();
  if (whole) return { input: whole };
  const out = {};
  const edit = typed || {};
  for (const slot of (Array.isArray(slots) ? slots : Object.keys(slots || {}).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b).map((k) => slots[k]))) {   // slots 可能以 {0:…} 进来(组件属性 type:null,sweep-1211)
    if (slot.kind === 'SEPARATOR' || slot.kind === 'PREFILLED') continue;
    const ch = edit[slot.i] != null && edit[slot.i] !== '' ? edit[slot.i] : (slot.kind === 'FILLED' ? slot.ch : '');
    if (!ch) return null;
    out[String(slot.i)] = ch;
  }
  return Object.keys(out).length ? { slots: out } : null;
}
module.exports = { stripOptionKey, codePoints, hangmanPayload };
