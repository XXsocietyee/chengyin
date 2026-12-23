/* 官方 20 套城市定向主题（9913001–9915101）风格化封面映射与购买页头图注入校验 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const covers = require('../../pages/topic/utils/topic-stylized-covers.js');
const motion = require('../../pages/topic/utils/topic-motion.js');

const EXPECTED_IDS = [
  '9913001', '9913101', '9913201', '9913301', '9913401',
  '9913501', '9913601', '9913701', '9913801', '9913901',
  '9914001', '9914101', '9914201', '9914301', '9914401',
  '9914501', '9914601', '9914701', '9914801', '9915101',
];

const PKG_OSS = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/';
const PKG_STORE = path.resolve(__dirname, '../../../docs/delivery/pkg-1223-cdn-upload');   // 传到 OSS 的原图

test('20 套官方城市定向主题全部登记风格化封面且图走 OSS、原图有存档', () => {
  const keys = Object.keys(covers.OFFICIAL_STYLIZED_COVERS).sort();
  assert.deepEqual(keys, EXPECTED_IDS);
  let totalBytes = 0;
  for (const id of EXPECTED_IDS) {
    const rel = covers.getStylizedCover(id);
    assert.match(rel, new RegExp(`^${PKG_OSS.replace(/[.]/g, '\\.')}topic-covers/${id}-[0-9a-f]{10}\\.jpg$`));
    const abs = path.join(PKG_STORE, rel.slice(PKG_OSS.length));
    assert.ok(fs.existsSync(abs), `missing cover asset: ${abs}`);
    const stat = fs.statSync(abs);
    assert.ok(stat.size > 5000 && stat.size < 45000, `${id}.jpg size ${stat.size} out of expected range`);
    totalBytes += stat.size;
  }
  assert.ok(totalBytes < 520 * 1024, `total cover assets ${totalBytes} bytes should stay under 520KB`);
});

test('applyStylizedCover 将风格化海报置于购买页轮播首张，原有实景图保留为次图', () => {
  const topic = {
    id: 9915101,
    name: '末日寒冬',
    imgUrl: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/park.jpg',
    imgArr: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/park.jpg;https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/street.jpg',
  };
  covers.applyStylizedCover(topic);
  assert.equal(topic.imgUrl, 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/topic-covers/9915101-6a93b48171.jpg');
  const gallery = motion.buildCoverImages(topic);
  assert.deepEqual(gallery, [
    'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/topic-covers/9915101-6a93b48171.jpg',
    'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/park.jpg',
    'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/street.jpg',
  ]);
});

test('applyStylizedCover 在原主题无 imgArr 时也能把原 imgUrl 保留到轮播第二张', () => {
  const topic = {
    id: 9913101,
    name: '密信',
    imgUrl: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/bund.jpg',
    imgArr: '',
  };
  covers.applyStylizedCover(topic);
  assert.equal(topic.imgUrl, 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/topic-covers/9913101-4952b4c1d9.jpg');
  assert.deepEqual(motion.buildCoverImages(topic), [
    'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261223/pkg-1/topic-covers/9913101-4952b4c1d9.jpg',
    'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/bund.jpg',
  ]);
});

test('非官方 20 套主题原样保留，不受风格化封面映射影响', () => {
  const topic = {
    id: 12345,
    name: '自定义主题',
    imgUrl: 'https://example.com/custom.jpg',
    imgArr: 'https://example.com/a.jpg,https://example.com/b.jpg',
  };
  covers.applyStylizedCover(topic);
  assert.equal(topic.imgUrl, 'https://example.com/custom.jpg');
  assert.equal(topic.imgArr, 'https://example.com/a.jpg,https://example.com/b.jpg');
});
