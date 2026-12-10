// 2026-11-21 业主走查(编辑页「试玩」逐个玩法):各玩法组件自身的回归钉子。
// 内嵌(故事流 .chfull__kit / 编辑页 .cg-pv-inline-kit)时 --pk-col-pos:relative、--pk-card-h(-tall):auto、
// --pk-embed-bg 没有章节配色时是 transparent —— 下面每一条都是这个前提下真实出过的坏屏。
const test = require('node:test');
const { zhSource } = require('../helpers/i18n-zh-source.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => zhSource(path.join(ROOT, rel));
const kit = (name, ext) => read(`pages/playkit/components/playkit-${name}/index.${ext}`);
const rule = (css, sel) => {
  const m = css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&') + ' \\{([^}]*)\\}'));
  assert.ok(m, sel + ' 规则不存在');
  return m[1];
};
const minHeightRpx = (body) => {
  const m = body.match(/min-height:\s*(\d+)rpx/);
  return m ? Number(m[1]) : 0;
};
// 主按钮 = cy-play-stage 的直接子节点、带 .g-btn、标签非空
const mainButtons = (wxml) => [...wxml.matchAll(/<view\b[^>]*class="g-btn\b[^"]*"[^>]*>([\s\S]*?)<\/view>/g)];

test('倒计时:内嵌时不塌成 0 高,主按钮是统一 .g-btn', () => {
  // 2026-12-07 业主:与 HTML 原型一致(kitsC)—— 原型 .gk--full 是顺排的一列(标题 / 油灯 .cd / 整宽按钮),
  // .oc 里不再有整块绝对定位的油面,内嵌时由内容撑高,不再需要固定最小高;按钮照原型排在油灯之后、同一列里。
  const css = kit('countdown', 'wxss');
  const oc = rule(css, '.oc');
  assert.match(oc, /display: flex;/);
  assert.match(oc, /flex-direction: column;/);
  assert.doesNotMatch(oc, /min-height:\s*var\(--pk-card-h/);
  assert.match(rule(css, '.oc__lamp'), /height: \d+rpx;/, '油灯有自己的高,内嵌撑得起来');
  assert.doesNotMatch(css, /\.oc__b \{/, '旧的白底描边胶囊应已撤掉');
  const wxml = kit('countdown', 'wxml');
  const btns = mainButtons(wxml);
  assert.equal(btns.length, 1);
  assert.match(btns[0][1], /开始/);
  assert.match(btns[0][0], /bindtap="onStart"/);
  assert.ok(wxml.indexOf('class="g-btn') > wxml.indexOf('class="oc__lamp'), '按钮应排在油灯之后');
});

// 2026-12-07 kitsB:原型 KIT.random 的牌堆 .rd2 在玩法卡的流里、自带 250px 高(不再绝对定位,不会塌)(业主「与 HTML 完全一致」)
test('翻卡:牌堆有自己的高度,不塌(以前只剩「换一张 / 就这张」)', () => {
  const css = kit('random', 'wxss');
  const deck = css.match(/\.rd2 \{([^}]*)\}/)[1];
  assert.ok(Number((deck.match(/height:\s*(\d+)rpx/) || [])[1]) >= 450, '.rd2 自带牌堆高度');
  assert.doesNotMatch(deck, /position:\s*absolute/);
  assert.ok(!/\.dk__actbtn\b/.test(css), '滑动提示按钮已删(按钮,不要滑动 → 点牌即翻)');
  // 2026-12-08 proto/kitsA:原型 KIT.random 这行提示翻开后也留着(结果块排在它下面),不再随 picked 收起
  assert.match(kit('random', 'wxml'), /<view class="sub c">点一张翻开<\/view>/, '扇面提示字是玩法卡的 .sub(读 --gk-mute)');
});

test('分支剧情:选项字不再用 var(--bg) 压在墨色块上(预览里底色透明 → 一排空白框)', () => {
  const css = kit('branch', 'wxss');
  for (const sel of ['.br__opts', '.br__opt', '.br__opt.is-on']) {
    assert.doesNotMatch(rule(css, sel), /color:\s*var\(--(bg|pk-embed-bg)\b/, sel);
  }
  assert.doesNotMatch(rule(css, '.br__opts'), /background:\s*var\(--ink\)/);
  // 2026-12-08 第二轮:选项字的生效值一直是后写那条的 --gk-ink(原型 .opt 墨色);前面那条 var(--sub) 早被盖住,这次作为死声明清掉了 —— 改钉生效的那条
  assert.match(css, /\.br__opt \{[^}]*background: var\(--gk-tile\); color: var\(--gk-ink\);/);
  // 2026-12-08 改:选中行照原型 .opt.sel = 高亮底 + 高亮上的字(--gk-hi / --gk-on,gk-looks 逐外观给,不读 --bg);被盖住的旧墨色规则已删
  assert.match(css, /\.br__opt\.is-on \{ background: var\(--gk-hi\); color: var\(--gk-on\);/);
  assert.match(kit('branch', 'wxml'), /<view class="br__t">\{\{item\.t\}\}<\/view>/);
});

test('弹球 / 掷骰子 / 安静 / 喊一嗓子 / 罗盘:主按钮都是统一 .g-btn,标签非空且字色不读透明底', () => {
  // 2026-12-07 业主:与 HTML 原型一致(kitsC)—— 喊一嗓子的开局入口是原型 .hold 那颗 150px 圆钮(sh__hold,下面单独钉)
  // r7 评审(照原型):弹球没有「开始」(方向键 / 摇一下开局,只剩挑战态的「免费重试」),罗盘没有「开始」(卡一出来就读),
  // 喊一嗓子的圆钮写原型的「按住喊」
  const cases = {
    ballshake: /免费重试/, quiethold: /开始/,
  };
  assert.match(kit('compass', 'wxml'), /class="[^"]*cp__btns[^"]*"[\s\S]*?cp__tri--l[\s\S]*?左转[\s\S]*?右转<view class="cp__tri cp__tri--r"/, 'compass 的转向钮应在 .cp__btns 那一行');
  assert.doesNotMatch(kit('compass', 'wxml'), /bindtap="onStart"/);
  assert.match(kit('ballshake', 'js'), /if \(!\(this\.data\.gres && this\.data\.gres\.ok\)\) this\.onStart\(\);/, '弹球按方向键开局');
  const hold = kit('shout', 'wxml').match(/<view\b[^>]*class="sh__hold"[^>]*>([\s\S]*?)<text class="sh__label">([^<]*)<\/text>/);
  // 2026-12-09 games-c: 原型 G:197 按住喊 —— 按下(touchstart)开局,松手停攒
  assert.ok(hold && /bindtouchstart="onHoldDown"/.test(hold[0]) && /bindtouchend="onHoldUp"/.test(hold[0]) && /按住喊/.test(hold[2]), 'shout 圆钮按下开局、标签写「按住喊」');
  for (const [name, label] of Object.entries(cases)) {
    const btns = mainButtons(kit(name, 'wxml'));
    assert.ok(btns.length >= 1, name + ' 没有 .g-btn 主按钮');
    assert.ok(btns.some(b => label.test(b[1])), name + ' 主按钮没有「开始」');
    for (const b of btns) assert.ok(b[1].replace(/\s+/g, '').length > 0, name + ' 有空标签按钮');
  }
  const dice = kit('diceroll', 'wxml');
  const diceBtns = mainButtons(dice);
  assert.ok(diceBtns.some(b => /bindtap="onRoll"/.test(b[0]) && /掷骰子/.test(b[1])), '内嵌骰子主按钮应写「掷骰子」');
  // 2026-12-07 业主:与 HTML 原型一致(kitsC · dice3d.js d20Game)—— D20 主按钮是按住蓄力的「按住摇骰，松手掷出」
  assert.ok(diceBtns.some(b => /d20__roll/.test(b[0])) && /class="d20__roll-t">[^<]*按住摇骰，松手掷出/.test(dice), 'D20 主按钮应写「按住摇骰，松手掷出」');
  // 旧的各自按钮样式已撤
  for (const [name, sel] of [['ballshake', '.bl__b'], ['quiethold', '.qt__b'], ['shout', '.sh__b'], ['compass', '.cp__b'], ['diceroll', '.dzi__roll']]) {
    assert.ok(!kit(name, 'wxss').includes(sel + ' {'), name + ' 仍留着自己的主按钮样式 ' + sel);
  }
});

test('系统 / 开发说明行已撤(业主:没有说明文字,版面自己说明)', () => {
  const gone = {
    reaction: [/本机记录屏幕变绿到点击的时间差/],
    quiethold: [/只看手机听到的相对音量/, /不是分贝读数/, /thresholdText/],
    ballshake: [/撞击根据本机动作测量/, /不限时，撞满为止/],
    shout: [/使用舒适音量/, /相对音量/, /非分贝/],
    diceroll: [/沙盒预览/, /加值为作者在模板中设定的固定值/, /不计入正式判定/],
  };
  for (const [name, list] of Object.entries(gone)) {
    const wxml = kit(name, 'wxml').replace(/<!--[\s\S]*?-->/g, '');
    for (const re of list) assert.doesNotMatch(wxml, re, name + ' 仍显示 ' + re);
  }
  // 喊一嗓子保留且只保留一句短的安全话
  assert.equal((kit('shout', 'wxml').match(/别对着人喊/g) || []).length, 1);
  // 试玩 D20 只留一句玩家话
  assert.match(kit('diceroll', 'wxml'), /试玩，不计成绩/);
  // 判定屏 / 成绩单位里也不出「本机测量 / 本机相对」
  for (const name of ['reaction', 'shout', 'quiethold']) {
    assert.doesNotMatch(kit(name, 'js'), /'[^'\n]*本机(测量|相对)[^'\n]*'/, name);
  }
});

test('入场不拖慢首屏:这些玩法里没有 >0.1s 的 --pe-d,也没有 >0.2s 的 --pe-dur', () => {
  for (const name of ['countdown', 'random', 'branch', 'ballshake', 'diceroll', 'quiethold', 'shout', 'reaction', 'compass']) {
    const wxml = kit(name, 'wxml');
    for (const [, v] of wxml.matchAll(/--pe-d:\s*([\d.]+)s/g)) assert.ok(Number(v) <= 0.1, `${name} --pe-d:${v}s`);
    for (const [, v] of wxml.matchAll(/--pe-dur:\s*([\d.]+)s/g)) assert.ok(Number(v) <= 0.2, `${name} --pe-dur:${v}s`);
  }
  // L02-145/184:零件上的 --pe-dur 早已不生效(已删);时长由 play-surface 的 .pe.pe 统一压到 --cy-motion-fade-swap(200ms)
  const surface = zhSource(path.join(ROOT, 'pages/playkit/style/play-surface.wxss'));
  assert.match(surface, /\.pe\.pe \{[^}]*--pe-run: var\(--cy-motion-fade-swap, 200ms\)/);
});
