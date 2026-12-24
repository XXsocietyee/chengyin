# 镜头：全部照 run-ground/lens.js、run-pet/space.js、play3d.js。单位＝游戏里的地面长度
EYE=9.6; W,H=390,867; F=603*max(.72,H/844); HOR=200+(H-350)*.10
S=1220/390                      # 手机一个 css 点几个像素
OW,OH=1400,3100                 # 出图
MX=(OW/S-W)/2                   # 两边各多出几个 css 点；上边对齐，多出来的在底下
PET=(-2.414,38.340); DIE=(0.,13.858); RIV=(5.248,33.340)   # (横, 远)
def px(x,d,z=0): return ((W/2+x*F/d+MX)*S,(HOR+(EYE-z)*F/d)*S)
