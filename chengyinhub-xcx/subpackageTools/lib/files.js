const i18n = require('../../utils/i18n');
require('../i18n/tools');
const tt = k => i18n.t('tools', k);
function call(api, input) { return new Promise((resolve, reject) => api(Object.assign({}, input, { success: resolve, fail: reject }))); }
function current(page, who, generation) { if (!page.current(generation, who)) throw new Error(tt('fileStale')); }
async function writeFile(page, filename, data, expiresAt) {
  const who = page._identity, generation = page._generation;
  current(page, who, generation);
  if (expiresAt && Date.now() >= expiresAt) throw new Error(tt('fileExpired'));
  if (!/^[A-Za-z0-9_.-]+\.(jsonl|ics)$/.test(filename) || typeof data !== 'string') throw new Error(tt('fileInvalid'));
  const fs = wx.getFileSystemManager();
  const filePath = wx.env.USER_DATA_PATH + '/' + filename;
  await call(fs.writeFile.bind(fs), { filePath, data, encoding: 'utf8' });
  page._files.push(filePath);
  try { current(page, who, generation); } catch (e) { page.deleteFiles(); throw e; }
  return filePath;
}
async function transfer(page, file, share) {
  const who = page._identity, generation = page._generation;
  current(page, who, generation);
  if (file.expiresAt && Date.now() >= file.expiresAt) { page.deleteFiles(); throw new Error(tt('fileExpired')); }
  const path = await writeFile(page, file.filename, file.content, file.expiresAt);
  try {
    if (share) {
      if (typeof wx.shareFileMessage !== 'function') throw new Error(tt('fileNoShare'));
      await call(wx.shareFileMessage.bind(wx), { filePath: path, fileName: file.filename });
    } else {
      if (typeof wx.saveFileToDisk !== 'function') throw new Error(tt('fileNoSave'));
      await call(wx.saveFileToDisk.bind(wx), { filePath: path });
    }
    current(page, who, generation);
    return share ? tt('fileShared') : tt('fileSaved');
  } catch (e) {
    current(page, who, generation);
    const message = String(e.errMsg || e.message || tt('fileFailed'));
    if (/cancel/i.test(message)) return tt('fileCancelled');
    if (/auth|permission|denied/i.test(message)) throw new Error(tt('fileNoPerm'));
    throw new Error(message);
  } finally { page.deleteFiles(); }
}
module.exports = { transfer, writeFile };
