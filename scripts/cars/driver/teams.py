# Dresses the driver for every team: teams.py <out folder> <pose> [team-<slug>...]
from dress import *; from looks import looks; import sys
O,POSE_=sys.argv[1:3]; os.makedirs(O,exist_ok=True); K=Kit('hq_'+POSE_)
for n,s,g,c in looks(sys.argv[3:]): f=f'{O}/{n}-{POSE_}.webp'; K.dress(tex(s),tex(g),c).save(f,quality=80,alpha_quality=85,method=5); print(n,os.path.getsize(f)//1024,flush=True)
