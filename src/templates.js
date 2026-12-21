import { computeUsageTotals, createDefaultBerkas, createDefaultUsage, formatRupiah } from './db.js';
import { DEFAULT_SK_TIM_CONFIG } from './seed-data.js';

export const PAPER_PROFILES = {
  A4: { label: 'A4 (210 × 297 mm)', wMm: 210, hMm: 297 },
  F4: { label: 'F4 / Folio (215 × 330 mm)', wMm: 215, hMm: 330 }
};

export const DOC_CATALOG = [
  {
    id: 'paket_lengkap',
    title: 'Paket Lengkap Laporan PIP (Siap Jilid)',
    desc: 'Surat Pemberitahuan Ortu -> Form Penggunaan Dana -> Foto Laporan -> Berkas Pendukung (KTP/KK/Akta) (+ opsional SK Penerima).',
    recPaper: 'F4',
    recOrient: 'portrait',
    recReason: 'Kertas F4 Portrait (215×330 mm) memberi ruang lega untuk Surat Pemberitahuan + slip potong serta Berkas Pendukung 1 halaman tanpa mengecilkan teks.',
    scope: 'student'
  },
  {
    id: 'surat_keterangan',
    title: 'Surat Keterangan Penerima PIP',
    desc: 'Surat resmi keterangan penerima PIP untuk persyaratan pembukaan rekening / pencairan di BRI Unit Gondang.',
    recPaper: 'A4',
    recOrient: 'portrait',
    recReason: 'A4 Portrait (210×297 mm) paling presisi untuk surat resmi 1 halaman dengan kop dinas, tabel identitas, dan stempel Plt. Kepala Sekolah.',
    scope: 'student'
  },
  {
    id: 'surat_pemberitahuan',
    title: 'Surat Pemberitahuan Kepada Ortu (+ Slip Potong)',
    desc: 'Surat pemberitahuan wali murid, rincian rekening/VA/tahap, infografik pemanfaatan dana, dan slip potong pengembalian.',
    recPaper: 'F4',
    recOrient: 'portrait',
    recReason: 'F4 Portrait (330 mm) disarankan agar infografik pemanfaatan dan slip potong bawah muat utuh dalam 1 lembar.',
    scope: 'student'
  },
  {
    id: 'form_dana_berkas',
    title: 'Form Penggunaan Dana + Foto + Berkas Pendukung',
    desc: 'Form isian pemasukan & pengeluaran dana PIP dengan foto laporan dan berkas KTP/KK/Akta melekat tepat di bawahnya.',
    recPaper: 'F4',
    recOrient: 'portrait',
    recReason: 'F4 Portrait memberi jarak baca nyaman untuk rincian belanja, 4 foto dokumentasi, dan berkas KTP/KK/Akta 1 halaman.',
    scope: 'student'
  },
  {
    id: 'form_dana_saja',
    title: 'Form Isian Penggunaan Dana PIP Saja',
    desc: 'Lampiran pembukuan pemasukan & pengeluaran dana PIP + tanda tangan wali murid (tanpa foto/berkas).',
    recPaper: 'A4',
    recOrient: 'portrait',
    recReason: 'A4 Portrait pas 1 halaman untuk formulir pembukuan pemasukan dan pengeluaran siswa.',
    scope: 'student'
  },
  {
    id: 'foto_laporan_saja',
    title: 'Lembar Foto Laporan (4 Slot Otomatis)',
    desc: 'Foto ananda pegang uang + ATM/tabungan, struk penarikan, nota pembelian, dan foto barang.',
    recPaper: 'A4',
    recOrient: 'portrait',
    recReason: 'A4 Portrait menghasilkan grid foto 2×2 yang proporsional.',
    scope: 'student'
  },
  {
    id: 'berkas_pendukung_saja',
    title: 'Berkas Pendukung (KTP Bpk/Ibu, KK, Akta)',
    desc: 'Fotokopi KTP Bapak & Ibu (atas-bawah), KK, dan Akta Lahir dalam 1 halaman gabung atau terpisah.',
    recPaper: 'F4',
    recOrient: 'portrait',
    recReason: 'F4 Portrait (330 mm) paling ideal saat menyatukan KTP Bapak-Ibu atas-bawah + KK + Akta dalam 1 halaman agar NIK/nama tetap tajam.',
    scope: 'student'
  },
  {
    id: 'sk_nominasi_aktivasi',
    title: 'SK Nominasi: Surat Keterangan Aktivasi & Tanda Terima',
    desc: 'Surat Keterangan Aktivasi Rekening SimPel PIP + Surat Tanda Terima dokumen bank sesuai sheet SK NOM.',
    recPaper: 'F4',
    recOrient: 'portrait',
    recReason: 'F4 Portrait menampung Surat Aktivasi dan Surat Tanda Terima Bank secara leluasa.',
    scope: 'nominasi'
  },
  {
    id: 'nominasi_kolektif',
    title: 'Daftar SK Nominasi Kolektif (Semua Siswa Nominasi)',
    desc: 'Tabel rekap seluruh siswa SK Nominasi lengkap dengan No Rekening, Virtual Account, SK, dan catatan aktivasi.',
    recPaper: 'F4',
    recOrient: 'landscape',
    recReason: 'F4 Landscape (330×215 mm) wajib dipilih agar kolom SK, Rekening, dan VA terbaca jelas tanpa mengecilkan huruf.',
    scope: 'global'
  },
  {
    id: 'daftar_penerima_kolektif',
    title: 'Daftar Penerima PIP Kolektif (55 Siswa)',
    desc: 'Tabel daftar penerima PIP lengkap sesuai format SK PIP SMP 2026 & catatan kelengkapan berkas.',
    recPaper: 'F4',
    recOrient: 'landscape',
    recReason: 'F4 Landscape (330×215 mm) mencegah pemotongan kolom dan zoom cetak mengecil seperti di Excel lama.',
    scope: 'global'
  },
  {
    id: 'rekap_nota',
    title: 'Rekap Nota & Saldo Pemanfaatan Dana',
    desc: 'Ringkasan seluruh penerima: Dana Cair, Uang Saku, Total Belanja, Sisa Saldo, dan status berkas.',
    recPaper: 'A4',
    recOrient: 'landscape',
    recReason: 'A4 Landscape memberikan ruang lebar untuk kolom angka rupiah & status kelengkapan.',
    scope: 'global'
  },
  {
    id: 'surat_pernyataan',
    title: 'Surat Pernyataan Orang Tua (Struk / Nota)',
    desc: 'Surat pernyataan keabsahan pencairan/penggunaan dana apabila struk atau nota hilang/tidak lengkap.',
    recPaper: 'A4',
    recOrient: 'portrait',
    recReason: 'A4 Portrait pas untuk surat pernyataan 1 halaman.',
    scope: 'student'
  },
  {
    id: 'alih_wali',
    title: 'Surat Keterangan Pindah / Alih Wali',
    desc: 'Surat kuasa alih wali pencairan/pengurusan ATM apabila orang tua kandung berhalangan.',
    recPaper: 'A4',
    recOrient: 'portrait',
    recReason: 'A4 Portrait sesuai standar surat dinas sekolah 1 halaman.',
    scope: 'wali'
  },
  {
    id: 'cover_label',
    title: 'Cover Laporan & Label Map Dokumen',
    desc: 'Halaman sampul bundel laporan PIP beserta 5 label ordner/map siap gunting.',
    recPaper: 'A4',
    recOrient: 'portrait',
    recReason: 'A4 Portrait pas untuk sampul jilid map/ordner.',
    scope: 'global'
  },
  {
    id: 'sk_tim',
    title: 'SK Tim Pengelola PIP & Tugas Tim',
    desc: 'Keputusan Kepala Sekolah tentang Susunan & Tugas Tim Pengelola GNOTA Mandiri dan PIP.',
    recPaper: 'A4',
    recOrient: 'portrait',
    recReason: 'A4 Portrait menghasilkan 3 halaman resmi SK Tim + Lampiran 1 & 2.',
    scope: 'global'
  },
  {
    id: 'instrumen_monev',
    title: 'Instrumen Monev & Panduan Temuan Pusat',
    desc: 'Formulir Monitoring & Evaluasi PIP serta daftar larangan Temuan Tim PIP Pusat.',
    recPaper: 'A4',
    recOrient: 'portrait',
    recReason: 'A4 Portrait nyaman diisi petugas monitoring dinas.',
    scope: 'global'
  }
];

export function getDocMeta(jenis) {
  return DOC_CATALOG.find((d) => d.id === jenis) || DOC_CATALOG[0];
}

export function getPageDimensions(paper = 'A4', orientation = 'portrait') {
  const base = PAPER_PROFILES[paper] || PAPER_PROFILES.A4;
  if (orientation === 'landscape') {
    return { widthMm: base.hMm, heightMm: base.wMm };
  }
  return { widthMm: base.wMm, heightMm: base.hMm };
}

