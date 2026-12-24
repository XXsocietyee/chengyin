'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RUN = path.resolve(__dirname, '../../pages/playrun');
const { LOOKS, PALS, choiceStyle } = require(path.join(RUN, 'core/look.js'));
const S = require(path.join(RUN, 'skins/index.js'));
const { skin, skinVars, contrast, mix, dieResult, dieLook, luckTone, dieFlat, choiceSkin } = S;

// 无头浏览器打开网页原型，一套一套切过去读到的值（getComputedStyle；骰子取 DSKIN；竹简取着色器收到的颜色）。
// page：bg ink mute acc acc2 card popc ctl dim glass line。go：主按钮底、字，次按钮底、字，最重的字色。
// choice：圆形句号是两张底各自的 [底 字]，竹简是 [简面 灯管]。
const WEB = {
  'stardust/default': {
    page: '#0a0a0a #f2f2f0 #9aa0aa #e9e2d0 #9aa0aa #1d1d1c #2a2a2a #343433 #b1b1b0 rgba(242,242,240,.08) rgba(242,242,240,.14)',
    light: false,
    die: '#e6e9ef #ffffff #ffffff',
    ink: '#ffffff',
    ok: '#e6e9ef #12883b #7acc9a',
    no: '#e6e9ef #e0251b #f48986',
    go: '#ffffff #0b0b10 rgba(255,255,255,.1) #ffffff #f5f5f4',
    choice: '#f5f5f4 #0a0a0a #0a0a0a #f5f5f4',
  },
  'stardust/red': {
    page: '#2a0e12 #fff4f5 #e0aab1 #ffb8ac #e0aab1 #3b2024 #482e32 #50373b #c3b4b5 rgba(255,244,245,.08) rgba(255,244,245,.14)',
    light: false,
    die: '#b3322b #ffeadf #ffb9a4',
    ink: '#ffeadf',
    ok: '#f3f1ed #12883b #80cf99',
    no: '#f3f1ed #e0251b #fa8d85',
    go: '#ffffff #0b0b10 rgba(255,255,255,.1) #ffffff #fff7f8',
    choice: '#fff7f8 #2a0e12 #2a0e12 #fff7f8',
  },
  'stardust/yellow': {
    page: '#2a2208 #fffbef #dfcd9a #f2d58a #dfcd9a #3b331a #484028 #504932 #c3beae rgba(255,251,239,.08) rgba(255,251,239,.14)',
    light: false,
    die: '#e2ad35 #2b1d05 #fff0bf',
    ink: '#2b1d05',
    ok: '#f3f1ed #12883b #80cf99',
    no: '#f3f1ed #e0251b #fa8d85',
    go: '#ffffff #0b0b10 rgba(255,255,255,.1) #ffffff #fffcf3',
    choice: '#fffcf3 #2a2208 #2a2208 #fffcf3',
  },
  'stardust/blue': {
    page: '#0e1914 #f2f4ef #a6b4ab #dce8d2 #a6b4ab #202b26 #2d3732 #37413c #b5c1b9 rgba(242,244,239,.08) rgba(242,244,239,.14)',
    light: false,
    die: '#1f6a5a #e6fff6 #9fe3cf',
    ink: '#e6fff6',
    ok: '#f3f1ed #12883b #80cf99',
    no: '#f3f1ed #e0251b #fa8d85',
    go: '#ffffff #0b0b10 rgba(255,255,255,.1) #ffffff #f5f7f3',
    choice: '#f5f7f3 #0e1914 #0e1914 #f5f7f3',
  },
  'stardust/white': {
    page: '#f5f6f8 #111318 #575e6c #111318 #575e6c #e3e4e6 #d5d6d9 #cccdd0 #515357 rgba(17,19,24,.08) rgba(17,19,24,.14)',
    light: true,
    die: '#1b1c21 #ffffff #8a8f9c',
    ink: '#ffffff',
    ok: '#1b1c21 #22b455 #1f703e',
    no: '#1b1c21 #ff3b30 #982d29',
    go: '#111318 #ffffff rgba(17,19,24,.1) #111318 #0e0e0f', // 网页是深色玻璃上的白药丸，这里换了，见 material.js
    choice: '#0e0e0f #f5f6f8 #f5f6f8 #0e0e0f',
  },
  'paper/default': {
    page: '#1c1a18 #eee6d2 #bdb299 #d9a93f #a89c80 #2a2724 #302c28 #3a3631 #c8bfa8 rgba(238,230,210,.08) rgba(238,230,210,.14)',
    light: false,
    die: '#17130f #e4b850 #b98f35',
    ink: '#e4b850',
    ok: '#17130f #22b455 #1d6c36',
    no: '#17130f #ff3b30 #972921',
    go: '#d9a93f #1c1a18 rgba(238,230,210,.09) #eee6d2 #f2ecdd',
    choice: '#33312f',
  },
  'paper/red': {
    page: '#f2ead8 #2a2420 #5d524c #b02c24 #5d524c #f6f0e2 #f7f1e4 #e4dccb #5e554e rgba(42,36,32,.06) rgba(176,44,36,.22)',
    light: true,
    die: '#b23a2a #fff1dc #ffc7ae',
    ink: '#fff1dc',
    ok: '#f3f1ed #12883b #80cf99',
    no: '#f3f1ed #e0251b #fa8d85',
    go: '#b02c24 #fbf6ec rgba(42,36,32,.09) #2a2420 #1a1613',
    choice: '#faf6e9',
  },
  'paper/yellow': {
    page: '#e4d0a6 #2e2416 #47381f #8a2b1c #55442b #ead8b2 #edddba #d6c196 #55462e rgba(46,36,22,.08) rgba(46,36,22,.16)',
    light: true,
    die: '#f6ebcf #5a2c16 #a9824f',
    ink: '#5a2c16',
    ok: '#f6ebcf #12883b #81cd8c',
    no: '#f6ebcf #e0251b #fb8a78',
    go: '#8a2b1c #fbf6ec rgba(46,36,22,.09) #2e2416 #1b160e',
    choice: '#f5ecd6',
  },
  'paper/blue': {
    page: '#d2b286 #1e140a #2a1e12 #8e2a1e #2a1e12 #bc9a70 #c2a27a #a5845c #2a1e12 rgba(42,30,18,.08) rgba(42,30,18,.16)',
    light: true,
    die: '#27405f #f3e7cd #a9bcd2',
    ink: '#f3e7cd',
    ok: '#27405f #22b455 #24805a',
    no: '#27405f #ff3b30 #9e3d45',
    go: '#8e2a1e #fbf6ec rgba(30,20,10,.09) #1e140a #140f09',
    choice: '#eee1ca',
  },
  'paper/white': {
    page: '#f4f0e6 #1f1c18 #5f5950 #b0302a #5f5950 #f8f5ee #faf7f1 #e6e1d6 #5a554d rgba(31,28,24,.06) rgba(31,28,24,.12)',
    light: true,
    die: '#26231f #f4ecdb #a59a86',
    ink: '#f4ecdb',
    ok: '#26231f #22b455 #24733d',
    no: '#26231f #ff3b30 #9d3028',
    go: '#b0302a #fbf6ec rgba(31,28,24,.09) #1f1c18 #15120f',
    choice: '#fbf8ef',
  },
  'survival/default': {
    page: '#0e1012 #e4e7e9 #caced2 #ff8a3d #8e959a #1f2123 #2c2e30 #353739 #d2d5d7 rgba(228,231,233,.08) rgba(228,231,233,.14)',
    light: false,
    die: '#373c43 #ffd54a #98a1ab',
    ink: '#ffd54a',
    ok: '#373c43 #22b455 #2b7e4d',
    no: '#373c43 #ff3b30 #a53b39',
    go: '#ffffff #14202b rgba(228,231,233,.15) #e4e7e9 #ebedef',
    choice: '#ff6b1a #141819 #dde0d6 #141819',
  },
  'survival/red': {
    page: '#1c0a0a #f3e3e0 #ead9d6 #7fe6c4 #b08a86 #2d1b1b #3a2828 #433131 #ead9d6 rgba(243,227,224,.08) rgba(243,227,224,.14)',
    light: false,
    die: '#9a4a28 #ffe6c9 #e9a37b',
    ink: '#ffe6c9',
    ok: '#f3f1ed #12883b #80cf99',
    no: '#f3f1ed #e0251b #fa8d85',
    go: '#ffffff #14202b rgba(243,227,224,.15) #f3e3e0 #f6eae8',
    choice: '#ff6b1a #141819 #dde0d6 #141819',
  },
  'survival/yellow': {
    page: '#2a1d0c #fff2dc #f0dfc3 #8fd3ff #cdb38a #3b2e1d #483b29 #504331 #ede0cb rgba(255,242,220,.08) rgba(255,242,220,.14)',
    light: false,
    die: '#c98f45 #23170a #ffe0ad',
    ink: '#0b0804',
    ok: '#f3f1ed #12883b #80cf99',
    no: '#f3f1ed #e0251b #fa8d85',
    go: '#ffffff #14202b rgba(255,242,220,.15) #fff2dc #fff5e5',
    choice: '#ff6b1a #141819 #dde0d6 #141819',
  },
  'survival/blue': {
    page: '#111a14 #eaf0e6 #d1d9cd #ffb35c #95a392 #232b25 #2f3831 #38413a #d6ddd2 rgba(234,240,230,.08) rgba(234,240,230,.14)',
    light: false,
    die: '#27475f #eef8ff #9cc3dc',
    ink: '#eef8ff',
    ok: '#27475f #22b455 #24835a',
    no: '#27475f #ff3b30 #9e4045',
    go: '#ffffff #14202b rgba(234,240,230,.15) #eaf0e6 #eff4ec',
    choice: '#ff6b1a #141819 #dde0d6 #141819',
  },
  'survival/white': {
    page: '#e3e9ee #14202b #3b4753 #d4561e #475663 #d2d9de #c6cdd3 #bec5cb #4b555f rgba(20,32,43,.08) rgba(20,32,43,.14)',
    light: true,
    die: '#a3a9ac #14181a #e8ecee',
    ink: '#14181a',
    ok: '#f3f1ed #12883b #80cf99',
    no: '#f3f1ed #e0251b #fa8d85',
    go: '#1b1f24 #ffffff rgba(20,32,43,.15) #14202b #101418',
    choice: '#d9480f #141819 #23282a #eef0ea',
  },
  'cyber/default': {
    page: '#0b0b0f #ecebe4 #bebebf #f3e600 #24e0e8 #1d1d20 #2b2a2d #1d1d20 #bebebf rgba(236,235,228,.08) rgba(236,235,228,.14)',
    light: false,
    die: '#12151d #ff7bcb #5fe3ff',
    ink: '#ff7bcb',
    ok: '#12151d #22b455 #1b6c3c',
    no: '#12151d #ff3b30 #942a27',
    go: '#f3e600 #0b0c0f #262830 #f4f5f7 #f1f0eb',
    choice: '#0f1016 #ff4a63',
  },
  'cyber/red': {
    page: '#2a2442 #fff1ec #e4d2d8 #ff9e7a #8fb8ff #352e52 #3f3860 #352e52 #e4d2d8 rgba(255,241,236,.08) rgba(255,241,236,.14)',
    light: false,
    die: '#331628 #ff9dba #ff5f8f',
    ink: '#ff9dba',
    ok: '#331628 #22b455 #2a6d41',
    no: '#331628 #ff3b30 #a32a2c',
    go: '#ff9e7a #0b0c0f #262830 #f4f5f7 #fff5f1',
    choice: '#181725 #ffb03a',
  },
  'cyber/yellow': {
    page: '#2a1712 #ffebdd #e9c8b6 #ffb347 #ff6583 #3a231c #462c24 #3a231c #e9c8b6 rgba(255,235,221,.08) rgba(255,235,221,.14)',
    light: false,
    die: '#35200f #ffbe57 #ff8a3c',
    ink: '#ffbe57',
    ok: '#35200f #22b455 #2b7136',
    no: '#35200f #ff3b30 #a42f21',
    go: '#ffb347 #0b0c0f #262830 #f4f5f7 #fff0e6',
    choice: '#181417 #ff6a3d',
  },
  'cyber/blue': {
    page: '#1c2128 #eef2f6 #c9d0d8 #9fd0ff #99a2ad #262c34 #2e353e #262c34 #c9d0d8 rgba(238,242,246,.08) rgba(238,242,246,.14)',
    light: false,
    die: '#16263c #86d8ff #4aa8e0',
    ink: '#86d8ff',
    ok: '#16263c #22b455 #1d744a',
    no: '#16263c #ff3b30 #963235',
    go: '#9fd0ff #0b0c0f #262830 #f4f5f7 #f2f5f8',
    choice: '#14171e #ff4f8b',
  },
  'cyber/white': {
    page: '#1a2230 #ffffff #e1e6ec #ff3b4e #00c2d1 #243042 #2c384b #243042 #e1e6ec rgba(255,255,255,.1) rgba(255,255,255,.16)',
    light: false,
    die: '#f4f5f8 #e6256b #ff8fb8',
    ink: '#8a1740',
    ok: '#f4f5f8 #12883b #81d19e',
    no: '#f4f5f8 #e0251b #fa8f8a',
    go: '#ff3b4e #0b0c0f #262830 #f4f5f7 #ffffff',
    choice: '#131720 #ff5a4a',
  },
};
const PAGE = ['bg', 'ink', 'mute', 'acc', 'acc2', 'card', 'popc', 'ctl', 'dim', 'glass', 'line'];
const all = (fn) => LOOKS.forEach((l) => PALS.forEach((p) => fn(l, p, WEB[`${l}/${p}`], `${l}/${p}`)));
const join = (list) => list.join(' ').toLowerCase();

