/* 每个状态一份假数据，只用样例主题《最后一件失物》 */
const tape = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 88"><rect width="132" height="88" fill="#4a3a2c"/><rect x="16" y="14" width="100" height="60" rx="4" fill="#2a211a" stroke="#c9a86a"/><circle cx="46" cy="44" r="14" fill="none" stroke="#c9a86a" stroke-width="3"/><circle cx="86" cy="44" r="14" fill="none" stroke="#c9a86a" stroke-width="3"/></svg>'); /* ds-ok 样例图 */
const base = { show: true, look: 'stardust', pal: 'default', run: null, reduced: false, font: '' };
const at = (data) => Object.assign({}, base, { data });

module.exports = {
  states: {
    image: at({ station: '没有签的那一件', kind: 'image', img: tape, misses: 3, clean: false }),
    lost: at({ station: '没有签的那一件', kind: 'image', img: 'https://never.test/lost.jpg', misses: 0, clean: true }),
    text: at({ station: '洇开的两个字', kind: 'text', answer: '渡口', misses: 0, clean: true }),
    wrong: at({ station: '洇开的两个字', kind: 'text', answer: '渡口', misses: 6, clean: false }),
    empty: at({ station: '十一年', kind: 'text', answer: '' }),
    said: at({ station: '天亮以前', kind: 'said', said: [
      { text: '把门留着，等她自己来拿', fs: 26, dwell: '1190011000', after: ['你没有锁门。阿蓬趴在门槛上，替你听着脚步声。'] },
    ] }),
    two: at({ station: '纸条上的规矩', kind: 'said', said: [
      { text: '蹲下来，问它想不想留下', fs: 26, lines: ['蹲下来，', '问它想不想留下'], after: ['它没有回答，只把尾巴搭在了你的鞋上。'] },
      { text: '在墨点旁边写上「阿蓬」', fs: 26, after: ['它把纸条看了三遍，然后坐得端端正正。'] },
    ] }),
    long: at({ station: '天亮以前', kind: 'said', said: [
      { text: '抱上录音机，绕三公里的桥，赶在天亮以前把那句只录过一遍的话，亲手送回到她的窗台上', fs: 26, after: [] },
    ] }),
    english: at({ station: '天亮以前', kind: 'said', said: [{ text: 'Leave the door open, and wait for her to come back', fs: 26, after: [] }] }),
    one: at({ station: '天亮以前', kind: 'said', said: [{ text: '等', fs: 26, after: [] }] }),
  },
};
