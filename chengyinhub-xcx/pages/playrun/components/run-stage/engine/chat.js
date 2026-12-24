'use strict';
// 宠物模式里说的那句话，交给后端。只发五样：哪个主题、玩家这句、哪只、第几站、版本。回 { ok:true, line, ai } 或 { ok:false, why }，不抛错。
const URL = '/api/ai/npc/pet-chat';

async function chat({ send, topicId }, { text, pet, stop }) {
  try {
    const res = await send(URL, 'POST', { topicId, text, pet, stop, v: 1 });
    return res && Number(res.code) === 200 && res.data ? res.data : { ok: false, why: 'error' };
  } catch (e) {
    return { ok: false, why: 'error' };
  }
}

// 下发的开关，没拿到就是关
function on() {
  try { return ((getApp().globalData || {}).features || {}).petNpcChat === true; } catch (e) { return false; }
}

module.exports = { chat, on };
