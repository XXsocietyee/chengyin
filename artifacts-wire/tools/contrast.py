# 故事底和正文的对比：把图按 390×844 的屏贴好，切成 24×24 的格子，正文那一片（左右各 24 以内、顶 100 以下）每格的平均色对字色算一次。4.5 以下算不过
import json,subprocess,os,glob,sys
from PIL import Image; import numpy as np
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../..')
js="const c=require('./pages/play/utils/look-colors.js'),o={};for(const l of ['STARDUST','PAPER','SURVIVAL','CYBER'])for(const p of ['DEFAULT','RED','YELLOW','BLUE','WHITE'])o[l.toLowerCase()+'-'+p.toLowerCase()]=c.colorsFor({style:l,palette:p,dice:true});console.log(JSON.stringify(o))"
C=json.loads(subprocess.check_output(['node','-e',js],cwd=R+'/chengyinhub-xcx'))
f=lambda v: np.where(v<=.03928,v/12.92,((v+.055)/1.055)**2.4)
L=lambda a: (f(a/255.)*[.2126,.7152,.0722]).sum(-1)
print('| 图 | 字 | 底 | 最低 | 中间 | 不到 4.5 的格子 |\n|---|---|---|---|---|---|')
for g in sorted(glob.glob((os.environ.get('UP') or R+'/artifacts-wire/upload')+'/*-story-*.webp')):
    k='-'.join(os.path.basename(g).split('-')[:2]); c=C[k]; ink=np.array([int(c['ink'][i:i+2],16) for i in (1,3,5)]); z=3.0357
    i=Image.open(g).convert('RGB'); s=i.resize((round(1400/z),round(3100/z)),Image.LANCZOS); x=round((1400/z-390)/2); a=np.asarray(s,float)[10:854,x:x+390][100:,24:366]
    h,w=a.shape[0]//24*24,a.shape[1]//24*24; b=a[:h,:w].reshape(h//24,24,w//24,24,3).mean((1,3)); l=L(b); t=L(ink.astype(float)); r=(np.maximum(l,t)+.05)/(np.minimum(l,t)+.05)
    print(f"| {k} | {c['ink']} | {c['bg']} | {r.min():.2f} | {np.median(r):.2f} | {(r<4.5).sum()}/{r.size} |")
