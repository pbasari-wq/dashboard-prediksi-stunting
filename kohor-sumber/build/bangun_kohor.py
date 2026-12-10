"""Menyusun kohor-posyandu.html dan kohor-posyandu-mandiri.html dari templat."""
import json
T = open('src/kohor-templat.html').read()
model = json.load(open('model_ga.json'))
lms = json.load(open('lms_who.json'))
contoh = open('build/contoh_kohor.csv').read()
templat = ("id_anak,jenis_kelamin,umur_bulan,tinggi_cm,berat_kg,berat_lahir,anak_ke,imd,asi_eksklusif_bln,"
           "vit_a_agustus,vit_a_februari,bcg,hepatitis_b0,dpthb1,dpthb2,dpthb3,campak_mr,polio1,polio2,polio3,polio4,ipv\n"
           "CONTOH-1,P,9.1,70.2,8.1,3.0,2,1,6,1,0,1,1,1,1,1,0,1,1,1,0,0\n"
           "CONTOH-1,P,12.0,73.5,8.9,,,,,,,,,,,,,,,,,\n"
           "CONTOH-1,P,14.8,76.0,9.5,,,,,,,,,,,,,,,,,\n")
isi = (T.replace('/*MESIN*/', open('mesin.js').read())
        .replace('/*KOHOR*/', open('src/kohor.js').read())
        .replace('/*MODEL*/', json.dumps(model, separators=(',', ':')))
        .replace('/*LMS*/', json.dumps(lms, separators=(',', ':')))
        .replace('/*CONTOH*/', json.dumps(contoh))
        .replace('/*TEMPLAT*/', json.dumps(templat)))
KEPALA = ('<!doctype html>\n<html lang="id">\n<head>\n<meta charset="utf-8">\n'
          '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
          '<title>Kohor Posyandu — Prediksi Stunting</title>\n</head>\n<body>\n')
for nama, beranda, satu, head, foot in [
    ('kohor-posyandu.html', 'beranda.html', 'dashboard-prediksi.html', '', ''),
    ('kohor-posyandu-mandiri.html', 'beranda-mandiri.html', 'dashboard-prediksi-mandiri.html', KEPALA, '\n</body>\n</html>\n')]:
    h = isi.replace('<!--HEAD-->\n', head).replace('<!--FOOT-->', foot)
    h = h.replace('<!--BERANDA-->', beranda).replace('<!--SATUANAK-->', satu)
    open('build/' + nama, 'w').write(h)
    print(nama, len(h.encode()), 'bita')
