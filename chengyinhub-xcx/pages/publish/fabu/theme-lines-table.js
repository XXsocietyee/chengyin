// L13 台词表:把 lines-table 交回的规则写进 journeyStory.reactive;其它键(剧情正文、结局)原样保留(D5)。
function withReactive(story, reactive) {
  let root;
  try { root = story ? JSON.parse(story) : null; } catch (e) { root = null; }
  root = root && typeof root === 'object' ? root : { schemaVersion: 1 };
  if (reactive && reactive.rules && reactive.rules.length) root.reactive = { version: 1, rules: reactive.rules };
  else delete root.reactive;
  return Object.keys(root).some(k => k !== 'schemaVersion') ? JSON.stringify(root) : '';
}
const methods = {
  onLinesTableChange(e) {
    if (this.data.editScope !== 'WHITELIST') this.setData({ 'formData.journeyStory': withReactive(this.data.formData.journeyStory, e.detail.reactive) });
  },
};
module.exports = { methods, withReactive };
