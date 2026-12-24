import sys,cv2,numpy as np; from grade import develop
def over(S,o,k=2.,off=None):
    """裁到手机那一屏（两边各留一点），叠上页面的宠物、骰子、字"""
    h,w=o.shape[:2]; kk=w/1400*3.1282; x0=(w-390*kk)/2; c=o[:int(round(867*kk)),int(round(x0)):int(round(x0+390*kk))].astype('f4'); W,H=int(round(390*k)),int(round(867*k)); c=cv2.resize(c,(W,H),interpolation=cv2.INTER_AREA if kk>k else cv2.INTER_CUBIC)
    l=cv2.imread(S+'/layer_all.png',-1).astype('f4')/255; l=l[...,[2,1,0,3]]; l[...,:3]*=l[...,3:]; l=cv2.resize(l,(W,H),interpolation=cv2.INTER_AREA); return np.clip(c*(1-l[...,3:])+l[...,:3],0,1)
if __name__=='__main__':
    S,n,out=sys.argv[1:4]; k=float(sys.argv[4]); cv2.imwrite(S+'/'+out,(over(S,develop(S,n),k)[...,::-1]*255).round(),[1,93])
