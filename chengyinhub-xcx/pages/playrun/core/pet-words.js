// 五个时刻宠物说的话，网页和小程序同一份，只抄不改。{n} 是真的门槛。
const { PETS, DEFAULT_PET } = require('./pet.js');
const WORDS = {
  startPrize: { peng: '掷到 {n} 就算你赢，赢了有大奖励！', douya: '掷到 {n} 就算你赢，大奖励我三只眼睛都盯着！', gudu: '掷到 {n} 就算你赢，大奖励我给你照着！', mashu: '掷到 {n} 就算你赢，赢了有大奖励，我不偷吃！', mian: '掷到 {n} 就算你赢，大奖励我捂得热乎乎的！' },
  startPlain: '掷到 {n} 就算你赢！',
  midAgain:  { peng: '再赢我一次，多给你一段路！', douya: '再赢我一次，我指一段新路给你！', gudu: '再赢我一次，我亮着灯多带你走一段！', mashu: '再赢我一次，多分你一段路！', mian: '再赢我一次，多陪你走一段路！' },
  midFirst:  { peng: '这次赢了我，多给你一段路！', douya: '这次赢了我，我指一段新路给你！', gudu: '这次赢了我，我亮着灯多带你走一段！', mashu: '这次赢了我，多分你一段路！', mian: '这次赢了我，多陪你走一段路！' },
  startLost: { peng: '没关系，点数照样给你。', douya: '没关系，点数照样给你，我数过了。', gudu: '没关系，点数照样给你，拿好。', mashu: '没关系，点数照样给你，我没偷吃。', mian: '没关系，点数照样给你，抱一个！' },
  midLost:   { peng: '这段路先归我了。', douya: '这段路先归我了，我替你看着。', gudu: '这段路先归我了，我去照一照。', mashu: '这段路先归我了，我揣好了。', mian: '这段路先归我了，我去滚一圈。' },
  deal:      { peng: '挑你的开局点数吧！', douya: '挑你的开局点数吧，我帮你看着！', gudu: '挑你的开局点数吧，我给你打灯！', mashu: '挑你的开局点数吧，随你分！', mian: '挑你的开局点数吧，慢慢挑！' }
};

/** words('startPrize', 'peng', { n: 12 })；没有这个宠物用默认那个，没有这句给空 */
function words(key, petId, o) {
  const w = WORDS[key], s = typeof w === 'string' ? w : w ? w[PETS[petId] ? petId : DEFAULT_PET] : '';
  return s.replace(/\{n\}/g, o && o.n != null ? String(o.n) : '');
}

module.exports = { WORDS, words };
