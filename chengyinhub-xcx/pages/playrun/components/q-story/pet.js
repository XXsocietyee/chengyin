'use strict';
// 剧情选择没有对错，宠物不欢呼、不说话。最后一句写完、字都显出来以后，它慢慢走过来，低头闻闻刚写的字，坐在旁边。
// 站在哪由外壳按回复的字算（q-shell/layout.js stand），没地方就不来。照原型 kinds/story/pet.js
module.exports = { ok: [], ok2: [], bad: [], wait: { ok: 1.05, bad: 0 }, slow: 1150, sniff: 1600, spot: () => ({ right: 0, bottom: 92, by: 0.86 }) };
