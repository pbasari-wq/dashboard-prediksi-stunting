/* Mesin prediksi stunting — LSTM 1 lapis, dijalankan di peramban.
 * Ditulis supaya hasilnya sama persis dengan PyTorch pada paket model yang
 * sama. Tidak memakai pustaka apa pun.
 *
 * Urutan gerbang LSTM mengikuti PyTorch: i, f, g, o. */

(function (akar) {
  'use strict';

  function keFloat32(b64) {
    var bin;
    if (typeof atob === 'function') {
      var s = atob(b64), n = s.length, u = new Uint8Array(n);
      for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i);
      bin = u;
    } else {
      bin = new Uint8Array(Buffer.from(b64, 'base64'));
    }
    return new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4);
  }

  function sig(x) { return 1 / (1 + Math.exp(-x)); }

  function muatModel(j) {
    var b = {};
    Object.keys(j.bobot).forEach(function (k) {
      b[k] = { bentuk: j.bobot[k].bentuk, data: keFloat32(j.bobot[k].data) };
    });
    return {
      nama: j.nama, versi: j.versi, sidik: j.sidik,
      ambang: j.ambang_operasi, arsitektur: j.arsitektur,
      penskala: j.penskala, nama_statis: j.nama_statis, b: b,
      NL: j.arsitektur.NL, AF: j.arsitektur.AF
    };
  }

  /* y = W x + b ; W bentuk [keluar, masuk] */
  function linear(W, bias, x, keluar, masuk) {
    var y = new Float32Array(keluar);
    for (var o = 0; o < keluar; o++) {
      var s = bias ? bias[o] : 0, baris = o * masuk;
      for (var i = 0; i < masuk; i++) s += W[baris + i] * x[i];
      y[o] = s;
    }
    return y;
  }

  var AKTIVASI = {
    tanh: Math.tanh,
    relu: function (v) { return v > 0 ? v : 0; },
    sigmoid: sig
  };

  /* Satu lapis LSTM atas seluruh langkah waktu.
     Kembalikan deret keluaran, supaya bisa menjadi masukan lapis berikutnya. */
  function lapisLSTM(Wih, Whh, bih, bhh, masukan, H) {
    var nf = masukan[0].length;
    var h = new Float32Array(H), c = new Float32Array(H), keluar = [];
    for (var t = 0; t < masukan.length; t++) {
      var gx = linear(Wih, bih, masukan[t], 4 * H, nf);
      var gh = linear(Whh, bhh, h, 4 * H, H);
      for (var k = 0; k < H; k++) {
        var i = sig(gx[k] + gh[k]);
        var f = sig(gx[H + k] + gh[H + k]);
        var g = Math.tanh(gx[2 * H + k] + gh[2 * H + k]);
        var o = sig(gx[3 * H + k] + gh[3 * H + k]);
        c[k] = f * c[k] + i * g;
        h[k] = o * Math.tanh(c[k]);
      }
      keluar.push(Float32Array.from(h));
    }
    return keluar;
  }

  /* deret: 3 langkah x 6 fitur, sudah diskalakan
     statis: n angka, sudah diskalakan
     Menangani berapa pun jumlah lapis (lstm.*_l0, _l1, _l2 ...).
     Dropout antar-lapis tidak berlaku saat inferensi, jadi dilewati. */
  function jalan(m, deret, statis) {
    var H = m.NL, arus = deret, L = 0;
    while (m.b['lstm.weight_ih_l' + L]) {
      arus = lapisLSTM(
        m.b['lstm.weight_ih_l' + L].data, m.b['lstm.weight_hh_l' + L].data,
        m.b['lstm.bias_ih_l' + L].data, m.b['lstm.bias_hh_l' + L].data,
        arus, H);
      L++;
    }
    var h = arus[arus.length - 1];

    var gab = new Float32Array(H + statis.length);
    gab.set(h, 0); gab.set(statis, H);

    var K1 = m.b['kepala.1.weight'], K1b = m.b['kepala.1.bias'].data;
    var K4 = m.b['kepala.4.weight'], K4b = m.b['kepala.4.bias'].data;
    var a = linear(K1.data, K1b, gab, K1.bentuk[0], K1.bentuk[1]);
    var akt = AKTIVASI[m.AF] || Math.tanh;
    for (var q = 0; q < a.length; q++) a[q] = akt(a[q]);
    var z = linear(K4.data, K4b, a, K4.bentuk[0], K4.bentuk[1]);
    return sig(z[0]);
  }

  /* Skalakan lalu jalankan. deretMentah: 3x6 angka; statisMentah: 26 angka,
     null/undefined/NaN diisi median data latih. */
  function prediksi(m, deretMentah, statisMentah) {
    var p = m.penskala;
    var deret = deretMentah.map(function (t) {
      return t.map(function (v, i) {
        return (Number(v) - p.rerata_deret[i]) / p.simpangan_deret[i];
      });
    });
    var statis = statisMentah.map(function (v, i) {
      var x = (v === null || v === undefined || Number.isNaN(Number(v)))
        ? p.median_statis[i] : Number(v);
      return (x - p.rerata_statis[i]) / p.simpangan_statis[i];
    });
    var peluang = jalan(m, deret, statis);
    return { peluang: peluang, ambang: m.ambang, positif: peluang >= m.ambang };
  }

  /* Empat kategori dari ambang operasi — KF-05 pada SKPL v2. */
  function kategori(peluang, tau) {
    if (peluang < 0.5 * tau) return { kunci: 'rendah', label: 'Rendah' };
    if (peluang < tau) return { kunci: 'sedang', label: 'Sedang' };
    if (peluang < tau + (1 - tau) / 2) return { kunci: 'tinggi', label: 'Tinggi' };
    return { kunci: 'sangat', label: 'Sangat tinggi' };
  }

  akar.Mesin = { muatModel: muatModel, prediksi: prediksi, jalan: jalan,
                 lapisLSTM: lapisLSTM, kategori: kategori };
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.App = window.App || {}));