export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PRINT_DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const PRINT_MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export function formatPrintFooterParts(date = new Date()) {
  const dt = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const year = dt.getFullYear();
  const dayName = PRINT_DAYS_ID[dt.getDay()] || '';
  const dd = String(dt.getDate()).padStart(2, '0');
  const monthName = PRINT_MONTHS_ID[dt.getMonth()] || '';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return {
    leftText: 'SIM-PIP SMPN 1 Gondang by Ilyas Auliya Alqarany @' + year,
    rightText: dayName + ', ' + dd + ' ' + monthName + ' ' + year + ', ' + hh + ':' + mm + ' WIB'
  };
}

function pageWrap(innerHtml, opts = {}) {
  const paper = opts.paper || 'A4';
  const orientation = opts.orientation || 'portrait';
  const scale = Number(opts.scale) || 100;
  const dims = getPageDimensions(paper, orientation);
  const scaleRatio = Math.max(0.75, Math.min(1.1, scale / 100));
  const extraClass = opts.pageClass ? ' ' + opts.pageClass : '';
  const footerMeta = formatPrintFooterParts(new Date());

  return [
    '<section class="sheet-page', extraClass, '" data-paper="', esc(paper), '" data-orient="', esc(orientation), '" ',
    'style="width:', dims.widthMm, 'mm; min-height:', dims.heightMm, 'mm; --print-scale:', scaleRatio, ';">',
    '<div class="sheet-inner" style="zoom:', scaleRatio, ';">',
    innerHtml,
    '</div>',
    '<footer class="sheet-footer">',
    '  <span class="sheet-footer-left">', esc(footerMeta.leftText), '</span>',
    '  <span class="sheet-footer-right">', esc(footerMeta.rightText), '</span>',
    '</footer>',
    '</section>'
  ].join('');
}

function renderKopSurat(profil, compact = false) {
  const logoKabSrc = profil.logoKabDataUrl || './assets/img/logo-mojokerto.png';
  const logoSmpSrc = profil.logoSekolahDataUrl || './assets/img/logo-smpn1.png';
  return [
    '<div class="kop-surat', compact ? ' kop-compact' : '', '">',
    '  <div class="kop-logo"><img src="', logoKabSrc, '" alt="Logo Kab. Mojokerto"></div>',
    '  <div class="kop-text">',
    '    <div class="kop-pemkab">', esc(profil.pemerintahKab || 'PEMERINTAH KABUPATEN MOJOKERTO'), '</div>',
    '    <div class="kop-dinas">', esc(profil.dinas || 'DINAS PENDIDIKAN'), '</div>',
    '    <div class="kop-sekolah">', esc(profil.namaSekolah || 'SMP NEGERI 1 GONDANG'), '</div>',
    '    <div class="kop-addr">', esc(profil.alamat), ' Telp. ', esc(profil.telepon), '</div>',
    '    <div class="kop-addr">Email : ', esc(profil.email), ' &nbsp;|&nbsp; Fb : ', esc(profil.facebook), '</div>',
    '    <div class="kop-ids">NPSN. ', esc(profil.npsn), ' &nbsp;&nbsp;&nbsp; NSS. ', esc(profil.nss), ' &nbsp;&nbsp;&nbsp; NIS. ', esc(profil.nis), '</div>',
    '  </div>',
    '  <div class="kop-logo"><img src="', logoSmpSrc, '" alt="Logo SMPN 1 Gondang"></div>',
    '</div>'
  ].join('');
}

function renderTtdBlock(profil, tanggalText, opts = {}, useDefinitif = false) {
  const namaKepsek = useDefinitif ? (profil.kepalaDefinitif || profil.kepalaSekolah) : profil.kepalaSekolah;
  const nipKepsek = useDefinitif ? (profil.nipDefinitif || profil.nipKepalaSekolah) : profil.nipKepalaSekolah;
  const jabatan = useDefinitif ? 'Kepala SMPN 1 Gondang,' : (profil.jabatanSingkat || 'Plt. Kepala SMPN 1 Gondang,');
  const stempelSrc = profil.stempelTtdDataUrl || './assets/img/stempel-ttd.png';
  const stampHtml = opts.includeStamp !== false
    ? '<img class="stempel-overlay" src="' + stempelSrc + '" alt="Stempel & TTD">'
    : '';

  return [
    '<div class="ttd-wrap">',
    '  <div class="ttd-box">',
    '    <div class="ttd-tgl">', esc(tanggalText || profil.tglSuratKet), '</div>',
    '    <div class="ttd-jab">', esc(jabatan), '</div>',
    '    <div class="ttd-space">', stampHtml, '</div>',
    '    <div class="ttd-nama">', esc(namaKepsek), '</div>',
    '    <div class="ttd-nip">', esc(nipKepsek), '</div>',
    '  </div>',
    '</div>'
  ].join('');
}

function renderKeyValueRows(rows) {
  return rows
    .map(
      ([label, value, bold]) =>
        '<tr><td class="kv-label">' +
        esc(label) +
        '</td><td class="kv-sep">:</td><td class="kv-val' +
        (bold ? ' fw-bold' : '') +
        '">' +
        esc(value || '-') +
        '</td></tr>'
    )
    .join('');
}

// 1. SURAT KETERANGAN PENERIMA PIP
export function renderSuratKeterangan(student, profil, opts = {}) {
  const ttl = [student.tempatLahir, student.tanggalLahir].filter(Boolean).join(', ');
  const waliSignGapHtml =
    berkas && berkas.ttdWali
      ? '<div class="wali-sign-gap has-ttd"><img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid"></div>'
      : '<div class="wali-sign-gap"></div>';

  const html = [
    renderKopSurat(profil),
    '<div class="doc-title-block">',
    '  <div class="doc-title">SURAT KETERANGAN</div>',
    '  <div class="doc-nomor">', esc(profil.noSuratKet), '</div>',
    '</div>',
    '<p class="doc-para">Yang bertanda tangan di bawah ini :</p>',
    '<table class="kv-table kv-indent">',
    renderKeyValueRows([
      ['Nama', profil.kepalaSekolah, true],
      ['NIP', String(profil.nipKepalaSekolah || '').replace(/^NIP\.?\s*/i, '')],
      ['Jabatan', profil.jabatanKepala]
    ]),
    '</table>',
    '<p class="doc-para doc-justify">',
    'Dengan ini menerangkan dengan sebenarnya bahwa nama di bawah ini adalah benar-benar siswa ',
    esc(profil.namaSekolah), ' Kabupaten Mojokerto pada Tahun Ajaran ', esc(profil.tahunPelajaran),
    ', dan anak tersebut <strong>TERCATAT DALAM SK PENERIMA PIP NOMOR : ', esc(student.nomorSk),
    '</strong>, Semester ', esc(student.semesterId), ', Tertanggal ', esc(student.tanggalSk), '.',
    '</p>',
    '<table class="kv-table kv-indent kv-dense">',
    renderKeyValueRows([
      ['Nomor Urut', String(student.noUrut), true],
      ['Nama', student.namaPd, true],
      ['Peserta Didik_ID', student.pesertaDidikId],
      ['Tempat / Tgl Lahir', ttl],
      ['NISN / NIK', `${student.nisn || '-'} / ${student.nik || '-'}`],
      ['Kelas / Rombel', `${student.kelas || '-'} / ${student.rombel || '-'}`],
      ['Nama Ayah', student.namaAyah || '-'],
      ['Nama Ibu Kandung', student.namaIbuKandung || '-'],
      ['No. Virtual Account', student.virtualAcc || '-'],
      ['No. Rekening', student.noRekening || '-', true],
      ['Nominal (Rp)', formatRupiah(student.nominal), true],
      ['Tahap', student.tahapId || '-'],
      ['No. SK Tahap', student.nomorSk || '-'],
      ['Tanggal SK Tahap', student.tanggalSk || '-'],
      ['Semester', student.semesterId || '-'],
      ['Nama Rekening', student.namaRekening || student.namaPd],
      ['No. KIP / KKS / KPS', [student.noKip, student.noKks, student.noKps].filter(Boolean).join(' / ') || '-'],
      ['Keterangan', student.keteranganPencairan || '-'],
      ['Pengusul', student.namaPengusul || 'sekolah']
    ]),
    '</table>',
    '<p class="doc-para doc-justify">',
    'Demikian Surat Keterangan ini dibuat untuk persyaratan Pembukaan Rekening / Pencairan penerimaan PIP, dan dapat dipergunakan seperlunya.',
    '</p>',
    renderTtdBlock(profil, profil.tglSuratKet, opts)
  ].join('');
  return pageWrap(html, opts);
}

