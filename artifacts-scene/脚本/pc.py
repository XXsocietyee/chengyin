from PIL import Image;import numpy as np
a=np.array(Image.open('pet.png').convert('RGBA'));p=3.1282;a[int(424*p):]=0;a[int(343*p):,int(251*p):]=0;Image.fromarray(a).save('petcard.png')
