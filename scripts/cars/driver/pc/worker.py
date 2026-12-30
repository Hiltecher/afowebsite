# Four of these run side by side, because most of the time goes on setting a frame up, not on the graphics card. Close the window and they all stop.
# Waits for poses in ../jobs, renders them, and puts the frames in ../done. A pose is a list of numbers in a .json file and nothing in it is ever run as code.
import sys, os, json, math, re, subprocess, time, types, traceback
APP = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(APP); JOBS, DONE = os.path.join(ROOT, 'jobs'), os.path.join(ROOT, 'done'); os.chdir(APP); sys.path.insert(0, APP)
# Blender has no picture library of its own. The two pictures the renderer needs are ready-made, so an empty one will do.
pil = types.ModuleType('PIL'); pil.Image = types.ModuleType('PIL.Image'); sys.modules['PIL'], sys.modules['PIL.Image'] = pil, pil.Image
import numpy as np, bpy, scene
CODE = compile(open('plates.py', encoding='utf8').read(), 'plates.py', 'exec'); FINGERS = {'Thumb', 'Index', 'Middle', 'Ring', 'Pinkie'}
def number(v): v = float(v); assert math.isfinite(v) and abs(v) < 1000; return v
def nums(v, n): assert isinstance(v, list) and len(v) == n; return [number(x) for x in v]
def pose(p): # only what the renderer knows, and only numbers
    side = lambda k, n: {s: nums(p[k][s], n) for s in 'LR' if s in p.get(k, {})}
    q = {k: number(p.get(k, 0)) for k in ('yaw', 'twist', 'lean', 'side')}; q.update(clav=side('clav', 2), wrist=side('wrist', 3), pole=side('pole', 3), hand=side('hand', 3), back=side('back', 3))
    q['fingers'] = {s: {f: [nums(x, 3) for x in v] if f == 'Thumb' else nums(v, 3) for f, v in p.get('fingers', {}).get(s, {}).items() if f in FINGERS} for s in 'LR'}; return q
def exr(f): i = bpy.data.images.load(f); w, h = i.size; a = np.empty(w * h * 4, 'f4'); i.pixels.foreach_get(a); bpy.data.images.remove(i); return a.reshape(h, w, 4)[::-1]
def pack(tmp, out): # five pictures of 23 MB become one file of about 5
    e = {k: exr(os.path.join(tmp, k + '.exr')) for k in ('key', 'keys', 'rim', 'rims', 'uv')}; uv = e.pop('uv'); on = uv[..., 3] > .5
    d = {k: v[..., :3].mean(2).astype('f2') for k, v in e.items()}; d['alpha'] = (e['key'][..., 3].clip(0, 1) * 65535 + .5).astype('u2'); d['part'] = (np.rint(uv[..., 2]) * on).astype('u1')
    for i, k in enumerate('uv'): d[k] = np.where(on, np.mod(uv[..., i], 1) * 65535, 0).astype('u2')
    np.savez_compressed(out + '.part.npz', helmet=json.dumps(json.load(open(os.path.join(tmp, 'helmet.json')))), **d); os.replace(out + '.part.npz', out)
def claim(o): # so that no two of them render the same frame. A claim nobody finished is free again after two minutes
    k = o + '.busy'
    try:
        if time.time() - os.path.getmtime(k) > 120: os.remove(k)
    except OSError: pass
    try: os.close(os.open(k, os.O_CREAT | os.O_EXCL)); return True
    except OSError: return False
def job(f):
    """Renders what is free of this pose. Returns whether there was anything to do."""
    name = os.path.splitext(os.path.basename(f))[0]; assert re.fullmatch(r'[a-z0-9-]{1,40}', name), 'odd name'
    j = json.load(open(f, encoding='utf8')); poses = [pose(p) for p in j['poses']]; assert 0 < len(poses) <= 400; H, N = int(j.get('height', 840)), int(j.get('samples', 64)); assert 64 <= H <= 2160 and 1 <= N <= 1024
    os.environ.update(TOP=str(number(j['top'])), BOT=str(number(j['bottom'])), AR=str(number(j['wide'])), POSE='now'); out = os.path.join(DONE, name); tmp = os.path.join(APP, 'tmp', str(os.getpid())); os.makedirs(out, exist_ok=True); t0 = time.time(); fresh = 0
    for i, p in enumerate(poses):
        o = os.path.join(out, f'{i:03d}.npz')
        if os.path.exists(o) or not claim(o): continue
        if os.path.exists(o): os.remove(o + '.busy'); continue
        scene.POSES['now'] = p; scene.HEADS['now'] = ('front', 0); os.environ['OUT'] = tmp; sys.argv = ['plates.py', str(H), str(N)]; exec(CODE, {'__name__': 'x'}); pack(tmp, o); os.remove(o + '.busy'); fresh += 1
        print(f'   {name}: {sum(x.endswith(".npz") and ".part" not in x for x in os.listdir(out))} of {len(poses)}', flush=True)
    end = os.path.join(out, 'finished.txt')
    if all(os.path.exists(os.path.join(out, f'{i:03d}.npz')) for i in range(len(poses))) and not os.path.exists(end): open(end, 'w').write(f'{len(poses)} frames'); print(f'Finished {name}.', flush=True)
    return fresh > 0
helper = '--helper' in sys.argv
if not helper and bpy.app.binary_path: # the other three, in this same window
    for _ in range(3): subprocess.Popen([bpy.app.binary_path, '--background', '--factory-startup', '--python', os.path.join(APP, 'worker.py'), '--', '--helper'])
if not helper: print('\nAFO Render is ready. Leave this window open. Close it to stop.\n', flush=True)
bad = {}; once = '--once' in sys.argv; said = False
while True:
    left = []
    for f in sorted(os.listdir(JOBS)):
        q = os.path.join(JOBS, f)
        if f.endswith('.json') and not os.path.exists(os.path.join(DONE, f[:-5], 'finished.txt')) and bad.get(f) != os.path.getmtime(q): left.append(q)
    busy = False
    for q in left:
        try: busy = job(q) or busy
        except Exception: busy = True; bad[os.path.basename(q)] = os.path.getmtime(q); open(os.path.join(DONE, 'problem.txt'), 'w').write(traceback.format_exc()); print('That one went wrong. The reason is in done\\problem.txt.', flush=True)
        if busy: break
    if busy: said = False; continue
    if once: break
    if not said and not left and not helper: print('Waiting for the next pose...', flush=True); said = True
    time.sleep(2)
