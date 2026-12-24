'use strict';
const { mount } = require('../../../pages/playrun/components/run-duel/test/entry.js');
const parts = require('../../../pages/playrun/components/run-duel/parts.js');
const { createReady, sources, kept } = require('../../../pages/playrun/components/run-stage/engine/ready.js');
module.exports = { mount, parts, createReady, sources, kept };
