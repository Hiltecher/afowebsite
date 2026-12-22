#!/usr/bin/env python3
"""Build the Garage: turn zips of skin folders into downloads, pictures and src/data/garage.json.

  python3 scripts/build-garage.py <folder of zips> <output folder>

Each input zip is named <car folder>@<skin folder>.zip and holds that skin folder. Upload what lands in
<output>/skins to skins/ in the afo-liveries bucket. Needs Pillow. The table below says which skin is which car.
"""
import datetime, glob, hashlib, io, json, os, sys, zipfile
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

A, B = 'rss_formula_rss_3_v6_2026', 'rss_formula_rss_4_2024'
S, R = 'season', 'reserve'
# car, skin folder, team, number, kind (or the special's name), picture: True, None (none or not the real car), or a zoom
CARS = [
 (A, '71_Inforward_Racing_Nico', 'Inforward Racing', '71', S, True), (A, '87_Inforward_Racing_Simon', 'Inforward Racing', '87', S, True),
 (A, 'AERON_ELIOT2', 'Aeron Maserati CF', '2', S, True), (A, 'AERON_PASQ3', 'Aeron Maserati CF', '3', S, True),
 (A, 'AERON_BUYO80_MIAMI', 'Aeron Maserati CF', '80', 'Miami special', True), (A, 'AERON_ORTIZ51_MIAMI', 'Aeron Maserati CF', '51', 'Miami special', True),
 (A, 'BANKED LOTUS - 65', 'Banked GP', '65', S, True), (A, 'BANKED LOTUS - 76', 'Banked GP', '76', S, True),
 (A, 'BANKED LOTUS SRT - 65', 'Banked GP', '65', 'SRT special', True), (A, 'BANKED LOTUS SRT - 76', 'Banked GP', '76', 'SRT special', True),
 (A, 'Camber - Dunk - 11', 'Camber Powerhouse', '11', S, None), (A, 'Camber - Grossi - 26', 'Camber Powerhouse', '26', S, None),
 (A, 'Camber Halloween 11', 'Camber Powerhouse', '11', 'Halloween special', None), (A, 'Camber Halloween 26', 'Camber Powerhouse', '26', 'Halloween special', None),
 (A, 'Jacob_KDR_AFO', 'Kuiper-Darkstar Racing', '69', S, True), (A, 'Ordonez_KDR_AFO', 'Kuiper-Darkstar Racing', '20', S, True),
 (A, 'Jacob_KDR_AFO_Miami', 'Kuiper-Darkstar Racing', '69', 'Miami special', True), (A, 'Ordonez_KDR_AFO_Miami', 'Kuiper-Darkstar Racing', '20', 'Miami special', True),
 (A, 'KV_7_PST', 'KV Group', '7', S, None), (A, 'KV_90_PST', 'KV Group', '90', S, None),
 (A, 'S5_ManthexEsports_37', 'Manthex', '37', S, True), (A, 'S5_ManthexEsports_99', 'Manthex', '99', S, True),
 (A, 'S5_ManthexEsports_00_reserve', 'Manthex', '00', R, True), (A, 'S5_ManthexEsports_58_reserve', 'Manthex', '58', R, True),
 (A, 'MSS_P.Prentic_14', 'Maryland Simsport', '14', S, True), (A, 'MSS_M.Sesli_95', 'Maryland Simsport', '95', S, True),
 (A, 'MSS_P.Prentic_14_Miami', 'Maryland Simsport', '14', 'Miami special', True), (A, 'MSS_M.Sesli_95_Miami', 'Maryland Simsport', '95', 'Miami special', True),
 (A, 'MSS_M.Sesli_95_Turkey', 'Maryland Simsport', '95', 'Istanbul special', True),
 (A, 'S5_FOX_Badu', 'FOX eSports', '44', S, True), (A, 'S5_FOX_Thompson', 'FOX eSports', '31', S, True), (A, 'S5_FOX_Knox', 'FOX eSports', '44', R, True),
 (A, 'SKY CLAN BMW - FREDERICK', 'SKY CLAN eSPORTS', '15', S, True), (A, 'SKY CLAN BMW - MASON', 'SKY CLAN eSPORTS', '19', S, True),
 (A, 'SKY CLAN BMW - FREDERICK - MAY', 'SKY CLAN eSPORTS', '15', 'Sepang special', True), (A, 'SKY CLAN BMW - GAZ - MAY', 'SKY CLAN eSPORTS', '19', 'Sepang special', True),
 (A, 'SKY CLAN BMW - FREDERICK - BGT', 'SKY CLAN eSPORTS', '15', 'Silverstone special', True), (A, 'SKY CLAN BMW - JETTZ - BGT', 'SKY CLAN eSPORTS', '63', 'Silverstone special', True),
 (A, 'triple8_ArdaSimsek_6', '888 Vauxhall', '6', S, True), (A, 'triple8_AngelArevalo_8', '888 Vauxhall', '8', S, True),
 (A, 'VGS_DT38', 'Vega Sport GP', '38', S, None), (A, 'VGS_AT46', 'Vega Sport GP', '46', S, None),
 (A, 'VGS_Miami_DT38', 'Vega Sport GP', '38', 'Miami special', None), (A, 'VGS_Miami_AT46', 'Vega Sport GP', '46', 'Miami special', .62),
 (A, 'VGS_29MVD_DOOM', 'Vega Sport GP', '29', 'Doom special', None), (A, 'VGS_84JN_DOOM', 'Vega Sport GP', '84', 'Doom special', None),
 (B, '5_Insideways_Racing_MvtL', 'Insideways Racing', '5', S, True), (B, '63_Insideways_Racing_Jettz', 'Insideways Racing', '63', S, True), (B, '71_Insideways_Racing_Nico', 'Insideways Racing', '08', R, True),
 (B, 'HAWK_GP_Jake_Payne_8', 'Hawk GP', '8', S, True), (B, 'HAWK_GP_Ben_Mertes_9', 'Hawk GP', '9', S, True), (B, 'HAWK_GP_Ryan_Hawk_90', 'Hawk GP', '90', R, True),
 (B, 'Nando - Redline', 'Redline Motorsports', '19', S, True), (B, 'M.TakaHashi - Redline', 'Redline Motorsports', '65', S, True),
 (B, 'Maier GP - 10', 'Maier GP', '10', S, True), (B, 'Maier GP - 11', 'Maier GP', '11', S, True),
 (B, 'Mandelbaum_M_47', 'Mandelbaum Motorsport', '47', S, None), (B, 'Mandelbaum_M_51', 'Mandelbaum Motorsport', '51', S, None),
 (B, 'Mantis_AFO_21', 'Mantis GP', '21', S, True), (B, 'Mantis_AFO_58', 'Mantis GP', '58', S, True),
 (B, 'NR_26', 'Northstar Racing', '26', S, True), (B, 'NR_81', 'Northstar Racing', '81', S, True),
 (B, 'PRENTICALITY - David Xiong', 'Prenticality', '27', S, True), (B, 'PRENTICALITY - Dimitrije Badjevic', 'Prenticality', '95', S, True),
 (B, 'Redwing Racing non Numbered', 'Redwing Racing', '', S, None),
 (B, 'ROKiT CLARK7 MOTORSPORT - 22', 'Clark 7 Motorsport', '22', S, True), (B, 'ROKiT CLARK7 MOTORSPORT - 93', 'Clark 7 Motorsport', '93', S, True),
 (B, 'S5 K2 FIRST VERSION', 'K2 Vortex', '89', S, None),
 (B, 'VGSDDA_MV29', 'VSDDA', '29', S, .6), (B, 'VGSDDA_YK92', 'VSDDA', '92', S, .6),
 (B, 'VGSDDA_MV29_Sepang', 'VSDDA', '29', 'Sepang special', True), (B, 'VGSDDA_YK92_Sepang', 'VSDDA', '92', 'Sepang special', True),
]
SKIP = ('thumbs.db', 'desktop.ini', '.ds_store')
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
slug = lambda s: '-'.join(''.join(c if c.isalnum() else ' ' for c in s.lower()).split())

