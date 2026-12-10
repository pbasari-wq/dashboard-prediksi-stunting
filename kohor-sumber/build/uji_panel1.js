const { chromium } = require('playwright'); const fs = require('fs');
const Mesin = require('../mesin.js').Mesin; const M = Mesin.muatModel(JSON.parse(fs.readFileSync('model_ga.json')));
const [h, ...rs] = fs.readFileSync('cuplikan.csv', 'utf8').trim().split(/\r?\n/); const kol = h.split(',');
const rows = rs.map(x => Object.fromEntries(x.split(',').map((v, i) => [kol[i], v])));
const IM = ['bcg','hepatitis_b0','dpthb1','dpthb2','dpthb3','campak_mr','polio1','polio2','polio3','polio4','ipv'];
(async () => {
  const b = await chromium.launch();
  for (const fn of ['dashboard-prediksi.html', 'dashboard-prediksi.baru.html']) {
    const p = await b.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
    await p.goto('file://' + process.cwd() + '/' + fn);
    const hasil = await p.evaluate(rows => {
      const IM = ['bcg','hepatitis_b0','dpthb1','dpthb2','dpthb3','campak_mr','polio1','polio2','polio3','polio4','ipv'];
      const $ = id => document.getElementById(id); const out = [];
      for (const w of rows) {
        $('kosong').click();
        $('sex').value = w.gender_lk === '1' ? 'L' : 'P';
        for (let i = 1; i <= 3; i++) { $('u' + i).value = w[`t${i}_umur_bulan`]; $('t' + i).value = w[`t${i}_tinggi`]; $('b' + i).value = w[`t${i}_berat`]; }
        $('bl').value = w.berat_lahir_ada === '1' ? w.berat_lahir : '';
        $('ak').value = w.anak_ke_ada === '1' ? w.anak_ke : '';
        $('asib').value = w.asi_ada === '1' ? w.asi_eksklusif_bln : '';
        ['imd','vit_a_agustus','vit_a_februari', ...IM].forEach(n => { $('c_' + n).checked = w[n] === '1'; });
        $('hitung').click();
        out.push($('hasil').hidden ? null : Number($('p').textContent) / 100);
      }
      return out;
    }, rows);
    let tolak = 0, maxd = 0, maxW1 = 0, ditolak = [];
    hasil.forEach((v, i) => {
      const w = rows[i];
      if (v === null) { tolak++; ditolak.push(w.deret_id + ' WAZ ' + [1,2,3].map(t => w[`t${t}_waz`]).join('/') + ' berat ' + [1,2,3].map(t => w[`t${t}_berat`]).join('/') + ' umur ' + [1,2,3].map(t => (+w[`t${t}_umur_bulan`]).toFixed(1)).join('/')); return; }
      const X = [1,2,3].map(t => ['umur_bulan','tinggi','berat','haz','waz','stunting'].map(c => Number(w[`t${t}_${c}`])));
      const S = M.nama_statis.map(n => (n === 'berat_lahir' && w.berat_lahir_ada === '0') || (n === 'anak_ke' && w.anak_ke_ada === '0') ? null : Number(w[n]));
      const dd = Math.abs(v - Mesin.prediksi(M, X, S).peluang); maxd = Math.max(maxd, dd);
      if (w.wilayah_ada === '1') maxW1 = Math.max(maxW1, dd);
    });
    console.log(`${fn}: ditolak ${tolak}/600 jendela data latih; selisih peluang maks (dibulatkan 0,1%) ${(maxd*100).toFixed(2)} poin persen; galat JS: ${err.length}`);
    console.log(`   tanpa baris wilayah_ada=0: selisih maks ${(maxW1*100).toFixed(2)} poin (resolusi tampilan 0,1)`); if (ditolak.length < 10) ditolak.forEach(x => console.log('   ditolak:', x));
  }
  await b.close();
})();
