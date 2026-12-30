# The same painting as Kit.dress, many times quicker: where every dot of the suit's paint lands is worked out once per frame, and the sums run as compiled code.
import numpy as np, numba as nb
from dress import hexl, enc
LUT=np.clip(enc(np.arange(16385)/16384.)*255+.5,0,255).astype('u1')
@nb.njit(cache=True,fastmath=True,boundscheck=False)
def spots(uv,k,N,GH): # for every small dot: which texel of the suit (>=0) or the glove (<-1), or nothing (-1)
    H,W=uv.shape[:2]; out=np.full((H//k,W//k,k*k),-1,np.int32)
    for y in range(H):
        for x in range(W):
            if uv[y,x,3]>.5:
                g=int(round(uv[y,x,2]))
                if g==1 or g==2:
                    n=N if g==1 else GH; u=uv[y,x,0]%1.; v=uv[y,x,1]%1.; i=int(min(max(u*2048,0),2047)); j=int(min(max((1-v)*n,0),n-1)); q=j*2048+i; out[y//k,x//k,(y%k)*k+x%k]=q if g==1 else -2-q
                else: out[y//k,x//k,(y%k)*k+x%k]=-2147483647
    return out
@nb.njit(cache=True,fastmath=True,boundscheck=False)
def paint(S,suit,glove,key,keys,rim,rims,al,rc,lut,floor):
    h,w,n=S.shape; o=np.zeros((h,w,4),np.uint8)
    for y in range(h):
        for x in range(w):
            a=al[y,x]
            if a<=0: continue
            r=g=b=0.; c=0
            for i in range(n):
                q=S[y,x,i]
                if q==-1: continue
                c+=1
                if q==-2147483647: p0=p1=p2=0.
                elif q>=0: p0,p1,p2=suit[q,0],suit[q,1],suit[q,2]
                else: p0,p1,p2=glove[-2-q,0],glove[-2-q,1],glove[-2-q,2]
                r+=min(p0,.9)+floor*(1-p0); g+=min(p1,.9)+floor*(1-p1); b+=min(p2,.9)+floor*(1-p2)
            if c/n>.01: r/=c; g/=c; b/=c
            else: r=g=b=.010
            for t,A in ((0,r),(1,g),(2,b)):
                v=(key[y,x,t]/.8*A+keys[y,x,t]*.5+(rim[y,x,t]/.8*A+rims[y,x,t]*.55)*rc[t]*.9)/max(a,1e-6)
                if v>.76: v=.76+.24*(1-np.exp(-(v-.76)/.24))
                o[y,x,t]=lut[int(min(max(v,0.),1.)*16384+.5)]
            o[y,x,3]=int(min(max(a,0.),1.)*255+.5)
    return o
class Fast:
    def __init__(s,K,suit,glove):
        k=K.uv.shape[0]//K.e['key'].shape[0]; s.k=K; s.S=spots(np.ascontiguousarray(K.uv).astype('f4'),k,suit.shape[0],glove.shape[0]); s.e={n:np.ascontiguousarray(v[...,:3]).astype('f4') for n,v in K.e.items()}; s.al=np.ascontiguousarray(K.e['key'][...,3]).astype('f4'); s.n=(suit.shape[0],glove.shape[0])
    def dress(s,suit,glove,rim):
        assert (suit.shape[0],glove.shape[0])==s.n and suit.shape[1]==glove.shape[1]==2048; rc=hexl(rim); rc=(rc/max(rc.max(),1e-3)*.88+.12).astype('f4'); return paint(s.S,suit.reshape(-1,3),glove.reshape(-1,3),s.e['key'],s.e['keys'],s.e['rim'],s.e['rims'],s.al,rc,LUT,.012)
