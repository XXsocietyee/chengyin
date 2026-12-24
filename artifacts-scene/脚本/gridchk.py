import sys,numpy as np; from exr import *; from cam import *; from PIL import Image; from scipy.ndimage import label,center_of_mass
R=sys.argv[1]; c=load(R+'/grid.exr'); a=rgb(c,'Combined'); A=c['ViewLayer.Combined.A']; red=(a[...,0]>1)&(a[...,1]<.5); L,n=label(red); hz=np.argmax(A[:,700]>.5)
print('地平线 css：渲出来 %.2f，应为 %.2f'%(hz/S,HOR))
got=sorted((center_of_mass(red,L,i+1) for i in range(n)),key=lambda p:p[0]); want=dict(宠=PET,对=RIV,骰=DIE)
for nm,p in want.items():
    x,y=px(*p); g=min(got,key=lambda q:abs(q[1]-x)+abs(q[0]-y)); print(nm,'渲 (%.1f, %.1f)'%(g[1]/S-MX,g[0]/S),'应 (%.1f, %.1f)'%(x/S-MX,y/S))
o=Image.open(R+'/now/now.png').convert('RGB').resize((1220,2712)); q=np.array(o); r=red[:2712,90:1310]; q[r]=[255,40,40]; q[hz-1:hz+2]=[255,40,40]; Image.fromarray(q).resize((780,1734)).save(R+'/o/镜头核对.jpg',quality=88)
