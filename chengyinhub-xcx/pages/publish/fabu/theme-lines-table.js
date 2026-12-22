// L13 台词表:把 lines-table 交回的规则写进 journeyStory.reactive;其它键(剧情正文、结局)原样保留(D5)。
function withReactive(story, reactive) {
  let root;
  try { root = story ? JSON.parse(story) : null; } catch (e) { return story; } // 读不懂的剧情配置原样保留,绝不拿空壳覆盖(D5)
  if (root && (typeof root !== 'object' || Array.isArray(root))) return story;
  root = root || { schemaVersion: 1 };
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