test('二十套页面颜色和网页最后生效的值一项不差', () => {
  all((l, p, web, at) => {
    const s = skin(l, p);
    assert.equal(join(PAGE.map((k) => s[k])), web.page, at);
    assert.equal(s.light, web.light, at);
  });
});

test('没开掷骰的纸本蓝：底、强调、对错提示字还是故事页原来的', () => {
  for (const s of [skin('paper', 'blue-plain'), skin('paper', 'blue', false)]) {
    assert.deepEqual([s.bg, s.acc, s.go], ['#B08C62', '#521811', '#521811']);
    assert.deepEqual([s.goodText, s.badText, s.tipText], ['#0d3317', '#5e0500', '#3a290d']);
    assert.equal(s.pal, 'blue', '组件认的还是蓝');
    const web = skin('paper', 'blue');
    for (const k of ['ink', 'mute', 'card', 'popc', 'ctl', 'dim', 'die']) assert.deepEqual(s[k], web[k], k);
  }
  assert.equal(choiceSkin('paper', 'blue-plain').sheet, '#e1d2bd');
  assert.ok(skinVars('paper', 'blue-plain').includes('--pr-bg:#B08C62;'));
  all((l, p) => { if (`${l}/${p}` !== 'paper/blue' && l !== 'survival') assert.deepEqual(skin(l, `${p}-plain`), skin(l, p)); });
});

