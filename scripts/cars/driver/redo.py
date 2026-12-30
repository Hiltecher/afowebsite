# redo.py <move>: throw away the body films of one movement and make them again (the helmets stay)
import sys,os,subprocess; O='/home/claude/wt-hub/public/overlay/move/'; m=sys.argv[1]; os.environ['SITE']='/home/claude/wt-hub'; from looks import looks
for x in looks():
    f=f'{O}{x[0]}-{m}.webm'
    if os.path.exists(f): os.unlink(f)
subprocess.run([sys.executable,'films.py','bodies',m],check=True)
