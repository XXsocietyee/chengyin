// 原型 web/src/world/character.js 的五个 2D 角色(CHAR_SVG),逐字照搬图形,只去掉 class(小程序 <image> 里不生效)。
// 小程序没有 <svg> 标签:同一段 SVG 走 data URI 当图用(同抛硬币旧币面的做法)。
// 用途:静帧在 OSS 上,没传上去 / 加载失败时整只回落到这里(原型没有 three.js 时 charStage 就是这一组)。
// 猫、大钟、电表的待机还要单独动眼睛、尾巴、右耳、钟摆、时分针、电表针(说话时还有均衡条)。
// 整张静帧分不开,partUris() 从同一张 SVG 切层,不新画。邮差和爷爷不拆。
// 图形是道具色,不走 token。 // ds-ok
const SVG = {
  cat: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 200 230\"><ellipse cx=\"100\" cy=\"222\" rx=\"62\" ry=\"7\"/><g> <path d=\"M146 184 C192 178 196 128 170 110\" stroke=\"#e08a40\" stroke-width=\"15\" fill=\"none\" stroke-linecap=\"round\"/> <ellipse cx=\"100\" cy=\"172\" rx=\"60\" ry=\"46\" fill=\"#f0a35a\"/><ellipse cx=\"100\" cy=\"186\" rx=\"31\" ry=\"27\" fill=\"#ffe6c8\"/> <ellipse cx=\"76\" cy=\"212\" rx=\"17\" ry=\"10\" fill=\"#f0a35a\"/><ellipse cx=\"124\" cy=\"212\" rx=\"17\" ry=\"10\" fill=\"#fff\"/> <g><path d=\"M56 74 L64 26 L94 58 Z\" fill=\"#f0a35a\"/><path d=\"M144 74 L136 26 L106 58 Z\" fill=\"#f0a35a\"/> <path d=\"M64 36 L70 60 L84 56 Z M136 36 L130 60 L116 56 Z\" fill=\"#f7b9a8\"/> <ellipse cx=\"100\" cy=\"90\" rx=\"54\" ry=\"46\" fill=\"#f0a35a\"/><path d=\"M100 46 v15 M87 48 v11 M113 48 v11\" stroke=\"#d27a32\" stroke-width=\"5\" stroke-linecap=\"round\"/> <ellipse cx=\"70\" cy=\"106\" rx=\"9\" ry=\"6\" fill=\"#f7a9a0\" opacity=\".7\"/><ellipse cx=\"130\" cy=\"106\" rx=\"9\" ry=\"6\" fill=\"#f7a9a0\" opacity=\".7\"/> <g><ellipse cx=\"80\" cy=\"86\" rx=\"7.5\" ry=\"10\" fill=\"#2a1a10\"/><ellipse cx=\"120\" cy=\"86\" rx=\"7.5\" ry=\"10\" fill=\"#2a1a10\"/><circle cx=\"82.5\" cy=\"82\" r=\"2.6\" fill=\"#fff\"/><circle cx=\"122.5\" cy=\"82\" r=\"2.6\" fill=\"#fff\"/></g> <path d=\"M95 100 h10 l-5 6 z\" fill=\"#e0607a\"/> <path d=\"M91 110 q9 7 18 0\" stroke=\"#5a2a1a\" stroke-width=\"2.6\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"100\" cy=\"113\" rx=\"7\" ry=\"6\" fill=\"#7a2c2c\"/> <path d=\"M58 98 h-22 M58 104 h-20 M142 98 h22 M142 104 h20\" stroke=\"#fff\" stroke-width=\"1.6\" opacity=\".8\"/></g></g></svg>",   // ds-ok 角色图形色,逐值照原型
  postman: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 200 230\"><ellipse cx=\"100\" cy=\"222\" rx=\"56\" ry=\"7\"/><g> <rect x=\"48\" y=\"128\" width=\"104\" height=\"94\" rx=\"34\" fill=\"#5a4632\"/><path d=\"M60 140 L140 214\" stroke=\"#3a2b1c\" stroke-width=\"8\"/><rect x=\"118\" y=\"168\" width=\"40\" height=\"34\" rx=\"6\" fill=\"#8a5a34\"/><circle cx=\"138\" cy=\"185\" r=\"5\" fill=\"#c9a14a\"/> <g><rect x=\"150\" y=\"140\" width=\"16\" height=\"44\" rx=\"8\" fill=\"#5a4632\"/><rect x=\"150\" y=\"168\" width=\"34\" height=\"24\" rx=\"2\" fill=\"#fbf4e2\" transform=\"rotate(-12 167 180)\"/><circle cx=\"172\" cy=\"178\" r=\"5\" fill=\"#b0301f\"/></g> <g><circle cx=\"100\" cy=\"92\" r=\"42\" fill=\"#f1d2b0\"/> <path d=\"M56 78 Q100 26 144 78 Z\" fill=\"#33445a\"/><rect x=\"50\" y=\"74\" width=\"100\" height=\"10\" rx=\"5\" fill=\"#26334a\"/><circle cx=\"100\" cy=\"62\" r=\"7\" fill=\"#c9a14a\"/> <path d=\"M78 94 h10 M112 94 h10\" stroke=\"#3a2b1c\" stroke-width=\"3\" stroke-linecap=\"round\"/> <g><ellipse cx=\"83\" cy=\"102\" rx=\"4\" ry=\"5\" fill=\"#2a1a10\"/><ellipse cx=\"117\" cy=\"102\" rx=\"4\" ry=\"5\" fill=\"#2a1a10\"/></g> <ellipse cx=\"72\" cy=\"114\" rx=\"7\" ry=\"4\" fill=\"#e8a38a\" opacity=\".6\"/><ellipse cx=\"128\" cy=\"114\" rx=\"7\" ry=\"4\" fill=\"#e8a38a\" opacity=\".6\"/> <path d=\"M82 118 q18 -8 36 0 q-18 6 -36 0z\" fill=\"#6b4f35\"/> <path d=\"M93 126 q7 4 14 0\" stroke=\"#7a3a2a\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"100\" cy=\"128\" rx=\"6\" ry=\"5\" fill=\"#7a2c2c\"/></g></g></svg>",   // ds-ok 角色图形色,逐值照原型
  clock: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 200 230\"><ellipse cx=\"100\" cy=\"222\" rx=\"50\" ry=\"7\"/><g> <path d=\"M60 46 L100 8 L140 46 Z\" fill=\"#1d2838\"/><rect x=\"56\" y=\"44\" width=\"88\" height=\"160\" rx=\"6\" fill=\"#ece5d3\" stroke=\"#1d2838\" stroke-width=\"3\"/> <g><line x1=\"100\" y1=\"150\" x2=\"100\" y2=\"190\" stroke=\"#1d2838\" stroke-width=\"3\"/><circle cx=\"100\" cy=\"194\" r=\"9\" fill=\"#b0301f\"/></g> <g><circle cx=\"100\" cy=\"98\" r=\"40\" fill=\"#fbf8ef\" stroke=\"#1d2838\" stroke-width=\"4\"/> <g stroke=\"#1d2838\" stroke-width=\"2.4\"><path d=\"M100 62 v7 M100 127 v7 M64 98 h7 M129 98 h7\"/></g> <g><line x1=\"100\" y1=\"98\" x2=\"100\" y2=\"76\" stroke=\"#1d2838\" stroke-width=\"4\" stroke-linecap=\"round\"/></g> <g><line x1=\"100\" y1=\"98\" x2=\"120\" y2=\"98\" stroke=\"#1d2838\" stroke-width=\"2.6\" stroke-linecap=\"round\"/></g> <g><ellipse cx=\"86\" cy=\"92\" rx=\"4\" ry=\"5.5\" fill=\"#1d2838\"/><ellipse cx=\"114\" cy=\"92\" rx=\"4\" ry=\"5.5\" fill=\"#1d2838\"/></g> <path d=\"M91 112 q9 6 18 0\" stroke=\"#1d2838\" stroke-width=\"2.6\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"100\" cy=\"114\" rx=\"6\" ry=\"5\" fill=\"#b0301f\"/></g></g></svg>",   // ds-ok 角色图形色,逐值照原型
  grandpa: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 200 230\"><ellipse cx=\"100\" cy=\"222\" rx=\"58\" ry=\"7\"/><g> <path d=\"M44 222 Q46 140 100 134 Q154 140 156 222 Z\" fill=\"#4b5a52\"/><path d=\"M100 136 v86\" stroke=\"#36423c\" stroke-width=\"3\"/> <g><path d=\"M150 170 L178 120\" stroke=\"#6b4a2a\" stroke-width=\"5\" stroke-linecap=\"round\"/><path d=\"M176 112 l6 12 l-8 2 z\" fill=\"#111\"/><circle cx=\"150\" cy=\"172\" r=\"10\" fill=\"#ecc9a4\"/></g> <g><circle cx=\"100\" cy=\"92\" r=\"42\" fill=\"#ecc9a4\"/><path d=\"M60 84 Q62 50 100 48 Q138 50 140 84 Q128 66 100 66 Q72 66 60 84 Z\" fill=\"#f4f1ea\"/> <path d=\"M74 84 h14 M112 84 h14\" stroke=\"#f4f1ea\" stroke-width=\"4\" stroke-linecap=\"round\"/> <g><ellipse cx=\"82\" cy=\"96\" rx=\"3.6\" ry=\"4.6\" fill=\"#2a1a10\"/><ellipse cx=\"118\" cy=\"96\" rx=\"3.6\" ry=\"4.6\" fill=\"#2a1a10\"/></g> <circle cx=\"82\" cy=\"96\" r=\"11\" fill=\"none\" stroke=\"#333\" stroke-width=\"2.4\"/><circle cx=\"118\" cy=\"96\" r=\"11\" fill=\"none\" stroke=\"#333\" stroke-width=\"2.4\"/><path d=\"M93 96 h14\" stroke=\"#333\" stroke-width=\"2.4\"/> <path d=\"M70 112 Q100 160 130 112 Q118 124 100 124 Q82 124 70 112 Z\" fill=\"#f4f1ea\"/> <path d=\"M92 118 q8 4 16 0\" stroke=\"#6b3a2a\" stroke-width=\"2.4\" fill=\"none\" stroke-linecap=\"round\"/><ellipse cx=\"100\" cy=\"120\" rx=\"6\" ry=\"4.6\" fill=\"#6b2a2a\"/></g></g></svg>",   // ds-ok 角色图形色,逐值照原型
  meter: "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 200 230\"><ellipse cx=\"100\" cy=\"222\" rx=\"54\" ry=\"7\"/><g> <path d=\"M100 206 C100 226 150 220 170 226\" stroke=\"#19f0ff\" stroke-width=\"4\" fill=\"none\" opacity=\".6\"/> <g><rect x=\"40\" y=\"40\" width=\"120\" height=\"168\" rx=\"14\" fill=\"#14142a\" stroke=\"#19f0ff\" stroke-width=\"3\"/> <circle cx=\"100\" cy=\"98\" r=\"40\" fill=\"#07070f\" stroke=\"#2c2c55\" stroke-width=\"3\"/><path d=\"M68 108 A34 34 0 0 1 132 108\" stroke=\"#ffe14d\" stroke-width=\"2\" fill=\"none\" stroke-dasharray=\"2 5\"/> <g><line x1=\"100\" y1=\"112\" x2=\"100\" y2=\"72\" stroke=\"#ff3df2\" stroke-width=\"3\" stroke-linecap=\"round\"/></g><circle cx=\"100\" cy=\"112\" r=\"5\" fill=\"#ff3df2\"/> <g><rect x=\"70\" y=\"146\" width=\"16\" height=\"7\" rx=\"2\" fill=\"#ffe14d\"/><rect x=\"114\" y=\"146\" width=\"16\" height=\"7\" rx=\"2\" fill=\"#ffe14d\"/></g> <g fill=\"#19f0ff\"><rect x=\"82\" y=\"172\" width=\"5\" height=\"10\"/><rect x=\"90\" y=\"170\" width=\"5\" height=\"12\"/><rect x=\"98\" y=\"168\" width=\"5\" height=\"14\"/><rect x=\"106\" y=\"170\" width=\"5\" height=\"12\"/><rect x=\"114\" y=\"172\" width=\"5\" height=\"10\"/></g> <text x=\"100\" y=\"196\" text-anchor=\"middle\" font-family=\"monospace\" font-size=\"10\" fill=\"#19f0ff\" opacity=\".7\">kWh · 1984</text></g></g></svg>",   // ds-ok 角色图形色,逐值照原型
};