// 2. SURAT PEMBERITAHUAN KEPADA ORANG TUA (+ BANNER + SLIP POTONG)
export function renderSuratPemberitahuan(student, profil, opts = {}) {
  const ttl = [student.tempatLahir, student.tanggalLahir].filter(Boolean).join(', ');
  const statusLabel = /aktivasi/i.test(student.keteranganPencairan) ? 'Penerima Aktivasi Rekening PIP' : 'Penerima PIP';
  const waliSignGapHtml =
    berkas && berkas.ttdWali
      ? '<div class="wali-sign-gap has-ttd"><img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid"></div>'
      : '<div class="wali-sign-gap"></div>';

  const html = [
    renderKopSurat(profil, true),
    '<div class="doc-title-block compact">',
    '  <div class="doc-title">SURAT PEMBERITAHUAN - KOORDINASI PENERIMA PIP</div>',
    '  <div class="doc-nomor">', esc(profil.noSuratPemberitahuan || profil.noSuratKet), '</div>',
    '</div>',
    '<div class="po-meta-row">',
    '  <div class="po-yth">',
    '    <div>Yth. Bapak/Ibu Wali Murid dari</div>',
    '    <div class="fw-bold">Ananda ---- ', esc(student.namaPd), ' ---- ', esc(student.rombel), '</div>',
    '    <div>di Tempat</div>',
    '  </div>',
    '  <div class="po-urut-badge">No. Urut: <strong>', esc(student.noUrut), '</strong></div>',
    '</div>',
    '<p class="doc-para doc-justify compact-p">',
    'Dengan ini Pengelola PIP ', esc(profil.namaSekolah), ' memberitahukan kepada Bapak/Ibu Wali Murid bahwa Ananda tersebut di bawah ini adalah benar-benar siswa ',
    esc(profil.namaSekolah), ' Tahun Ajaran ', esc(profil.tahunPelajaran), ', dan tercatat sebagai <strong>', esc(statusLabel),
    '</strong> dengan SK Nomor : ', esc(student.nomorSk), ', Semester ', esc(student.semesterId), ', Tertanggal ', esc(student.tanggalSk), '.',
    '</p>',
    '<div class="po-grid">',
    '  <table class="kv-table kv-ultra-compact">',
    renderKeyValueRows([
      ['Nama Siswa', student.namaPd, true],
      ['Tempat / Tgl Lahir', ttl],
      ['Kelas / Rombel', `${student.kelas} / ${student.rombel}`],
      ['Nama Ayah / Ibu', `${student.namaAyah || '-'} / ${student.namaIbuKandung || '-'}`],
      ['No. Virtual Account', student.virtualAcc || '-'],
      ['No. Rekening', student.noRekening || '-', true],
      ['Nama Rekening', student.namaRekening || student.namaPd],
      ['Nama Uker Bank', profil.namaBankUker || 'BRI UNIT GONDANG'],
      ['Tahap / SK', `Tahap ${student.tahapId} (${student.nomorSk})`],
      ['Nominal (Rp)', formatRupiah(student.nominal), true],
      ['Keterangan', student.keteranganPencairan || '-']
    ]),
    '  </table>',
    '  <div class="po-side-info">',
    '    <div class="side-box">',
    '      <div class="side-box-title">Info Tahap &amp; Pengusul</div>',
    '      <div><strong>Pengusul:</strong> ', esc(student.namaPengusul || 'sekolah'), '</div>',
    '      <div><strong>Ket. Tahap:</strong> ', esc(student.tahapKeterangan || '-'), '</div>',
    '    </div>',
    '    <div class="side-box nb-box">',
    '      <div class="side-box-title">NB PENTING :</div>',
    '      <div>1. ATM &amp; Buku Tabungan disimpan, jangan sampai hilang!</div>',
    '      <div>2. Mohon membuat laporan pembukuan pemanfaatan dana PIP (format terlampir) rangkap 2 dan dikembalikan ke sekolah dilampiri:</div>',
    '      <div>&bull; Foto ananda pegang uang &amp; struk pencairan + ATM</div>',
    '      <div>&bull; Foto nota &amp; barang kebutuhan sekolah</div>',
    '      <div>&bull; FK Akta Lahir, FK KTP Bapak/Ibu (atas bawah 1 halaman), FK KK</div>',
    '      <div style="margin-top:3px; color:#991b1b;"><strong>Syarat Foto Upload:</strong> Seluruh foto yang dikirim wajib <strong>FOKUS/JELAS, LURUS PRESISI, TIDAK BOLEH MIRING/TERBALIK</strong>, dan tidak terpotong.</div>',
    '    </div>',
    '  </div>',
    '</div>',
    '<p class="doc-para doc-justify compact-p">',
    'Demikian pemberitahuan kami dan dapat dijadikan sebagai bukti koordinasi juga laporan dari sekolah kepada Bapak/Ibu Wali Murid penerima Program Indonesia Pintar (PIP). Selanjutnya mohon dana PIP dipergunakan sesuai <strong>PERSEJEN No. 10 Tahun 2025</strong>.',
    '</p>',
    renderTtdBlock(profil, profil.tglSuratPemberitahuan || profil.tglSuratKet, opts),
    '<div class="banner-box"><img src="./assets/img/banner-pemanfaatan.png" alt="Panduan Pemanfaatan Dana PIP"></div>',
    '<div class="slip-cut-line"><span>&mdash;&mdash; Potong dan kembalikan ke sekolah &mdash;&mdash;</span></div>',
    '<div class="slip-box">',
    '  <div class="slip-header"><span>TANDA TERIMA PEMBERITAHUAN WALI MURID</span><span>No. Urut: <strong>', esc(student.noUrut), '</strong> | No. HP: .............................</span></div>',
    '  <div class="slip-body">',
    '    Yang bertanda tangan di bawah ini saya: <strong>........................................</strong> (Wali Murid dari <strong>', esc(student.namaPd), '</strong> / <strong>', esc(student.rombel), '</strong>), ',
    '    telah mengetahui bahwa anak saya menerima buku tabungan / dana PIP tahun ', esc(String(profil.tahunPelajaran).slice(0, 4)), ' sejumlah <strong>', formatRupiah(student.nominal), '</strong>, dan dana tersebut kami pastikan untuk memenuhi kebutuhan sekolah.',
    '  </div>',
    '  <div class="slip-sign">',
    '    <span>Mohon diserahkan ke ', esc(profil.petugasPenyerahan || 'Tim PIP SMPN 1 Gondang'), '</span>',
    '    <span>Mojokerto, .................. 2026 &nbsp;&nbsp;&nbsp;&nbsp; Wali Murid: ( ................................. )</span>',
    '  </div>',
    '</div>'
  ].join('');
  return pageWrap(html, opts);
}

