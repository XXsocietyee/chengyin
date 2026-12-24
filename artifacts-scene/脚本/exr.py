import OpenEXR,numpy as np
def load(p):
    c=OpenEXR.File(p,separate_channels=True).parts
    return {k:v.pixels.astype(np.float32) for q in c for k,v in q.channels.items()}
def rgb(ch,name):
    f=lambda x:next(v for k,v in ch.items() if name in k and k.endswith('.'+x)); return np.stack([f('R'),f('G'),f('B')],-1)
