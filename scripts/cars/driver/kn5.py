import struct,sys,json
class R:
    def __init__(s,b): s.b=b; s.i=0
    def u(s,f):
        n=struct.calcsize('<'+f); v=struct.unpack_from('<'+f,s.b,s.i); s.i+=n; return v if len(v)>1 else v[0]
    def s(s): n=s.u('I'); v=s.b[s.i:s.i+n]; s.i+=n; return v.decode('utf8','replace')
    def raw(s,n): v=s.b[s.i:s.i+n]; s.i+=n; return v
def load(path):
    r=R(open(path,'rb').read()); assert r.raw(6)==b'sc6969'
    ver=r.u('I'); 
    if ver>5: r.u('I')
    tex={}
    for _ in range(r.u('I')):
        if r.u('i')==0: continue
        name=r.s(); n=r.u('I'); tex[name]=r.raw(n)
    mats=[]
    for _ in range(r.u('I')):
        m={'name':r.s(),'shader':r.s(),'blend':r.u('B'),'alphaTest':r.u('B')}
        if ver>4: m['depth']=r.u('I')
        m['props']={}
        for _ in range(r.u('I')):
            k=r.s(); v=r.u('f'); r.raw(36); m['props'][k]=v
        m['tex']={}
        for _ in range(r.u('I')):
            k=r.s(); slot=r.u('I'); m['tex'][k]=r.s()
        mats.append(m)
    def node():
        c=r.u('I'); n={'cls':c,'name':r.s()}; kids=r.u('I'); n['active']=r.u('B')
        if c==1: n['m']=r.u('16f')
        elif c in(2,3):
            n['cast'],n['vis'],n['transp']=r.u('3B')
            if c==3:
                bones=[]
                for _ in range(r.u('I')): bones.append((r.s(),r.u('16f')))
                n['bones']=bones
            vc=r.u('I'); n['v']=r.raw(vc*(44 if c==2 else 76)); n['vc']=vc; ic=r.u('I'); n['i']=r.raw(ic*2); n['ic']=ic
            n['mat']=r.u('I'); n['layer']=r.u('I'); n['lodin'],n['lodout']=r.u('2f')
            if c==2: r.raw(16); n['render']=r.u('B')
        n['kids']=[node() for _ in range(kids)]
        return n
    root=node(); return ver,tex,mats,root,len(r.b)-r.i
if __name__=='__main__':
    ver,tex,mats,root,left=load(sys.argv[1]); print('version',ver,'textures',len(tex),'materials',len(mats),'left',left)
    for k,v in tex.items(): print('  tex',k,len(v),v[:4])
    tot=[0,0]
    def w(n,d,act):
        a=act and n['active']
        if n['cls']!=1: tot[0]+=1; tot[1]+=n['ic']//3
        for k in n['kids']: w(k,d+1,a)
    w(root,0,1); print('meshes',tot[0],'triangles',tot[1])
    for m in mats: print('  mat',m['name'],m['shader'],m['blend'],m['tex'].get('txDiffuse'))
