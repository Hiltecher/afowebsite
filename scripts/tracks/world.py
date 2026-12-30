# The map on the race intro's globe (src/data/world.json), from Natural Earth (public domain) as packed in the npm package world-atlas.  world.py <countries-50m.json>
import json, sys, os
t = json.load(open(sys.argv[1])); s, o = t['transform']['scale'], t['transform']['translate']; arcs = []
for a in t['arcs']:
    x = y = 0; r = []
    for d in a: x += d[0]; y += d[1]; r.append((x * s[0] + o[0], y * s[1] + o[1]))
    arcs.append(r)
def ring(ids):
    out = []
    for i in ids: a = arcs[i] if i >= 0 else arcs[~i][::-1]; out += a[1:] if out else a
    return out
def thin(r, e=.12): # Douglas-Peucker, without recursion
    keep = {0, len(r) - 1}; st = [(0, len(r) - 1)]
    while st:
        a, b = st.pop(); (x0, y0), (x1, y1) = r[a], r[b]; L = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** .5; best, at = 0, None
        for i in range(a + 1, b):
            x, y = r[i]; d = abs((y1 - y0) * (x - x0) - (x1 - x0) * (y - y0)) / L if L > 1e-9 else ((x - x0) ** 2 + (y - y0) ** 2) ** .5
            if d > best: best, at = d, i
        if best > e: keep.add(at); st += [(a, at), (at, b)]
    return [r[i] for i in sorted(keep)]
W = {}
for g in t['objects']['countries']['geometries']:
    P = g.get('arcs') or []; P = P if g['type'] == 'MultiPolygon' else [P]; n = g['properties']['name']; R = []
    area = lambda r: (max(q[0] for q in r) - min(q[0] for q in r)) * (max(q[1] for q in r) - min(q[1] for q in r)); rings = [ring(p[0]) for p in P if p]; most = max(map(area, rings), default=0)
    for r in rings: # small islands go, but every country keeps its largest piece
        if area(r) < .25 and area(r) < most: continue
        q = thin(r + r[:1], .12 if area(r) > 1 else .03)
        if len(q) > 3: d = 1 if area(r) > 1 else 2; R.append([v for x, y in q for v in (round(x, d), round(y, d))])
    if R and n != 'Antarctica' or n == 'Antarctica': W[n] = R
f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/data/world.json'); json.dump({'_readme': 'Made by scripts/tracks/world.py: countries as rings of longitude, latitude. Natural Earth, public domain.', **W}, open(f, 'w'), separators=(',', ':'), ensure_ascii=False); print(len(W), os.path.getsize(f) // 1024, 'KB', [n for n in W if n in ('Bahrain', 'United States of America', 'Turkey', 'Saudi Arabia', 'Malaysia', 'United Kingdom', 'United Arab Emirates', 'Brazil', 'Belgium')])
