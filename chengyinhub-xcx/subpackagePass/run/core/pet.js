// 五个宠物。一局开始时定下是谁（run.pet），中途换了下一局才生效。
const PETS = {
  peng: { id: 'peng', name: '阿蓬' },
  douya: { id: 'douya', name: '豆芽' },
  gudu: { id: 'gudu', name: '咕嘟' },
  mashu: { id: 'mashu', name: '麻薯' },
  mian: { id: 'mian', name: '绵绵' },
};
const DEFAULT_PET = 'peng';

function petOf(id) {
  return PETS[id] || PETS[DEFAULT_PET];
}

// 台词里的名字写成 {pet}，显示前换掉
function petLine(text, id) {
  return String(text || '').replace(/\{pet\}/g, petOf(id).name);
}

module.exports = { PETS, DEFAULT_PET, petOf, petLine };
