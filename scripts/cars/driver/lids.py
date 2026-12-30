# lids.py <out> <paint file> <shape> <glow> <moves>: every frame of a helmet, on its own, 1000x950, his head's middle in the middle
import subprocess,time,base64,sys,os; sys.path.insert(0,'/home/claude/driver')
from playwright.sync_api import sync_playwright
class Lids:
    def __init__(s):
        s.srv=subprocess.Popen(['python3','-m','http.server','4616','--bind','127.0.0.1','-d','/home/claude/anim'],stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL); time.sleep(1); s.P=sync_playwright().start()
        s.b=s.P.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    def draw(s,model,paint,glow,seq):
        q=s.b.new_page(); q.set_default_timeout(400000); er=[]; q.on('pageerror',lambda e:er.append(str(e))); q.goto('http://127.0.0.1:4616/')
        try: return [base64.b64decode(x) for x in q.evaluate('([m,p,c,s])=>go(m,p,c,s)',[model,'/'+paint,glow,seq])]
        finally: q.close()
    def close(s): s.b.close(); s.P.stop(); s.srv.terminate()
