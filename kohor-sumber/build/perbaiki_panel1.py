"""Menyelaraskan aturan jendela dan umur_awal Panel 1 dengan dataset latih (deret_kelompok_a.py, dataset_v2.py)."""
import sys
for fn in sys.argv[1:]:
    s = open(fn).read()
    rep = [
    ("""        <p class="sub">Jarak antar-penimbangan harus 3 bulan, toleransi ±1 bulan. Seluruh
        umur harus di bawah 24 bulan — di luar itu model menolak, tidak menebak.</p>""",
     """        <p class="sub">Penimbangan pada umur s, s+3, dan s+6 bulan (s = 0, 3, …, 15), masing-masing
        toleransi ±1 bulan dari bulan jadwal; prediksi untuk umur s+9 bulan, paling lambat 24 bulan.
        Di luar jadwal itu model menolak, tidak menebak.</p>"""),
    ("""    [[0, 1], [1, 2]].forEach(function (p) {
      var d = k[p[1]].umur - k[p[0]].umur;
      if (d < 2 || d > 4) g.push(['JENDELA_TIDAK_SESUAI', 'Jarak penimbangan ke-' +
        (p[0] + 1) + ' dan ke-' + (p[1] + 1) + ' adalah ' + d.toFixed(1) +
        ' bulan; yang dibutuhkan 3 bulan (toleransi ±1).']);
    });
    return g;
  }""",
     """    // Jadwal sama dengan dataset latih: s, s+3, s+6 (s = 0, 3, ..., 15), toleransi ±1 bulan.
    var s = jadwal(k);
    if (s > 15) g.push(['DI_LUAR_1000_HPK', 'Penimbangan pertama pada umur ' + k[0].umur.toFixed(1) +
      ' bulan; prediksi akan jatuh sesudah umur 24 bulan.']);
    else for (var t = 0; t < 3; t++) {
      var ideal = s + 3 * t, d = k[t].umur - ideal;
      if (Math.abs(d) > 1) g.push(['JENDELA_TIDAK_SESUAI', 'Penimbangan ke-' + (t + 1) + ' pada umur ' +
        k[t].umur.toFixed(1) + ' bulan; jadwalnya ' + ideal + ' bulan (toleransi ±1).']);
    }
    return g;
  }
  function jadwal(k) { return Math.round(k[0].umur / 3) * 3; }"""),
    ("    nilai.umur_awal = k[0].umur;", "    nilai.umur_awal = jadwal(k);                  // bulan jadwal, sama dengan dataset latih"),
    ("    $('uprd').textContent = (k[2].umur + 3).toFixed(1) + ' bulan';",
     "    $('uprd').textContent = (jadwal(k) + 9) + ' bulan (jadwal ' + jadwal(k) + '–' + (jadwal(k) + 3) + '–' + (jadwal(k) + 6) + ')';"),
    ]
    for a, b in rep:
        assert s.count(a) == 1, (fn, a[:50]); s = s.replace(a, b)
    open(fn.replace('.html', '.baru.html'), 'w').write(s)
    print('ok', fn)
