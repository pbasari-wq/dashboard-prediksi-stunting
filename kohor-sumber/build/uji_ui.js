const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const galat = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('pageerror', e => galat.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) galat.push('console: ' + m.text()); });
  await p.goto('file://' + __dirname + '/kohor-posyandu-mandiri.html');
  await p.screenshot({ path: 'ss_kosong.png' });
  await p.click('#contoh');
  await p.waitForSelector('#vIsi:not([hidden])');
  const kpi = await p.$$eval('.kpi .val', e => e.map(x => x.textContent));
  console.log('KPI', kpi);
  console.log('baris tabel', await p.$$eval('#tb tr.baris', e => e.length));
  await p.screenshot({ path: 'ss_desktop.png' });
  const tinggi = await p.evaluate(() => document.documentElement.scrollHeight);
  console.log('tinggi halaman', tinggi);
  // filter & pilih
  await p.click('button[data-f="atas"]'); console.log('baris perlu perhatian', await p.$$eval('#tb tr.baris', e => e.length));
  await p.click('#atasKeRujuk'); console.log('rujukan', await p.textContent('#nRujuk'));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#unduhRujuk')]);
  const fs = require('fs'); await dl.saveAs('rujukan_uji.csv'); console.log(fs.readFileSync('rujukan_uji.csv', 'utf8').split('\n').slice(0, 3).join(' | '));
  await p.click('button[data-f="tolak"]'); await p.click('#tb tr.baris'); console.log('rincian tolak:', (await p.textContent('#rIsi')).slice(0, 120));
  await p.click('button[data-f="semua"]');
  await p.screenshot({ path: 'ss_desktop2.png', fullPage: true });
  // unggah berkas: penimbangan bulanan + galat
  fs.writeFileSync('bulanan.csv', 'id_anak;jenis_kelamin;umur_bulan;tinggi_cm;berat_kg\n' + [1,2,3,4,5,6,7,8,9,10,11,12,13].map(u => `Bayi-1;P;${u};${50+2*u};${(3+0.5*u).toFixed(1).replace('.',',')}`).join('\n'));
  await p.setInputFiles('#berkas', 'bulanan.csv');
  await p.waitForTimeout(300);
  console.log('bulanan KPI', await p.$$eval('.kpi .val', e => e.map(x => x.textContent)), '|', await p.textContent('#rSub'));
  fs.writeFileSync('salah.csv', 'nama,umur\nX,3\n');
  await p.setInputFiles('#berkas', 'salah.csv'); await p.waitForTimeout(200);
  console.log('galat tampil:', await p.isVisible('#galat'), await p.textContent('#galat'));
  // ponsel
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  m.on('pageerror', e => galat.push('m pageerror: ' + e.message));
  await m.goto('file://' + __dirname + '/kohor-posyandu-mandiri.html'); await m.click('#contoh');
  console.log('ponsel: lebar dokumen', await m.evaluate(() => document.documentElement.scrollWidth));
  await m.screenshot({ path: 'ss_ponsel.png', fullPage: true });
  // gelap
  const d = await b.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' });
  await d.goto('file://' + __dirname + '/kohor-posyandu-mandiri.html'); await d.click('#contoh');
  await d.screenshot({ path: 'ss_gelap.png' });
  console.log('GALAT:', galat.length ? galat : 'tidak ada');
  await b.close();
})();
