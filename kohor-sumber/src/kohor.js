/* Kohor posyandu — logika inti, tanpa tampilan.
 * Membaca berkas CSV penimbangan (satu baris = satu penimbangan), menyusun
 * jendela tiga penimbangan terakhir tiap anak, memeriksa syarat jendela,
 * lalu memprediksi dengan mesin yang sama dengan Panel 1 (App.Mesin).
 * Dapat dijalankan di peramban maupun Node (untuk pengujian). */

(function (akar) {
  'use strict';

  var IMUN = ['bcg', 'hepatitis_b0', 'dpthb1', 'dpthb2', 'dpthb3', 'campak_mr',
              'polio1', 'polio2', 'polio3', 'polio4', 'ipv'];
  var KOLOM_WAJIB = ['id_anak', 'jenis_kelamin', 'tinggi_cm', 'berat_kg'];
  var KOLOM_PILIHAN = ['umur_bulan', 'tanggal_lahir', 'tanggal_ukur', 'berat_lahir',
    'anak_ke', 'imd', 'asi_eksklusif_bln', 'vit_a_agustus', 'vit_a_februari'].concat(IMUN);

  /* ---------- CSV ---------- */
  function pisahBaris(teks) {
    var kepala = teks.split(/\r?\n/)[0] || '';
    var pemisah = (kepala.split(';').length > kepala.split(',').length) ? ';' : ',';
    var baris = [], sel = '', b = [], kutip = false;
    for (var i = 0; i < teks.length; i++) {
      var c = teks[i];
      if (kutip) {
        if (c === '"' && teks[i + 1] === '"') { sel += '"'; i++; }
        else if (c === '"') kutip = false;
        else sel += c;
      } else if (c === '"') kutip = true;
      else if (c === pemisah) { b.push(sel); sel = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && teks[i + 1] === '\n') i++;
        b.push(sel); sel = '';
        if (b.some(function (x) { return x.trim() !== ''; })) baris.push(b);
        b = [];
      } else sel += c;
    }
    b.push(sel);
    if (b.some(function (x) { return x.trim() !== ''; })) baris.push(b);
    return baris;
  }

  function bacaCSV(teks) {
    var b = pisahBaris(teks.replace(/^﻿/, ''));
    if (!b.length) return { galat: 'Berkas kosong.' };
    var kepala = b[0].map(function (h) { return h.trim().toLowerCase(); });
    var kurang = KOLOM_WAJIB.filter(function (k) { return kepala.indexOf(k) < 0; });
    var adaUmur = kepala.indexOf('umur_bulan') >= 0 ||
      (kepala.indexOf('tanggal_lahir') >= 0 && kepala.indexOf('tanggal_ukur') >= 0);
    if (!adaUmur) kurang.push('umur_bulan (atau tanggal_lahir + tanggal_ukur)');
    if (kurang.length) return { galat: 'Kolom wajib tidak ditemukan: ' + kurang.join(', ') + '.' };
    var baris = b.slice(1).map(function (r) {
      var o = {};
      kepala.forEach(function (h, i) { o[h] = (r[i] === undefined ? '' : String(r[i]).trim()); });
      return o;
    });
    return { kepala: kepala, baris: baris };
  }

  /* ---------- angka ---------- */
  function angka(s) {
    if (s === undefined || s === null) return null;
    var t = String(s).trim().replace(',', '.');
    if (t === '' || t === '-' || t.toLowerCase() === 'na') return null;
    var v = Number(t);
    return Number.isFinite(v) ? v : null;
  }
  function biner(s) {
    if (s === undefined || s === null) return null;
    var t = String(s).trim().toLowerCase();
    if (t === '') return null;
    if (['1', 'ya', 'y', 'true', 'sudah'].indexOf(t) >= 0) return 1;
    if (['0', 'tidak', 't', 'n', 'false', 'belum'].indexOf(t) >= 0) return 0;
    return null;
  }
  function umurDariTanggal(lahir, ukur) {
    var a = Date.parse(lahir), b = Date.parse(ukur);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
    return (b - a) / 86400000 / 30.4375;
  }

  /* ---------- z-score WHO (sama dengan Panel 1) ---------- */
  function buatZ(LMS) {
    function lms(indeks, sex, umur) {
      var t = LMS[indeks + '_' + sex];
      if (!t || umur < 0 || umur > 24) return null;
      var lo = Math.floor(umur), hi = Math.min(lo + 1, 24), f = umur - lo;
      var a = t[lo], b = t[hi];
      if (!a || !b) return null;
      return [0, 1, 2].map(function (i) { return a[i] + (b[i] - a[i]) * f; });
    }
    return function zscore(indeks, sex, umur, nilai, ekor) {
      var p = lms(indeks, sex, umur);
      if (!p || !(nilai > 0)) return null;
      var L = p[0], Mm = p[1], Ss = p[2];
      var z = L !== 0 ? (Math.pow(nilai / Mm, L) - 1) / (L * Ss) : Math.log(nilai / Mm) / Ss;
      if (ekor && Math.abs(z) > 3) {
        var sd = function (k) { return Mm * Math.pow(1 + L * Ss * k, 1 / L); };
        z = z > 3 ? 3 + (nilai - sd(3)) / (sd(3) - sd(2))
                  : -3 + (nilai - sd(-3)) / (sd(-2) - sd(-3));
      }
      return z;
    };
  }

  /* ---------- jendela: aturan yang sama dengan pembangunan dataset latih ----------
   * Enam jadwal bergulir: penimbangan di bulan s, s+3, s+6 (s = 0, 3, ..., 15),
   * masing-masing diambil pengukuran terdekat dalam toleransi ±1 bulan, prediksi
   * untuk bulan s+9 (paling lambat 24 bulan). Dipilih jadwal terakhir yang bulan
   * prediksinya masih di depan penimbangan terakhir anak. */
  var TOL = 1.0, MULAI = [15, 12, 9, 6, 3, 0];

  function ambil(kunj, t) {
    var c = kunj.filter(function (x) { return Math.abs(x.umur - t) <= TOL; });
    if (!c.length) return null;
    return c.reduce(function (a, b) { return Math.abs(b.umur - t) < Math.abs(a.umur - t) ? b : a; });
  }

  function pilihJendela(kunj) {
    var lengkap = kunj.filter(function (v) { return v.umur !== null && v.tinggi !== null && v.berat !== null; });
    if (lengkap.length < 3)
      return { tolak: [['KUNJUNGAN_KURANG', 'Baru ' + lengkap.length +
        ' penimbangan lengkap tercatat; dibutuhkan tiga.']] };
    var akhir = lengkap[lengkap.length - 1].umur;
    for (var i = 0; i < MULAI.length; i++) {
      var s = MULAI[i];
      if (s + 9 <= akhir) continue;                       // bulan prediksi sudah lewat
      var p = [s, s + 3, s + 6].map(function (t) { return ambil(lengkap, t); });
      if (p.every(Boolean)) return { s: s, k: p };
    }
    if (akhir >= 23) return { tolak: [['DI_LUAR_1000_HPK', 'Penimbangan terakhir pada umur ' +
      akhir.toFixed(1) + ' bulan. Model hanya memprediksi sampai umur 24 bulan (1000 HPK).']] };
    // Jelaskan jadwal terdekat yang belum lengkap.
    var sDekat = MULAI.filter(function (s) { return s + 9 > akhir; }).pop();
    var hilang = [sDekat, sDekat + 3, sDekat + 6].filter(function (t) { return !ambil(lengkap, t); });
    return { tolak: [['JENDELA_TIDAK_SESUAI', 'Belum ada penimbangan pada umur ' +
      hilang.map(function (t) { return t + '±1'; }).join(', ') + ' bulan untuk jadwal ' +
      sDekat + '–' + (sDekat + 3) + '–' + (sDekat + 6) + ' bulan.']] };
  }

  function periksa(k) {
    var g = [];
    for (var j = 0; j < 3; j++) {
      if (k[j].tinggi < 30 || k[j].tinggi > 110)
        g.push(['NILAI_DI_LUAR_BATAS', 'Tinggi ' + k[j].tinggi + ' cm di luar batas wajar.']);
      if (k[j].berat < 1 || k[j].berat > 30)
        g.push(['NILAI_DI_LUAR_BATAS', 'Berat ' + k[j].berat + ' kg di luar batas wajar.']);
      var hz = k[j].haz, wz = k[j].waz;
      if (hz === null || wz === null || hz < -6 || hz > 6 || wz < -6 || wz > 5)
        g.push(['NILAI_TIDAK_WAJAR', 'Penimbangan umur ' + k[j].umur.toFixed(1) + ' bulan: HAZ ' +
          (hz === null ? '—' : hz.toFixed(2)) + ', WAZ ' + (wz === null ? '—' : wz.toFixed(2)) +
          ' di luar batas kewajaran WHO. Periksa kembali tinggi/berat.']);
    }
    return g;
  }

  /* ---------- 26 atribut statis ---------- */
  function susunStatis(NAMA, sexKode, k, a) {
    var nilai = {};
    IMUN.forEach(function (n) { nilai[n] = a[n] === 1 ? 1 : 0; });
    var jml = IMUN.reduce(function (s, n) { return s + nilai[n]; }, 0);
    var lengkap = (nilai.bcg && nilai.hepatitis_b0 && nilai.dpthb1 &&
                   nilai.polio1 && nilai.campak_mr) ? 1 : 0;
    var bl = a.berat_lahir, ak = a.anak_ke, asib = a.asi_eksklusif_bln;
    nilai.gender_lk = sexKode === 'L' ? 1 : 0;
    // Umur awal = bulan jadwal penimbangan pertama (kelipatan 3), sama dengan dataset latih.
    nilai.umur_awal = Math.round(k[0].umur / 3) * 3;
    nilai.berat_lahir = bl;
    nilai.berat_lahir_ada = bl === null ? 0 : 1;
    nilai.anak_ke = ak;
    nilai.anak_ke_ada = ak === null ? 0 : 1;
    nilai.imd = a.imd === 1 ? 1 : 0;
    nilai.asi_eksklusif_bln = asib === null ? 0 : asib;
    nilai.asi_ada = (asib !== null && asib > 0) ? 1 : 0;
    nilai.vit_a_agustus = a.vit_a_agustus === 1 ? 1 : 0;
    nilai.vit_a_februari = a.vit_a_februari === 1 ? 1 : 0;
    nilai.imunisasi_jumlah = jml;
    nilai.imunisasi_lengkap = lengkap;
    nilai.ada_catatan_gizi = (jml > 0 || nilai.imd || nilai.asi_ada ||
                              nilai.vit_a_agustus || nilai.vit_a_februari) ? 1 : 0;
    nilai.wilayah_ada = 1;
    return NAMA.map(function (n) { return (n in nilai) ? nilai[n] : null; });
  }

  /* ---------- kohor ---------- */
  function kodeKelamin(s) {
    var t = String(s || '').trim().toUpperCase();
    if (t === 'L' || t === 'LAKI-LAKI' || t === 'LK' || t === '1' || t === 'M') return 'L';
    if (t === 'P' || t === 'PEREMPUAN' || t === 'PR' || t === '0' || t === 'F') return 'P';
    return null;
  }

  function hitungKohor(teksCSV, Mesin, M, LMS) {
    var csv = bacaCSV(teksCSV);
    if (csv.galat) return { galat: csv.galat };
    var zscore = buatZ(LMS);
    var urutan = [], per = {};
    csv.baris.forEach(function (r) {
      var id = r.id_anak;
      if (!id) return;
      if (!per[id]) { per[id] = []; urutan.push(id); }
      per[id].push(r);
    });
    if (!urutan.length) return { galat: 'Tidak ada baris dengan id_anak.' };

    var anak = urutan.map(function (id) {
      var rs = per[id];
      var sex = null, a = { berat_lahir: null, anak_ke: null, asi_eksklusif_bln: null };
      var biner1 = ['imd', 'vit_a_agustus', 'vit_a_februari'].concat(IMUN);
      biner1.forEach(function (n) { a[n] = null; });
      var kunj = [];
      rs.forEach(function (r) {
        if (!sex) sex = kodeKelamin(r.jenis_kelamin);
        if (a.berat_lahir === null) a.berat_lahir = angka(r.berat_lahir);
        if (a.anak_ke === null) a.anak_ke = angka(r.anak_ke);
        if (a.asi_eksklusif_bln === null) a.asi_eksklusif_bln = angka(r.asi_eksklusif_bln);
        biner1.forEach(function (n) { var v = biner(r[n]); if (v === 1 || a[n] === null) a[n] = v === null ? a[n] : v; });
        var u = angka(r.umur_bulan);
        if (u === null && r.tanggal_lahir && r.tanggal_ukur) u = umurDariTanggal(r.tanggal_lahir, r.tanggal_ukur);
        kunj.push({ umur: u, tinggi: angka(r.tinggi_cm), berat: angka(r.berat_kg) });
      });
      var hasil = { id: id, sex: sex, jumlahPenimbangan: kunj.length, atribut: a };
      if (!sex) {
        hasil.tolak = [['JENIS_KELAMIN', 'Jenis kelamin tidak terbaca (isi L atau P).']];
        return hasil;
      }
      // Urutkan menurut umur; penimbangan tanpa umur diletakkan di depan supaya tidak terpakai.
      kunj.sort(function (x, y) {
        if (x.umur === null) return -1;
        if (y.umur === null) return 1;
        return x.umur - y.umur;
      });
      kunj.forEach(function (v) {
        v.haz = (v.umur !== null && v.tinggi !== null) ? zscore('haz', sex, v.umur, v.tinggi, false) : null;
        v.waz = (v.umur !== null && v.berat !== null) ? zscore('waz', sex, v.umur, v.berat, true) : null;
      });
      hasil.semua = kunj;
      var akhir = kunj[kunj.length - 1];
      hasil.umurTerakhir = akhir ? akhir.umur : null;
      hasil.hazTerakhir = akhir ? akhir.haz : null;
      hasil.stuntingKini = (akhir && akhir.haz !== null) ? akhir.haz < -2 : null;
      var pj = pilihJendela(kunj);
      if (pj.tolak) { hasil.tolak = pj.tolak; return hasil; }
      var k = pj.k;
      hasil.jendela = k; hasil.jadwal = pj.s;
      var g = periksa(k);
      if (g.length) { hasil.tolak = g; return hasil; }
      var deret = k.map(function (v) {
        return [v.umur, v.tinggi, v.berat, v.haz, v.waz, v.haz < -2 ? 1 : 0];
      });
      var statis = susunStatis(M.nama_statis, sex, k, a);
      var r = Mesin.prediksi(M, deret, statis);
      hasil.peluang = r.peluang;
      hasil.positif = r.positif;
      hasil.kategori = Mesin.kategori(r.peluang, r.ambang);
      hasil.umurPrediksi = pj.s + 9;
      hasil.deret = deret; hasil.statis = statis;
      hasil.atributTercatat = ['berat_lahir', 'anak_ke', 'asi_eksklusif_bln', 'imd',
        'vit_a_agustus', 'vit_a_februari'].concat(IMUN)
        .filter(function (n) { return a[n] !== null; }).length;
      return hasil;
    });

    var bisa = anak.filter(function (x) { return !x.tolak; });
    var hitung = { rendah: 0, sedang: 0, tinggi: 0, sangat: 0 };
    bisa.forEach(function (x) { hitung[x.kategori.kunci]++; });
    return {
      anak: anak,
      ringkas: {
        total: anak.length,
        bisa: bisa.length,
        diAtasAmbang: bisa.filter(function (x) { return x.positif; }).length,
        stuntingKini: anak.filter(function (x) { return x.stuntingKini === true; }).length,
        tolak: anak.length - bisa.length,
        kategori: hitung,
        penimbangan: csv.baris.length
      }
    };
  }

  function keCSVRujukan(daftar) {
    var h = ['id_anak', 'jenis_kelamin', 'umur_terakhir_bulan', 'haz_terakhir',
             'peluang_stunting_3_bulan', 'kategori', 'di_atas_ambang'];
    var esc = function (s) { s = String(s); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var baris = daftar.map(function (x) {
      return [x.id, x.sex, x.umurTerakhir === null ? '' : x.umurTerakhir.toFixed(1),
        x.hazTerakhir === null ? '' : x.hazTerakhir.toFixed(2),
        x.peluang === undefined ? '' : x.peluang.toFixed(4),
        x.kategori ? x.kategori.label : 'tidak dapat diprediksi',
        x.positif ? 'ya' : (x.peluang === undefined ? '' : 'tidak')].map(esc).join(',');
    });
    return [h.join(',')].concat(baris).join('\n') + '\n';
  }

  akar.Kohor = {
    bacaCSV: bacaCSV, hitungKohor: hitungKohor, periksa: periksa, pilihJendela: pilihJendela,
    susunStatis: susunStatis, buatZ: buatZ, keCSVRujukan: keCSVRujukan,
    KOLOM_WAJIB: KOLOM_WAJIB, KOLOM_PILIHAN: KOLOM_PILIHAN, IMUN: IMUN
  };
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.App = window.App || {}));
