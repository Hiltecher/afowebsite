# Packs what plates.py renders into the private file the upload page dresses the driver with. Never commit the output.
#   kit.py <folder with hq_<pose>/, atlas.npz and the stock suits> <out file> <gloves .dds> <stock suit .dds>...
# Layout: u32 length of the JSON, the JSON, then the data. Places on the paint file are gzipped one pose at a time, so a phone never holds them all. src/scripts/suit.ts reads it.
import sys, json, gzip, struct, io, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dress import exr
src, out, gloves, *stock = map(os.path.abspath, sys.argv[1:]); POSES = ['hips', 'crossed', 'one', 'relaxed', 'thumb', 'fist', 'gloves']; Q = 4096; TOP = [1.25, 2.0, .8, 2.5]
data = bytearray()
def put(b): at = len(data); data.extend(b); return [at, len(b)]
def pic(a, **k): f = io.BytesIO(); Image.fromarray(a).save(f, 'WEBP', method=6, **k); return put(f.getvalue())
def smaller(u):
    # The paint positions were rendered three dots to one across; two are enough. In between two dots of the same cloth, take the place in between.
    n, m = u.shape[0] // 3 * 2, u.shape[1] // 3 * 2; iy, ix = [np.arange(k) * 1.5 + .25 for k in (n, m)]; y, x = np.meshgrid(iy, ix, indexing='ij'); y0, x0 = y.astype(int), x.astype(int)
    g = np.rint(u[..., 2] * (u[..., 3] > .5)).astype('u1'); uv = np.mod(u[..., :2], 1); a, b = np.rint(y).astype(int).clip(0, u.shape[0] - 1), np.rint(x).astype(int).clip(0, u.shape[1] - 1); G = g[a, b]; best = uv[a, b]; y1, x1 = (y0 + 1).clip(0, u.shape[0] - 1), (x0 + 1).clip(0, u.shape[1] - 1)
    c = [uv[p, q] for p in (y0, y1) for q in (x0, x1)]; same = np.all([g[p, q] == G for p in (y0, y1) for q in (x0, x1)], 0) & (np.max([np.abs(k - best).max(-1) for k in c], 0) < .02)
    fy, fx = (y - y0)[..., None], (x - x0)[..., None]; mix = c[0] * (1 - fy) * (1 - fx) + c[1] * (1 - fy) * fx + c[2] * fy * (1 - fx) + c[3] * fy * fx
    return G, np.where(same[..., None], mix, best)
def places(G, uv):
    # Each dot as the difference from what its neighbours suggest, low bytes and high bytes apart, so it packs small.
    q = np.rint(uv * Q).astype(int) % Q; on = G > 0; pad = lambda a, dy, dx: np.pad(a, ((dy, 0), (dx, 0)) + ((0, 0),) * (a.ndim - 2))[:a.shape[0], :a.shape[1]]
    L, U, D = [(pad(G, *k) == G) & on for k in ((0, 1), (1, 0), (1, 1))]; l, u, d = [pad(q, *k) for k in ((0, 1), (1, 0), (1, 1))]
    guess = np.where((L & U & D)[..., None], l + u - d, np.where(L[..., None], l, np.where(U[..., None], u, Q // 2))); r = (q - guess + Q // 2) % Q - Q // 2; z = np.where(r >= 0, r * 2, -r * 2 - 1)[on]
    return {'w': G.shape[1], 'h': G.shape[0], 'n': int(on.sum()), 'at': put(gzip.compress(G.tobytes() + b''.join((z[:, k] >> s & 255).astype('u1').tobytes() for k in (0, 1) for s in (0, 8)), 9))}
poses = {}
for p in POSES:
    e = [exr(f'{src}/hq_{p}/{k}.exr') for k in ('key', 'keys', 'rim', 'rims')]; al = e[0][..., 3]; h, w = al.shape
    grey = [(np.clip(x[..., :3].mean(-1) / t, 0, 1) ** (1 / 2.2) * 255 + .5).astype('u1') for x, t in zip(e, TOP)]; sheet = np.vstack([np.hstack(grey[:2]), np.hstack(grey[2:])])
    poses[p] = {'w': w, 'h': h, 'light': pic(np.dstack([sheet] * 3), quality=94), 'alpha': pic(np.dstack([(np.clip(al, 0, 1) * 255 + .5).astype('u1')] * 3), lossless=True), 'uv': places(*smaller(exr(f'{src}/hq_{p}/uv.exr')))}
    print(p, len(data), flush=True)
def look(f): return np.asarray(Image.open(f).convert('RGB').resize((16, 16), Image.BOX)).reshape(-1).tolist()
gl = io.BytesIO(); Image.open(gloves).convert('RGB').resize((1024, 1024), Image.LANCZOS).save(gl, 'WEBP', quality=88)
# For a team with no suit of its own: the plain suit, how much team colour goes where, and where the logos and the name sit (see suitpaint.py).
os.chdir(src); import suitpaint as P
P.lum = lambda c: 1.; T0, T1 = [np.asarray(P.suit(c, 'white', None, None, ' ', 'none', None, bare=True)).astype('f4') for c in ('#000000', '#ffffff')]
plain = {'base': pic(T0.astype('u1'), quality=92), 'team': pic(np.dstack([(T1 - T0).mean(-1).clip(0, 255).astype('u1')] * 3), quality=92), 'marks': []}
front = P.torso & (P.D > .02); sleeve = lambda s: (-s * (P.th - .85) * .062, -(P.D - .175))
for what, (u, v), w, h, ok in (('logo', (P.X - .078, P.Y - .962), .068, .054, front), ('logo', sleeve(1), .082, .075, P.armL), ('logo', sleeve(-1), .082, .075, P.armR), ('afo', (P.X + .078, P.Y - .962), .058, .036, front), ('name', (P.X, P.Y - .896), .165, .040, front)):
    u, v = u / w + .5, .5 - v / h; on = ok & (u >= 0) & (u < 1) & (v >= 0) & (v < 1); y, x = np.where(on); y0, x0, y1, x1 = y.min(), x.min(), y.max() + 1, x.max() + 1; cut = (slice(y0, y1), slice(x0, x1))
    plain['marks'].append({'what': what, 'x': int(x0), 'y': int(y0), 'shape': w / h, 'uv': places(on[cut].astype('u1'), np.where(on[..., None], np.dstack([u, v]), 0)[cut])})
head = {'v': 1, 'q': Q, 'top': TOP, 'poses': poses, 'plain': plain, 'gloves': put(gl.getvalue()), 'stock': [look(f) for f in stock]}
h = json.dumps(head).encode(); z = struct.pack('<I', len(h)) + h + bytes(data); open(out, 'wb').write(z); print(len(z) / 1e6, 'MB')
