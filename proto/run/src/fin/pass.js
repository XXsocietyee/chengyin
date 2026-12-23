/* 护照：翻开、盖章、清点。【F3】现在是占位 */
FIN.scene('pass', {build(r) { r.style.background = '#000'; r.append('护照'); return {frame() {}}; }});
FIN.scene('press', {build(r) { r.style.background = '#000'; r.append('盖章'); return {frame() {}}; }});
FIN.scene('tally', {build(r) { r.style.background = '#000'; r.append('清点'); return {frame() {}}; }});
