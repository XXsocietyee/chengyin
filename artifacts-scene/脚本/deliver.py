# 出交付的四张：python deliver.py <目录> <with名> <clean名> <输出目录>
import sys,cv2,numpy as np; from grade import develop; from comp import over
S,a,b,O=sys.argv[1:5]; o=develop(S,a); sv=lambda n,i,q=92:cv2.imencode('.jpg',np.clip(i[...,::-1]*255,0,255).round().astype('u1'),[1,q])[1].tofile(f'{O}/{n}')
m=over(S,o,2.); now=cv2.imread(S+'/now.png')[...,:3][...,::-1]/255.; g=np.ones((1734,24,3))*.12; sv('并排.jpg',np.hstack([now,g,m]))
p=over(S,o,1220/390); print(p.shape); sv('局部-近.jpg',p[1812:2712,160:1060]); sv('局部-远.jpg',p[760:1660,320:1220]); sv('场景-原.jpg',develop(S,b),90)
cv2.imwrite(S+'/v.jpg',(np.hstack([p[1812:2712,160:1060],p[760:1660,320:1220]])[...,::-1]*255).astype('u1'))
