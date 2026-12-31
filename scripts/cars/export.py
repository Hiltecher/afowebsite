import sys,json,io,os; sys.path.insert(0,'/home/claude/carshot')
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
from kn5 import load
src,out=sys.argv[1],sys.argv[2]; os.makedirs(out,exist_ok=True)
ver,tex,mats,root,_=load(src)
SKIP=('BLUR','CINTURE_OFF','COCKPIT_LR','LIGHT_MASK','LIGHTMASK','DAMAGE','GLOW')
groups={}
def walk(n,M):
    if not n['active'] or any(s in n['name'].upper() for s in SKIP): return
    if n['cls']==1: M=np.array(n['m'],np.float64).reshape(4,4)@M
    else:
        st=11 if n['cls']==2 else 19
        v=np.frombuffer(n['v'],np.float32).reshape(-1,st); T=M if n['cls']==2 else np.eye(4)
        if n.get('render',1) and n['ic']:
            p=(np.c_[v[:,:3],np.ones(len(v))]@T)[:,:3]; q=v[:,3:6]@np.linalg.inv(T[:3,:3]).T
            q/=np.maximum(np.linalg.norm(q,axis=1,keepdims=True),1e-9)
            groups.setdefault(n['mat'],[]).append((p,q,v[:,6:8],np.frombuffer(n['i'],np.uint16).astype(np.uint32)))
    for k in n['kids']: walk(k,M)
walk(root,np.eye(4))
blob=bytearray(); meta=[]
for m,l in groups.items():
    base=0;P=[];N=[];U=[];I=[]
    for p,q,u,i in l: P.append(p);N.append(q);U.append(u);I.append(i+base);base+=len(p)
    e={'mat':m,'n':base}
    for k,a in(('p',np.concatenate(P).astype(np.float32)),('nn',np.concatenate(N).astype(np.float32)),('u',np.concatenate(U).astype(np.float32)),('i',np.concatenate(I).astype(np.uint32))): e[k]=[len(blob),a.size]; blob+=a.tobytes()
    meta.append(e)
open(out+'/car.bin','wb').write(blob)
allp=np.concatenate([p for l in groups.values() for p,*_ in l]); print('box',allp.min(0).round(2),allp.max(0).round(2),'groups',len(meta))
def save(img,name,cap=4096):
    img=img.convert('RGBA'); s=min(1,cap/max(img.size))
    if s<1: img=img.resize((int(img.width*s),int(img.height*s)),Image.LANCZOS)
    r,g,b,a=img.split(); Image.merge('RGB',(r,g,b)).save(f'{out}/{name}.c.jpg',quality=94); a.save(f'{out}/{name}.a.png',compress_level=1)
used={t for e in meta for k,t in mats[e['mat']]['tex'].items() if k in('txDiffuse','txDetail','txMaps')}
bad=[]
for t in used:
    try: save(Image.open(io.BytesIO(tex[t])),t,2048)
    except Exception as x: bad.append((t,str(x)))
print('textures',len(used),'bad',bad)
json.dump({'groups':meta,'mats':mats},open(out+'/car.json','w'))
