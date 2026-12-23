/* 示范用的四个手势和几个小图标。线条照原型 play3d.js 的 cueTex：白边包一圈颜色。 */
const uri = s => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none" stroke-linecap="round" stroke-linejoin="round">' + s + '</svg>');
const PATH = {
  turn: '<path d="M106.400 46.100A46 46 0 1 1 30.600 32.400"/><path d="M86 30L108 48L114 20"/>', tap: '<circle cx="64" cy="64" r="48"/>',
  up: '<path d="M64 108V24M34 54L64 24L94 54"/>', side: '<path d="M14 64H114M34 40L14 64L34 88M94 40L114 64L94 88"/>'
};
const cue = (kind, color) => { const p = PATH[kind] || PATH.tap; return uri('<g stroke="#fff" stroke-opacity=".95" stroke-width="17">' + p + '</g><g stroke="' + color + '" stroke-width="9">' + p + '</g>'); };
const close = c => uri('<path stroke="' + c + '" stroke-width="11" d="M34 34L94 94M94 34L34 94"/>');
const retry = c => uri('<path stroke="' + c + '" stroke-width="11" d="M100 64a36 36 0 1 1-11-26M92 18v22H70"/>');
const arrow = c => uri('<path fill="' + c + '" d="M64 10L108 108L64 86L20 108Z"/>');
const drop = uri('<path fill="#5f93c4" fill-opacity=".9" d="M64 8C80 40 96 60 96 82a32 32 0 0 1-64 0C32 60 48 40 64 8Z"/><path stroke="#fff" stroke-opacity=".7" stroke-width="7" d="M48 84a16 16 0 0 0 12 16"/>');
const CUE = { paper: '#ae3826', stardust: '#e8590c', survival: '#e8590c', cyber: '#e8590c' };
module.exports = { cue, close, retry, arrow, drop, CUE };
