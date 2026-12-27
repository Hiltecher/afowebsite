# A race suit in a team's colours, painted onto the model's own layout, for teams whose skins bring none.
import numpy as np, sys, json; from PIL import Image, ImageDraw, ImageFont, ImageFilter
Z=np.load('atlas.npz'); P=Z['p']; X,Y,D=P[...,0],P[...,1],P[...,2]; N=P.shape[0]; V,U=np.mgrid[0:N,0:N]/N
torso=(U<.665)&(V<.55); armL=(U<.335)&(V>.53); armR=(U>.335)&(U<.69)&(V>.53)&~((V<.655)&(U<.50)&(X>-.2)&(Y<.8)); band=(U>.715)&(V>.48)&(V<.52); arm=armL|armR
ax=np.abs(X); cx=.205+.17*np.clip(D,0,.42); th=np.arctan2(Y-1.012,ax-cx)     # round the sleeve: 0 outside, + the top, which is the front once the arm hangs
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); aa=lambda d,w=.0006:np.nan_to_num(ss(-w,w,d))
FONT='/tmp/bsd900.ttf'; lum=lambda c:.2126*c[0]+.7152*c[1]+.0722*c[2]
rgb=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],float)/255
def logo(path,ink=None):
    L=Image.open(path).convert('RGBA'); L=L.crop(L.getchannel('A').getbbox()); L.thumbnail((900,900)); a=np.asarray(L).astype('f4')/255; return np.dstack([np.broadcast_to(ink,(*a.shape[:2],3)),a[...,3]]) if ink is not None else a
def word(t,ink,px=360):
    f=ImageFont.truetype(FONT,px); b=f.getbbox(t); i=Image.new('L',(b[2]-b[0]+8,b[3]-b[1]+8)); ImageDraw.Draw(i).text((4-b[0],4-b[1]),t,font=f,fill=255); a=np.asarray(i).astype('f4')/255; return np.dstack([np.broadcast_to(ink,(*a.shape,3)),a])
def suit(color,ink,logofile,keep,name,afo,out=None,bare=False): # bare: no logos or name
    T=rgb(color); I=np.array([.93]*3) if ink=='white' else np.array([.05]*3); K=np.array([.055,.055,.06]); W=np.array([.90]*3); onK=W
    dark=lum(T)<.10; piping=W if not dark else np.array([.80]*3)
    # panels
    side=.088+.030*ss(.72,.95,Y)+.075*ss(.98,1.07,Y)-ax; slv=(1.95-np.abs(th-.75))*.055; m=np.where(arm,slv,side)
    g=ss(.905,.755,Y); stripe=np.mod((Y+.55*ax)/.034,1); fade=np.where(torso&(D>-.02),(stripe<g).astype(float),0); 
    team=aa(m); a=np.zeros((N,N,3)); a[:]=K; team=team*(1-fade*(torso)); team=np.where(torso&(D<=-.02),aa(side)*(Y>.80),team)
    a=a*(1-team[...,None])+T*team[...,None]; pipe=aa(.0021-np.abs(m))*np.where(torso,Y>.745,1)
    cuff=arm&(D>.355); pipe=np.where(cuff,0,pipe); a=a*(1-pipe[...,None])+piping*pipe[...,None]
    for lo,hi,c in((.300,.318,W if not dark else T),(.324,.329,W),(.355,.50,K)): q=np.where(arm,aa(np.minimum(D-lo,hi-D)),0)[...,None]; a=a*(1-q)+c*q
    # shoulder tabs, belt and collar
    tab=np.minimum(np.minimum(ax-.075,.172-ax),.024-np.abs(D+.012)); tab=np.where(torso&(Y>1.045),tab,-1); q=aa(tab)[...,None]; a=a*(1-q)+K*q; q=(aa(.0016-np.abs(tab-.0035))*(tab>0))[...,None]; a=a*(1-q)+piping*q
    b=np.where(torso,.020-np.abs(Y-.722),-1); q=aa(b)[...,None]; a=a*(1-q)+K*q; q=(aa(.0013-np.abs(b-.0028)))[...,None]; a=a*(1-q)+piping*q
    if True: a[band]=K; q=(band&((np.abs(V-.4895)<.0012)|(np.abs(V-.5135)<.0012))); a[q]=T if not dark else W
    def put(img,u,v,w,ok):
        nonlocal a
        h=w*img.shape[0]/img.shape[1]; x=(u/w+.5)*img.shape[1]; y=(.5-v/h)*img.shape[0]; k=ok&(x>=0)&(x<img.shape[1]-1)&(y>=0)&(y<img.shape[0]-1); s=img[y[k].astype(int),x[k].astype(int)]; a[k]=a[k]*(1-s[:,3:])+s[:,:3]*s[:,3:]
    fit=lambda img,w,h:min(w,h*img.shape[1]/img.shape[0]); front=torso&(D>.02)
    if bare: c=np.clip(a,0,1); c[np.isnan(X)]=K; return Image.fromarray((c*255).astype('u1'))
    # the model faces +z with his left at +x, so seen from the front x runs left to right
    if logofile:
        L=logo(logofile,None if keep else I); put(L,X-.078,Y-.962,fit(L,.068,.054),front)
        for s,m_ in((1,armL),(-1,armR)): put(L,-s*(th-.85)*.062,-(D-.175),fit(L,.082,.075),m_)
    A=logo(afo,I); put(A,X+.078,Y-.962,fit(A,.058,.036),front)
    n=word(name.upper(),I); put(n,X,Y-.896,fit(n,.165,.040),front)
    c=np.clip(a,0,1); c[np.isnan(X)]=K; im=Image.fromarray((c*255).astype('u1')); 
    if out: im.save(out)
    return im