test('骰子：三色、没亮的数字、过了、没过，和网页算出来的一样', () => {
  all((l, p, web, at) => {
    const s = skin(l, p);
    assert.equal(join(s.die), web.die, at);
    assert.equal(dieLook(l, p).ink, web.ink, at);
    assert.equal(join(s.dieOk), web.ok, at);
    assert.equal(join(s.dieNo), web.no, at);
  });
});

test('主按钮、次按钮、最重的字色和网页一样', () => {
  all((l, p, web, at) => {
    const s = skin(l, p);
    assert.equal(join([s.go, s.goInk, s.sub, s.subInk, s.strong]), web.go, at);
  });
});

test('选择题两种样子的颜色和网页一样，样子由主题定', () => {
  all((l, p, web, at) => {
    const c = choiceSkin(l, p);
    assert.equal(c.style, choiceStyle(l), at);
    if (c.style === 'choice-dot') {
      assert.equal(join(c.grounds.map((g) => `${g.b} ${g.f}`)), web.choice, at);
      return;
    }
    const [sheet, tube] = web.choice.split(' ');
    assert.equal(c.sheet, sheet, at);
    assert.equal(c.mark, tube || (web.light ? '#b8842b' : '#edbb5c'), at);
  });
});

test('看得清：正文和按钮 4.5，没亮的骰子数字 3', () => {
  all((l, p, web, at) => {
    const s = skin(l, p);
    for (const [bg, ink] of [[s.bg, s.ink], [s.card, s.ink], [s.popc, s.ink], [s.go, s.goInk],
      [s.sub[0] === '#' ? s.sub : s.bg, s.subInk]]) {
      assert.ok(contrast(bg, ink) >= 4.5, `${at} ${bg} ${ink}`);
    }
    const d = dieLook(l, p);
    const shade = d.dk === 0.555 ? 1 - d.dk : 0.3; // 白骰子另外压暗
    assert.ok(contrast(mix(d.base, '#000000', shade), d.ink) >= 3, at);
    const c = choiceSkin(l, p);
    if (c.sheet) assert.ok(contrast(c.sheet, c.ink) >= 4.5, at);
  });
});