/** 角色 → data URI(认不出给猫,与原型 charEl 同口径) */
function figureUri(kind) {
  return 'data:image/svg+xml,' + encodeURIComponent(SVG[kind] || SVG.cat);
}

// 待机要单独转的部件,从上面的 SVG 按起止标记切出来(不新画)。
// 猫:尾巴和右耳在身体后面(头盖住耳根)、眼睛在脸上。大钟:钟摆、时针、分针在表身前面。电表:针在表身前面,轴上的圆留在身体上。 // ds-ok 角色图形色,标记取自原型 CHAR_SVG
const PART_MARK = {
  cat: [
    ['tail', '<path d="M146 184', 'stroke-linecap="round"/>'],
    ['eyes', '<g><ellipse cx="80" cy="86"', 'r="2.6" fill="#fff"/></g>'], // ds-ok 角色图形色,切片标记
    ['ear', '<path d="M144 74 L136 26 L106 58 Z"', 'fill="#f0a35a"/>'], // ds-ok 角色图形色,切片标记
  ],
  clock: [
    ['pend', '<g><line x1="100" y1="150"', 'fill="#b0301f"/></g>'], // ds-ok 角色图形色,切片标记
    ['handH', '<g><line x1="100" y1="98" x2="100" y2="76"', 'stroke-linecap="round"/></g>'],
    ['handM', '<g><line x1="100" y1="98" x2="120" y2="98"', 'stroke-linecap="round"/></g>'],
  ],
  meter: [
    ['needle', '<g><line x1="100" y1="112"', 'stroke-linecap="round"/></g>'],
  ],
};
const PART_CACHE = {};

