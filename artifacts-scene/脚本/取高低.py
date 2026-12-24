import glob,numpy as np,cv2
from exr import rd
o=[]
for f in sorted(glob.glob('*disp*')):
    a=rd(f)[...,0];np.save(f.split('_disp')[0]+'_h.npy',a.astype('f4'));print(f,a.shape,np.percentile(a,[0,1,5,25,50,75,95,99,100]))
    n=(a-np.percentile(a,.5))/(np.percentile(a,99.5)-np.percentile(a,.5));o+= [cv2.resize(n,(1000,1000),interpolation=cv2.INTER_AREA),n[:1000,:1000]]
    if 'pave' in f: r=n.mean(0);c=n.mean(1);r=np.convolve(np.r_[r[-20:],r,r[:20]],np.ones(41)/41,'valid');c=np.convolve(np.r_[c[-20:],c,c[:20]],np.ones(41)/41,'valid');w=410;print('竖缝',[int(i*409.6-150+np.argmin(np.take(r,range(int(i*409.6-150),int(i*409.6+150)),mode='wrap'))) for i in range(10)],'横缝',[int(i*409.6-150+np.argmin(np.take(c,range(int(i*409.6-150),int(i*409.6+150)),mode='wrap'))) for i in range(10)])
cv2.imwrite('h.png',np.clip(np.vstack([np.hstack(o[i:i+2]) for i in range(0,len(o),2)]),0,1)*255)
