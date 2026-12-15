'use strict';
/**
 * 游玩页声音偏好(2026-12-13 业主):旁白与音乐合成一个开关「音频」—— 章节配音、站点语音讲解、
 * 主题配乐、章节配乐片段、站点配乐一起开关。取代 11-25 的「旁白 / 背景音乐」两个开关。
 * 按账号存本机(play.audioOn.<账号>);读写都兜 try/catch,读不到 = 开。
 * 迁移:新键没存过时,只有玩家明确关过音乐(play.musicOn.<账号>,或更早的 play.narrationOn / play.bgmOn)才算关,并当场写下。
 * read() 仍回 { voiceOn, musicOn }(两者同值),页面原有的旁白 / 配乐判断不用改。
 */
const AUDIO_KEY = 'play.audioOn';
const MUSIC_KEY = 'play.musicOn';
const LEGACY_NARRATION_KEY = 'play.narrationOn';
const LEGACY_BGM_KEY = 'play.bgmOn';

function keyOf(base, member) { const m = String(member || ''); return m ? base + '.' + m : base; }
function get(api, key) { try { return api.getStorageSync(key); } catch (e) { return ''; } }
function set(api, key, on) { try { api.setStorageSync(key, !!on); return true; } catch (e) { return false; } }
function isSet(v) { return v === true || v === false; }

function read(member, wxApi) {
  const api = wxApi || (typeof wx !== 'undefined' ? wx : {});
  let on = get(api, keyOf(AUDIO_KEY, member));
  if (!isSet(on)) {
    const music = get(api, keyOf(MUSIC_KEY, member));
    on = isSet(music) ? music : get(api, LEGACY_NARRATION_KEY) !== false && get(api, LEGACY_BGM_KEY) !== false;
    set(api, keyOf(AUDIO_KEY, member), on);
  }
  return { voiceOn: on !== false, musicOn: on !== false };
}
function write(member, on, wxApi) {
  const api = wxApi || (typeof wx !== 'undefined' ? wx : {});
  return set(api, keyOf(AUDIO_KEY, member), on);
}

module.exports = { read, write, AUDIO_KEY, MUSIC_KEY, LEGACY_NARRATION_KEY, LEGACY_BGM_KEY };
