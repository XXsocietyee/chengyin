"""把场景图搬进网页：python3 scene.py <look> <成品目录>  → site/assets/scene/<look>/ 和 src/scene.json（build.py 读它）
   两种写法的 scene.json 都认（层是字典或列表）；只给一张 all.webp 或 场景-原.jpg 也行。三层拼起来的样子和原图一致，不改像素。"""
import sys,os,json,math,shutil,base64,glob
J=os.path.dirname(os.path.abspath(__file__));look,src=sys.argv[1:3];out=f'{J}/site/assets/scene/{look}';os.makedirs(out,exist_ok=True);D=f'{J}/src/scene.json';db=json.load(open(D)) if os.path.exists(D) else {}
j=json.load(open(src+'/scene.json'));w,h=j.get('canvas') or (j['w'],j['h']);L=j['layers'];L=L if isinstance(L,list) else [{'name':k,**v} for k,v in L.items()]
[os.remove(f) for f in glob.glob(out+'/*')]
pals={}
for p in('default','white','red','blue','yellow'):
    s='' if p=='default' else '-'+p;fs=[f"{l['name']}{s}.webp" for l in L]+[f'story-{p}.webp']
    if not all(os.path.exists(f'{src}/{f}') for f in fs):print('缺',p);continue
    [shutil.copy(f'{src}/{f}',out) for f in fs];t=next(f for f in(f'{src}/tiny{s}.jpg',src+'/tiny.jpg') if os.path.exists(f));pals[p]='data:image/jpeg;base64,'+base64.b64encode(open(t,'rb').read()).decode();print(p,sum(os.path.getsize(f'{src}/{f}') for f in fs)//1024,'KB')
mask=os.path.exists(src+'/mask.webp') and (shutil.copy(src+'/mask.webp',out) or 1) or 0
li=j['light'];v=li.get('dir')   # 有的给方位角（正前往右多少度，光从那边来），有的给光走的方向
az,el=(round(math.degrees(math.atan2(-v[0],-v[1]))),li['elevation']) if v else (li['azimuth'],li['elevation'])
db[look]={'w':w,'h':h,'hz':j['horizon'],'layers':[[l['name'],l['x'],l['y'],l['shift']] for l in L],'mask':mask,'az':az,'el':el,'light':j['light']['color'],'tiny':pals,**({'elw':j['light_white']['elevation']} if 'light_white' in j else {})}
json.dump(db,open(D,'w'),ensure_ascii=False,indent=1)
