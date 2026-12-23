/* 每个状态一份假数据，只用样例主题《最后一件失物》。图是占位路径，预览工具自己换成样例图。 */
const start = { kind: 'start', n: 12, need: 11, total: 12, ok: true, lucky: false };
const mid = { kind: 'mid', n: 14, need: 16, total: 20, ok: true, lucky: false };
const end = { kind: 'end', n: 13, need: 22, total: 21, ok: true, lucky: false };
const actions = [{ type: 'share', text: '生成分享卡 · 发朋友圈' }, { type: 'again', text: '再走一条线' }, { type: 'record', text: '看这一趟的记录' }];
const pet = (id, mood) => ({ id, name: '', img: 'sample/pet/' + id + '-' + mood + '.webp', frame: mood === 'sad' ? 4 : 0, mood });

const base = {
  kicker: '通关', take: '收下最后一张签',
  title: '最后一件失物', place: '白塔渡口', date: '2026.12.23', endingName: '她自己来拿', serial: '失物 2101',
  photo: 'sample/counter.jpg', said: { text: '把门留着，等她自己来拿' }, sideSaid: null,
  closing: '登记簿的最后一行，是她自己签的名。', dice: [start, mid, end], actions, pet: pet('peng', 'cheer'),
  back: { map: 'sample/postcard.jpg', chapters: ['最后一夜', '簿子上的名字', '对岸的灯'], photos: [], note: '今晚我也值班。' },
};
const state = (data, more) => Object.assign({ show: true, look: 'stardust', pal: 'default', run: null, reduced: false, pet: 'peng', petName: '', data: Object.assign({}, base, data) }, more);

const states = {
  圆满: state({}),
  遗憾: state({ endingName: '留在门口', dice: [Object.assign({}, start, { n: 4, total: 4, ok: false }), Object.assign({}, mid, { total: 12, ok: false }), Object.assign({}, end, { total: 19, ok: false })], pet: pet('peng', 'sad') }),
  幸运: state({ dice: [start, Object.assign({}, mid, { n: 3, total: 3, lucky: true }), end] }),
  没写过话: state({ said: null }),
  两颗骰子: state({ dice: [start, end] }),
  一颗骰子: state({ dice: [end] }),
  没有骰子: state({ dice: [] }),
  没写过也没掷过: state({ said: null, dice: [] }),
  没有宠物: state({ pet: null }),
  最长: state({ title: '失物招领处今晚关门还剩一盘没人领的旧带子等着天亮', place: '白塔渡口旧码头东侧失物招领处二楼阁楼', endingName: '她坐末班船自己来把它拿走了', said: { text: '把录音机抱到窗台上，喇叭朝着河，一直放到天亮，等对岸那盏灯灭了又亮起来再关掉它吧' } }),
  图没下来: state({ photo: 'sample/missing.jpg' }),
  背面有支线的话: state({ sideSaid: { text: '蹲下来，问它想不想留下' } }),
  背面章节多: state({ back: { map: base.back.map, chapters: ['最后一夜', '簿子上的名字', '对岸的灯', '渡口', '阁楼', '窗边', '末班船', '天亮以前'], photos: [], note: '今晚我也值班。' } }),
  减弱动态: state({}, { reduced: true }),
};

module.exports = { states, pets: ['peng', 'douya', 'gudu', 'mashu', 'mian'], pet };
