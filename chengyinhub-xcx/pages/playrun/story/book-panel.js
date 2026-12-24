// 护照上的「这一趟的记录」：打开故事页原来那块完成面板，书留在底下，关掉就还是它。
// 分包到了，dice-run.js 把这里的方法挂到页面上。没开掷骰的那本在 subpackagePass/run-passport/lib/any-page.js，规矩一样。
const methods = {
  _bookPanel() {
    this._markFinSeen();
    this._bookBack = this._finishKey();
    if (!this._bookAsked) {
      this._bookAsked = true;
      // 面板开着的时候另答三问：结局看过了、末章收尾不用再读、关掉以后不去别处。只对这一局作数
      const mine = () => !!this._bookBack && this._bookBack === this._finishKey(), or = (name, say) => { const was = this[name]; this[name] = function (...a) { return mine() ? say() : was.apply(this, a); }; };
      or('_finSeen', () => true);
      or('_holdFinishForTrail', () => false);
      or('_reviewAfterFinish', () => { this._bookBack = ''; this._diceEnded = false; return true; });
    }
    this._diceFinish();
  },
};

module.exports = { methods };
