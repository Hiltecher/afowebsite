import json,os,re,sys,base64,subprocess,time; from PIL import Image; Image.MAX_IMAGE_PIXELS=None
from playwright.sync_api import sync_playwright
U='/mnt/user-data/uploads/'; C={'L1':U+'rss_formula_rss_3_v6_2026/skins/','L2':U+'rss_formula_rss_4_2024/skins/'}; R='./'; cars=json.load(open(R+'src/data/garage.json'))['cars']; S=json.load(open('shapes.json')); jobs=[]
for c in cars:
    h=c.get('helmet')
    if not h or not h[0].startswith('/helmets/'): continue
    d=C[c['league']]+c['folder']+'/'; 
    if not os.path.isdir(d): print('no folder',c['id']); continue
    low={f.lower():f for f in os.listdir(d)}; ini=open(d+low['ext_config.ini'],errors='replace').read() if 'ext_config.ini' in low else ''
    m=re.search(r'\[DRIVER3D_MODEL[^\]]*\]([^[]*)',re.sub(r';.*','',ini),re.I); m=re.search(r'^\s*NAME\s*=\s*(\S+)',m[1],re.I|re.M) if m else None; model=m[1] if m else 'rss_formula_modern_1'
    f=low.get('rss_helmet.dds' if model.lower().startswith('rss') else 'helmet_2019.dds')
    if not f or model not in S['models']: print('no paint',c['id'],model,f); continue
    p='p_'+c['id']+'.png'
    if not os.path.exists(p): a=Image.open(d+f).convert('RGB'); a.thumbnail((4096,4096)); a.save(p,compress_level=1)
    jobs.append((c['team'],model,p,h[0].split('/')[-1].replace('-l.webp','-f.webp')))
col=json.load(open(R+'src/data/season5.json'))['teamColors']; print(len(jobs),'jobs')
srv=subprocess.Popen(['python3','-m','http.server','4612','--bind','127.0.0.1'],stderr=subprocess.DEVNULL); time.sleep(1)
try:
  with sync_playwright() as P:
    b=P.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for t,m,p,o in jobs:
        out=R+'public/helmets/'+o
        if os.path.exists(out) and '-f' not in sys.argv: continue
        c=[int(col[t][i:i+2],16) for i in(1,3,5)]; k=190/max(1,*c); g='rgb(%d,%d,%d)'%tuple(min(255,round(v*k)) for v in c)
        q=b.new_page(); q.on('console',lambda m:print(m.text[:200])); q.set_default_timeout(200000); q.goto('http://127.0.0.1:4612/')
        try: r=q.evaluate('([m,p,c])=>go(m,p,c,.16,.055)',[m,'/'+p,g]); open(out,'wb').write(base64.b64decode(r[0])); print(o,len(r[0])*3//4096)
        except Exception as e: print('FAILED',o,str(e)[:200])
        q.close()
finally: srv.terminate()
