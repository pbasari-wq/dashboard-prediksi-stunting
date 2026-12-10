/* Panel peragaan pelatihan — logika terpisah dari halaman.
 *
 * PAGAR: berkas ini tidak pernah menghasilkan paket model. Bobot yang dilatih
 * di sini hanya hidup di dalam halaman, dan tidak dapat dikirim ke panel
 * prediksi. Model untuk lapangan hanya dibuat oleh latih_final.py.
 */
(function (akar) {
  'use strict';

  var FITUR = ['umur_bulan', 'tinggi', 'berat', 'haz', 'waz', 'stunting'];
  var STATIS = ['gender_lk','umur_awal','berat_lahir','berat_lahir_ada','anak_ke',
    'anak_ke_ada','imd','asi_eksklusif_bln','asi_ada','vit_a_agustus','vit_a_februari',
    'bcg','hepatitis_b0','dpthb1','dpthb2','dpthb3','campak_mr','polio1','polio2',
    'polio3','polio4','ipv','imunisasi_jumlah','imunisasi_lengkap','ada_catatan_gizi',
    'wilayah_ada'];

  /* ---------- baca CSV ---------- */
  function baca(teks) {
    var baris = teks.trim().split(/\r?\n/);
    var kepala = baris[0].split(',').map(function (s) { return s.trim(); });
    var perlu = ['baby_id', 'target_stunting'].concat(
      [1, 2, 3].reduce(function (a, t) {
        return a.concat(FITUR.map(function (f) { return 't' + t + '_' + f; }));
      }, []), STATIS);
    var hilang = perlu.filter(function (k) { return kepala.indexOf(k) < 0; });
    if (hilang.length) {
      throw new Error('Kolom yang tidak ada: ' + hilang.slice(0, 6).join(', ') +
        (hilang.length > 6 ? ' (dan ' + (hilang.length - 6) + ' lagi)' : '') +
        '. Berkas harus bersusunan seperti dataset_v2_a.csv.');
    }
    var idx = {}; kepala.forEach(function (k, i) { idx[k] = i; });
    var ang = function (s) { return (s === '' || s === undefined) ? null : Number(s); };

    var X = [], S = [], y = [], g = [];
    for (var i = 1; i < baris.length; i++) {
      if (!baris[i].trim()) continue;
      var c = baris[i].split(',');
      X.push([1, 2, 3].map(function (t) {
        return FITUR.map(function (f) { return ang(c[idx['t' + t + '_' + f]]); });
      }));
      S.push(STATIS.map(function (n) { return ang(c[idx[n]]); }));
      y.push(Number(c[idx.target_stunting]));
      g.push(String(c[idx.baby_id]));
    }
    return { X: X, S: S, y: y, g: g, nama_statis: STATIS };
  }

  function ringkas(d) {
    var umur = [], anak = {};
    d.X.forEach(function (w) { w.forEach(function (t) { if (t[0] !== null) umur.push(t[0]); }); });
    d.g.forEach(function (x) { anak[x] = 1; });
    var pos = d.y.reduce(function (a, b) { return a + b; }, 0);
    return {
      jendela: d.y.length, anak: Object.keys(anak).length,
      stunting: pos, persen: d.y.length ? pos / d.y.length * 100 : 0,
      umur_min: Math.min.apply(null, umur), umur_maks: Math.max.apply(null, umur)
    };
  }

  /* ---------- pembagian MENURUT ANAK ---------- */
  function acakan(benih) {
    var s = benih >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function bagi(d, benih, porsiUji) {
    var anak = Object.keys(d.g.reduce(function (a, x) { a[x] = 1; return a; }, {}));
    var r = acakan(benih);
    for (var i = anak.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)); var t = anak[i]; anak[i] = anak[j]; anak[j] = t;
    }
    var nSisa = Math.round(anak.length * porsiUji);
    var nVal = Math.round(nSisa / 2);
    var peran = {};
    anak.forEach(function (a, k) {
      peran[a] = k < anak.length - nSisa ? 'latih' : (k < anak.length - nSisa + nVal ? 'validasi' : 'uji');
    });
    var out = { latih: [], validasi: [], uji: [] };
    d.g.forEach(function (a, k) { out[peran[a]].push(k); });
    out.anak = { latih: 0, validasi: 0, uji: 0 };
    Object.keys(peran).forEach(function (a) { out.anak[peran[a]]++; });
    return out;
  }

  /* ---------- imputasi dan penskalaan, dipasang HANYA pada data latih ---------- */
  function tengah(v) {
    var s = v.filter(function (x) { return x !== null && !Number.isNaN(x); }).sort(function (a, b) { return a - b; });
    return s.length ? s[Math.floor(s.length / 2)] : 0;
  }

  function penskala(d, iL) {
    var median = STATIS.map(function (_, j) { return tengah(iL.map(function (i) { return d.S[i][j]; })); });
    var nilai = function (i, j) { var v = d.S[i][j]; return (v === null || Number.isNaN(v)) ? median[j] : v; };
    var ms = [], ss = [];
    STATIS.forEach(function (_, j) {
      var v = iL.map(function (i) { return nilai(i, j); });
      var m = v.reduce(function (a, b) { return a + b; }, 0) / v.length;
      var sd = Math.sqrt(v.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / v.length) + 1e-8;
      ms.push(m); ss.push(sd);
    });
    var mu = [], sd2 = [];
    FITUR.forEach(function (_, j) {
      var v = [];
      iL.forEach(function (i) { d.X[i].forEach(function (t) { if (t[j] !== null) v.push(t[j]); }); });
      var m = v.reduce(function (a, b) { return a + b; }, 0) / v.length;
      var s = Math.sqrt(v.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / v.length) + 1e-8;
      mu.push(m); sd2.push(s);
    });
    return { median: median, ms: ms, ss: ss, mu: mu, sd: sd2, nilai: nilai };
  }

  function susun(d, idx, p) {
    var X = idx.map(function (i) {
      return d.X[i].map(function (t) {
        return t.map(function (v, j) { return ((v === null ? p.mu[j] : v) - p.mu[j]) / p.sd[j]; });
      });
    });
    var S = idx.map(function (i) {
      return STATIS.map(function (_, j) { return (p.nilai(i, j) - p.ms[j]) / p.ss[j]; });
    });
    var y = idx.map(function (i) { return d.y[i]; });
    return { X: X, S: S, y: y };
  }

  /* ---------- ukuran ---------- */
  function cariAmbang(y, p) {
    var urut = p.slice().sort(function (a, b) { return a - b; });
    var calon = [], n = urut.length;
    for (var q = 2; q <= 98; q += 1) calon.push(urut[Math.floor(n * q / 100)]);
    var terbaik = 0.5, bugar = -1;
    calon.forEach(function (a) {
      var f = ukur(y, p, a).f1;
      if (f > bugar) { bugar = f; terbaik = a; }
    });
    return terbaik;
  }

  function ukur(y, p, ambang) {
    var tp = 0, fp = 0, fn = 0, tn = 0;
    for (var i = 0; i < y.length; i++) {
      var k = p[i] >= ambang ? 1 : 0;
      if (y[i] === 1 && k === 1) tp++; else if (y[i] === 0 && k === 1) fp++;
      else if (y[i] === 1 && k === 0) fn++; else tn++;
    }
    var sens = tp + fn ? tp / (tp + fn) : 0;
    var pres = tp + fp ? tp / (tp + fp) : 0;
    return {
      tp: tp, fp: fp, fn: fn, tn: tn,
      akurasi: (tp + tn) / y.length,
      sensitivitas: sens, presisi: pres,
      spesifisitas: tn + fp ? tn / (tn + fp) : 0,
      f1: sens + pres ? 2 * sens * pres / (sens + pres) : 0,
      auc: auc(y, p)
    };
  }

  /* AUC-ROC lewat peringkat (statistik Mann-Whitney U) */
  function auc(y, p) {
    var n1 = 0, n0 = 0;
    var pasang = p.map(function (v, i) { return [v, y[i]]; })
                  .sort(function (a, b) { return a[0] - b[0]; });
    var peringkat = new Array(pasang.length), i = 0;
    while (i < pasang.length) {
      var j = i; while (j + 1 < pasang.length && pasang[j + 1][0] === pasang[i][0]) j++;
      var r = (i + j) / 2 + 1;
      for (var k = i; k <= j; k++) peringkat[k] = r;
      i = j + 1;
    }
    var jml = 0;
    pasang.forEach(function (x, k) { if (x[1] === 1) { n1++; jml += peringkat[k]; } else n0++; });
    if (!n1 || !n0) return 0.5;
    return (jml - n1 * (n1 + 1) / 2) / (n1 * n0);
  }

  akar.Latih = {
    FITUR: FITUR, STATIS: STATIS,
    baca: baca, ringkas: ringkas, bagi: bagi,
    penskala: penskala, susun: susun,
    cariAmbang: cariAmbang, ukur: ukur
  };
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.App = window.App || {}));
