import json,os,sys,base64,subprocess,time,math; from PIL import Image; Image.MAX_IMAGE_PIXELS=None
from playwright.sync_api import sync_playwright
H='./public/helmets/'; J=[]; col=json.load(open('./src/data/season5.json'))['teamColors']; from plains import slug
rgb=lambda h:(lambda c:'rgb(%d,%d,%d)'%tuple(min(255,round(v*190/max(1,*c))) for v in c))([int(h[i:i+2],16) for i in(1,3,5)])
for j in json.load(open('jobs.json')):
    if not j['src'] or not j['helmet'].startswith('/helmets/'): continue
    p=f"p_{j['id']}.png"
    if os.path.exists(p): J.append((j['model'],p,rgb(col[j['team']]),j['helmet'].split('/')[-1][:-7]))
for t,c in col.items():
    if os.path.exists(H+f'plain-{slug(t)}-l.webp'): J.append(('rh_bell_helmet_driver_19',f'p_plain-{slug(t)}.png',rgb(c),'plain-'+slug(t)))
J.append(('rh_bell_helmet_driver_19','p_plain.png','rgb(190,190,190)','plain')); only=sys.argv[1:]
srv=subprocess.Popen(['python3','-m','http.server','4615','--bind','127.0.0.1'],stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL); time.sleep(1)
try:
  with sync_playwright() as P:
    b=P.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for m,p,g,o in J:
        for k,t,tip in(('f',.16,.055),('b',-math.radians(88),0),*((('l',.68,0),) if only else ())):
            out=(H if not only else '/tmp/test-')+f'{o}-{k}.webp'
            if only and o not in only: continue
            if not only and os.path.exists(out): continue
            q=b.new_page(); q.set_default_timeout(300000); q.goto('http://127.0.0.1:4615/')
            try: r=q.evaluate('([m,p,c,t,i])=>go(m,p,c,t,i)',[m,'/'+p,g,t,tip]); open(out,'wb').write(base64.b64decode(r[0])); x=q.evaluate('__box[0]'); print(o,k,x[3]-x[1],flush=True)
            except Exception as e: print('FAILED',o,k,str(e)[:200],flush=True)
            q.close()
finally: srv.terminate()