def build(job):
    row, src, out = job
    car, folder, team, number, kind, pic = row
    z = zipfile.ZipFile(f'{src}/{car}@{folder}.zip')
    files = sorted((x for x in z.infolist() if not x.is_dir() and x.filename.split('/')[-1].lower() not in SKIP), key=lambda x: x.filename)
    special = kind not in (S, R)
    id_ = slug(f'{team} {number or "car"} {kind if special else ("reserve" if kind == R else "")}')
    version = hashlib.sha1(json.dumps([[x.filename, x.CRC, x.file_size] for x in files]).encode()).hexdigest()[:8]
    path = f'{out}/skins/{id_}-{version}.zip'
    if not os.path.exists(path):
        with zipfile.ZipFile(path + '.part', 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as w:
            for x in files:
                w.writestr(zipfile.ZipInfo(f'content/cars/{car}/skins/{x.filename}', (2026, 1, 1, 0, 0, 0)), z.read(x), zipfile.ZIP_DEFLATED, 6)
        os.replace(path + '.part', path)
    rec = {'id': id_, 'league': 'L1' if car == A else 'L2', 'team': team, 'number': number, 'kind': 'special' if special else kind, **({'label': kind} if special else {}),
           'folder': folder, 'car': car, 'file': f'{id_}-{version}', 'version': version, 'size': os.path.getsize(path), 'updated': datetime.date.today().isoformat()}
    if pic:
        src_ = next(x for x in files if x.filename.lower().endswith('/preview.jpg'))
        im = Image.open(io.BytesIO(z.read(src_))).convert('RGB'); w, h = im.size
        k = pic if isinstance(pic, float) else 1
        cw = min(w, h * 16 / 9) * k; ch = cw * 9 / 16
        im = im.crop((round((w - cw) / 2), round((h - ch) / 2), round((w + cw) / 2), round((h + ch) / 2))).resize((960, 540), Image.LANCZOS)
        os.makedirs(f'{HERE}/public/garage', exist_ok=True)
        im.save(f'{HERE}/public/garage/{id_}-{version}.webp', quality=78, method=6)
        rec['image'] = f'/garage/{id_}-{version}.webp'
    return rec

if __name__ == '__main__':
    src, out = sys.argv[1:3]
    os.makedirs(f'{out}/skins', exist_ok=True)
    with ProcessPoolExecutor(2) as ex: cars = list(ex.map(build, [(c, src, out) for c in CARS]))
    p = f'{HERE}/src/data/garage.json'
    old = json.load(open(p)) if os.path.exists(p) else {'files': 'https://files.afoleague.uk', 'pack': 'https://joao-contracts.manoprasanth99.workers.dev/pack', 'cars': [], 'rounds': {}}
    was = {c['id']: c for c in old['cars']}
    for c in cars:
        if was.get(c['id'], {}).get('version') == c['version']: c['updated'] = was[c['id']]['updated']
    assert len({c['id'] for c in cars}) == len(cars), 'two cars have the same id'
    old['cars'] = cars
    json.dump(old, open(p, 'w'), indent=1, ensure_ascii=False); open(p, 'a').write('\n')
    print(len(cars), 'cars', round(sum(c['size'] for c in cars) / 1e6), 'MB')
