import sys,time,base64; from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for a in sys.argv[1:]:
        out,qs=a.split('=',1); g=b.new_page(); t=time.time(); g.goto('http://localhost:8877/index.html?'+qs); g.wait_for_function('window.done',timeout=280000); print(out,g.evaluate('window.done')[:300],round(time.time()-t),'s')
        sh=g.evaluate('window.shadow||null')
        if sh: open('web/'+qs.split('car=')[1].split('&')[0]+'/shadow.png','wb').write(base64.b64decode(sh.split(',')[1]))
        d=g.evaluate("document.querySelector('canvas')?.toDataURL('image/png')"); open(out,'wb').write(base64.b64decode(d.split(',')[1])); g.close()
