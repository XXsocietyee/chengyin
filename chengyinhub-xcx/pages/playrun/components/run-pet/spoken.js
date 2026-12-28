'use strict';
// 只在显示时去掉句末句号；原句仍用于分宠物匹配和计时。
module.exports = text => text.replace(/。+(?=\s*$)/, '');
