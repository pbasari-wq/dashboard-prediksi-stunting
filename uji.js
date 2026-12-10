/* Uji kesetaraan numerik: mesin JavaScript vs keluaran PyTorch.
 * Membandingkan seluruh 1.000 jendela (validasi + uji) model GA. */
const fs = require('fs');
const { Mesin } = require('./mesin.js');

const S = process.argv[2];
const model = Mesin.muatModel(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')));
const kasus = JSON.parse(fs.readFileSync(S + '/kasus_uji.json', 'utf8'));
const harap = JSON.parse(fs.readFileSync(process.argv[4], 'utf8'));

console.log('model :', model.nama, model.versi);
console.log('sidik :', model.sidik);
console.log('ambang:', model.ambang.toFixed(6));
console.log('kasus :', kasus.X.length, '| rujukan:', harap.length);

let maks = 0, iMaks = -1, bedaKeputusan = 0;
const selisih = [];
for (let i = 0; i < kasus.X.length; i++) {
  const r = Mesin.prediksi(model, kasus.X[i], kasus.S[i]);
  // prediksi.csv dibulatkan ke 6 desimal, jadi bandingkan pada ketelitian itu
  const d = Math.abs(Number(r.peluang.toFixed(6)) - harap[i]);
  selisih.push(d);
  if (d > maks) { maks = d; iMaks = i; }
  if ((r.peluang >= model.ambang) !== (harap[i] >= model.ambang)) bedaKeputusan++;
}
selisih.sort((a, b) => a - b);
const rerata = selisih.reduce((a, b) => a + b, 0) / selisih.length;

console.log('\n--- selisih peluang JavaScript vs PyTorch ---');
console.log('maksimum :', maks.toExponential(3), '(jendela ke-' + iMaks + ')');
console.log('median   :', selisih[Math.floor(selisih.length / 2)].toExponential(3));
console.log('rerata   :', rerata.toExponential(3));
console.log('keputusan berbeda :', bedaKeputusan, 'dari', kasus.X.length);
console.log(maks < 1e-5 && bedaKeputusan === 0 ? '\nSETARA' : '\nTIDAK SETARA — periksa mesin');