function partSvg(inner) {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 230">' + inner + '</svg>';
}

/** 猫 / 大钟 / 电表 → { body, tail?, eyes?, ear?, pend?, handH?, handM?, needle?, eq0..eq4? } data URI;切不开就 null,调用方留在整张静帧上 */
function partUris(kind) {
  if (PART_CACHE[kind]) return PART_CACHE[kind];
  const marks = PART_MARK[kind];
  const full = SVG[kind];
  if (!marks || !full) return null;
  let rest = full;
  const out = {};
  for (let i = 0; i < marks.length; i++) {
    const key = marks[i][0];
    const start = rest.indexOf(marks[i][1]);
    const endAt = start < 0 ? -1 : rest.indexOf(marks[i][2], start);
    if (start < 0 || endAt < 0) return null;
    const end = endAt + marks[i][2].length;
    const chunk = rest.slice(start, end);
    if (chunk.charAt(0) !== '<' || chunk.charAt(chunk.length - 1) !== '>') return null;
    out[key] = figureUriOf(partSvg(chunk));
    rest = rest.slice(0, start) + rest.slice(end);
  }
  const eq = sliceEq(rest);
  rest = eq.rest;
  if (eq.bars) {
    for (let i = 0; i < eq.bars.length; i++) out['eq' + i] = eq.bars[i];
  }
  if (rest.indexOf('</svg>') < 0) return null;
  out.body = figureUriOf(rest);
  PART_CACHE[kind] = out;
  return out;
}

// 五个 #19f0ff 的均衡条共用父级 fill。各自包回同一句 fill 才能单独 scaleY;对不上五个 rect 就整组留在身体上。
function sliceEq(rest) {
  const open = '<g fill="#19f0ff">'; // ds-ok 角色图形色,均衡条
  const at = rest.indexOf(open + '<rect x="82" y="172"');
  if (at < 0) return { rest: rest, bars: null };
  const closeAt = rest.indexOf('</g>', at);
  if (closeAt < 0) return { rest: rest, bars: null };
  const inner = rest.slice(at + open.length, closeAt);
  const rects = inner.match(/<rect\b[^/]*\/>/g);
  if (!rects || rects.length !== 5 || rects.join('') !== inner) return { rest: rest, bars: null };
  const bars = [];
  for (let i = 0; i < rects.length; i++) bars.push(figureUriOf(partSvg(open + rects[i] + '</g>')));
  return { rest: rest.slice(0, at) + rest.slice(closeAt + 4), bars: bars };
}

function figureUriOf(svg) {
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

module.exports = { SVG, figureUri, partUris };
