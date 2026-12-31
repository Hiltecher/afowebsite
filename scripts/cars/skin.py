import sys,os,glob,json,re,base64,numpy as np; from PIL import Image
Image.MAX_IMAGE_PIXELS=None
U='/mnt/user-data/uploads/'; C={'l1':U+'rss_formula_rss_3_v6_2026','l2':U+'rss_formula_rss_4_2024'}
S=json.load(open(U+'AFO Data/afo-helmet-shapes.json'))
def put(f,k,out,cap=6144):
    i=Image.open(f).convert('RGBA'); s=min(1,cap/max(i.size))
    if s<1: i=i.resize((int(i.width*s),int(i.height*s)),Image.LANCZOS)
    r,g,b,a=i.split(); Image.merge('RGB',(r,g,b)).save(f'{out}/{k}.c.jpg',quality=95); a.save(f'{out}/{k}.a.png',compress_level=1)
def make(car,skin,out,line='Soft',d=None):
    d=d or f'{C[car]}/skins/{skin}'; os.makedirs(out,exist_ok=True); low={f[:-6].lower():f[:-6] for f in os.listdir('web/'+car) if f.endswith('.c.jpg')}; have={}
    files={os.path.basename(f).lower():f for f in glob.glob(glob.escape(d)+'/*')}
    for n,f in files.items():
        if n in low and n!='rss_t1.dds':
            try: put(f,low[n],out); have[low[n]]=1
            except Exception as e: print('skip',n,e)
    if car=='l1': put(f'{C[car]}/extension/tyres/{line}.dds','RSS_T1.dds',out); have['RSS_T1.dds']=1
    elif 'rss4_tire.dds' not in files: put(f'{C[car]}/skins/VGSDDA_MV29/RSS4_Tire.dds','RSS4_Tire.dds',out); have['RSS4_Tire.dds']=1
    ini=open(files['ext_config.ini'],errors='replace').read() if 'ext_config.ini' in files else ''
    m=re.search(r'\[DRIVER3D_MODEL[^\]]*\]([^[]*)',re.sub(r';.*','',ini),re.I); m=re.search(r'^\s*NAME\s*=\s*(\S+)',m[1],re.I|re.M) if m else None
    model=m[1] if m and m[1] in S['models'] else 'rss_formula_modern_1'; paint=files.get('rss_helmet.dds' if model.lower().startswith('rss') else 'helmet_2019.dds')
    if paint: put(paint,'helmet',out,2048)
    parts=[]
    for k,kind in S['models'][model]:
        x=S['mesh'][k]; q=np.frombuffer(base64.b64decode(x['p']),np.uint16).reshape(-1,3); n=np.frombuffer(base64.b64decode(x['n']),np.int8)
        parts.append({'kind':kind,'p':(np.array(x['o'])+q/65535*x['s']).round(5).ravel().tolist(),'n':(n/127).round(3).tolist(),'u':np.frombuffer(base64.b64decode(x['u']),np.float32).round(5).tolist(),'i':np.frombuffer(base64.b64decode(x['i']),np.uint16).tolist()})
    json.dump({'own':list(have),'helmet':parts,'paint':bool(paint),'car':car},open(out+'/skin.json','w')); print(out,model,'paint' if paint else 'no helmet paint',list(have))
if __name__=='__main__':
    for a in sys.argv[1:]: make(*a.split('|'))