// 3. FORM ISIAN PENGGUNAAN DANA PIP
export function renderFormPenggunaanDana(student, usageInput, profil, opts = {}, berkasInput = null) {
  const usage = usageInput || createDefaultUsage(student);
  const berkas = berkasInput || opts.berkas || null;
  const totals = computeUsageTotals(usage, student.nominal);
  const items = Array.isArray(usage.items) ? usage.items : [];

  // Build expenditure rows: row 1 is always Uang Saku + input items + padded blank rows up to 8 rows total
  const expRows = [];
  expRows.push({
    no: 1,
    tanggal: usage.tanggalCairAktual || '...................',
    uraian: 'Uang saku Harian (maksimal Rp 200.000,00)',
    jumlah: totals.saku > 0 ? formatRupiah(totals.saku) : '.......................',
    nota: 'Ya'
  });

  items.forEach((it, idx) => {
    expRows.push({
      no: idx + 2,
      tanggal: it.tanggal || '...................',
      uraian: it.uraian || '.....................................................',
      jumlah: Number(it.jumlah) > 0 ? formatRupiah(it.jumlah) : '.......................',
      nota: Number(it.jumlah) > 0 ? (it.adaNota === false ? 'Tanpa Nota' : 'Ada Nota') : '-'
    });
  });

  while (expRows.length < 8) {
    expRows.push({
      no: expRows.length + 1,
      tanggal: '...................',
      uraian: '',
      jumlah: '',
      nota: ''
    });
  }

  const expRowsHtml = expRows
    .map(
      (r) =>
        '<tr>' +
        '<td class="ta-center">' + r.no + '</td>' +
        '<td class="ta-center">' + esc(r.tanggal) + '</td>' +
        '<td>' + esc(r.uraian) + '</td>' +
        '<td class="ta-right fw-mono">' + esc(r.jumlah) + '</td>' +
        '<td class="ta-center small-note">' + esc(r.nota) + '</td>' +
        '</tr>'
    )
    .join('');

  const waliSignGapHtml =
    berkas && berkas.ttdWali
      ? '<div class="wali-sign-gap has-ttd"><img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid"></div>'
      : '<div class="wali-sign-gap"></div>';

  const html = [
    '<div class="form-lap-header">',
    '  <div class="doc-title">LAMPIRAN PEMBUKUAN PEMASUKAN DAN PENGELUARAN</div>',
    '  <div class="doc-subtitle">DANA PIP TAHUN AJARAN ', esc(profil.tahunPelajaran), ' &bull; Semester ', esc(student.semesterId || '20261'), '</div>',
    '  <div class="form-badge-row"><span>Kode: ', esc(usage.kodeLaporan || '-'), '</span><span>No. Urut: <strong>', esc(student.noUrut), '</strong></span></div>',
    '</div>',
    '<table class="kv-table kv-compact form-ident-table">',
    renderKeyValueRows([
      ['Nama Sekolah / Lembaga', profil.namaSekolah, true],
      ['Alamat', 'Jalan Raya Karangkuten - Gondang - Mojokerto'],
      ['Nama Penerima Bantuan', student.namaPd, true],
      ['Nomor Rekening', student.noRekening || '-', true],
      ['Tahap / Virtual Acc', `Tahap ${student.tahapId || '-'} / ${student.virtualAcc || '-'}`],
      ['Kelas / Rombel', `${student.kelas || '-'} / ${student.rombel || '-'}`]
    ]),
    '</table>',
    '<div class="section-heading">A. Pemasukan (Penerima Dana PIP)</div>',
    '<table class="grid-table">',
    '  <thead><tr><th style="width:7%;">NO</th><th style="width:17%;">TANGGAL</th><th style="width:24%;">URAIAN PEMASUKAN</th><th style="width:18%;">JUMLAH (Rp)</th><th style="width:34%;">KETERANGAN</th></tr></thead>',
    '  <tbody>',
    '    <tr>',
    '      <td class="ta-center">1.</td>',
    '      <td class="ta-center">', esc(usage.tanggalCairAktual || '..................'), '</td>',
    '      <td>Pencairan Dana PIP</td>',
    '      <td class="ta-right fw-bold">', formatRupiah(totals.cair), '</td>',
    '      <td>Sesuai SK PIP No. ', esc(student.nomorSk), ', Semester ', esc(student.semesterId), ', Tertanggal ', esc(student.tanggalSk), '.</td>',
    '    </tr>',
    '    <tr class="total-row">',
    '      <td colspan="3" class="ta-right fw-bold">TOTAL PEMASUKAN</td>',
    '      <td class="ta-right fw-bold">', formatRupiah(totals.cair), '</td>',
    '      <td></td>',
    '    </tr>',
    '  </tbody>',
    '</table>',
    '<div class="section-heading">B. Pengeluaran (Penggunaan Dana PIP)</div>',
    '<table class="grid-table">',
    '  <thead><tr><th style="width:7%;">NO</th><th style="width:17%;">TANGGAL</th><th style="width:45%;">URAIAN PENGELUARAN</th><th style="width:19%;">JUMLAH (Rp)</th><th style="width:12%;">BUKTI</th></tr></thead>',
    '  <tbody>',
    expRowsHtml,
    '    <tr class="total-row">',
    '      <td colspan="3" class="ta-right fw-bold">TOTAL PENGELUARAN</td>',
    '      <td class="ta-right fw-bold">', formatRupiah(totals.totalPengeluaran), '</td>',
    '      <td></td>',
    '    </tr>',
    '    <tr class="saldo-row">',
    '      <td colspan="3" class="ta-right fw-bold">SISA SALDO (DANA CAIR - PENGELUARAN)</td>',
    '      <td class="ta-right fw-bold">', formatRupiah(totals.sisaSaldo), '</td>',
    '      <td></td>',
    '    </tr>',
    '  </tbody>',
    '</table>',
    '<div class="form-bottom-grid">',
    '  <div class="lampiran-checklist">',
    '    <div class="fw-bold">Laporan dibuat rangkap 2</div>',
    '    <div class="fw-bold">LAMPIRAN : (Melekat di halaman bawah form)</div>',
    '    <div>1. Foto ananda pegang uang &amp; Struk Pencairan + ATM</div>',
    '    <div>2. Foto Nota dan barang pembelian kebutuhan sekolah</div>',
    '    <div>3. Foto kopi KTP BAPAK &amp; IBU (ATAS BAWAH, 1 HALAMAN)</div>',
    '    <div>4. Foto kopi KK &amp; Foto kopi AKTA LAHIR</div>',
    '  </div>',
    '  <div class="wali-sign-box">',
    '    <div>', esc(usage.tanggalLaporan || 'Mojokerto, .................... 2026'), '</div>',
    '    <div>Mengetahui,</div>',
    '    <div>Wali Murid,</div>',
    waliSignGapHtml,
    '    <div class="fw-bold">(', esc(usage.namaWaliPenandatangan || '........................................'), ')</div>',
    '  </div>',
    '</div>'
  ].join('');
  return pageWrap(html, opts);
}

// 4. FOTO LAPORAN OTOMATIS MENEMPEL
export function renderFotoLaporan(student, berkasInput, opts = {}) {
  const b = berkasInput || createDefaultBerkas(student.id);
  const slots = [
    { key: 'fotoPegangUang', title: '1. FOTO ANANDA PEGANG UANG + ATM / TABUNGAN', hint: 'Wajah siswa, uang PIP, & buku tabungan/ATM terlihat jelas' },
    { key: 'fotoStruk', title: '2. FOTO BUKTI PENARIKAN (STRUK ATM / BANK)', hint: 'Struk penarikan BRI atau bukti transaksi buku tabungan' },
    { key: 'fotoNota', title: '3. FOTO NOTA PEMBELIAN KEBUTUHAN SEKOLAH', hint: 'Nota pembelian resmi (sepatu hitam / tas / seragam / ATK)' },
    { key: 'fotoBarang', title: '4. FOTO BARANG YANG DIBELI', hint: 'Barang kebutuhan sekolah yang dibeli sesuai nota' }
  ];

  const cardsHtml = slots
    .map((s) => {
      const src = b[s.key];
      const body = src
        ? '<img src="' + src + '" alt="' + esc(s.title) + '">'
        : '<div class="photo-empty"><span>Belum ada foto diunggah</span><small>' + esc(s.hint) + '</small></div>';
      return (
        '<div class="photo-slot">' +
        '  <div class="photo-slot-title">' + esc(s.title) + '</div>' +
        '  <div class="photo-slot-frame">' + body + '</div>' +
        '</div>'
      );
    })
    .join('');

  const waliSignGapHtml =
    berkas && berkas.ttdWali
      ? '<div class="wali-sign-gap has-ttd"><img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid"></div>'
      : '<div class="wali-sign-gap"></div>';

  const html = [
    '<div class="attach-header">',
    '  <div>',
    '    <div class="attach-title">LAMPIRAN FOTO DOKUMENTASI LAPORAN PIP</div>',
    '    <div class="attach-sub">Otomatis melekat di bawah Form Penggunaan Dana PIP</div>',
    '  </div>',
    '  <div class="attach-student">',
    '    <div><strong>No. Urut ', esc(student.noUrut), '</strong> &bull; ', esc(student.rombel), '</div>',
    '    <div>', esc(student.namaPd), '</div>',
    '  </div>',
    '</div>',
    '<div class="photo-grid-2x2">',
    cardsHtml,
    '</div>'
  ].join('');
  return pageWrap(html, opts);
}

// 5. BERKAS PENDUKUNG (KTP BAPAK & IBU ATAS-BAWAH + KK + AKTA)
export function renderBerkasPendukung(student, berkasInput, opts = {}) {
  const b = berkasInput || createDefaultBerkas(student.id);
  const mode = opts.modeBerkas || b.modeBerkas || 'satuhalaman';

  const imgBox = (src, label, placeholder) => {
    const body = src
      ? '<img src="' + src + '" alt="' + esc(label) + '">'
      : '<div class="doc-empty"><span>' + esc(placeholder) + '</span></div>';
    return (
      '<div class="berkas-box">' +
      '  <div class="berkas-box-label">' + esc(label) + '</div>' +
      '  <div class="berkas-box-frame">' + body + '</div>' +
      '</div>'
    );
  };

  const header = [
    '<div class="attach-header">',
    '  <div>',
    '    <div class="attach-title">BERKAS PENDUKUNG LAPORAN PIP</div>',
    '    <div class="attach-sub">1. FK KTP Bapak/Ibu (Atas-Bawah) &bull; 2. FK KK &bull; 3. FK Akta Lahir</div>',
    '  </div>',
    '  <div class="attach-student">',
    '    <div><strong>No. Urut ', esc(student.noUrut), '</strong> &bull; ', esc(student.rombel), '</div>',
    '    <div>', esc(student.namaPd), ' (NISN: ', esc(student.nisn), ')</div>',
    '  </div>',
    '</div>'
  ].join('');

  if (mode === 'terpisah') {
    const page1 = [
      header,
      '<div class="berkas-stack-ktp">',
      imgBox(b.ktpBapak, '1A. FOTOKOPI KTP BAPAK / WALI', 'Slot KTP Bapak (Belum diunggah)'),
      imgBox(b.ktpIbu, '1B. FOTOKOPI KTP IBU / WALI', 'Slot KTP Ibu (Belum diunggah)'),
      '</div>'
    ].join('');
    const page2 = [
      header,
      '<div class="berkas-full-single">',
      imgBox(b.kartuKeluarga, '2. FOTOKOPI KARTU KELUARGA (KK)', 'Slot Kartu Keluarga (Belum diunggah)'),
      '</div>'
    ].join('');
    const page3 = [
      header,
      '<div class="berkas-full-single">',
      imgBox(b.aktaLahir, '3. FOTOKOPI AKTA KELAHIRAN', 'Slot Akta Lahir (Belum diunggah)'),
      '</div>'
    ].join('');
    return pageWrap(page1, opts) + pageWrap(page2, opts) + pageWrap(page3, opts);
  }

  // Mode 1 Halaman Gabung: KTP Bapak & Ibu (Atas-Bawah di Kiri) + KK (Kanan Atas) + Akta Lahir (Bawah Lebar)
  const combined = [
    header,
    '<div class="berkas-onepage-grid">',
    '  <div class="berkas-top-row">',
    '    <div class="berkas-ktp-col">',
    imgBox(b.ktpBapak, '1A. FK KTP BAPAK', 'KTP Bapak'),
    imgBox(b.ktpIbu, '1B. FK KTP IBU', 'KTP Ibu'),
    '    </div>',
    '    <div class="berkas-kk-col">',
    imgBox(b.kartuKeluarga, '2. FOTOKOPI KARTU KELUARGA (KK)', 'Kartu Keluarga (KK)'),
    '    </div>',
    '  </div>',
    '  <div class="berkas-akta-row">',
    imgBox(b.aktaLahir, '3. FOTOKOPI AKTA KELAHIRAN SISWA', 'Akta Kelahiran Siswa'),
    '  </div>',
    '</div>'
  ].join('');

  return pageWrap(combined, opts);
}

