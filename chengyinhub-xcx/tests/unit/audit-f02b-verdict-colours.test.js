'use strict';
// 2026-11-24 主人规则:每个玩法里「过」恒为成功绿、「没过」恒为危险红,不随路线外观 / 玩法皮肤的强调色变。
// 皮肤与路线外观会改写 --ok / --accent(--pk-embed-ok / --pk-embed-accent),所以判定样式只能读状态 token。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const RULES = [
  // 2026-12-07 合入:问答文字行是 kitsA 的原型卡面(--gk-yes / --gk-no),不再读状态 token;图片圈仍是状态色
  ['pages/playkit/components/playkit-qa/index.wxss', ['.qa__pic.is-right .qa__pic-ring'], ['.qa__pic.is-wrong .qa__pic-ring']],
  // 2026-12-07 kitsB:原型 KIT.pricePair 对 = .pp__i.yes 绿圈,错 = .no 只变淡缩小、不着红
  ['pages/playkit/components/playkit-pricepair/index.wxss', ['.pp__i.yes'], []],
  // 2026-12-07 kitsB:原型 KIT.mixer 对 = .mx__t.yes 内圈绿,错 = .no 只变淡
  ['pages/playkit/components/playkit-mixer/index.wxss', ['.mx__t.yes'], []],
  ['pages/playkit/components/playkit-journey-check/index.wxss', ['.jc__fill.is-ok', '.jc__dc.is-ok', '.jc__verdict--ok'], ['.jc__fill.is-no', '.jc__dc.is-no', '.jc__verdict--no']],
  // 2026-12-08 kitsB: 原型 KIT.photoCheck 过了的那句(.gk-won__a「已打卡」)是外观墨色,绿只在点阵勾(cy-gk-mark)上;没过 / 没传上去仍恒为危险红
  ['pages/playkit/components/playkit-photocheck/index.wxss', [], ['.pc__verdict--no']],
  ['pages/playkit/components/playkit-hangman/index.wxss', ['.hm__cell.is-ok', '.hm__fb'], ['.hm__in.is-wrong', '.hm__err']],
  ['pages/playkit/style/letter-pool.wxss', ['.lp__slot.is-ok'], ['.lp__slot.is-wrong']],
  ['pages/playkit/components/playkit-match/index.wxss', ['.ma__anchor.is-right, .ma__line.is-right', '.ma__fb.is-ok'], ['.ma__fb.is-no']],
  ['pages/playkit/components/playkit-sort/index.wxss', ['.so__row.is-right .so__no', '.so__fb.is-ok'], ['.so__fb.is-no']],
  ['pages/playkit/components/playkit-classify/index.wxss', ['.cf__fb.is-ok'], ['.cf__fb.is-no']],
  ['pages/playkit/components/playkit-accusation/index.wxss', [], ['.ac__end--bad .ac__vt', '.ac__err']],
  // 2026-12-07 kitsB:原型 KIT.hidden 命中是 .hd__ring.ok 绿圈,没有点 / 清单(业主「与 HTML 完全一致」)
  ['pages/playkit/components/playkit-hidden/index.wxss', ['.hd__ring--ok'], []],
  // 2026-12-08 kitsB: 原型 KIT.typeIn 判对走 gameApi.ok —— 绿色在点阵勾记号(gk-mark)上,那一句是墨色 .gres__t;绿字 .ti__done 撤掉
];

function bodyOf(css, selector) {
  // 选择器可以单独成条,也可以在一组「a, b { … }」里
  const i = [' {', '{', ', '].map((t) => css.indexOf(selector + t)).filter((n) => n >= 0).sort((x, y) => x - y)[0];
  assert.ok(i === undefined || !/[\w-]/.test(css[i - 1] || ''), 'selector boundary ' + selector);
  assert.ok(i >= 0, 'missing rule ' + selector);
  const open = css.indexOf('{', i);
  return css.slice(open + 1, css.indexOf('}', open));
}

for (const [file, pass, fail] of RULES) {
  test(`pass is success green and fail is danger red: ${path.basename(path.dirname(file))}`, () => {
    const css = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const sel of pass) {
      const body = bodyOf(css, sel);
      assert.match(body, /var\(--cy-color-status-success\)/, sel);
      assert.doesNotMatch(body, /var\(--(ok|accent|lk-a|pk-embed-[\w-]+)\b/, sel);
    }
    for (const sel of fail) {
      const body = bodyOf(css, sel);
      assert.match(body, /var\(--cy-color-status-danger\)/, sel);
      assert.doesNotMatch(body, /var\(--(ok|accent|lk-a|pk-embed-[\w-]+)\b/, sel);
    }
  });
}
