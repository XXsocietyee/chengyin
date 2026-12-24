import sys,OpenEXR,numpy as np,cv2
S=sys.argv[1]; f=OpenEXR.File(S+'/grid.exr',separate_channels=True); ch=f.channels(); print(list(ch))
g=lambda c:[v.pixels for k,v in ch.items() if k.endswith('Combined.'+c)][0]
R,G=g('R'),g('G'); m=(R>.4)&(G<.2); k=3.1282
n,l,st,cen=cv2.connectedComponentsWithStats(m.astype('u1')); 
for i in range(1,n): print('css',(cen[i][0]+.5)/k-(1400/3.1282-390)/2,(cen[i][1]+.5)/k,st[i][4])
r=np.where(G[:,5]>.02)[0][0]; print('horizon css',r/k)