// 6. PAKET GABUNGAN
export function renderFormDanaPlusBerkas(student, usage, berkas, profil, opts = {}) {
  return (
    renderFormPenggunaanDana(student, usage, profil, opts, berkas) +
    renderFotoLaporan(student, berkas, opts) +
    renderBerkasPendukung(student, berkas, opts)
  );
}

export function renderPaketLengkap(student, usage, berkas, profil, opts = {}) {
  const parts = [];
  if (opts.includeSk !== false) {
    parts.push(renderSuratKeterangan(student, profil, opts));
  }
  parts.push(renderSuratPemberitahuan(student, profil, opts));
  parts.push(renderFormPenggunaanDana(student, usage, profil, opts, berkas));
  parts.push(renderFotoLaporan(student, berkas, opts));
  parts.push(renderBerkasPendukung(student, berkas, opts));
  return parts.join('');
}

// 7. SK NOMINASI - SURAT KETERANGAN AKTIVASI & TANDA TERIMA
export function renderSkNominasiAktivasi(nomStudent, totalNominasi, profil, opts = {}) {
  const waliSignGapHtml =
    berkas && berkas.ttdWali
      ? '<div class="wali-sign-gap has-ttd"><img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid"></div>'
      : '<div class="wali-sign-gap"></div>';

  const html = [
    renderKopSurat(profil, true),
    '<div class="doc-title-block compact">',
    '  <div class="doc-title">SURAT KETERANGAN AKTIVASI REKENING SIMPEL PIP</div>',
    '  <div class="doc-nomor">', esc(profil.noSuratNom || 'NOMOR : 420/496/416-101.47/2025'), '</div>',
    '</div>',
    '<p class="doc-para compact-p">Yang bertandatangan di bawah ini :</p>',
    '<table class="kv-table kv-indent kv-ultra-compact">',
    renderKeyValueRows([
      ['Nama', profil.kepalaSekolah, true],
      ['NIP', String(profil.nipKepalaSekolah || '').replace(/^NIP\.?\s*/i, '')],
      ['Jabatan', profil.jabatanKepala],
      ['Satuan Pendidikan', profil.nomenklatur]
    ]),
    '</table>',
    '<p class="doc-para compact-p">dengan ini menerangkan bahwa nama tersebut di bawah ini adalah benar Peserta Didik ', esc(profil.nomenklatur), ' dan yang bersangkutan sebagai Penerima Nominasi PIP:</p>',
    '<table class="grid-table">',
    '  <thead><tr><th>No</th><th>Nama Peserta Didik Tertera di SK</th><th>Kelas</th><th>Rombel</th><th>Nomor Rekening</th><th>PIP ID / Virtual Account</th></tr></thead>',
    '  <tbody>',
    '    <tr>',
    '      <td class="ta-center">', esc(nomStudent.noUrut), '</td>',
    '      <td class="fw-bold">', esc(nomStudent.namaPd), '</td>',
    '      <td class="ta-center">', esc(nomStudent.kelas), '</td>',
    '      <td class="ta-center">', esc(nomStudent.rombel), '</td>',
    '      <td class="ta-center fw-mono">', esc(nomStudent.noRekening), '</td>',
    '      <td class="ta-center fw-mono">', esc(nomStudent.virtualAcc), '</td>',
    '    </tr>',
    '  </tbody>',
    '</table>',
    '<div class="note-highlight">',
    '  <strong>NOTE :</strong> ', esc(nomStudent.keteranganPencairan || 'Bisa diaktivasi sesuai jadwal bank penyalur'), ' &nbsp;|&nbsp; ',
    '  <strong>Nominal:</strong> ', formatRupiah(nomStudent.nominal), ' &nbsp;|&nbsp; ',
    '  <strong>SK Nominasi:</strong> ', esc(nomStudent.nomorSk), ' (Tahap ', esc(nomStudent.tahapId), ')',
    '</div>',
    '<p class="doc-para compact-p">Demikian surat keterangan ini dibuat untuk digunakan sebagai salah satu persyaratan untuk melakukan aktivasi rekening SimPel PIP di bank penyalur.</p>',
    renderTtdBlock(profil, profil.tglSuratNom || profil.tglSuratKet, opts),
    '<div class="lampiran-mini">',
    '  <strong>LAMPIRAN :</strong> 1. Foto Kopi KTP Bapak &amp; Ibu (Atas Bawah, Jadi 1 Halaman) &nbsp;|&nbsp; 2. Foto Kopi KK &nbsp;|&nbsp; 3. Foto Kopi Akta Lahir',
    '</div>',
    '<div class="slip-cut-line"><span>&mdash;&mdash; SURAT TANDA TERIMA DOKUMEN AKTIVASI &mdash;&mdash;</span></div>',
    '<div class="tanda-terima-box">',
    '  <div class="tt-title">SURAT TANDA TERIMA</div>',
    '  <div class="tt-sub">Sudah diterima dokumen Surat Keterangan Aktivasi Rekening SimPel dengan data:</div>',
    '  <div class="tt-cols">',
    '    <table class="kv-table kv-ultra-compact">',
    renderKeyValueRows([
      ['NPSN / Sekolah', `${profil.npsn} / ${profil.nomenklatur}`],
      ['Nomor Surat', profil.noSuratNom],
      ['Tanggal Surat', profil.tglSuratNom],
      ['Jumlah / Urut', `1 siswa (No. ${nomStudent.noUrut} — ${nomStudent.rombel} dari ${totalNominasi} siswa)`],
      ['Nama Peserta Didik', nomStudent.namaPd, true]
    ]),
    '    </table>',
    '    <table class="kv-table kv-ultra-compact">',
    renderKeyValueRows([
      ['Penerima / Unit Bank', '.................................................'],
      ['Nama Petugas', '.................................................'],
      ['Jabatan / No. Telp', '.................................................'],
      ['Tanggal & TTD', 'Gondang, .................... 2026']
    ]),
    '    </table>',
    '  </div>',
    '</div>'
  ].join('');
  return pageWrap(html, opts);
}

// 8. DAFTAR KOLEKTIF (SK NOMINASI atau PENERIMA 55 ANAK)
export function renderKolektifTable(rows, profil, mode = 'penerima', opts = {}) {
  const isNom = mode === 'nominasi';
  const title = isNom ? 'DAFTAR PENERIMA NOMINASI PIP (AKTIVASI REKENING)' : 'DAFTAR PENERIMA PIP SMPN 1 GONDANG';
  const chunkSize = opts.orientation === 'landscape' ? 18 : 22;
  const pages = [];

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const bodyRows = chunk
      .map(
        (s) =>
          '<tr>' +
          '<td class="ta-center">' + esc(s.noUrut) + '</td>' +
          '<td><strong>' + esc(s.namaPd) + '</strong><br><small>' + esc(s.tempatLahir) + ', ' + esc(s.tanggalLahir) + '</small></td>' +
          '<td class="ta-center">' + esc(s.rombel) + '</td>' +
          '<td>' + esc(s.namaIbuKandung || '-') + '<br><small>Ayah: ' + esc(s.namaAyah || '-') + '</small></td>' +
          '<td class="fw-mono">' + esc(s.nisn) + '<br><small>' + esc(s.nik) + '</small></td>' +
          '<td class="ta-center">' + esc(s.jenisKelamin) + '</td>' +
          '<td class="ta-right fw-bold">' + formatRupiah(s.nominal) + '</td>' +
          '<td class="fw-mono">' + esc(s.noRekening) + '<br><small>' + esc(s.virtualAcc) + '</small></td>' +
          '<td class="ta-center">' + esc(s.tahapId) + '</td>' +
          '<td><small>' + esc(s.nomorSk) + '<br>Tgl: ' + esc(s.tanggalSk) + '</small></td>' +
          '<td><small>' + esc(s.keteranganPencairan || s.statusCair) + '</small></td>' +
          '</tr>'
      )
      .join('');

    const headerBanner =
      i === 0
        ? [
            '<div class="kolektif-header">',
            '  <div>',
            '    <div class="doc-title ta-left">', esc(title), '</div>',
            '    <div>', esc(profil.namaSekolah), ' &bull; NPSN: ', esc(profil.npsn), ' &bull; Total: <strong>', rows.length, ' Siswa</strong></div>',
            '  </div>',
            '  <div class="kolektif-note">',
            '    <strong>KELENGKAPAN BERKAS &amp; LAPORAN (Rangkap 2):</strong> ',
            '    1. SK Sekolah &bull; 2. FK Akta Lahir &bull; 3. FK KTP Bapak/Ibu (Atas Bawah 1 Hal) &bull; 4. FK KK &bull; 5. Foto Pegang Uang, Struk, Nota &amp; Barang.',
            '  </div>',
            '</div>'
          ].join('')
        : '<div class="kolektif-subhead">' + esc(title) + ' (Lanjutan Hal. ' + (Math.floor(i / chunkSize) + 1) + ')</div>';

    const tableHtml = [
      headerBanner,
      '<table class="grid-table kolektif-table">',
      '  <thead><tr>',
      '    <th style="width:4%;">No</th>',
      '    <th style="width:16%;">Nama Siswa &amp; TTL</th>',
      '    <th style="width:7%;">Rombel</th>',
      '    <th style="width:14%;">Nama Ibu / Ayah</th>',
      '    <th style="width:13%;">NISN / NIK</th>',
      '    <th style="width:4%;">JK</th>',
      '    <th style="width:9%;">Nominal</th>',
      '    <th style="width:13%;">No. Rek / VA</th>',
      '    <th style="width:5%;">Thp</th>',
      '    <th style="width:9%;">No. &amp; Tgl SK</th>',
      '    <th style="width:12%;">Keterangan</th>',
      '  </tr></thead>',
      '  <tbody>', bodyRows, '</tbody>',
      '</table>',
      '<div class="doc-footer-meta">Halaman ', Math.floor(i / chunkSize) + 1, ' dari ', Math.ceil(rows.length / chunkSize), ' &bull; ', esc(profil.nomenklatur), '</div>'
    ].join('');

    pages.push(pageWrap(tableHtml, opts));
  }
  return pages.join('');
}

