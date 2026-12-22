'use strict';
// games-1222:业主三款成品 HTML 游戏经 <web-view> 打开。游戏本身不改一个字节,托管见仓库根 games-web/。
// 地址只由 config.gamesWebBase + 固定白名单里的游戏名拼成,不带任何 token / openid / 会员号 / 手机号 / 定位。
const GAMES = {
  monopoly: { title: '城市大富翁' },
  mist: { title: '城市迷雾' },
  world: { title: '城市定向' },
};

// 只认 https://主机[:端口][/路径];带账号密码、查询串或 # 一律当作没配(关)。
function normalizeBase(value) {
  const base = String(value == null ? '' : value).trim().replace(/\/+$/, '');
  if (!/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[A-Za-z0-9._~\/-]*)?$/.test(base)) return '';
  return base;
}

function gameKey(value) {
  const key = String(value == null ? '' : value);
  return Object.prototype.hasOwnProperty.call(GAMES, key) ? key : '';
}

// state: 'unknown'(不是白名单里的游戏) | 'off'(没配或不是 https) | 'ready'
function resolve(base, g) {
  const key = gameKey(g);
  if (!key) return { state: 'unknown', key: '', title: '', src: '' };
  const root = normalizeBase(base);
  if (!root) return { state: 'off', key, title: GAMES[key].title, src: '' };
  return { state: 'ready', key, title: GAMES[key].title, src: root + '/play.html?g=' + key };
}

module.exports = { GAMES, normalizeBase, gameKey, resolve };
