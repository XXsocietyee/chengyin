import sys,json,cv2,numpy as np
S=sys.argv[1]
def matte(n):
    b=cv2.imread(f'{S}/L-{n}-black.png')[...,:3].astype('f4'); w=cv2.imread(f'{S}/L-{n}-white.png')[...,:3].astype('f4')
    a=np.clip(1-(w-b).mean(-1)/255,0,1); a[a<.012]=0; return np.dstack([np.clip(b/np.maximum(a,1e-3)[...,None],0,255)*(a>0)[...,None],a*255])
al=matte('all')
import os
if os.path.exists(S+'/old/L-all-black.png'):      # 新页面那一刻字在换句，字用开局那句，位置照新页面高 2 点
    n0=S; S=S+'/old'; tx=matte('all'); S=n0; c=int(722*1220/390); al[c:]=0; al[c:-6]=tx[c+6:]
cv2.imwrite(S+'/layer_all.png',al.round().astype('u1')); p=matte('pet'); print(al.shape)
k=1220/390
def nosh(L):
    yy=np.arange(L.shape[0])[:,None]/k; pre=L[...,:3].max(-1)*L[...,3]/255; al=L[...,3]/255; t=np.clip((pre/np.maximum(al,1e-3)-14)/22,0,1); t=np.where((al>.96)|(yy<228)|(yy>5000),1,t); t[(al<.10)&(yy>228)&(yy<5000)]=0; L[...,3]*=t; return L
al=nosh(al); al[-8:]=0; al[(al[...,3]<40)&(np.arange(2712)[:,None]>228*k)]=0; p=nosh(p); cv2.imwrite(S+'/layer_all.png',al.round().astype('u1')); p[:,:4]=0; p[:,-4:]=0; p[int(420*k):]=0; p[:int(200*k)]=0; a=p[...,3]>40; ys,xs=np.where(a); x0,x1,y0,y1=xs.min()-6,xs.max()+7,ys.min()-6,ys.max()+7
cv2.imwrite(S+'/pet_card.png',p[y0:y1,x0:x1].round().astype('u1')); j=dict(x0=float(x0/k),x1=float(x1/k),y0=float(y0/k),y1=float(y1/k),foot=float(ys.max()/k)); json.dump(j,open(S+'/pet_card.json','w')); print(j)

A=al.copy(); X,Y=np.meshgrid(np.arange(1220)/k,np.arange(2712)/k); hexm=(np.hypot((X-296.5),(Y-388))<53)
A[~hexm]=0; pm=(X<262+np.maximum(0,(372-Y))*.06)&(Y<372); ys,xs=np.where(hexm); x0,x1,y0,y1=xs.min(),xs.max(),ys.min(),ys.max(); r=A[y0:y1,x0:x1]
cv2.imwrite(S+'/riv_card.png',r.round().astype('u1')); json.dump(dict(x0=float(x0/k),x1=float(x1/k),y0=float(y0/k),y1=float(y1/k),foot=float(251.7+619.4325*9.6/34.06)),open(S+'/riv_card.json','w'))