// 9. REKAP NOTA & SALDO KOLEKTIF
export function renderRekapNotaKolektif(students, penggunaanMap, profil, opts = {}) {
  let sumCair = 0;
  let sumSaku = 0;
  let sumBelanja = 0;
  let sumTotal = 0;
  let sumSaldo = 0;

  const rowsHtml = students
    .map((s) => {
      const u = penggunaanMap.get(s.id) || createDefaultUsage(s);
      const t = computeUsageTotals(u, s.nominal);
      sumCair += t.cair;
      sumSaku += t.saku;
      sumBelanja += t.itemTotal;
      sumTotal += t.totalPengeluaran;
      sumSaldo += t.sisaSaldo;
      return (
        '<tr>' +
        '<td class="ta-center">' + esc(s.noUrut) + '</td>' +
        '<td><strong>' + esc(s.namaPd) + '</strong></td>' +
        '<td class="ta-center">' + esc(s.rombel) + '</td>' +
        '<td class="ta-center">' + esc(s.tahapId) + '</td>' +
        '<td class="ta-right">' + formatRupiah(t.cair) + '</td>' +
        '<td class="ta-right">' + formatRupiah(t.saku) + '</td>' +
        '<td class="ta-right">' + formatRupiah(t.itemTotal) + '</td>' +
        '<td class="ta-right fw-bold">' + formatRupiah(t.totalPengeluaran) + '</td>' +
        '<td class="ta-right fw-bold">' + formatRupiah(t.sisaSaldo) + '</td>' +
        '</tr>'
      );
    })
    .join('');

  const waliSignGapHtml =
    berkas && berkas.ttdWali
      ? '<div class="wali-sign-gap has-ttd"><img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid"></div>'
      : '<div class="wali-sign-gap"></div>';

  const html = [
    '<div class="doc-title-block compact">',
    '  <div class="doc-title">REKAPITULASI PEMANFAATAN &amp; NOTA DANA PIP</div>',
    '  <div class="doc-subtitle">', esc(profil.namaSekolah), ' &bull; Tahun Pelajaran ', esc(profil.tahunPelajaran), '</div>',
    '</div>',
    '<table class="grid-table kolektif-table">',
    '  <thead><tr><th>No</th><th>Nama Penerima</th><th>Rombel</th><th>Tahap</th><th>Dana Cair</th><th>Uang Saku</th><th>Belanja Nota</th><th>Total Pakai</th><th>Sisa Saldo</th></tr></thead>',
    '  <tbody>',
    rowsHtml,
    '    <tr class="total-row">',
    '      <td colspan="4" class="ta-right fw-bold">TOTAL KESELURUHAN (' + students.length + ' SISWA)</td>',
    '      <td class="ta-right fw-bold">' + formatRupiah(sumCair) + '</td>',
    '      <td class="ta-right fw-bold">' + formatRupiah(sumSaku) + '</td>',
    '      <td class="ta-right fw-bold">' + formatRupiah(sumBelanja) + '</td>',
    '      <td class="ta-right fw-bold">' + formatRupiah(sumTotal) + '</td>',
    '      <td class="ta-right fw-bold">' + formatRupiah(sumSaldo) + '</td>',
    '    </tr>',
    '  </tbody>',
    '</table>'
  ].join('');
  return pageWrap(html, opts);
}

// 10. SURAT PERNYATAAN ORANG TUA
export function renderSuratPernyataan(student, usageInput, profil, opts = {}, berkasInput = null) {
  const usage = usageInput || createDefaultUsage(student);
  const berkas = berkasInput || opts.berkas || null;
  const waliTtdHtml =
    berkas && berkas.ttdWali
      ? '<img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid">'
      : '';
  const ttl = [student.tempatLahir, student.tanggalLahir].filter(Boolean).join(', ');
  const items = (usage.items || []).filter((it) => Number(it.jumlah) > 0);
  const itemsText = items
    .map((it, i) => `${i + 1}. ${it.uraian} (${formatRupiah(it.jumlah)}) — ${it.adaNota === false ? 'Nota Tidak Ada' : 'Nota Ada'}`)
    .join('<br>');

  const waliSignGapHtml =
    berkas && berkas.ttdWali
      ? '<div class="wali-sign-gap has-ttd"><img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid"></div>'
      : '<div class="wali-sign-gap"></div>';

  const html = [
    renderKopSurat(profil, true),
    '<div class="doc-title-block compact">',
    '  <div class="doc-title">SURAT PERNYATAAN</div>',
    '</div>',
    '<p class="doc-para">Yang bertanda tangan di bawah ini :</p>',
    '<table class="kv-table kv-indent kv-compact">',
    renderKeyValueRows([
      ['Nama Ayah / Ibu', `${student.namaAyah || '-'} / ${student.namaIbuKandung || '-'}`, true],
      ['Orang Tua / Wali dari', student.namaPd, true],
      ['Peserta Didik_ID', student.pesertaDidikId],
      ['Tempat / Tgl Lahir', ttl],
      ['NISN / Kelas', `${student.nisn} / ${student.rombel}`],
      ['No. Rekening / Tahap', `${student.noRekening} / Tahap ${student.tahapId}`],
      ['Nominal Dana PIP', formatRupiah(student.nominal), true]
    ]),
    '</table>',
    '<p class="doc-para">Dengan ini menyatakan dengan sebenar-benarnya, data pencairan dan pemanfaatan dana PIP sebagai berikut :</p>',
    '<table class="grid-table">',
    '  <thead><tr><th style="width:7%;">No.</th><th style="width:28%;">URAIAN</th><th style="width:30%;">KETERANGAN (Ada / Tidak Ada)</th><th style="width:35%;">KETERANGAN LAIN (Sesuai Keadaan)</th></tr></thead>',
    '  <tbody>',
    '    <tr><td class="ta-center">1</td><td><strong>STRUK PENCAIRAN PIP</strong><br>Cair : ' + formatRupiah(usage.nominalCair || student.nominal) + '</td><td>' + esc(usage.statusStruk || 'Ada') + '</td><td>' + esc(usage.catatanPernyataan || 'Sesuai transaksi pencairan bank/ATM') + '</td></tr>',
    '    <tr><td class="ta-center">2</td><td><strong>NOTA PEMBELIAN</strong></td><td>' + (items.length ? 'Terlampir Rincian' : 'Ada / Sesuai Daftar') + '</td><td>' + (itemsText || '1. .......................................<br>2. .......................................<br>3. .......................................') + '</td></tr>',
    '  </tbody>',
    '</table>',
    '<p class="doc-para doc-justify">',
    'Demikian Surat Pernyataan ini kami buat dengan sebenar-benarnya sebagai bentuk laporan penggunaan/pemanfaatan dana PIP sesuai Persejen No. 10 Tahun 2025 dan penjelasan dari TIM PIP Sekolah.',
    '</p>',
    '<div class="ttd-wrap">',
    '  <div class="ttd-box">',
    '    <div class="ttd-tgl">Gondang, .................... 2026</div>',
    '    <div class="ttd-jab">Yang Membuat Pernyataan,</div>',
    '    <div class="ttd-space">', waliTtdHtml, '</div>',
    '    <div class="ttd-nama">', esc(usage.namaWaliPenandatangan || student.namaIbuKandung || student.namaAyah || '................................'), '</div>',
    '    <div class="ttd-nip">Orang Tua / Wali Murid</div>',
    '  </div>',
    '</div>'
  ].join('');
  return pageWrap(html, opts);
}

