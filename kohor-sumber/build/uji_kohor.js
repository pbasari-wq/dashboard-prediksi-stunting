const fs = require('fs'), assert = require('assert');
const Mesin = require('../mesin.js').Mesin, Kohor = require('../src/kohor.js').Kohor;
const LMS = JSON.parse(fs.readFileSync('lms_who.json'));
const M = Mesin.muatModel(JSON.parse(fs.readFileSync('model_ga.json')));
let lulus = 0, gagal = 0;
function uji(nama, f) { try { f(); lulus++; console.log('LULUS ', nama); } catch (e) { gagal++; console.log('GAGAL ', nama, '—', e.message); } }

// --- data acuan dari cuplikan.csv
const parse = t => { const [h, ...r] = t.trim().split(/\r?\n/); const k = h.split(','); return r.map(x => Object.fromEntries(x.split(',').map((v, i) => [k[i], v]))); };
const cup = parse(fs.readFileSync('cuplikan.csv', 'utf8'));
const ref = parse(fs.readFileSync('build/contoh_kohor_ref.csv', 'utf8'));
const byDeret = Object.fromEntries(cup.map(r => [r.deret_id, r]));
const hasil = Kohor.hitungKohor(fs.readFileSync('build/contoh_kohor.csv', 'utf8'), Mesin, M, LMS);
const per = Object.fromEntries(hasil.anak.map(a => [a.id, a]));

let maxDp = 0, maxDhaz = 0, maxDwaz = 0, statisBeda = 0, out = [];
ref.forEach(r => {
  const a = per[r.id_anak], w = byDeret[r.deret_id];
  if (r.lengkap !== 'True') return;
  const X = [1, 2, 3].map(t => ['umur_bulan', 'tinggi', 'berat', 'haz', 'waz', 'stunting'].map(c => Number(w[`t${t}_${c}`])));
  const S = M.nama_statis.map(n => { const v = Number(w[n]); return (n === 'berat_lahir' && w.berat_lahir_ada === '0') || (n === 'anak_ke' && w.anak_ke_ada === '0') ? null : v; });
  const pRef = Mesin.prediksi(M, X, S).peluang;
  a.statis.forEach((v, i) => { const s = S[i]; if (!((v === null && s === null) || Math.abs(v - s) < 1e-6)) { statisBeda++; console.log('  statis beda', r.id_anak, M.nama_statis[i], v, s); } });
  maxDp = Math.max(maxDp, Math.abs(a.peluang - pRef));
  a.deret.forEach((d, t) => { maxDhaz = Math.max(maxDhaz, Math.abs(d[3] - X[t][3])); maxDwaz = Math.max(maxDwaz, Math.abs(d[4] - X[t][4])); });
  out.push({ id: r.id_anak, X, S, pRef });
});
fs.writeFileSync('build/acuan_js.json', JSON.stringify(out));
console.log(`anak lengkap: ${out.length}; selisih HAZ maks ${maxDhaz.toExponential(2)}, WAZ maks ${maxDwaz.toExponential(2)}, peluang maks ${maxDp.toExponential(2)}`);

uji('26 atribut statis kohor = atribut dataset latih (semua anak)', () => assert.strictEqual(statisBeda, 0));
uji('peluang kohor vs peluang dari deret dataset: selisih < 1e-3', () => assert.ok(maxDp < 1e-3, maxDp));
uji('ringkasan: total 40, hanya 2 (yang memang kurang penimbangan) tidak dapat diprediksi', () => { assert.strictEqual(hasil.ringkas.total, 40); assert.strictEqual(hasil.ringkas.tolak, 2); });
uji('anak dengan 2 penimbangan ditolak KUNJUNGAN_KURANG', () => { assert.strictEqual(per.A13.tolak[0][0], 'KUNJUNGAN_KURANG'); assert.strictEqual(per.A29.tolak[0][0], 'KUNJUNGAN_KURANG'); });
uji('jumlah kategori = jumlah yang dapat diprediksi', () => { const k = hasil.ringkas.kategori; assert.strictEqual(k.rendah + k.sedang + k.tinggi + k.sangat, hasil.ringkas.bisa); });
uji('di atas ambang ⇔ peluang ≥ τ', () => hasil.anak.filter(a => !a.tolak).forEach(a => assert.strictEqual(a.positif, a.peluang >= M.ambang)));

