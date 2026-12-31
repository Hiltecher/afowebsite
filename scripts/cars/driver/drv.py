# The game's 2016 driver, read from its model file and stood up. Metres, z up, facing -y. The model stays private.
from kn5 import load; import numpy as np, math
P='/mnt/user-data/uploads/rss_formula_rss_4_2024/skins/S4 Archive/19_KDR/2016_Driver.kn5'
def short(n): return n.split(':')[-1]
class Driver:
    def __init__(s):
        _,_,mats,root,_=load(P); s.par={}; s.local={}; s.mesh={}
        def w(n,p):
            k=short(n['name'])
            if n['cls']==1: s.par[k]=p; s.local[k]=np.array(n['m']).reshape(4,4).T; [w(c,k) for c in n['kids']]
            elif k in('Gloves','suit','GEO_Driver_FACE'):
                a=np.frombuffer(n['v'],'<f4').reshape(n['vc'],-1).astype(float); m=dict(p=a[:,:3],n=a[:,3:6],uv=a[:,6:8],i=np.frombuffer(n['i'],'<u2').reshape(-1,3).astype(int),mat=mats[n['mat']]['name'],node=p)
                if n['cls']==3: m['w']=a[:,11:15]; m['b']=a[:,15:19].astype(int); m['bones']=[short(b[0]) for b in n['bones']]; m['inv']=[np.array(b[1]).reshape(4,4).T for b in n['bones']]
                s.mesh[k]=m
        w(root,None); s.order=list(s.local)
    def world(s,turns={}):
        """turns: bone -> 3x3 turn in the model's own axes, about the bone's joint, on top of its parent's."""
        W={}; T={}
        for k in s.order:
            p=s.par[k]; r=(s.rest[p]@s.local[k]) if p else s.local[k]; s.rest[k]=r
        for k in s.order:
            p=s.par[k]; t=T[p] if p else np.eye(4)
            if k in turns: h=s.rest[k][:3,3]; R=np.eye(4); R[:3,:3]=turns[k]; R[:3,3]=h-turns[k]@h; t=t@R
            T[k]=t; W[k]=t@s.rest[k]
        return W,T
    rest={}
    def posed(s,k,W,T):
        m=s.mesh[k]
        if 'w' not in m: M=W[m['node']]; return (np.c_[m['p'],np.ones(len(m['p']))]@M.T)[:,:3]
        o=np.zeros((len(m['p']),3)); h=np.c_[m['p'],np.ones(len(m['p']))]; w=np.where(m['b']>=0,m['w'],0); w=w/np.maximum(w.sum(1,keepdims=True),1e-9)
        for j in range(4):
            for b in np.unique(m['b'][:,j]):
                if b<0 or b>=len(m['bones']): continue
                q=(m['b'][:,j]==b)&(w[:,j]>0); M=W[m['bones'][b]]@m['inv'][b]; o[q]+=w[q,j:j+1]*(h[q]@M.T)[:,:3]
        return o
def R(ax,deg):
    ax=np.array(ax,float); ax/=np.linalg.norm(ax); a=math.radians(deg); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+math.sin(a)*K+(1-math.cos(a))*K@K
def turn(a,b):
    a=np.array(a,float); b=np.array(b,float); a/=np.linalg.norm(a); b/=np.linalg.norm(b); c=np.cross(a,b); return np.eye(3) if np.linalg.norm(c)<1e-6 else R(c,math.degrees(math.acos(np.clip(a@b,-1,1))))
