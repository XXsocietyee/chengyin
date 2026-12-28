'use strict';
const { PN } = require('./lines.js');
const { HELD, RATIO } = require('./parts.js');
const { src } = require('./art.js');

// 交给路线组在有完整配置时选景。单站 leg 为空不能证明整条线没配过。
// 只返回展示信息，领取和完成仍以当前局下发的 leg 为准。
function resolveStop(config, stop, kind) {
  if (!config || config.enabled === false || !Number.isInteger(stop) || stop < 1) return null;
  if ((config.quietStops || []).includes(stop)) return null;
  const stops = config.petStops || {};
  const authored = stops[stop];
  if (!authored && Object.keys(stops).length) return null;
  const scene = authored || (kind === 'photoCheck' ? { thing: 'camera', part: 'film', play: 'pose' }
    : kind === 'branch' ? { thing: 'mailbox', part: 'stamp', play: 'toss', count: 6 }
      : { thing: 'gate', part: 'ring', play: 'code' });
  return { ...scene, stop, ...(config.petPaper ? { paper: config.petPaper } : {}) };
}

// 头顶用地面的光照，托盘和背包用同一张正面图。无图的自填吊牌仍由组件绘制。
function partView(id, ground, art) {
  const key = 'p:' + id;
  if (!RATIO[key] || !HELD[id]) return null;
  return { name: PN[id], ratio: RATIO[key], height: HELD[id],
    held: src(art, key, ground), pic: src(art, key, 'pic') };
}

module.exports = { resolveStop, partView };
