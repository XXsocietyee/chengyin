// 宠物图清单和宠物组的动作表对得上，五个宠物一致。
//   node manifest-check.js [clips.js 的路径]    默认用仓库里宠物组那一份
//   node manifest-check.js --dump               把每张图该有的样子打成 JSON，给 sheets.py 用
const fs = require('fs');
const path = require('path');

const RUN = path.resolve(__dirname, '../../chengyinhub-xcx/pages/playrun');
const manifest = require(path.join(RUN, 'skins/assets-manifest.js'));
const PETS = Object.keys(require(path.join(RUN, 'core/pet.js')).PETS);
const SIZES = ['stage', 'small'];
const WIDE = { stage: 420, small: 280 };

function compare(m, clips, pets = PETS) {
  const bad = [];
  const wide = (pet, action) => (m.WIDE.acts[pet] || []).includes(action);   // 会甩手的几张用方格，另一个前缀
  const eq = (what, a, b) => { if (a !== b) bad.push(`${what}：清单 ${a}，应为 ${b}`); };
  eq('动作', Object.keys(m.FRAMES).sort().join(' '), Object.keys(clips.CLIP).sort().join(' '));
  eq('档位', SIZES.slice().sort().join(' '), Object.keys(clips.TIER).sort().join(' '));
  eq('宠物个数', pets.length, 5);
  for (const pet of pets) {
    eq(`${pet} 静止图`, m.petStill(pet), `${m.PET_BASE}${pet}/still@small.webp`);
    for (const [action, clip] of Object.entries(clips.CLIP)) {
      for (const [size, cell] of Object.entries(clips.TIER)) {
        const at = `${pet}/${action}@${size}`;
        const a = m.petArt(pet, action, size);
        const box = wide(pet, action) ? { w: WIDE[size], h: WIDE[size] } : cell;
        eq(`${at} 地址`, a.url, `${wide(pet, action) ? m.WIDE.base : m.PET_BASE}${at}.webp`);
        eq(`${at} 帧数`, a.frames, clip.n);
        eq(`${at} 列数`, a.cols, clips.COLS);
        eq(`${at} 一格`, `${a.w}×${a.h}`, `${box.w}×${box.h}`);
      }
    }
  }
  return bad;
}

function dump(m) {
  const out = [];
  for (const pet of PETS) {
    const { w, h } = m.petArt(pet, 'idle', 'small');
    out.push({ file: `${pet}/still@small.webp`, w, h, cols: 1, frames: 1 });
    for (const action of Object.keys(m.FRAMES)) {
      for (const size of SIZES) {
        const { url, ...cell } = m.petArt(pet, action, size);
        const wide = url.startsWith(m.WIDE.base), base = wide ? m.WIDE.base : m.PET_BASE;
        out.push({ file: url.slice(base.length), ...cell });
      }
    }
  }
  return out;
}

if (require.main === module) {
  const arg = process.argv[2];
  if (arg === '--dump') {
    process.stdout.write(JSON.stringify(dump(manifest)));
  } else {
    const file = arg ? path.resolve(arg) : path.join(RUN, 'components/run-pet/clips.js');
    if (!fs.existsSync(file)) {
      console.error(`没有 ${file}，把 clips.js 的路径写在后面`);
      process.exit(2);
    }
    const bad = compare(manifest, require(file));
    console.log(bad.length ? bad.join('\n') : `${PETS.length} 个宠物 × ${Object.keys(manifest.FRAMES).length} 个动作 × ${SIZES.length} 档，对得上`);
    process.exit(bad.length ? 1 : 0);
  }
}

module.exports = { compare, dump };
