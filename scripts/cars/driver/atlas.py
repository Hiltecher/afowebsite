# Where every dot of the suit's paint file sits on the body (in the pose the model was made in), at 2048.
import numpy as np; from drv import *
N=2048; d=Driver(); W,_=d.world(); q=d.mesh['suit']; p=q['p']; uv=np.mod(q['uv'],1); P=np.full((N,N,3),np.nan,'f4'); Nn=np.zeros((N,N,3),'f4')
print('uv range',q['uv'].min(0),q['uv'].max(0))
for a,b,c in q['i']:
    t=uv[[a,b,c]]*N; lo=np.maximum(np.floor(t.min(0))-1,0).astype(int); hi=np.minimum(np.ceil(t.max(0))+2,N).astype(int)
    if (hi-lo).max()>700: continue
    x,y=np.meshgrid(np.arange(lo[0],hi[0])+.5,np.arange(lo[1],hi[1])+.5); A,B,C=t; D=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])
    if abs(D)<1e-9: continue
    u=((x-A[0])*(C[1]-A[1])-(C[0]-A[0])*(y-A[1]))/D; v=((B[0]-A[0])*(y-A[1])-(x-A[0])*(B[1]-A[1]))/D; e=.03; k=(u>=-e)&(v>=-e)&(u+v<=1+e); yy,xx=np.nonzero(k); u=u[k][:,None]; v=v[k][:,None]; P[lo[1]+yy,lo[0]+xx]=p[a]*(1-u-v)+p[b]*u+p[c]*v; Nn[lo[1]+yy,lo[0]+xx]=q['n'][a]*(1-u-v)+q['n'][b]*u+q['n'][c]*v
np.savez('atlas.npz',p=P,n=Nn)
from PIL import Image,ImageDraw
g=P.copy(); m=np.isnan(g[...,0]); lo=np.nanmin(g,(0,1)); hi=np.nanmax(g,(0,1)); print(lo,hi); im=((g-lo)/(hi-lo)*255); im[m]=0; I=Image.fromarray(im.astype('u1')).resize((1024,1024)); D=ImageDraw.Draw(I)
for y in range(32,1024,75):
    for x in range(20,1024,85):
        q=P[y*2,x*2]
        if not np.isnan(q[0]): D.text((x-18,y-14),f'{q[0]:.2f}\n{q[1]:.2f}\n{q[2]:.2f}',fill='white')
I.save('/tmp/at.png')
