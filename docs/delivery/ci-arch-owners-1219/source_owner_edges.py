# usage: edges.py <repo> <owners.json path> <ref> ; source-level approximation of owner edges via imports/same-package names
import sys, json, re, subprocess
repo, owners_path, ref = sys.argv[1:4]
pol = json.load(open(owners_path))["technical_dependency_policy"]
owner_of = {}
for o in pol["owners"]:
    for m in o["members"]:
        owner_of[m] = o["id"]
owners = {o["id"]: o for o in pol["owners"]}
allowed = {tuple(e) for e in pol["allowed_directions"]}
files = subprocess.run(["git","ls-tree","-r","--name-only",ref],cwd=repo,capture_output=True,text=True).stdout.split()
files = [f for f in files if "/src/main/java/" in f and f.endswith(".java")]
fq = {f.split("/src/main/java/",1)[1][:-5].replace("/","."): f for f in files}
bypkg = {}
for n in fq: bypkg.setdefault(n.rsplit(".",1)[0], []).append(n)
def refs(name):
    src = subprocess.run(["git","show",f"{ref}:{fq[name]}"],cwd=repo,capture_output=True,text=True).stdout
    src_nc = re.sub(r"//[^\n]*|/\*.*?\*/", "", src, flags=re.S)
    out=set(re.findall(r"^\s*import\s+(?:static\s+)?([\w.]+?)(?:\.\*)?\s*;", src_nc, flags=re.M))
    pkg = name.rsplit(".",1)[0]
    for other in bypkg.get(pkg,[]):
        if other!=name and re.search(r"\b"+re.escape(other.rsplit(".",1)[1])+r"\b", src_nc): out.add(other)
    # fully-qualified inline references
    for m in re.findall(r"\bcom\.chengyinhub\.[\w.]+", src_nc): out.add(m)
    return out
new_ids = set(sys.argv[4].split(",")) if len(sys.argv)>4 else None
missing=[m for m in owner_of if m not in fq and (new_ids is None or owner_of[m] in new_ids)]
if missing: print("MISSING_MEMBERS", missing)
edges=set()
newm=[m for m,i in owner_of.items() if new_ids is None or i in new_ids]
args=["git","grep","-l","-w"]
for m in newm: args+=["-e",m.rsplit(".",1)[1]]
hits=subprocess.run(args+[ref,"--","*/src/main/java/*.java"],cwd=repo,capture_output=True,text=True).stdout.split()
hitn={h.split(":",1)[1].split("/src/main/java/",1)[1][:-5].replace("/",".") for h in hits}
scan=[n for n in fq if n in hitn or n in newm]
for name in scan:
    a = owner_of.get(name)
    rs = refs(name)
    for r in rs:
        b = owner_of.get(r)
        if b and "allowed_consumers" in owners[b] and name not in owners[b]["allowed_consumers"] and (new_ids is None or b in new_ids):
            print("STORAGE_CONSUMER", name, "->", r, b)
        if a and b and a!=b and (new_ids is None or a in new_ids or b in new_ids):
            edges.add((a,b))
        if a and (new_ids is None or a in new_ids):
            for t in owners[a]["forbidden_backrefs"]:
                if r==t: print("BACKREF", a, name, "->", r)
for e in sorted(edges):
    print("EDGE", e[0], e[1], "OK" if e in allowed else "NOT_ALLOWED")
