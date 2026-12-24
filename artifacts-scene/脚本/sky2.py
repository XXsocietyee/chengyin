# 天：Poly Haven kloofendal_overcast_puresky（真照片）压暗调冷；远处接上 sky.py 算的云缝橙光
import sys,cv2,numpy as np
S,U0,MIX=sys.argv[1],float(sys.argv[2]),float(sys.argv[3])
h=cv2.imread(S+'/tex/kloofendal_overcast_puresky_2k.hdr',-1)[...,::-1].astype('f4'); H,W,_=h.shape
def look(D):
    az=np.arctan2(D[...,0],D[...,1]); el=np.arcsin(D[...,2]/np.linalg.norm(D,axis=-1)); u=((U0+az/(2*np.pi))%1*W-.5).astype('f4'); v=((.5-el/np.pi)*H-.5).astype('f4'); return cv2.remap(np.concatenate([h,h[:,:8]],1),u,np.minimum(v,H*.5-3).astype('f4'),cv2.INTER_CUBIC)
h8=(cv2.imread(S+'/tex/sky8k.jpg')[...,::-1].astype('f4')/255)**2.2*5.     # 8K，只当看得见的天
def look8(D):
    az=np.arctan2(D[...,0],D[...,1]); el=np.arcsin(D[...,2]/np.linalg.norm(D,axis=-1)); u=(((U0+az/(2*np.pi))%1)*8192-.5).astype('f4'); v=((.5-el/np.pi)*4096-.5).astype('f4'); return cv2.remap(h8,u,np.minimum(v,2040).astype('f4'),cv2.INTER_CUBIC,borderMode=cv2.BORDER_WRAP)
def dusk(D):
    # 暗两档；橙光那一条留着、收窄
    el=np.degrees(np.arcsin(D[...,2]/np.linalg.norm(D,axis=-1))); k=.36+.46*np.exp(-((el-1.8)/1.25)**2); return k[...,None].astype('f4')
def tone(c):
    L=c.mean(-1,keepdims=True); m=.62; c=L+(c-L)*.8; c=c*(np.maximum(L,1e-3)/m)**.75; return np.maximum(c,0)*np.array([.135,.152,.180],'f4')
if __name__=='__main__':
    cal=np.load(S+'/sky_calc.npy'); hh,w=cal.shape[:2]; k=3.1282*w/1400; x=((np.arange(w)+.5)/k-447.54/2); y=251.7-(np.arange(hh)+.5)/k; X,Y=np.meshgrid(x,y)
    DC=np.stack([X,np.full_like(X,619.4325),Y],-1).astype('f4'); I=tone(look8(DC)); np.save(S+'/sky_cam.npy',((I*(1-MIX)+cal*MIX)*dusk(DC)).astype('f4'))
    e=np.load(S+'/env_calc.npy'); a=(np.arange(1536)+.5)/1536*2*np.pi-np.pi; b=np.pi/2-(np.arange(768)+.5)/768*np.pi; A,E=np.meshgrid(a,b)
    DE=np.stack([np.sin(A)*np.cos(E),np.cos(A)*np.cos(E),np.sin(E)],-1).astype('f4'); fr=np.exp(-(A/1.05)**4)*np.clip((np.radians(48)-E)/np.radians(16),0,1); Q=np.minimum(tone(look(DE)),1.6); print(Q[:384].mean((0,1)),Q.max(),e[:384].mean((0,1)))
    np.save(S+'/sky_env.npy',((Q*(1-MIX)+e*MIX)*(1-fr[...,None]*(1-dusk(DE))*.62)).astype('f4'))
    f=lambda v:np.clip(v*1.5/(1+v*.5),0,1)**(1/2.2)*255; cv2.imwrite(S+'/'+sys.argv[4],f(np.load(S+'/sky_cam.npy'))[...,::-1].astype('u1'))
