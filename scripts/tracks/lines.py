# What the race intro's 3D track is drawn from (src/data/track-3d.json): the racing line with its height, the width of the road, the sectors and the DRS zones,
# read from the game's own track folders. Only lines and numbers come out, none of the track's model or pictures.  lines.py <folder with the track folders>
import struct, json, sys, os, re, math, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../cars/driver')); from kn5 import load
T, OUT = sys.argv[1] + '/', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/data/track-3d.json')
TRACKS = {'Indianapolis': dict(line='aa_ims/afo_f1/ai/fast_lane.ai', drs='aa_ims/afo_f1/data/drs_zones.ini', gates='aa_ims/times_f1.kn5', around=['aa_ims/indy500/ai/fast_lane.ai'], trees='aa_ims/trees.kn5'),
          'Abu Dhabi': dict(line='yas_marina_circuit_2021/GP/ai/fast_lane.ai'), 'Interlagos': dict(line='vhe_interlagos/gp/ai/fast_lane.ai'), 'Spa': dict(line='spa/ai/fast_lane.ai', drs='spa/data/drs_zones.ini')}
def ai(f):
    b = open(T + f, 'rb').read(); _, n, _, _ = struct.unpack('<4i', b[:16]); P = np.array([struct.unpack('<4f', b[16 + 20 * i:32 + 20 * i]) for i in range(n)]); o = 16 + 20 * n
    m = struct.unpack('<i', b[o:o + 4])[0]; E = np.frombuffer(b[o + 4:o + 4 + m * 72], '<f4').reshape(m, 18) if m == n else None; return P, E
def thin(P, E, step, closed=True): # evenly spaced points along the middle of the road
    p = P[:, :3].copy()
    if E is not None: # the line hugs the kerbs; the middle is halfway between both sides
        d = np.roll(p, -1, 0) - np.roll(p, 1, 0); d[:, 1] = 0; d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9); side = np.stack([-d[:, 2], 0 * d[:, 0], d[:, 0]], 1); L, R = E[:, 5].clip(2, 14), E[:, 6].clip(2, 14); p = p + side * ((R - L) / 2)[:, None]
        k = 9; w = np.ones(2 * k + 1) / (2 * k + 1); p = np.stack([np.convolve(np.r_[p[-k:, i], p[:, i], p[:k, i]], w, 'valid') for i in range(3)], 1)
    q = np.vstack([p, p[:1]]) if closed else p; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; n = max(40, round(s[-1] / step)); t = np.linspace(0, s[-1], n + (0 if closed else 1), endpoint=not closed); return np.stack([np.interp(t, s, q[:, i]) for i in range(3)], 1), s[-1]
def gates(f, P):
    r = load(T + f)[3]; g = {}
    def w(n, M):
        if n['cls'] == 1: M = M @ np.array(n['m']).reshape(4, 4).T
        m = re.match(r'AC_TIME_(\d)_', n['name'])
        if m: g.setdefault(int(m[1]), []).append(M[:3, 3])
        [w(k, M) for k in n.get('kids', [])]
    w(r, np.eye(4)); return sorted(round(float(np.hypot(P[:, 0] - c[0], P[:, 2] - c[2]).argmin() / len(P)), 4) for k, v in g.items() if k for c in [np.mean(v, 0)])
def woods(f, lo, hi, line): # where trees stand, one for every patch of 26 m that has any: x, z, how tall
    r = load(T + f)[3]; cells = {}
    def w(n, M):
        if n['cls'] == 1: M = M @ np.array(n['m']).reshape(4, 4).T
        if n.get('vc'):
            v = np.frombuffer(n['v'], '<f4').reshape(-1, 11)[:, :3]; v = (np.c_[v, np.ones(len(v))] @ M.T)[:, :3]
            for i in range(0, len(v) - 3, 4): q = v[i:i + 4]; k = tuple((q.mean(0)[[0, 2]] // 26).astype(int)); cells.setdefault(k, []).append((q[:, 0].mean(), q[:, 2].mean(), float(np.ptp(q[:, 1]))))
        [w(k, M) for k in n.get('kids', [])]
    w(r, np.eye(4)); out = []
    for c in cells.values():
        x, z, h = np.median(np.array(c), 0)
        if 3 < h < 45 and (lo[0] - 350 < x < hi[0] + 350) and (lo[2] - 350 < z < hi[2] + 350) and np.hypot(line[:, 0] - x, line[:, 2] - z).min() > 24: out.append((x, z, h))
    return out
out = {'_readme': 'Made by scripts/tracks/lines.py from the game files. line and around: x, height, z in metres, evenly spaced from the start line. sectors: where sectors 2 and 3 begin, as shares of the lap. drs: from, to. trees: x, z, how tall, one after another.'}
for name, t in TRACKS.items():
    if not os.path.exists(T + t['line']): print('no files for', name); continue
    P, E = ai(t['line']); line, L = thin(P, E, 12); mid = (line.max(0) + line.min(0)) / 2; low = line[:, 1].min(); at = lambda p: (np.c_[p[:, 0] - mid[0], p[:, 1] - low, p[:, 2] - mid[2]]).round(1).tolist()
    r = {'length': round(float(P[-1, 3] + np.linalg.norm(P[0, :3] - P[-1, :3]))), 'rise': round(float(np.ptp(P[:, 1])), 1), 'line': at(line)}
    if 'gates' in t: r['sectors'] = gates(t['gates'], P)
    if 'drs' in t: z = open(T + t['drs']).read(); r['drs'] = [[float(a), float(b)] for a, b in zip(re.findall(r'START=([\d.]+)', z), re.findall(r'END=([\d.]+)', z))]
    if 'around' in t: r['around'] = [at(thin(*ai(f), 24)[0]) for f in t['around'] if os.path.exists(T + f)]
    if 'trees' in t: r['trees'] = [round(v) for x, z, h in woods(t['trees'], line.min(0), line.max(0), line) for v in (x - mid[0], z - mid[2], h)]
    out[name] = r; print(name, len(r.get('trees', [])) // 3, 'trees', r['length'], 'm', r['rise'], 'm up and down', len(r['line']), r.get('sectors'), r.get('drs'))
json.dump(out, open(OUT, 'w'), separators=(',', ':')); print(os.path.getsize(OUT) // 1024, 'KB')
