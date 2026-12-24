// 样例：《最后一件失物》。图是仓库里已有的章节图，当占位用。排页照 BRIEF.md 写的数法
const P = (n) => `/assets/covers/official-20-chapters/${n}.jpg`, G = (n) => `/assets/xfer-20261207/items/${n}.webp`;
export const PICS = [9913011, 9913012, 9913013, 9913111, 9913112, 9913011, 9913013, 9913012, 9913112, 9913111, 9913013, 9913011].map(P);
const NAMES = ['没有签的那一件', '洇开的两个字', '断成四截的带子', '登记簿上的四个人', '阁楼的箱子', '十一年', '隔着一条河的那间早餐铺子', '天亮以前', '旧书店', '三号仓库门口', '末班船', '金陵东路渡口'];
const trip = (n, o) => ({ id: '9900001', serial: 'CY-0001', date: '2026.12.23', year: '26', route: '最后一件失物', from: NAMES[0].slice(0, 5), to: '金陵东路渡口', done: n, total: n, km: '1.5', dice: [{ n: 12 }, { n: 20 }, { n: 17 }], photos: [], ...o });
export function lay(stops) {
  const n = stops.length, F = [], face = (...s) => ({ stops: s }), out = []; let i = 0;
  if (n && n <= 8) { if (n % 2) { F.push({ stops: [stops[0]], wide: true }, { stops: [stops[0]], wide: true }); i = 1; } for (; i < n; i += 1) F.push(face(stops[i])); }
  else if (n) { const f = 2 * Math.ceil(n / 4), one = 2 * f - n; for (let j = 0; j < f; j += 1) { F.push(j < one ? face(stops[i]) : face(stops[i], stops[i + 1])); i += j < one ? 1 : 2; } }
  for (let j = 0; j < F.length; j += 2) out.push({ up: F[j], down: F[j + 1] }); return out;
}
const build = (n, { pic = true, time = true, ...o }) => {
  const S = Array.from({ length: n }, (_, i) => ({ name: i === n - 1 ? '金陵东路渡口' : NAMES[i % 11], time: time ? `${13 + (i * 17 / 60 | 0)}:${String((8 + i * 17) % 60).padStart(2, '0')}` : '', image: pic ? PICS[i % 12] : null, mine: false }));
  return { trip: trip(n), pages: lay(S.slice(0, -1)), line: { names: S.map((s) => s.name), image: S[n - 1].image }, ...o };
};
const ITEMS = [['车票', 'ticket'], ['旧茶罐', 'tea'], ['护身符', 'charm'], ['创可贴', 'plaster'], ['一块蛋糕', 'cake']].map(([name, f], i) => ({ id: `i${i}`, name, image: G(f) }));
const TAGS = ['断成四截的带子', '没有签的借条', '铜钥匙', '录音机', '登记簿撕下来的那一页', '渡口的旧船票', '半截铅笔'].map((name, i) => ({ id: `t${i}`, name, image: null }));
const SAID = '后来那间屋子改成了早餐铺。窗台上留着一台录音机，每天七点五十，有人在里面说一句：听得见。再也没有人把它拿走过。你也听见了。', clues = ['带子走到头，又自己倒了回去'];
export const CASES = {
  '什么都有': build(8, { photos: [PICS[1], PICS[3]], items: [...ITEMS, ...TAGS], clues, said: [...SAID].slice(0, 60).join('') }),
  '什么都没拍': build(8, { photos: [], items: ITEMS.slice(0, 3), clues, said: '他把带子还了回去，灯还亮着。' }),
  '12 站': build(12, { photos: [PICS[4]], items: [ITEMS[0], TAGS[0], TAGS[4], ITEMS[2]], clues: ['那天她早来了一个钟头。后来再也没有人告诉她，带子到了。'], said: '' }),
  '9 站没有图': build(9, { pic: false, time: false, photos: [], items: TAGS.slice(0, 2), clues: [], said: SAID.slice(0, 30) }),
  '1 站什么都没有': { ...build(1, { pic: false, time: false }), trip: trip(1, { dice: [], km: '', to: '', from: '金陵东路渡口' }) },
  '20 站': build(20, { photos: [], items: [], clues: [], said: '' }),
};
