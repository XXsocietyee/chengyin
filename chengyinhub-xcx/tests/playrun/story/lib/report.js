'use strict';
/* 每条检查攒一串小项；整条取最差的一个。「常驻」的未验（真机之类）只列出来，不拖累整条。 */
const RANK = { 没过: 3, 未交付: 2, 未验: 1, 过: 0 };
class Check {
  constructor(id, name) { this.id = id; this.name = name; this.items = []; this.ms = 0; }
  add(st, what, ev) { this.items.push({ 状态: st, 项: what, 证据: ev || '' }); return st === '过'; }
  is(cond, what, ev, bad) { return this.add(cond ? '过' : '没过', what, cond ? ev : bad == null ? ev : bad); }
  none(comp) { this.add('未交付', comp, '组件还没合进来'); }
  skip(what, why) { this.add('未验', what, why); }
  always(what, why) { this.items.push({ 状态: '未验', 项: what, 证据: why, 常驻: true }); }
  get status() { const l = this.items.filter((x) => !x.常驻); return l.length ? l.reduce((a, b) => (RANK[b.状态] > RANK[a] ? b.状态 : a), '过') : '未验'; }
}
module.exports = { Check, RANK };
