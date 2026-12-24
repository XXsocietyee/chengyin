/* 宠物会说的每一句，按宠物列出来：从源码里取，不另抄。作者写的长句放在最后。 */
'use strict';
const fs = require('fs'), path = require('path'), P = path.join(__dirname, '../../../pages/playrun/'), C = P + 'components/';
const { SAY, speakAs, PETS } = require(C + 'run-pet/pets.js'), L = require(C + 'run-pet-mode/lines.js'), BALL = require(C + 'run-ball/engine/game.js').SAY, OPEN = require(C + 'run-open/engine/say.js').SAY, DUEL = require(C + 'run-duel/engine/beat.js').SAY, { LONG } = require(C + 'run-pet/demo.js');
/* 五个时刻的话：core/pet-words.js 到了就用它；没到先用任务书那张表里最长的几句 */
const five = pet => { const f = P + 'core/pet-words.js'; if (fs.existsSync(f)) { const { WORDS } = require(f); return Object.values(WORDS).map(w => (typeof w === 'string' ? w : w[pet]).replace(/\{n\}/g, '18')); } return ['掷到 18 就算你赢，大奖励我三只眼睛都盯着！', '再赢我一次，我亮着灯多带你走一段！', '没关系，点数照样给你，抱一个！', '挑你的开局点数吧，我帮你看着！']; };
const quiz = fs.readdirSync(C).filter(d => /^q-/.test(d)).flatMap(d => { const f = C + d + '/pet.js'; if (!fs.existsSync(f)) return []; return [...fs.readFileSync(f, 'utf8').matchAll(/^\s*(?:ok|ok2|bad|one|hint): \[([^\]]*)\]/gm)].flatMap(m => [...m[1].matchAll(/'([^']*[一-龥][^']*)'/g)].map(q => q[1])); });
const A40 = '那年冬天你把录音机借给我，说里面有一首没唱完的歌，今天我替你把它一字不差地唱完了。';   // 40 字
const A80 = '最后一次了。这回你要是再输给我，可得把那张旧船票拿出来，咱们一起把它还给一直在等的那个人，好不好？他每天傍晚 18 点都坐在 3 号站台，灯一亮就抬头，谁也劝不走他，只有你能去跟他说。';
const AUTHOR = [LONG, A40, A80, '三十岁那年我在 2008 年 12 月 31 日 23 点 59 分写下这句话。', 'I found something over there, shall we go and take a look at it together?', '没有标点的一长串字就这么一直写一直写一直写写到这个气泡怎么也装不下为止也不肯停下来喘一口气因为作者忘了'];
const texts = pet => [...new Set([].concat(...Object.values(SAY), L.all(), quiz, five(pet), require(P + 'core/pet-words.js').MOOD[pet], Object.values(BALL).flat(), Object.values(DUEL).map(v => (typeof v === 'function' ? v(18) : v)), Object.values(OPEN).filter(v => /[，。！？]/.test(v)).map(v => v.replace('{n}', 12)), AUTHOR).map(t => speakAs(t, pet)))];
module.exports = { PETS: Object.keys(PETS), texts, AUTHOR, quiz, A40, A80 };
