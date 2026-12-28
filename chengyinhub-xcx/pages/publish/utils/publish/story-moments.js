'use strict';

// 章节编译器只接收原有块型。附加信息按章序和块 key 保存在 journeyStory，章号重建不影响引用。
function catalog(config, run) {
  const reserved = run && run.enabled && run.loseGive && run.loseGive.mid;
  const items = Array.isArray(config.items) ? config.items : [];
  return items.filter(x => x && x.kind === 'ITEM' && typeof x.id === 'string' && x.id.trim()
    && typeof x.name === 'string' && x.name.trim() && (!reserved || String(reserved.id) !== x.id))
    .map(x => ({ id: x.id, name: x.name.trim(), img: typeof x.image === 'string' ? x.image : '' }));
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
            || typeof row.key !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(row.key)) continue;
        keys.add(row.key);
        blocks.push({ type: 'storyPickup', storyPickup: true, key: row.key, itemId: row.itemId });
      }
    }
    chapter.blocks = blocks;
  });
}

// 只投影提交或预览的副本。物品只能从本主题物品表取，不接受块里带来的名字、数量或奖励。
function project(chapter, chapterIndex, items, records) {
  const blocks = [];
  let anchor;
  for (const b of chapter.blocks) {
    if (b.type === 'storyPickup') {
      if (!anchor || anchor.type !== 'text' || !String(anchor.content || '').trim()) throw new Error('请把捡到的物品放在正文段落后');
      const item = items.find(x => x.id === b.itemId);
      if (!item) throw new Error('请重新选择捡到的物品');
      if (records) records.storyPickups.push({ chapterIndex, afterKey: anchor.key, key: b.key, itemId: item.id });
      else blocks.push({ type: 'storyPickup', key: b.key, storyPickup: true, item: { ...item, image: item.img } });
      continue;
    }
    anchor = b;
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
  chapters.forEach((ch, i) => project(ch, i, items, records));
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

module.exports = { catalog, feedback, restore, project, pack };
