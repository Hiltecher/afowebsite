# Movements written as moments in time (moves/<name>.json, from the reference clips), and what lies between them.
#   {"seconds":2,"start":"crossed","keys":[{"t":0,"ease":"smooth","yaw":0,"wrist":{"L":[..],"R":[..]},"pole":..,"hand":..,"back":..,"fingers":..,"clav":..,"twist":0,"lean":0,"side":0,"turn":0,"nod":0,"tilt":0}]}
# A key only says what changes; everything else is carried over from the key before. ease is how he gets to that key.
import json,os,copy,math; import numpy as np
from scene import POSES
FPS=30; HERE=os.path.dirname(os.path.abspath(__file__)); FIN=('Index','Middle','Ring','Pinkie')
EASE={'smooth':lambda x:x*x*(3-2*x),'snap':lambda x:1-(1-x)**3,'in':lambda x:x**2.2,'linear':lambda x:x,'hold':lambda x:0 if x<1 else 1}
VEC=('wrist','pole','hand','back'); NUM=('yaw','twist','lean','side','turn','nod','tilt')
def fing(f): # every joint of every finger as a bend in degrees, thumbs as three directions
    f=f or {}; out={k:[float(v) for v in (f.get(k) or [6,12,14])] for k in FIN}; t=f.get('Thumb'); 
    if t is not None: out['Thumb']=[list(map(float,x)) for x in (t if np.ndim(t)==2 else [t]*3)]
    return out
def full(p):
    o={k:float(p.get(k,0)) for k in NUM}
    for k in VEC: o[k]={s:list(map(float,p.get(k,{}).get(s))) if p.get(k,{}).get(s) is not None else None for s in 'LR'}
    o['clav']={s:list(map(float,p.get('clav',{}).get(s,(0,0)))) for s in 'LR'}; o['fingers']={s:fing(p.get('fingers',{}).get(s)) for s in 'LR'}; return o
def load(name):
    m=json.load(open(f'{HERE}/moves/{name}.json')); cur=full(POSES[m.get('start','relaxed')]); cur['yaw']=0.; K=[]
    for k in m['keys']:
        cur=copy.deepcopy(cur)
        for n in NUM:
            if n in k: cur[n]=float(k[n])
        for n in (*VEC,'clav'):
            for s,v in k.get(n,{}).items(): cur[n][s]=None if v is None else list(map(float,v))
        for s,v in k.get('fingers',{}).items(): cur['fingers'][s]={**cur['fingers'][s],**fing({**cur['fingers'][s],**v})}
        K.append((k['t'],k.get('ease','smooth'),cur))
    return m,K
def between(a,b,x,unit):
    if a is None or b is None: return (a if x<.5 else b) if not(a is None and b is None) else None
    a,b=np.array(a,float),np.array(b,float)
    if unit: a/=np.linalg.norm(a); b/=np.linalg.norm(b); v=a*(1-x)+b*x; n=np.linalg.norm(v); return (v/n if n>1e-3 else b).tolist()
    return (a*(1-x)+b*x).tolist()
def flat(c): # every number of a moment in one row, and how to put it back
    v=[c[n] for n in NUM]; v+=[x for n in VEC for q in 'LR' for x in (c[n][q] or [0,0,0])]; v+=[x for q in 'LR' for x in c['clav'][q]]; v+=[x for q in 'LR' for f in FIN for x in c['fingers'][q][f]]; v+=[x for q in 'LR' for j in (c['fingers'][q].get('Thumb') or [[0,0,0]]*3) for x in j]; return v
def at(name,i,memo={}):
    """One curve through all the moments, so nothing stops on the way. A side whose back of the hand or thumb is never given stays without."""
    from scipy.interpolate import PchipInterpolator
    if name not in memo:
        m,K=load(name)
        for n in ('back',): # carried backwards too: a hand that is only told later how to lie starts out that way
            for q in 'LR':
                first=next((k[2][n][q] for k in K if k[2][n][q]),None)
                for k in K: k[2][n][q]=k[2][n][q] or first
        for q in 'LR':
            first=next((k[2]['fingers'][q].get('Thumb') for k in K if k[2]['fingers'][q].get('Thumb')),None)
            for k in K:
                if first and not k[2]['fingers'][q].get('Thumb'): k[2]['fingers'][q]['Thumb']=first
        memo[name]=(m,K,PchipInterpolator([k[0] for k in K],np.array([flat(k[2]) for k in K]),axis=0))
    m,K,P=memo[name]; r=list(P(min(max(i/FPS,K[0][0]),K[-1][0]))); g=lambda n:[r.pop(0) for _ in range(n)]; unit=lambda v:(np.array(v)/max(1e-9,np.linalg.norm(v))).tolist(); ref=K[0][2]
    o={n:float(r.pop(0)) for n in NUM}
    for n in VEC: o[n]={q:(lambda v:None if ref[n][q] is None else v if n=='wrist' else unit(v))(g(3)) for q in 'LR'}
    o['clav']={q:g(2) for q in 'LR'}; o['fingers']={q:{f:g(3) for f in FIN} for q in 'LR'}
    for q in 'LR':
        T=[unit(g(3)) for _ in range(3)]
        if ref['fingers'][q].get('Thumb'): o['fingers'][q]['Thumb']=T
    return o
NECK=.12 # the head nods and tilts about a point this far below the middle of the helmet
def head(o): # what the helmet's own film needs (radians), and how far its middle moves (metres, right and down in the picture)
    y,x,z=(math.radians(o[n]) for n in('turn','nod','tilt')); return [y,x,-z],(NECK*(math.sin(x)*math.sin(y)+math.sin(z)),NECK*((1-math.cos(x))+(1-math.cos(z)))+.05*math.sin(max(0,x)))
def frames(name): m,_=load(name); return round(m['seconds']*FPS)+1
def pose(o): # as scene.py wants it
    return dict(yaw=o['yaw'],twist=o['twist'],lean=o['lean'],side=o['side'],clav=o['clav'],wrist=o['wrist'],pole=o['pole'],hand=o['hand'],back={s:v for s,v in o['back'].items() if v},fingers=o['fingers'])