// 11. SURAT KETERANGAN PINDAH / ALIH WALI
export function renderSuratAlihWali(waliItem, profil, opts = {}) {
  const waliSignGapHtml =
    berkas && berkas.ttdWali
      ? '<div class="wali-sign-gap has-ttd"><img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid"></div>'
      : '<div class="wali-sign-gap"></div>';

  const html = [
    renderKopSurat(profil),
    '<div class="doc-title-block">',
    '  <div class="doc-title">SURAT KETERANGAN PINDAH WALI</div>',
    '  <div class="doc-nomor">', esc(waliItem.noSurat || 'Nomor : 420/.../416-101.47/2026'), '</div>',
    '</div>',
    '<p class="doc-para">Yang bertanda tangan di bawah ini :</p>',
    '<table class="kv-table kv-indent kv-compact">',
    renderKeyValueRows([
      ['Nama', profil.kepalaSekolah, true],
      ['Jabatan', profil.jabatanKepala],
      ['NIP', String(profil.nipKepalaSekolah || '').replace(/^NIP\.?\s*/i, '')],
      ['Pangkat / Gol.', profil.pangkatKepala || 'Pembina Utama Muda / IV C']
    ]),
    '</table>',
    '<p class="doc-para">Dengan ini menyatakan bahwa :</p>',
    '<table class="kv-table kv-indent kv-compact">',
    renderKeyValueRows([
      ['Nama', waliItem.ortuNama, true],
      ['Tempat / Tgl Lahir', waliItem.ortuTtl],
      ['NIK', waliItem.ortuNik],
      ['Hubungan Keluarga', waliItem.ortuHubungan],
      ['Alamat', waliItem.ortuAlamat]
    ]),
    '</table>',
    '<p class="doc-para">Memberikan Kuasa Kepada :</p>',
    '<table class="kv-table kv-indent kv-compact">',
    renderKeyValueRows([
      ['Nama', waliItem.waliNama, true],
      ['Tempat / Tgl Lahir', waliItem.waliTtl],
      ['NIK', waliItem.waliNik],
      ['Hubungan Keluarga', waliItem.waliHubungan],
      ['Alamat', waliItem.waliAlamat]
    ]),
    '</table>',
    '<p class="doc-para doc-justify">',
    'Demikian Surat Keterangan Pindah Wali ini dibuat untuk persyaratan aktivasi rekening / pengambilan / pencairan dana PIP atas nama <strong>',
    esc(waliItem.namaSiswa), '</strong>, dan dapat dipergunakan seperlunya.',
    '</p>',
    renderTtdBlock(profil, waliItem.tglSk || profil.tglSuratKet, opts),
    '<div class="lampiran-mini">',
    '  <strong>Lampiran :</strong> 1. Foto kopi KTP Kepala Sekolah &nbsp;&bull;&nbsp; 2. Foto kopi SK Pengangkatan Kepala Sekolah &nbsp;&bull;&nbsp; 3. Tunjukkan KTP asli yang bersangkutan',
    '</div>'
  ].join('');
  return pageWrap(html, opts);
}

// 12. COVER & LABEL DOKUMEN
export function renderCoverDanLabel(profil, opts = {}) {
  const logoKabSrc = profil.logoKabDataUrl || './assets/img/logo-mojokerto.png';
  const logoSmpSrc = profil.logoSekolahDataUrl || './assets/img/logo-smpn1.png';
  const coverPage = [
    '<div class="cover-page-frame">',
    '  <div class="cover-top">',
    '    <img class="cover-logo" src="', logoKabSrc, '" alt="Logo">',
    '    <img class="cover-logo" src="', logoSmpSrc, '" alt="Logo">',
    '  </div>',
    '  <div class="cover-title">DOKUMEN LAPORAN PIP</div>',
    '  <div class="cover-sub">TAHUN ', esc(String(profil.tahunPelajaran).slice(0, 4)), ' &bull; ', esc(profil.namaSekolah), '</div>',
    '  <div class="cover-box">',
    '    <div class="fw-bold mb-2">ISI DOKUMEN :</div>',
    '    <ol class="cover-list">',
    '      <li>Instrumen Monitoring &amp; Evaluasi PIP</li>',
    '      <li>SK TIM Pengelola PIP (NPSN ', esc(profil.npsn), ')</li>',
    '      <li>Peraturan PIP / Persesjen No. 10 Tahun 2025</li>',
    '      <li>Dokumentasi koordinasi aktivasi dan pengambilan Dana PIP dengan orang tua</li>',
    '      <li>Daftar penerima PIP Tahun ', esc(String(profil.tahunPelajaran).slice(0, 4)), '</li>',
    '      <li>Foto copy bukti print out pengambilan dana PIP</li>',
    '      <li>Foto copy nota penggunaan Dana PIP dan foto barang yang dibeli</li>',
    '      <li>Foto copy Akta Kelahiran, KTP orang tua penerima, dan KK</li>',
    '    </ol>',
    '  </div>',
    '  <div class="cover-footer">',
    '    <div class="fw-bold">', esc(profil.namaSekolah), '</div>',
    '    <div>', esc(profil.alamat), ' Telp. ', esc(profil.telepon), '</div>',
    '    <div>Email : ', esc(profil.email), ' &bull; NPSN. ', esc(profil.npsn), '</div>',
    '  </div>',
    '</div>'
  ].join('');

  const labels = [1, 2, 3, 4, 5]
    .map(
      () =>
        '<div class="label-strip">' +
        '  <img src="' + logoSmpSrc + '" alt="Logo">' +
        '  <div>' +
        '    <div class="fw-bold">DOKUMEN PIP / TAHUN ' + esc(String(profil.tahunPelajaran).slice(0, 4)) + '</div>' +
        '    <div>' + esc(profil.nomenklatur) + ' &bull; NPSN ' + esc(profil.npsn) + '</div>' +
        '  </div>' +
        '</div>'
    )
    .join('');

  const labelPage = [
    '<div class="doc-title-block compact"><div class="doc-title">LABEL MAP / ORDNER DOKUMEN PIP</div></div>',
    '<div class="label-grid">', labels, '</div>'
  ].join('');

  return pageWrap(coverPage, opts) + pageWrap(labelPage, opts);
}

// 13. SK TIM PIP
export function renderSkTimPip(profil, opts = {}) {
  const skCfg = { ...DEFAULT_SK_TIM_CONFIG, ...(profil.skTimConfig || {}) };
  const tahunPel = profil.tahunPelajaran || '2026/2027';
  const fillYear = (txt) => String(txt || '').replace(/\{TAHUN\}/g, tahunPel);
  const timRows = (profil.timPengelola || [])
    .map(
      (t, i) =>
        '<tr><td class="ta-center">' + esc(t.no || i + 1) + '</td><td class="fw-bold">' + esc(t.nama) + '</td><td>' + esc(t.jabatanDinas) + '</td><td>' + esc(t.jabatanTim) + '</td></tr>'
    )
    .join('');

  const tugasItems = Array.isArray(skCfg.tugasTim) && skCfg.tugasTim.length
    ? skCfg.tugasTim
    : DEFAULT_SK_TIM_CONFIG.tugasTim;
  const tugasListHtml = tugasItems.map((t) => '  <li>' + esc(t) + '</li>').join('');

  const page1 = [
    renderKopSurat(profil, true),
    '<div class="doc-title-block compact">',
    '  <div class="doc-title">KEPUTUSAN KEPALA ', esc(profil.namaSekolah), '</div>',
    '  <div class="doc-nomor">', esc(profil.noSuratTimPip || 'Nomor : 800/119/416-101.47/2026'), '</div>',
    '  <div class="doc-subtitle">', esc(skCfg.tentang), ' Tahun Pelajaran ', esc(tahunPel), '</div>',
    '</div>',
    '<table class="kv-table kv-ultra-compact">',
    renderKeyValueRows([
      ['Menimbang', fillYear(skCfg.menimbang)],
      ['Mengingat', fillYear(skCfg.mengingat)],
      ['Memperhatikan', fillYear(skCfg.memperhatikan)]
    ]),
    '</table>',
    '<div class="ta-center fw-bold my-2">MEMUTUSKAN</div>',
    '<table class="kv-table kv-ultra-compact">',
    renderKeyValueRows([
      ['Pertama', fillYear(skCfg.diktumPertama)],
      ['Kedua', fillYear(skCfg.diktumKedua)],
      ['Ketiga', fillYear(skCfg.diktumKetiga)],
      ['Keempat', fillYear(skCfg.diktumKeempat)],
      ['Kelima', fillYear(skCfg.diktumKelima)]
    ]),
    '</table>',
    renderTtdBlock(profil, 'Gondang, ' + (profil.tglSuratTimPip || '13 Juli 2026'), opts, true)
  ].join('');

  const page2 = [
    '<div class="lamp-head"><div>Lampiran 1 : Keputusan Kepala ', esc(profil.nomenklatur), '</div><div>', esc(profil.noSuratTimPip), ' | Tanggal ', esc(profil.tglSuratTimPip), '</div></div>',
    '<div class="doc-title-block compact"><div class="doc-title">SUSUNAN TIM PENGELOLA GNOTA MANDIRI DAN PIP</div><div class="doc-subtitle">Tahun Pelajaran ', esc(tahunPel), '</div></div>',
    '<table class="grid-table">',
    '  <thead><tr><th style="width:8%;">No</th><th style="width:36%;">Nama</th><th style="width:26%;">Jabatan Dinas</th><th style="width:30%;">Jabatan dalam Kepanitiaan</th></tr></thead>',
    '  <tbody>', timRows, '</tbody>',
    '</table>',
    '<div class="section-heading mt-3">TUGAS TIM PENGELOLA PIP SATUAN PENDIDIKAN</div>',
    '<ol class="tugas-list">',
    tugasListHtml,
    '</ol>',
    renderTtdBlock(profil, 'Gondang, ' + (profil.tglSuratTimPip || '13 Juli 2026'), opts, true)
  ].join('');

  return pageWrap(page1, opts) + pageWrap(page2, opts);
}

