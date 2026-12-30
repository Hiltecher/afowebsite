import numpy as np, bpy, os, json; from PIL import Image
Image.MAX_IMAGE_PIXELS=None
def exr(p):
    i=bpy.data.images.load(os.path.abspath(p)); w,h=i.size; a=np.empty(w*h*4,'f4'); i.pixels.foreach_get(a); bpy.data.images.remove(i); return a.reshape(h,w,4)[::-1]
lin=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); enc=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,None)**(1/2.4)-.055)
hexl=lambda h:lin(np.array([int(h[i:i+2],16)/255 for i in(1,3,5)]))
_L=lin(np.arange(256)/255).astype('f4')
def tex(f,n=2048): # read once, kept small on disk
    import hashlib
    if isinstance(f,str):
        k='texcache/'+hashlib.md5(f.encode()).hexdigest()+'.npy'; os.makedirs('texcache',exist_ok=True)
        if os.path.exists(k): return _L[np.load(k)]
    a=Image.open(f).convert('RGB') if isinstance(f,str) else f
    if a.width!=n: a=a.resize((n,a.height*n//a.width),Image.LANCZOS)
    a=np.asarray(a)
    if isinstance(f,str): np.save(k,a)
    return _L[a]
class Kit:
    def __init__(s,o='out'):
        if os.path.exists(o+'.npz'): # a frame from the render folder on Mano's PC: grey light, and the paint's dots as whole numbers
            d=np.load(o+'.npz'); al=(d['alpha']/65535.).astype('f4'); s.e={k:np.dstack([d[k].astype('f4')]*3+[al]) for k in('key','keys','rim','rims')}; on=(d['part']>0).astype('f4'); s.uv=np.dstack([d['u']/65535.,d['v']/65535.,d['part'],on]).astype('f4'); s.hel=json.loads(str(d['helmet'])); return
        s.e={k:exr(f'{o}/{k}.exr') for k in('key','keys','rim','rims')}; s.uv=exr(f'{o}/uv.exr'); s.hel=json.load(open(o+'/helmet.json'))
    def dress(s,suit,glove,rim,floor=.012,lift=1.0):
        uv=s.uv; n,m=s.e['key'].shape[:2]; k=uv.shape[0]//n; A=np.zeros((*uv.shape[:2],3),'f4'); on=uv[...,3]>.5; gid=np.rint(uv[...,2])
        for g,t in((1,suit),(2,glove)):
            q=on&(gid==g); x=np.clip(np.mod(uv[q,0],1)*t.shape[1],0,t.shape[1]-1).astype(int); y=np.clip((1-np.mod(uv[q,1],1))*t.shape[0],0,t.shape[0]-1).astype(int); A[q]=t[y,x]
        A=np.clip(A*lift,0,.9)+floor*(1-np.clip(A*lift,0,1)); dn=lambda a:a.reshape(n,k,m,k,-1).mean((1,3)); c=dn(on[...,None].astype('f4')); A=dn(np.where(on[...,None],A,0))/np.maximum(c,1e-6); A=np.where(c>.01,A,.010)
        e=s.e; al=e['key'][...,3:]; rc=hexl(rim); rc=rc/max(rc.max(),1e-3)*.88+.12
        lit=e['key'][...,:3]/.8*A+e['keys'][...,:3]*.5+(e['rim'][...,:3]/.8*A+e['rims'][...,:3]*.55)*rc*.9
        rgb=lit/np.maximum(al,1e-6)*1.0; t=np.where(rgb>.76,.76+.24*(1-np.exp(-(rgb-.76)/.24)),rgb); return Image.fromarray((np.clip(np.dstack([enc(np.clip(t,0,1)),al]),0,1)*255+.5).astype('u1'))
    def lid(s,im,helmet,tilt=0):
        h=Image.open(helmet).convert('RGBA'); H=round(s.hel['h']*im.height); w=round(h.width*H/h.height); h=h.resize((w,H),Image.LANCZOS); q=Image.new('RGBA',(2*H,2*H)); q.alpha_composite(h,(H-w//2,H//2)); q=q.rotate(-tilt,Image.BICUBIC); o=im.copy(); b=Image.new('RGBA',o.size); b.paste(q,(round(s.hel['x']*im.width-H),round(s.hel['y']*im.height-H))); o.alpha_composite(b); return o
