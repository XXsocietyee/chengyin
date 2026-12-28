'use strict';

const { ID_64, isMediaUrl } = require('./lang.js');

// 与 ChapterFlowCompiler 一致：只从主题目录投影展示字段，掷输各阶段的物品都不能再放进正文。
function catalog(config, run) {
  const reserved = new Set(Object.values(run?.loseGive || {}).map(gift => gift?.id));
  const items = Array.isArray(config.items) ? config.items : [];
  const seen = new Set();
  const choices = [];
  for (const entry of items) {
    if (!entry) continue;
    const { id, name } = entry;
    const img = entry.image ?? '';
    if (seen.has(id)) reserved.add(id);
    seen.add(id);
    if (entry.kind !== 'ITEM' || typeof id !== 'string' || !ID_64.test(id) || id.startsWith('legacy_')) continue;
    if (typeof name !== 'string' || !name.trim() || Array.from(name).length > 40 || /[\x00-\x1f\x7f-\x9f]/.test(name)) continue;
    if (typeof img !== 'string' || img.length > 500 || (img && (!isMediaUrl(img, { mediaAsset: true })
        || img.includes('..') || /[\s\x00-\x1f\x7f-\x9f]/.test(img)))) continue;
    choices.push({ id, name, img });
  }
  return choices.filter(item => !reserved.has(item.id));
}

function isBody(block) {
  return block?.type === 'text' && !block.optional && !String(block.beat || '').trim()
    && typeof block.content === 'string' && !!block.content.trim();
}

function canInsert(blocks, index) {
  return isBody(blocks[index]) && blocks[index + 1]?.type !== 'storyPickup';
}

function usedItems(chapters) {
  const ids = new Set();
  for (const chapter of chapters) {
    for (const b of chapter.blocks || []) {
      if (b?.type === 'storyPickup') ids.add(b.itemId ?? b.item?.id);
    }
  }
  return ids;
}

function feedback(pass) {
  const reply = typeof pass?.reply === 'string' ? pass.reply.trim() : '';
  const images = Array.isArray(pass?.images) ? pass.images.filter(x => typeof x === 'string' && x.trim()).slice(0, 3) : [];
  return reply || images.length ? { feedback: reply, feedbackImages: images } : {};
}

function rootOf(raw) {
  return typeof raw === 'string' ? JSON.parse(raw.trim() || '{}') : raw || {};
}

function restore(chapters, raw) {
  let root;
  try { root = rootOf(raw); } catch (_) { return; }
  const pickups = Array.isArray(root?.storyPickups) ? root.storyPickups : [];
  const albums = Array.isArray(root?.albumFeedback) ? root.albumFeedback : [];
  if (!pickups.length && !albums.length) return;
  // 新旧格式共存时，原生标记优先。旧索引只用于第一次回填。
  const used = usedItems(chapters);
  chapters.forEach((chapter, index) => {
    if (!Array.isArray(chapter.blocks)) return;
    const keys = new Set(chapter.blocks.map(b => b && b.key));
    const blocks = [];
    for (const block of chapter.blocks) {
      const pass = block && block.type === 'dream' && albums.find(x => x && x.chapterIndex === index && x.key === block.key);
      blocks.push(pass ? Object.assign({}, block, feedback(pass)) : block);
      if (!block || block.type !== 'text') continue;
      for (const row of pickups) {
        if (!row || row.chapterIndex !== index || row.afterKey !== block.key || keys.has(row.key)
            || typeof row.key !== 'string' || !ID_64.test(row.key)) continue;
        if (used.has(row.itemId)) continue;
        used.add(row.itemId);
        keys.add(row.key);
        blocks.push({ type: 'storyPickup', storyPickup: true, key: row.key, itemId: row.itemId });
      }
    }
    chapter.blocks = blocks;
  });
}

// 只投影提交或预览的副本。物品只能从本主题物品表取，不接受块里带来的名字、数量或奖励。
function project(chapter, chapterIndex, items, records, used = new Set()) {
  const blocks = [];
  const keys = new Set(chapter.blocks.filter(b => b.type !== 'storyPickup').map(b => b.key));
  for (const b of chapter.blocks) {
    if (b.type === 'storyPickup') {
      if (!isBody(blocks[blocks.length - 1])) throw new Error('请把捡到的物品紧跟在非可选正文段落后');
      if (typeof b.key !== 'string' || !ID_64.test(b.key) || keys.has(b.key)) throw new Error('拾取标记编号无效或重复');
      const item = items.find(x => x.id === (b.itemId ?? b.item?.id));
      if (!item) throw new Error('请重新选择捡到的物品');
      if (used.has(item.id)) throw new Error('同一物品只能在故事中放一次');
      used.add(item.id);
      const { id, name, img } = item;
      blocks.push({ type: 'storyPickup', key: b.key, storyPickup: true, item: { id, name, img } });
      keys.add(b.key);
      continue;
    }
    if (b.storyPickup != null || b.item != null || b.pickupSurprise || b.source === 'story_pickup') {
      throw new Error('捡到物品要单独放在正文段后');
    }
    if (records && b.type === 'dream' && (b.feedback || b.feedbackImages?.length)) {
      records.albumFeedback.push({ chapterIndex, key: b.key, reply: b.feedback || '', images: b.feedbackImages || [] });
      delete b.feedback;
      delete b.feedbackImages;
    }
    blocks.push(b);
  }
  chapter.blocks = blocks;
}

function pack(chapters, raw, items) {
  const records = { storyPickups: [], albumFeedback: [] };
  const used = new Set();
  chapters.forEach((ch, i) => project(ch, i, items, records, used));
  const root = { ...rootOf(raw) };
  let changed = false;
  for (const key of Object.keys(records)) {
    if (root[key] != null && !Array.isArray(root[key])) throw new Error('故事配置格式有误，请检查物品与相册');
    if (records[key].length) root[key] = records[key];
    else if (Array.isArray(root[key])) delete root[key];
    else continue;
    changed = true;
  }
  return changed ? JSON.stringify({ schemaVersion: 1, ...root }) : raw;
}

module.exports = { catalog, canInsert, usedItems, feedback, restore, project, pack };
