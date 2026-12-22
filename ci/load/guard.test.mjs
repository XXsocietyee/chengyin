// L28 self-check: the load suite never targets production and stays loopback unless one scratch host is named.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { targetRefusal, targetHost } from './k6/guard.js';

const OK = { PERF_ALLOW_WRITE_LOAD: 'I_UNDERSTAND_THIS_IS_NOT_PRODUCTION' };

test('loopback targets pass with the write acknowledgement', () => {
  for (const b of ['http://127.0.0.1:8098', 'http://localhost:8098/', 'http://[::1]:8098']) assert.equal(targetRefusal(b, OK), null, b);
});

test('production domains are refused even when named as remote scratch', () => {
  for (const h of ['chengyinhub.com', 'api.chengyinhub.com', 'x.chein.ink', 'rds.aliyuncs.com', 'API.CHENGYINHUB.COM']) {
    assert.match(targetRefusal(`https://${h}`, { ...OK, PERF_ALLOW_REMOTE_SCRATCH: h.toLowerCase() }), /PRODUCTION_TARGET_BLOCKED/, h);
  }
});

test('remote hosts need that exact host named; the old "=1" switch no longer opens every host', () => {
  assert.match(targetRefusal('http://10.0.0.5:8098', OK), /NON_LOOPBACK_TARGET/);
  assert.match(targetRefusal('http://10.0.0.5:8098', { ...OK, PERF_ALLOW_REMOTE_SCRATCH: '1' }), /NON_LOOPBACK_TARGET/);
  assert.match(targetRefusal('http://10.0.0.5:8098', { ...OK, PERF_ALLOW_REMOTE_SCRATCH: '10.0.0.6' }), /NON_LOOPBACK_TARGET/);
  assert.equal(targetRefusal('http://10.0.0.5:8098', { ...OK, PERF_ALLOW_REMOTE_SCRATCH: '10.0.0.5' }), null);
  assert.match(targetRefusal('http://127.0.0.1.evil.example', OK), /NON_LOOPBACK_TARGET/);
  assert.equal(targetHost('http://user@127.0.0.1:8098'), 'user@127.0.0.1');
  assert.match(targetRefusal('http://user@127.0.0.1:8098', OK), /NON_LOOPBACK_TARGET/);
});

test('write load stays locked without the acknowledgement; missing or bare targets refused', () => {
  assert.match(targetRefusal('http://127.0.0.1:8098', {}), /WRITE_LOAD_LOCKED/);
  assert.match(targetRefusal('', OK), /required/);
  assert.match(targetRefusal('127.0.0.1:8098', OK), /http/);
});

test('the k6 script uses the guard in setup()', () => {
  const src = readFileSync(new URL('./k6/r17_player_paths.js', import.meta.url), 'utf8');
  assert.match(src, /import \{ targetRefusal \} from '\.\/guard\.js'/);
  assert.match(src, /targetRefusal\(BASE, __ENV\)/);
});

test('backend overlay and runner stay on loopback with a local scratch schema; empty DB password only there', () => {
  const props = readFileSync(new URL('./application-load.properties', import.meta.url), 'utf8');
  assert.match(props, /^server\.address=127\.0\.0\.1$/m);
  assert.match(props, /^spring\.datasource\.druid\.master\.url=jdbc:mysql:\/\/127\.0\.0\.1:/m);
  assert.match(props, /^spring\.data\.redis\.host=127\.0\.0\.1$/m);
  assert.match(props, /^spring\.datasource\.druid\.statViewServlet\.allow=127\.0\.0\.1$/m);
  assert.match(props, /\/\$\{LOAD_DB_SCHEMA:cy_e2e_load\}/);
  const run = readFileSync(new URL('./run-local.sh', import.meta.url), 'utf8');
  assert.match(run, /http:\/\/127\.0\.0\.1:\*\|http:\/\/localhost:\*\) ;; \*\) echo "LOOPBACK_ONLY/);
  assert.match(run, /\^cy_e2e_/);
});
