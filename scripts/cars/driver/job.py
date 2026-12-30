# A movement as a job for the render folder on Mano's PC, and its frames back again.   job.py make <move> <out.json>
import sys,json,moves
if __name__=='__main__':
    m,out=sys.argv[2:4]; conv=lambda o:{k:conv(v) for k,v in o.items() if v is not None} if isinstance(o,dict) else [conv(x) for x in o] if isinstance(o,(list,tuple)) else float(o)
    v=json.load(open('views.json')).get(m,{}); json.dump(dict(height=840,samples=64,top=v.get('top',1.50),bottom=v.get('bottom',.68),wide=1.2,poses=[conv(moves.pose(moves.at(m,i))) for i in range(moves.frames(m))]),open(out,'w')); print(moves.frames(m),'frames')
