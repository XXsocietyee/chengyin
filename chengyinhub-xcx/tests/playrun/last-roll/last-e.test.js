'use strict'
require('./cases.js')([['每半秒点一下，点 18 下', 'survival', { pack: 6000 }], ['出来就点', 'cyber', { pack: 9000, frame: 64 }], ['分包一直没来', 'survival', { pack: 1e9, frame: 64 }]])
