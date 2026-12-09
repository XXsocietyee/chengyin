#!/usr/bin/env python3
"""One-shot OSS upload for the 2026-12-07 prototype→product transfer.

Reads EVERY docs/handoff/xfer-20261207-oss-manifest-*.json on the checked-out branch
(the three shapes the lanes produced: {"files": {local: key}}, {"files": [{"local","key"}]},
and {"bucket","base","files": {local: key}}) and uploads each local file to
oss://chengyin-oss/<key> with Aliyun `ossutil` (must already be configured with the owner's
credentials — this script never sees or stores a secret).

Default is a DRY RUN that only checks every local file exists and prints the plan.
  python3 ops/xfer-20261207/upload_oss.py            # dry run
  python3 ops/xfer-20261207/upload_oss.py --apply    # upload (skips keys that already exist with the same size)
  python3 ops/xfer-20261207/upload_oss.py --verify   # HEAD every public URL, report missing
"""
import glob, json, os, subprocess, sys, urllib.request

ROOT = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True).stdout.strip() or os.getcwd()   # the checkout you run it in
BUCKET = 'chengyin-oss'
PUBLIC = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/'

def entries():
    out = {}
    for path in sorted(glob.glob(os.path.join(ROOT, 'docs/handoff/xfer-20261207-oss-manifest-*.json'))):
        d = json.load(open(path, encoding='utf-8'))
        files = d.get('files', {})
        pairs = files.items() if isinstance(files, dict) else ((f['local'], f['key']) for f in files)
        for local, key in pairs:
            key = key.lstrip('/')
            if key in out and out[key] != local:
                sys.exit('conflict: %s ← %s and %s' % (key, out[key], local))
            out[key] = local
    return out

def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else '--dry-run'
    plan = entries()
    missing = [l for l in plan.values() if not os.path.isfile(os.path.join(ROOT, l))]
    size = sum(os.path.getsize(os.path.join(ROOT, l)) for l in plan.values() if os.path.isfile(os.path.join(ROOT, l)))
    print('%d files, %.1f MB, %d missing locally' % (len(plan), size / 1e6, len(missing)))
    for m in missing: print('  MISSING', m)
    if missing: sys.exit(1)
    if mode == '--verify':
        bad = 0
        for key in sorted(plan):
            try:
                urllib.request.urlopen(urllib.request.Request(PUBLIC + key, method='HEAD'), timeout=15)
            except Exception as e:
                bad += 1; print('  NOT LIVE', key, e)
        print('verify: %d/%d live' % (len(plan) - bad, len(plan))); sys.exit(1 if bad else 0)
    if mode != '--apply':
        for key, local in sorted(plan.items())[:10]: print('  %s → oss://%s/%s' % (local, BUCKET, key))
        print('  … dry run only; re-run with --apply'); return
    for key, local in sorted(plan.items()):
        subprocess.run(['ossutil', 'cp', '-u', os.path.join(ROOT, local), 'oss://%s/%s' % (BUCKET, key)], check=True)
    print('uploaded; now run with --verify')

if __name__ == '__main__':
    main()
