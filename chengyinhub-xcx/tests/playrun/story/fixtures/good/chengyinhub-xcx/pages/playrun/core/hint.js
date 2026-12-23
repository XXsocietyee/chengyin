/* 夹具：进场示范一次，五秒没动再示范一次，一碰就停 */
function hint(play) {
  let a = setTimeout(() => { play(); a = setTimeout(play, 5000 + 600); }, 300);
  return () => { clearTimeout(a); a = null; };
}
const fillPet = (t, name) => String(t || '').replace(/\{pet\}/g, name || '');
module.exports = { hint, fillPet };