// --- Panel 1: contoh data uji vs PyTorch
const h = fs.readFileSync('dashboard-prediksi.html', 'utf8');
const CONTOH = JSON.parse(h.match(/var CONTOH = (\[.*?\]);\n/s)[1]);
let maxC = 0; CONTOH.forEach(c => { maxC = Math.max(maxC, Math.abs(Mesin.prediksi(M, c.X, c.S).peluang - c.p)); });
uji(`mesin peramban vs PyTorch pada 12 contoh data uji: selisih maks ${maxC.toExponential(2)} (< 1e-5)`, () => assert.ok(maxC < 1e-5));

// --- unit: CSV & aturan jendela
const mk = rows => 'id_anak;jenis_kelamin;umur_bulan;tinggi_cm;berat_kg\n' + rows.join('\n');
uji('CSV titik koma + koma desimal terbaca', () => { const r = Kohor.hitungKohor(mk(['X;L;9;70,5;8,1', 'X;L;12;73,0;8,9', 'X;L;15;75,2;9,6']), Mesin, M, LMS); assert.ok(r.anak[0].peluang > 0); });
uji('kolom wajib hilang → galat jelas', () => { const r = Kohor.hitungKohor('id_anak,umur_bulan\nA,9', Mesin, M, LMS); assert.ok(/Kolom wajib/.test(r.galat)); });
uji('tanggal_lahir + tanggal_ukur menggantikan umur_bulan', () => {
  const t = 'id_anak,jenis_kelamin,tanggal_lahir,tanggal_ukur,tinggi_cm,berat_kg\nB,P,2025-01-01,2025-10-01,68,7.5\nB,P,2025-01-01,2026-01-01,71,8.2\nB,P,2025-01-01,2026-04-01,74,8.9\n';
  const r = Kohor.hitungKohor(t, Mesin, M, LMS); assert.ok(!r.anak[0].tolak); assert.ok(Math.abs(r.anak[0].jendela[0].umur - 8.97) < 0.05); });
uji('jadwal bolong (6, 12, 15) → JENDELA_TIDAK_SESUAI', () => { const r = Kohor.hitungKohor(mk(['Y;P;6;64;7', 'Y;P;12;72;8.5', 'Y;P;15;75;9.2']), Mesin, M, LMS); assert.strictEqual(r.anak[0].tolak[0][0], 'JENDELA_TIDAK_SESUAI'); });
uji('umur > 24 → DI_LUAR_1000_HPK', () => { const r = Kohor.hitungKohor(mk(['Z;L;20;80;10', 'Z;L;23;83;11', 'Z;L;26;85;11.5']), Mesin, M, LMS); assert.ok(r.anak[0].tolak.some(g => g[0] === 'DI_LUAR_1000_HPK')); });
uji('urutan baris acak tetap diurutkan menurut umur', () => { const r = Kohor.hitungKohor(mk(['W;L;15;75;9.6', 'W;L;9;70.5;8.1', 'W;L;12;73;8.9']), Mesin, M, LMS); assert.deepStrictEqual(r.anak[0].jendela.map(v => v.umur), [9, 12, 15]); });
uji('penimbangan bulanan 1–13 → jadwal 6–9–12', () => { const r = Kohor.hitungKohor(mk([1,2,3,4,5,6,7,8,9,10,11,12,13].map(u => `M;P;${u};${50+2*u};${3+0.5*u}`)), Mesin, M, LMS); assert.deepStrictEqual(r.anak[0].jendela.map(v => v.umur), [6, 9, 12]); assert.strictEqual(r.anak[0].jadwal, 6); });
uji('tiap titik jendela dalam ±1 bulan dari jadwal (seluruh contoh)', () => hasil.anak.filter(a => !a.tolak).forEach(a => a.jendela.forEach((v, i) => assert.ok(Math.abs(v.umur - (a.jadwal + 3 * i)) <= 1))));
uji('lebih dari 3 penimbangan → dipakai jadwal terakhir yang prediksinya masih di depan', () => { const r = Kohor.hitungKohor(mk(['V;L;3;60;6', 'V;L;6;66;7.3', 'V;L;9;70;8', 'V;L;12;73;8.7']), Mesin, M, LMS); assert.deepStrictEqual(r.anak[0].jendela.map(v => v.umur), [6, 9, 12]); });
uji('jenis kelamin tak terbaca → ditolak', () => { const r = Kohor.hitungKohor(mk(['U;?;9;70;8', 'U;?;12;73;8.7', 'U;?;15;75;9.4']), Mesin, M, LMS); assert.strictEqual(r.anak[0].tolak[0][0], 'JENIS_KELAMIN'); });
uji('CSV rujukan: kepala + satu baris per anak', () => { const c = Kohor.keCSVRujukan(hasil.anak.slice(0, 3)); assert.strictEqual(c.trim().split('\n').length, 4); });

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
