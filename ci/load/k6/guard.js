// L28 target guard for the load suite (pure: no k6 imports, so `node --test ci/load/guard.test.mjs` covers it).
// Loopback only by default. A remote target must be named exactly in PERF_ALLOW_REMOTE_SCRATCH (an isolated
// scratch host), never a production domain; write load needs the explicit not-production acknowledgement.
export const PROD_DOMAINS = ['chengyinhub.com', 'chein.ink', 'aliyuncs.com'];
const LOOPBACK = ['127.0.0.1', 'localhost', '::1'];

export function targetHost(base) {
  const rest = String(base || '').trim().replace(/^https?:\/\//i, '');
  if (rest.startsWith('[')) return rest.slice(1, rest.indexOf(']')).toLowerCase();
  return rest.split(/[/:?#]/)[0].toLowerCase();
}

/** Returns null when the target may receive write load, otherwise the refusal reason. */
export function targetRefusal(base, env) {
  const e = env || {};
  if (!base) return 'PERF_BASE_URL is required';
  if (!/^https?:\/\//i.test(String(base))) return 'PERF_BASE_URL must be http(s)://host';
  const host = targetHost(base);
  if (!host) return 'PERF_BASE_URL has no host';
  if (PROD_DOMAINS.some((d) => host === d || host.endsWith('.' + d))) return 'PRODUCTION_TARGET_BLOCKED: ' + host;
  if (!LOOPBACK.includes(host) && String(e.PERF_ALLOW_REMOTE_SCRATCH || '').toLowerCase() !== host) {
    return 'NON_LOOPBACK_TARGET: set PERF_ALLOW_REMOTE_SCRATCH=<that exact host> only for an isolated scratch host';
  }
  if (e.PERF_ALLOW_WRITE_LOAD !== 'I_UNDERSTAND_THIS_IS_NOT_PRODUCTION') return 'WRITE_LOAD_LOCKED: set PERF_ALLOW_WRITE_LOAD';
  return null;
}
