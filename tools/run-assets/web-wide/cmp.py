# python3 cmp.py A B : 每个画面的差
import sys,os,numpy as np
from PIL import Image
A,B=sys.argv[1:3]
for f in sorted(os.listdir(A)):
  if not f.endswith('.png') or not os.path.exists(B+'/'+f): continue
  a,b=[np.asarray(Image.open(d+'/'+f).convert('RGB')).astype(int) for d in(A,B)]
  d=abs(a-b).max(2);y,x=np.nonzero(d>8);print(f'{f:18} 最大色差 {d.max():3d}  >8 的像素 {len(x):6d}  >32: {(d>32).sum():6d}', (x.min(),y.min(),x.max(),y.max()) if len(x) else '')
