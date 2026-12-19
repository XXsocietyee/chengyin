# usage: sim.py <policy_dir> <repo> <policy_sha> <pr_head_sha> <target_sha> <label>
import sys, subprocess, json, tempfile, importlib.util, os
policy_dir, repo, policy_sha, head, target, label = sys.argv[1:7]
spec = importlib.util.spec_from_file_location("gate", os.path.join(policy_dir, "ci/architecture/gate.py"))
gate = importlib.util.module_from_spec(spec); spec.loader.exec_module(gate)
wt = tempfile.mkdtemp(prefix="arch-"+label+"-")
def g(*a, cwd=wt, check=True):
    return subprocess.run(["git", *a], cwd=cwd, capture_output=True, text=True, check=check)
subprocess.run(["git","worktree","add","--detach",wt,head],cwd=repo,capture_output=True,check=True)
try:
    env = dict(os.environ, GIT_AUTHOR_NAME="sim", GIT_AUTHOR_EMAIL="sim@local", GIT_COMMITTER_NAME="sim", GIT_COMMITTER_EMAIL="sim@local")
    r = subprocess.run(["git","merge","--no-edit","-q",policy_sha],cwd=wt,capture_output=True,text=True,env=env)
    if r.returncode:
        print(json.dumps({"label":label,"error":"MERGE_CONFLICT","out":r.stdout[-500:]})); sys.exit(0)
    cand = g("rev-parse","HEAD").stdout.strip()
    base = g("merge-base", cand, target).stdout.strip()
    ctx = {"event":"pull_request","checkout_sha":cand,"payload":{"repository":{"full_name":"XXsocietyee/chengyin"},
           "pull_request":{"head":{"sha":cand},"base":{"sha":target}}}}
    try:
        res = gate.check_source(wt, cand, base, ctx)
        print(json.dumps({"label":label,"verdict":res["verdict"],"findings":res["findings"],
              "review":[ (i.get("reason") or i.get("rule"), i.get("key")) for i in res["review_items"]]}, ensure_ascii=False))
    except gate.GateError as e:
        print(json.dumps({"label":label,"error":str(e)}))
finally:
    subprocess.run(["git","worktree","remove","--force",wt],cwd=repo,capture_output=True)
