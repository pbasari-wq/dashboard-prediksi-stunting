import csv, random, sys
rows = list(csv.DictReader(open('cuplikan.csv')))
per = {}
for r in rows: per.setdefault(r['baby_id'], []).append(r)
ids = sorted(per, key=int)
pilih = random.Random(7).sample(ids, 40)
IMUN = ['bcg','hepatitis_b0','dpthb1','dpthb2','dpthb3','campak_mr','polio1','polio2','polio3','polio4','ipv']
kol = ['id_anak','jenis_kelamin','umur_bulan','tinggi_cm','berat_kg','berat_lahir','anak_ke','imd',
       'asi_eksklusif_bln','vit_a_agustus','vit_a_februari'] + IMUN
out = []; ref = []
for n, bid in enumerate(pilih, 1):
    w = max(per[bid], key=lambda r: float(r['t3_umur_bulan']))
    aid = 'A%02d' % n
    vis = [1, 2, 3]
    if n in (13, 29): vis = [2, 3]          # dua anak hanya punya dua penimbangan tercatat
    for j, t in enumerate(vis):
        d = {k: '' for k in kol}
        d.update(id_anak=aid, jenis_kelamin='L' if w['gender_lk'] == '1' else 'P',
                 umur_bulan=w[f't{t}_umur_bulan'], tinggi_cm=w[f't{t}_tinggi'], berat_kg=w[f't{t}_berat'])
        if j == 0:
            if w['berat_lahir_ada'] == '1': d['berat_lahir'] = w['berat_lahir']
            if w['anak_ke_ada'] == '1': d['anak_ke'] = w['anak_ke']
            if w['asi_ada'] == '1': d['asi_eksklusif_bln'] = w['asi_eksklusif_bln']
            for k in ['imd','vit_a_agustus','vit_a_februari'] + IMUN: d[k] = w[k]
        out.append(d)
    ref.append({'id_anak': aid, 'baby_id': bid, 'deret_id': w['deret_id'], 'target': w['target_stunting'], 'lengkap': len(vis) == 3})
with open('build/contoh_kohor.csv', 'w', newline='') as f:
    wr = csv.DictWriter(f, fieldnames=kol); wr.writeheader(); wr.writerows(out)
with open('build/contoh_kohor_ref.csv', 'w', newline='') as f:
    wr = csv.DictWriter(f, fieldnames=list(ref[0])); wr.writeheader(); wr.writerows(ref)
print(len(out), 'baris;', len(ref), 'anak; target positif:', sum(int(r['target']) for r in ref))