test('对、错、提示写成字：浅底用加深的，深底还是亮的', () => {
  all((l, p, web, at) => {
    const s = skin(l, p);
    const words = [s.goodText, s.badText, s.tipText];
    if (web.light) for (const w of words) assert.ok(contrast(s.bg, w) >= 4.5, `${at} ${w} ${contrast(s.bg, w).toFixed(2)}`);
    assert.equal(web.light, words[0] !== s.good, at);
    assert.ok(skinVars(l, p).includes(`--pr-good:${words[0]};--pr-bad:${words[1]};--pr-tip:${words[2]}`), at);
    assert.deepEqual([s.good, s.bad], ['#22b455', '#ff3b30'], at); // 图形和发光不变
  });
});

test('红骰子没过、绿骰子过了，都先翻白', () => {
  assert.equal(dieResult(['#b3322b', '#ffffff', '#ffffff'], false)[0], '#f3f1ed');
  assert.equal(dieResult(['#1f6a30', '#ffffff', '#ffffff'], true)[0], '#f3f1ed');
  assert.equal(dieResult(['#12151d', '#ffffff', '#ffffff'], true)[0], '#12151d');
});

test('幸运：没有就没有，1～4 颗一颗比一颗亮，满 5 颗才是金', () => {
  for (const l of LOOKS) {
    assert.equal(luckTone(l, 0), null);
    const tones = [1, 2, 3, 4, 5].map((n) => luckTone(l, n));
    assert.deepEqual(tones.map((t) => t.gold), [false, false, false, false, true]);
    for (let i = 1; i < 5; i++) assert.ok(S.lum(tones[i].color) > S.lum(tones[i - 1].color), `${l} ${i}`);
    assert.deepEqual(luckTone(l, 9), tones[4]);
  }
});

