import json,os,sys,time,base64,io,shutil,zipfile,urllib.parse; from PIL import Image; from playwright.sync_api import sync_playwright
import skin
Z='/mnt/user-data/uploads/rss_formula_rss_3_v6_2026/skins/_AFO_zips/'; FOLD={'l1':'rss_formula_rss_3_v6_2026','l2':'rss_formula_rss_4_2024'}
V={'right':[35,9,18,1600,760],'left':[-35,9,18,1600,760],'side':[90,3,12,1600,460],'side-left':[-90,3,12,1600,460],'front':[0,5,18,1200,760],'rear':[145,11,18,1600,760],'top':[180,89.5,12,640,1560,1,.5],'low':[24,3,34,1600,900]}
g=json.load(open('/home/claude/wt-cars/src/data/garage.json')); g=g if isinstance(g,list) else g['cars']
K=int(os.environ.get('SH','0')); N=int(os.environ.get('NS','1')); T=f'tmp{K}'; W=f'cur{K}'; g=g[K::N]; want=sys.argv[1:]; os.makedirs('out',exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for c in g:
        if want and c['id'] not in want or not want and os.path.exists(f"out/{c['id']}/low.webp"): continue
        car=c['league'].lower(); z=f"{Z}{FOLD[car]}@{c['folder']}.zip"
        if not os.path.exists(z): print('NO SKIN',c['id'],c['folder'],flush=True); continue
        t=time.time(); shutil.rmtree(T,ignore_errors=True); os.makedirs(T); low={f[:-6].lower() for f in os.listdir('web/'+car) if f.endswith('.c.jpg')}|{'ext_config.ini','rss_helmet.dds','helmet_2019.dds'}
        with zipfile.ZipFile(z) as a:
            for n in a.namelist():
                q=os.path.basename(n)
                if q.lower() in low and n.count('/')==1: open(T+'/'+q,'wb').write(a.read(n))
        shutil.rmtree('web/'+W,ignore_errors=True)
        try:
            skin.make(car,c['folder'],'web/'+W,d=T); pg=b.new_page(); pg.goto('http://localhost:8877/index.html?car='+car+'&skin='+W+'&t='+c['id']+'&views='+urllib.parse.quote(json.dumps(list(V.values())))); pg.wait_for_function('window.done',timeout=280000)
            r=pg.evaluate('window.done')
            if r.startswith('ERR'): print('BAD',c['id'],r,flush=True); pg.close(); continue
            os.makedirs('out/'+c['id'],exist_ok=True)
            for k,d in zip(V,pg.evaluate('window.shots')): Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).save(f"out/{c['id']}/{k}.webp",quality=88,method=4)
            pg.close(); print('OK',c['id'],round(time.time()-t),'s',flush=True)
        except Exception as e: print('BAD',c['id'],e,flush=True)
