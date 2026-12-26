# Packs one car (export.py's output folder) into the private file the upload page draws with. Never commit the output.
#   bundle.py web/l1 <out folder> l1 [RSS_T1.dds=<tyre texture made by skin.put>]
# Layout, gzipped: u32 length of the JSON, the JSON, then the data. Numbers are stored as differences, one byte plane at a time, so they pack small.
import sys, json, gzip, hashlib, struct, os, numpy as np
src, out, name = sys.argv[1:4]; swap = dict(a.split('=') for a in sys.argv[4:]); PART = 3_500_000
j = json.load(open(src + '/car.json')); raw = open(src + '/car.bin', 'rb').read(); data = bytearray(); groups = []; mats = {}
def put(b): at = len(data); data.extend(b); return [at, len(b)]
def planes(a): # integers, one column at a time
    a = a.reshape(len(a), -1); size = a.dtype.itemsize; b = b''
    for k in range(a.shape[1]):
        d = np.diff(a[:, k], prepend=a.dtype.type(0)).astype(a.dtype); v = d.view(np.uint8).reshape(-1, size); b += b''.join(v[:, i].tobytes() for i in range(size))
    return b
def quant(a):
    lo = a.min(0); s = float(max((a.max(0) - lo).max(), 1e-9)); return [*map(float, lo), s], np.round((a - lo) / s * 65535).astype(np.uint16)
for g in j['groups']:
    f = lambda k, t, n: np.frombuffer(raw, t, g[k][1], g[k][0]).reshape(-1, n)
    po, p = quant(f('p', np.float32, 3)); uo, u = quant(f('u', np.float32, 2)); n = np.round(np.clip(f('nn', np.float32, 3), -1, 1) * 127).astype(np.int8); i = f('i', np.uint32, 1)
    groups.append({'m': g['mat'], 'n': len(p), 'i': len(i), 'po': po, 'uo': uo, 'at': put(planes(p) + planes(n.view(np.uint8)) + planes(u) + planes(i))[0]})
    m = j['mats'][g['mat']]; mats[str(g['mat'])] = {'name': m['name'], 'shader': m['shader'], 'blend': m.get('blend', 0), 'alphaTest': m.get('alphaTest', 0), 'detail': bool(m['props'].get('useDetail')), 'k': m['props'].get('detailUVMultiplier', 1), 'tex': {k: v for k, v in m['tex'].items() if k in ('txDiffuse', 'txDetail', 'txMaps')}}
files = {}
for t in {v for m in mats.values() for v in m['tex'].values()}:
    d = swap.get(t, src)
    if os.path.exists(f'{d}/{t}.c.jpg'): files[t] = {'c': put(open(f'{d}/{t}.c.jpg', 'rb').read()), 'a': put(open(f'{d}/{t}.a.png', 'rb').read())}
head = json.dumps({'v': 1, 'groups': groups, 'mats': mats, 'files': files, 'shadow': put(open(src + '/shadow.png', 'rb').read())}).encode()
z = gzip.compress(struct.pack('<I', len(head)) + head + bytes(data), 9); build = hashlib.sha256(z).hexdigest()[:8]; of = -(-len(z) // PART)
for k in range(of): open(f'{out}/afo-car-{name}-{build}-{k + 1}of{of}.bin', 'wb').write(z[k * PART:(k + 1) * PART])
print(name, build, len(z) / 1e6, 'MB in', of, 'files')