// 14. INSTRUMEN MONEV & PANDUAN TEMUAN PUSAT
export function renderInstrumenMonev(profil, totalSiswa, opts = {}) {
  const indicators = [
    ['I', 'ASPEK MANAJEMEN DAN SOSIALISASI', '', ''],
    ['1', 'Apakah sekolah telah menerima dan memahami Juknis PIP terbaru?', 'YA', ''],
    ['2', 'Apakah sekolah melakukan sosialisasi resmi (rapat/edaran) kepada orang tua siswa?', 'YA', ''],
    ['3', 'Apakah sekolah membentuk Tim Pelaksana PIP internal untuk pembagian tugas?', 'YA', ''],
    ['II', 'ASPEK KETEPATAN DATA DAN ADMINISTRASI', '', ''],
    ['4', 'Apakah data NIK dan NISN penerima dipastikan valid dan padan di Dapodik?', 'YA', ''],
    ['5', 'Apakah operator memantau dan mengecek data SK Nominasi & SK Pemberian di SIPINTAR secara berkala?', 'YA', 'Selalu dipantau TIM Pengelola PIP'],
    ['6', 'Apakah terdapat siswa miskin/layak yang terlewat atau belum pernah diusulkan?', 'TIDAK', ''],
    ['III', 'ASPEK PENYALURAN DAN PENCAIRAN DANA', '', ''],
    ['7', 'Apakah sekolah menerbitkan Surat Keterangan Aktivasi/Pencairan tanpa mempersulit?', 'YA', 'Sudah sesuai petunjuk'],
    ['8', 'Apakah terdapat kendala administrasi saat orang tua mengurus pencairan di Bank?', 'TIDAK', ''],
    ['9', 'Apakah proses aktivasi rekening dilakukan tepat waktu sebelum batas deadline?', 'YA', ''],
    ['10', 'Apakah bebas dari pungutan/potongan biaya dari pihak sekolah/komite?', 'BEBAS', 'Dana diterima utuh oleh siswa ybs'],
    ['IV', 'ASPEK PEMANFAATAN DAN PELAPORAN', '', ''],
    ['11', 'Apakah dana PIP dipastikan digunakan untuk personal siswa (seragam, alat tulis, sepatu hitam, tas)?', 'YA', ''],
    ['12', 'Apakah sekolah memegang uang PIP atau buku rekening siswa?', 'TIDAK', 'Dipegang siswa/wali ybs'],
    ['13', 'Apakah sekolah memiliki Buku Kendali / arsip tanda terima & laporan penggunaan PIP?', 'YA', 'Arsip lengkap di SIM-PIP']
  ];

  const rowsHtml = indicators
    .map(([no, q, ans, note]) => {
      if (!ans && !note) {
        return '<tr class="total-row"><td class="ta-center fw-bold">' + no + '</td><td colspan="4" class="fw-bold">' + esc(q) + '</td></tr>';
      }
      const ya = ans === 'YA' || ans === 'BEBAS' ? ans : '-';
      const tdk = ans === 'TIDAK' ? 'TIDAK' : '-';
      return '<tr><td class="ta-center">' + no + '</td><td>' + esc(q) + '</td><td class="ta-center fw-bold">' + ya + '</td><td class="ta-center fw-bold">' + tdk + '</td><td>' + esc(note) + '</td></tr>';
    })
    .join('');

  const waliSignGapHtml =
    berkas && berkas.ttdWali
      ? '<div class="wali-sign-gap has-ttd"><img class="wali-ttd-img" src="' + berkas.ttdWali + '" alt="Tanda Tangan Wali Murid"></div>'
      : '<div class="wali-sign-gap"></div>';

  const html = [
    '<div class="doc-title-block compact">',
    '  <div class="doc-title">INSTRUMEN MONITORING DAN EVALUASI PIP</div>',
    '  <div class="doc-subtitle">PELAKSANAAN PROGRAM INDONESIA PINTAR TINGKAT SATUAN PENDIDIKAN</div>',
    '</div>',
    '<table class="kv-table kv-ultra-compact">',
    renderKeyValueRows([
      ['Nama Sekolah / NPSN', `${profil.nomenklatur} / ${profil.npsn}`],
      ['Jenjang / Kab.', 'SMP / KABUPATEN MOJOKERTO'],
      ['Jumlah Penerima Aktif', `${totalSiswa} Siswa`]
    ]),
    '</table>',
    '<table class="grid-table kolektif-table mt-2">',
    '  <thead><tr><th style="width:6%;">No</th><th style="width:48%;">Komponen &amp; Aspek Pertanyaan</th><th style="width:8%;">Ya</th><th style="width:8%;">Tidak</th><th style="width:30%;">Catatan Lapangan</th></tr></thead>',
    '  <tbody>', rowsHtml, '</tbody>',
    '</table>',
    '<div class="note-highlight mt-2">',
    '  <strong>RINGKASAN LARANGAN TEMUAN TIM PIP PUSAT :</strong> ',
    '  (1) Dilarang untuk menabung di sekolah; (2) Dilarang membeli sepatu selain warna hitam; (3) Dilarang membeli kostum/sepatu ekstrakurikuler; ',
    '  (4) Pembelian tanpa nota tidak diperbolehkan; (5) Foto barang yang dibeli wajib dilampirkan.',
    '</div>'
  ].join('');
  return pageWrap(html, opts);
}

/**
 * Main dispatcher returning full printable HTML for any single or batch document selection.
 */
export function renderDocumentPreviewHtml({
  jenis,
  students = [],
  nominasiList = [],
  waliItem = null,
  profil,
  penggunaanMap,
  berkasMap,
  options = {}
}) {
  switch (jenis) {
    case 'paket_lengkap':
      return students
        .map((s) => renderPaketLengkap(s, penggunaanMap.get(s.id), berkasMap.get(s.id), profil, options))
        .join('');
    case 'surat_keterangan':
      return students.map((s) => renderSuratKeterangan(s, profil, options)).join('');
    case 'surat_pemberitahuan':
      return students.map((s) => renderSuratPemberitahuan(s, profil, options)).join('');
    case 'form_dana_berkas':
      return students
        .map((s) => renderFormDanaPlusBerkas(s, penggunaanMap.get(s.id), berkasMap.get(s.id), profil, options))
        .join('');
    case 'form_dana_saja':
      return students.map((s) => renderFormPenggunaanDana(s, penggunaanMap.get(s.id), profil, options, berkasMap.get(s.id))).join('');
    case 'foto_laporan_saja':
      return students.map((s) => renderFotoLaporan(s, berkasMap.get(s.id), options)).join('');
    case 'berkas_pendukung_saja':
      return students.map((s) => renderBerkasPendukung(s, berkasMap.get(s.id), options)).join('');
    case 'sk_nominasi_aktivasi':
      return nominasiList.map((n) => renderSkNominasiAktivasi(n, nominasiList.length, profil, options)).join('');
    case 'nominasi_kolektif':
      return renderKolektifTable(nominasiList, profil, 'nominasi', options);
    case 'daftar_penerima_kolektif':
      return renderKolektifTable(students, profil, 'penerima', options);
    case 'rekap_nota':
      return renderRekapNotaKolektif(students, penggunaanMap, profil, options);
    case 'surat_pernyataan':
      return students.map((s) => renderSuratPernyataan(s, penggunaanMap.get(s.id), profil, options, berkasMap.get(s.id))).join('');
    case 'alih_wali':
      return waliItem ? renderSuratAlihWali(waliItem, profil, options) : '<div class="p-4">Pilih data Alih Wali terlebih dahulu.</div>';
    case 'cover_label':
      return renderCoverDanLabel(profil, options);
    case 'sk_tim':
      return renderSkTimPip(profil, options);
    case 'instrumen_monev':
      return renderInstrumenMonev(profil, students.length, options);
    default:
      return '';
  }
}