test('四个主题里面的光各不相同', () => {
  for (const k of ['kind', 'glow', 'lglow', 'gold']) {
    assert.equal(new Set(LOOKS.map((l) => dieLook(l, 'default')[k])).size, 4, k);
  }
});

test('平面小骰子：白骰子配白棱时，棱换成灰的', () => {
  assert.equal(dieFlat(skin('stardust', 'default').die).line, '#8d95a6');
  assert.equal(dieFlat(skin('cyber', 'default').die).line, '#5fe3ff');
});

test('变量写进 style 不会断开，base.wxss 用到的都给了', () => {
  const css = fs.readFileSync(path.join(RUN, 'skins/base.wxss'), 'utf8');
  const used = new Set(css.match(/var\(--pr-[a-z0-9-]+/g).map((v) => v.slice(4)));
  used.delete('--pr-tail'); // 组件自己给，有默认值
  all((l, p, web, at) => {
    const vars = skinVars(l, p);
    assert.ok(!/["'<>]|undefined|null/.test(vars), at);
    const names = new Set(vars.split(';').map((v) => v.slice(0, v.indexOf(':'))));
    for (const name of used) assert.ok(names.has(name), `${at} ${name}`);
  });
});

test('base.wxss 只用 Skyline 认的写法', () => {
  const css = fs.readFileSync(path.join(RUN, 'skins/base.wxss'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/clip-path|blend-mode|mask|display:\s*(grid|inline)|currentColor|[\d.]em\b|inset/.test(css));
  for (const rule of css.match(/[^{}]+\{[^{}]*\}/g)) {
    if (!/backdrop-filter/.test(rule)) continue;
    assert.equal(rule.match(/backdrop-filter:\s*([^;]+)/)[1], 'blur(14px)');
    assert.ok(!/opacity/.test(rule));
  }
});

test('不认识的主题和配色落回默认', () => {
  assert.deepEqual(skin('x', 'y'), skin('stardust', 'default'));
  assert.deepEqual(choiceSkin('x', 'y'), choiceSkin('stardust', 'default'));
});
