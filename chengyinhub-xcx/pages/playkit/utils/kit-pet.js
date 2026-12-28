// Skyline 宿主链可能止于组件。只用挂着本题的页面，不读缓存或其他页。
module.exports = function storyPet(host, page) {
  if (!page?.data?.dice && host && typeof getCurrentPages === 'function') {
    const top = getCurrentPages().slice(-1)[0];
    if (top?.selectComponent?.('#playKit') === host || top?.selectAllComponents?.('.pk-lookhost')?.includes(host)) page = top;
  }
  if (page?._playDisposed) return 'peng';
  const dice = page?.data?.dice;
  const stage = dice?.on && (page._plain || page._diceStage?.data);
  return stage?.who || stage?.run?.pet || dice?.pet || 'peng';
};
