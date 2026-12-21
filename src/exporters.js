import { computeUsageTotals, createDefaultBerkas, createDefaultUsage, formatRupiah, getBerkasReadiness } from './db.js';
import { DEFAULT_SK_TIM_CONFIG } from './seed-data.js';
import { formatPrintFooterParts, getPageDimensions, PAPER_PROFILES } from './templates.js';

function refreshSheetFootersInRoot(rootEl, now = new Date()) {
  if (!rootEl) return;
  const meta = formatPrintFooterParts(now);
  rootEl.querySelectorAll('.sheet-footer-left').forEach((el) => {
    el.textContent = meta.leftText;
  });
  rootEl.querySelectorAll('.sheet-footer-right').forEach((el) => {
    el.textContent = meta.rightText;
  });
}

function triggerDownloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

export function downloadJsonFile(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json;charset=utf-8' });
  triggerDownloadBlob(blob, filename);
}

const BACKUP_BRAND_ASSET_KEYS = ['logoKabDataUrl', 'logoSekolahDataUrl', 'stempelTtdDataUrl'];
const BACKUP_BERKAS_MEDIA_KEYS = [
  'fotoPegangUang',
  'fotoStruk',
  'fotoNota',
  'fotoBarang',
  'ktpBapak',
  'ktpIbu',
  'kartuKeluarga',
  'aktaLahir',
  'ttdWali'
];

function parseDataUrlBase64(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const m = dataUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!m) return null;
  const mime = m[1].toLowerCase();
  const ext = mime.includes('png') ? 'png' : 'jpg';
  return { mime, ext, base64: m[2] };
}

/**
 * Packages full SIM-PIP backup into a compressed ZIP containing backup-sim-pip.json,
 * human-readable README-BACKUP.txt, and structured media/ folders for inspection.
 */
export async function exportBackupZipFile(backupObj, filename = 'Backup-SIM-PIP.zip') {
  if (!window.JSZip) throw new Error('Library JSZip belum tersedia.');
  const zip = new window.JSZip();
  const manifest = JSON.parse(JSON.stringify(backupObj || {}));
  let mediaCount = 0;

  if (manifest.profil) {
    for (const key of BACKUP_BRAND_ASSET_KEYS) {
      const parsed = parseDataUrlBase64(manifest.profil[key]);
      if (parsed) {
        const relPath = `media/branding/${key}.${parsed.ext}`;
        zip.file(relPath, parsed.base64, { base64: true });
        manifest.profil[key] = `media://${relPath}`;
        mediaCount++;
      }
    }
  }

  const stuMap = new Map((manifest.penerima || []).map((s) => [s.id, s]));
  if (Array.isArray(manifest.berkas)) {
    for (const b of manifest.berkas) {
      const stu = stuMap.get(b.siswaId) || {};
      const noStr = String(stu.noUrut || '00').padStart(2, '0');
      const safeStu = String(stu.namaPd || b.siswaId || 'Siswa')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40);
      const folder = `media/siswa/${noStr}_${safeStu}`;
      for (const slot of BACKUP_BERKAS_MEDIA_KEYS) {
        const parsed = parseDataUrlBase64(b[slot]);
        if (parsed) {
          const relPath = `${folder}/${slot}.${parsed.ext}`;
          zip.file(relPath, parsed.base64, { base64: true });
          b[slot] = `media://${relPath}`;
          mediaCount++;
        }
      }
    }
  }

  manifest.archiveFormat = 'SIM-PIP-ZIP-V1';
  zip.file('backup-sim-pip.json', JSON.stringify(manifest, null, 2));
  zip.file(
    'README-BACKUP.txt',
    [
      'ARSIP BACKUP DATABASE SIM-PIP SMPN 1 GONDANG',
      '===========================================',
      `Tanggal Ekspor : ${manifest.exportedAt || new Date().toISOString()}`,
      `Versi Data     : ${manifest.version || '1.8.2'}`,
      `Penerima PIP   : ${(manifest.penerima || []).length} siswa`,
      `SK Nominasi    : ${(manifest.nominasi || []).length} siswa`,
      `Berkas / Foto  : ${(manifest.berkas || []).length} entri (${mediaCount} file gambar di folder media/)`,
      `Data Alih Wali : ${(manifest.wali || []).length} surat`,
      `Agenda PIP     : ${(manifest.agenda || []).length} agenda`,
      '',
      'Cara Restore:',
      '1. Buka menu Lainnya -> Impor XLSB, Backup JSON/ZIP & Sync (atau tab Pengaturan).',
      '2. Pilih mode Pulihkan Penuh (Replace) atau Gabung Cerdas (Smart Merge).',
      '3. Klik Pilih File Restore (.json / .zip) lalu pilih file .zip ini.'
    ].join('\r\n')
  );

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });
  triggerDownloadBlob(blob, filename);
  return { filename, mediaCount, sizeBytes: blob.size };
}

async function resolveMediaRefInZip(zip, val) {
  if (typeof val !== 'string' || !val.startsWith('media://')) return val;
  const relPath = val.slice('media://'.length);
  const entry = zip.file(relPath);
  if (!entry) return '';
  const b64 = await entry.async('base64');
  const mime = relPath.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${b64}`;
}

/**
 * Reads either a .json backup file or a .zip backup archive and reconstructs
 * the full payload object with embedded media data URLs ready for importBackupJson().
 */
export async function readBackupArchiveFile(file) {
  if (!file) throw new Error('Tidak ada file backup yang dipilih.');
  const nameLower = String(file.name || '').toLowerCase();
  const isZipByExt = nameLower.endsWith('.zip') || file.type === 'application/zip' || file.type === 'application/x-zip-compressed';

  let isZip = isZipByExt;
  if (!isZip && !nameLower.endsWith('.json')) {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    isZip = head.length >= 2 && head[0] === 0x50 && head[1] === 0x4b;
  }

  if (!isZip) {
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      throw new Error('File JSON backup tidak valid atau rusak.');
    }
    return parsed;
  }

  if (!window.JSZip) throw new Error('Library JSZip belum tersedia untuk membaca file .zip.');
  const zip = await window.JSZip.loadAsync(file);

  let jsonEntry = zip.file('backup-sim-pip.json') || zip.file('backup-data.json');
  let payload = null;

  if (jsonEntry) {
    payload = JSON.parse(await jsonEntry.async('string'));
  } else {
    const jsonCandidates = Object.values(zip.files).filter((f) => !f.dir && f.name.toLowerCase().endsWith('.json'));
    for (const cand of jsonCandidates) {
      try {
        const obj = JSON.parse(await cand.async('string'));
        if (obj && obj.app === 'SIM-PIP-SMPN1-GONDANG') {
          payload = obj;
          break;
        }
      } catch {}
    }
  }

  if (!payload || payload.app !== 'SIM-PIP-SMPN1-GONDANG') {
    throw new Error('Arsip ZIP tidak berisi file backup SIM-PIP SMPN 1 Gondang yang valid.');
  }

  if (payload.profil) {
    for (const key of BACKUP_BRAND_ASSET_KEYS) {
      if (typeof payload.profil[key] === 'string' && payload.profil[key].startsWith('media://')) {
        payload.profil[key] = await resolveMediaRefInZip(zip, payload.profil[key]);
      }
    }
  }

  if (Array.isArray(payload.berkas)) {
    for (const b of payload.berkas) {
      for (const slot of BACKUP_BERKAS_MEDIA_KEYS) {
        if (typeof b[slot] === 'string' && b[slot].startsWith('media://')) {
          b[slot] = await resolveMediaRefInZip(zip, b[slot]);
        }
      }
    }
  }

  return payload;
}

export function triggerBrowserPrint(paper = 'A4', orientation = 'portrait') {
  refreshSheetFootersInRoot(document);
  const dims = getPageDimensions(paper, orientation);
  let styleEl = document.getElementById('dynamic-page-style');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'dynamic-page-style';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `@media print { @page { size: ${dims.widthMm}mm ${dims.heightMm}mm; margin: 0; } }`;
  setTimeout(() => window.print(), 80);
}

async function waitForCloneImagesAndFonts(rootEl) {
  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]);
    } catch {}
  }
  const imgs = Array.from(rootEl.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) {
        return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
      }
      return new Promise((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 1500);
      });
    })
  );
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

async function buildPdfFromPageNodes(pages, paper = 'A4', orientation = 'portrait', onProgress) {
  if (!window.jspdf || !window.html2canvas) {
    throw new Error('Library jsPDF / html2canvas belum siap.');
  }
  if (!pages.length) throw new Error('Tidak ada halaman dokumen untuk dirender ke PDF.');

  const dims = getPageDimensions(paper, orientation);
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({
    orientation: orientation === 'landscape' ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [dims.widthMm, dims.heightMm],
    compress: true
  });

  const sandboxW = Math.max(1280, Math.ceil(dims.widthMm * 4.5) + 120);
  const sandbox = document.createElement('div');
  sandbox.className = 'pdf-capture-sandbox';
  sandbox.style.position = 'fixed';
  sandbox.style.left = '-10000px';
  sandbox.style.top = '0';
  sandbox.style.width = `${sandboxW}px`;
  sandbox.style.background = '#ffffff';
  sandbox.style.zIndex = '-1';
  sandbox.style.pointerEvents = 'none';
  document.body.appendChild(sandbox);
  const footerMeta = formatPrintFooterParts(new Date());

  try {
    for (let i = 0; i < pages.length; i++) {
      if (onProgress) onProgress(i + 1, pages.length);
      const clone = pages[i].cloneNode(true);
      clone.style.margin = '0';
      clone.style.boxShadow = 'none';
      clone.style.transform = 'none';
      clone.style.setProperty('zoom', '1', 'important');
      const inner = clone.querySelector('.sheet-inner');
      if (inner) inner.style.setProperty('zoom', '1', 'important');

      const fl = clone.querySelector('.sheet-footer-left');
      const fr = clone.querySelector('.sheet-footer-right');
      if (fl) fl.textContent = footerMeta.leftText;
      if (fr) fr.textContent = footerMeta.rightText;
      sandbox.innerHTML = '';
      sandbox.appendChild(clone);

      await waitForCloneImagesAndFonts(clone);

      const capW = Math.max(1, clone.offsetWidth || Math.round(dims.widthMm * (96 / 25.4)));
      const capH = Math.max(1, clone.offsetHeight || Math.round(dims.heightMm * (96 / 25.4)));

      const canvas = await window.html2canvas(clone, {
        scale: 2,
        width: capW,
        height: capH,
        windowWidth: Math.max(1280, capW + 80),
        windowHeight: Math.max(960, capH + 80),
        scrollX: 0,
        scrollY: 0,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        logging: false
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      if (i > 0) {
        pdf.addPage([dims.widthMm, dims.heightMm], orientation === 'landscape' ? 'landscape' : 'portrait');
      }
      pdf.addImage(imgData, 'JPEG', 0, 0, dims.widthMm, dims.heightMm, undefined, 'FAST');
    }
    return pdf;
  } finally {
    document.body.removeChild(sandbox);
  }
}

export async function exportToPdfDirect({
  stageEl,
  paper = 'A4',
  orientation = 'portrait',
  filename = 'Laporan-PIP.pdf',
  onProgress
}) {
  const pages = Array.from(stageEl.querySelectorAll('.sheet-page'));
  const pdf = await buildPdfFromPageNodes(pages, paper, orientation, onProgress);
  pdf.save(filename);
  return pages.length;
}

export async function renderHtmlToPdfBlob({ htmlString, paper = 'F4', orientation = 'portrait' }) {
  const holder = document.createElement('div');
  holder.className = 'pdf-capture-sandbox';
  holder.style.position = 'fixed';
  holder.style.left = '-10000px';
  holder.style.top = '0';
  holder.style.width = '1400px';
  holder.innerHTML = htmlString;
  document.body.appendChild(holder);
  try {
    const pages = Array.from(holder.querySelectorAll('.sheet-page'));
    const pdf = await buildPdfFromPageNodes(pages, paper, orientation);
    return pdf.output('blob');
  } finally {
    document.body.removeChild(holder);
  }
}

export function formatIndonesianWaNumber(rawPhone) {
  let digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) digits = '62' + digits.slice(1);
  else if (digits.startsWith('8')) digits = '62' + digits;
  return digits;
}

async function shareOrDownloadWithWa({ file, blob, fileName, title, text, rawPhone }) {
  if (navigator.canShare && file && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ title, text, files: [file] });
      return { method: 'web_share', fileName };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { method: 'cancelled', fileName };
      }
    }
  }
  triggerDownloadBlob(blob, fileName);
  const waDigits = formatIndonesianWaNumber(rawPhone || '');
  const waUrl = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank', 'noopener');
  return { method: 'download_and_wa', fileName, hasPhone: Boolean(waDigits) };
}

export function buildStudentPortalUrl(nisn) {
  const base = `${window.location.origin}${window.location.pathname}`;
  const cleanNisn = String(nisn || '').trim();
  return cleanNisn ? `${base}?mode=lapor&nisn=${encodeURIComponent(cleanNisn)}` : `${base}?mode=lapor`;
}

/**
 * Generates a student notification PDF and shares it via Web Share API on mobile (direct PDF attachment)
 * or downloads the PDF + opens WhatsApp Web with a ready-to-send official message on desktop.
 */
export async function sendNotificationPdfToParent({
  student,
  htmlString,
  profil,
  paper = 'F4',
  orientation = 'portrait',
  isNominasi = false
}) {
  const blob = await renderHtmlToPdfBlob({ htmlString, paper, orientation });
  const safeName = String(student.namaPd || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_');
  const fileName = `${isNominasi ? 'SK-Aktivasi-PIP' : 'Pemberitahuan-PIP'}-${student.noUrut}-${safeName}.pdf`;
  const pdfFile = new File([blob], fileName, { type: 'application/pdf' });

  const lines = [
    `Assalamu'alaikum Wr. Wb. Bapak/Ibu Wali Murid dari *${student.namaPd}* (${student.rombel}).`,
    `Kami dari Pengelola PIP *${profil.nomenklatur}* menyampaikan surat ${isNominasi ? 'Keterangan Aktivasi Rekening SimPel PIP' : 'Pemberitahuan Penerima PIP'}:`,
    `- No. Rekening: ${student.noRekening || '-'} (${profil.namaBankUker || 'BRI'})`,
    `- Nominal: ${formatRupiah(student.nominal)}`,
    `- Keterangan: ${student.keteranganPencairan || '-'}`,
    ``,
    `Mohon cek file PDF terlampir dan siapkan berkas pendukung (FK KTP Bapak/Ibu atas-bawah 1 halaman, FK KK, FK Akta Lahir).`,
    `Syarat wajib foto yang diunggah: seluruh foto harus *FOKUS/JELAS, LURUS PRESISI, TIDAK MIRING/TERBALIK*, dan tidak terpotong.`
  ];
  if (!isNominasi && student.nisn) {
    lines.push(``);
    lines.push(`Setelah dana cair & dibelanjakan, silakan langsung lapor lewat HP melalui link berikut:`);
    lines.push(buildStudentPortalUrl(student.nisn));
  }
  lines.push(`Terima kasih.`);

  return shareOrDownloadWithWa({
    file: pdfFile,
    blob,
    fileName,
    title: `${isNominasi ? 'Aktivasi' : 'Pemberitahuan'} PIP - ${student.namaPd}`,
    text: lines.join('\n'),
    rawPhone: student.noHpOrtu
  });
}

/**
 * Allows a student/parent in Portal Lapor Siswa to send their completed JSON package
 * directly to the school officer (Pak Ilyas / Bu Auliya / Bu Rika) via WhatsApp.
 */
export async function sendStudentPackageToSchoolWa({ student, pkgPayload, officerName, officerPhone }) {
  const safeName = String(student.namaPd || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_');
  const fileName = `Laporan-PIP-${student.noUrut}-${safeName}.json`;
  const blob = new Blob([JSON.stringify(pkgPayload)], { type: 'application/json' });
  const jsonFile = new File([blob], fileName, { type: 'application/json' });
  const totalPakai = pkgPayload.penggunaan ? pkgPayload.penggunaan.totalPengeluaran : 0;

  const text = [
    `Assalamu'alaikum ${officerName || 'Tim PIP SMPN 1 Gondang'},`,
    `Berikut saya kirimkan Laporan Penggunaan Dana PIP:`,
    `- No. Urut / Nama: ${student.noUrut} / *${student.namaPd}*`,
    `- Kelas / Rombel: ${student.rombel}`,
    `- NISN: ${student.nisn}`,
    `- Total Penggunaan: ${formatRupiah(totalPakai)}`,
    ``,
    `File laporan (${fileName}) terlampir. Terima kasih.`
  ].join('\n');

  return shareOrDownloadWithWa({
    file: jsonFile,
    blob,
    fileName,
    title: `Laporan PIP ${student.namaPd}`,
    text,
    rawPhone: officerPhone
  });
}

export async function downloadStudentReportPdf({ student, htmlString, paper = 'F4', orientation = 'portrait' }) {
  const blob = await renderHtmlToPdfBlob({ htmlString, paper, orientation });
  const safeName = String(student.namaPd || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_');
  const fileName = `Laporan-PIP-Saya-${student.noUrut}-${safeName}.pdf`;
  triggerDownloadBlob(blob, fileName);
  return fileName;
}

export async function exportBatchPdfZip({
  items = [],
  renderItemHtml,
  paper = 'F4',
  orientation = 'portrait',
  zipFilename = 'Laporan-PIP-Per-Anak.zip',
  onProgress
}) {
  if (!window.JSZip) throw new Error('Library JSZip belum tersedia.');
  const zip = new window.JSZip();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (onProgress) onProgress(i + 1, items.length, item);
    const htmlString = renderItemHtml(item);
    const blob = await renderHtmlToPdfBlob({ htmlString, paper, orientation });
    const safeName = String(item.namaPd || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_');
    const safeRombel = String(item.rombel || '').replace(/[^a-zA-Z0-9]+/g, '_');
    const fname = `${String(item.noUrut).padStart(2, '0')}_${safeName}_${safeRombel}.pdf`;
    zip.file(fname, blob);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownloadBlob(zipBlob, zipFilename);
  return items.length;
}

export function exportToExcelXlsx({
  profil,
  penerima = [],
  nominasi = [],
  penggunaanMap = new Map(),
  waliList = [],
  filename = 'Laporan-PIP-SMPN1-Gondang.xlsx'
}) {
  if (!window.XLSX) throw new Error('Library SheetJS (XLSX) belum tersedia.');
  const XLSX = window.XLSX;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Data Penerima PIP (34 columns + readiness status)
  const penerimaRows = penerima.map((s) => {
    const r = getBerkasReadiness(s.id);
    return {
      'No.': s.noUrut,
      peserta_didik_id: s.pesertaDidikId,
      sekolah_id: s.sekolahId,
      npsn: s.npsn,
      nomenklatur: s.nomenklatur,
      kelas: s.kelas,
      rombel: s.rombel,
      nama_pd: s.namaPd,
      nama_ibu_kandung: s.namaIbuKandung,
      nama_ayah: s.namaAyah,
      tanggal_lahir: s.tanggalLahir,
      tempat_lahir: s.tempatLahir,
      nisn: s.nisn,
      nik: s.nik,
      jenis_kelamin: s.jenisKelamin,
      nominal: s.nominal,
      no_rekening: s.noRekening,
      tahap_id: s.tahapId,
      nomor_sk: s.nomorSk,
      tanggal_sk: s.tanggalSk,
      nama_rekening: s.namaRekening,
      tanggal_cair: s.tanggalCair,
      status_cair: s.statusCair,
      no_KIP: s.noKip,
      no_KKS: s.noKks,
      no_KPS: s.noKps,
      virtual_acc: s.virtualAcc,
      nama_kartu: s.namaKartu,
      semester_id: s.semesterId,
      layak_pip: s.layakPip,
      keterangan_pencairan: s.keteranganPencairan,
      confirmation_text: s.confirmationText,
      tahap_keterangan: s.tahapKeterangan,
      nama_pengusul: s.namaPengusul,
      no_hp_ortu: s.noHpOrtu || '',
      status_berkas_fisik: s.statusBerkasFisik || 'Belum Setor',
      penerima_berkas_fisik: s.penerimaBerkasFisik || '',
      status_kelengkapan_laporan: r.status,
      foto_terunggah: `${r.fotoCount}/4`,
      berkas_ktp_kk_akta: `${r.docCount}/3`
    };
  });
  const wsPenerima = XLSX.utils.json_to_sheet(penerimaRows);
  XLSX.utils.book_append_sheet(wb, wsPenerima, 'DataPenerimaPIP');

  // Sheet 2: Rekap Penggunaan Dana (with native Excel formulas!)
  const rekapAoa = [
    ['REKAPITULASI PEMANFAATAN DANA PIP - ' + (profil.namaSekolah || 'SMPN 1 GONDANG')],
    ['Tahun Pelajaran: ' + (profil.tahunPelajaran || '2026/2027')],
    [],
    ['No', 'Nama Siswa', 'Rombel', 'Tahap', 'Dana Cair (Rp)', 'Uang Saku (Rp)', 'Belanja Nota (Rp)', 'Total Penggunaan (Rp)', 'Sisa Saldo (Rp)', 'Status Berkas']
  ];
  penerima.forEach((s, idx) => {
    const r = idx + 5; // 1-based Excel row
    const u = penggunaanMap.get(s.id) || createDefaultUsage(s);
    const t = computeUsageTotals(u, s.nominal);
    const ready = getBerkasReadiness(s.id);
    rekapAoa.push([
      s.noUrut,
      s.namaPd,
      s.rombel,
      s.tahapId,
      t.cair,
      t.saku,
      t.itemTotal,
      { f: `F${r}+G${r}` },
      { f: `E${r}-H${r}` },
      ready.status
    ]);
  });
  const lastRow = penerima.length + 4;
  if (penerima.length > 0) {
    rekapAoa.push([
      '',
      'TOTAL KESELURUHAN',
      '',
      '',
      { f: `SUM(E5:E${lastRow})` },
      { f: `SUM(F5:F${lastRow})` },
      { f: `SUM(G5:G${lastRow})` },
      { f: `SUM(H5:H${lastRow})` },
      { f: `SUM(I5:I${lastRow})` },
      ''
    ]);
  }
  const xlFooter = formatPrintFooterParts(new Date());
  rekapAoa.push([]);
  rekapAoa.push([xlFooter.leftText, '', '', '', '', '', '', '', '', xlFooter.rightText]);
  const wsRekap = XLSX.utils.aoa_to_sheet(rekapAoa);
  wsRekap['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 11 },
    { wch: 8 },
    { wch: 15 },
    { wch: 15 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 15 }
  ];
  XLSX.utils.book_append_sheet(wb, wsRekap, 'RekapPenggunaanDana');

  // Sheet 3: SK Nominasi
  const nomRows = nominasi.map((n) => ({
    'No.': n.noUrut,
    peserta_didik_id: n.pesertaDidikId,
    kelas: n.kelas,
    rombel: n.rombel,
    nama_pd: n.namaPd,
    nama_ibu_kandung: n.namaIbuKandung,
    nama_ayah: n.namaAyah,
    nisn: n.nisn,
    nik: n.nik,
    nominal: n.nominal,
    no_rekening: n.noRekening,
    virtual_acc: n.virtualAcc,
    tahap_id: n.tahapId,
    nomor_sk: n.nomorSk,
    tanggal_sk: n.tanggalSk,
    status_aktivasi: n.statusAktivasi,
    keterangan: n.keteranganPencairan
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(nomRows), 'SKNominasi');

  // Sheet 4: Data Alih Wali
  const waliRows = waliList.map((w) => ({
    No: w.noUrut,
    Kode: w.kodeSurat,
    NoSurat: w.noSurat,
    TanggalSK: w.tglSk,
    NamaSiswa: w.namaSiswa,
    PemberiKuasa: w.ortuNama,
    HubunganOrtu: w.ortuHubungan,
    PenerimaKuasa: w.waliNama,
    HubunganWali: w.waliHubungan,
    AlamatWali: w.waliAlamat
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(waliRows), 'DataAlihWali');

  XLSX.writeFile(wb, filename);
}

// =========================================================================
// NATIVE MICROSOFT WORD (.DOCX) GENERATOR via window.docx v9.1.0
// =========================================================================

const assetByteCache = new Map();

async function fetchImageBytes(url) {
  if (assetByteCache.has(url)) return assetByteCache.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal memuat aset gambar: ${url}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  assetByteCache.set(url, buf);
  return buf;
}

function dataUrlToBytes(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.includes(',')) return null;
  const parts = dataUrl.split(',');
  const mime = (parts[0].match(/data:([^;]+)/) || [])[1] || 'image/jpeg';
  const bin = atob(parts[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return {
    bytes,
    type: mime.includes('png') ? 'png' : 'jpg'
  };
}

function getImageNaturalSize(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 400, h: img.naturalHeight || 300 });
    img.onerror = () => resolve({ w: 400, h: 300 });
    img.src = src;
  });
}

function fitDimensions(naturalW, naturalH, maxW, maxH) {
  const ratio = Math.min(maxW / (naturalW || 1), maxH / (naturalH || 1));
  return {
    width: Math.max(20, Math.round(naturalW * ratio)),
    height: Math.max(20, Math.round(naturalH * ratio))
  };
}

function mmToTwips(mm) {
  return Math.round(mm * 56.692913);
}

export async function exportToDocxNative({
  jenis,
  students = [],
  nominasiList = [],
  waliItem = null,
  profil,
  penggunaanMap = new Map(),
  berkasMap = new Map(),
  options = {},
  filename = 'Dokumen-PIP.docx',
  onProgress
}) {
  if (!window.docx) throw new Error('Library docx belum tersedia.');
  const D = window.docx;
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    BorderStyle,
    AlignmentType,
    ImageRun,
    PageOrientation,
    PageBreak,
    Footer
  } = D;

  const paper = options.paper || 'A4';
  const orientation = options.orientation || 'portrait';
  const basePaper = PAPER_PROFILES[paper] || PAPER_PROFILES.A4;
  // Pass portrait dimensions to docx@9 PageSize; PageOrientation.LANDSCAPE handles flip automatically!
  const pageSizeConfig = {
    width: mmToTwips(basePaper.wMm),
    height: mmToTwips(basePaper.hMm),
    orientation: orientation === 'landscape' ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT
  };
  const pageMargins = {
    top: mmToTwips(11),
    bottom: mmToTwips(14),
    footer: mmToTwips(6),
    left: mmToTwips(14),
    right: mmToTwips(14)
  };

  const loadDocxImage = async (customDataUrl, fallbackPath) => {
    const parsed = dataUrlToBytes(customDataUrl);
    if (parsed) {
      const sz = await getImageNaturalSize(customDataUrl);
      return { bytes: parsed.bytes, type: parsed.type, naturalW: sz.w, naturalH: sz.h };
    }
    const bytes = await fetchImageBytes(fallbackPath);
    return { bytes, type: 'png', naturalW: 200, naturalH: 200 };
  };

  // Preload custom or default brand/stamp assets
  const [logoMojAsset, logoSmpAsset, bannerBytes, stempelAsset] = await Promise.all([
    loadDocxImage(profil.logoKabDataUrl, './assets/img/logo-mojokerto.png'),
    loadDocxImage(profil.logoSekolahDataUrl, './assets/img/logo-smpn1.png'),
    fetchImageBytes('./assets/img/banner-pemanfaatan.png'),
    loadDocxImage(profil.stempelTtdDataUrl, './assets/img/stempel-ttd.png')
  ]);

  const noBorders = {
    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  };

  const thinBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
    left: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
    right: { style: BorderStyle.SINGLE, size: 4, color: '334155' }
  };

  const pText = (text, opts = {}) =>
    new Paragraph({
      alignment: opts.align || AlignmentType.LEFT,
      spacing: { before: opts.before ?? 20, after: opts.after ?? 40 },
      children: [
        new TextRun({
          text: String(text ?? ''),
          bold: Boolean(opts.bold),
          italics: Boolean(opts.italic),
          size: opts.size || 20, // half-points (20 = 10pt)
          color: opts.color || '0F172A',
          font: 'Calibri'
        })
      ]
    });

  const makeKopTable = () =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        ...noBorders,
        bottom: { style: BorderStyle.DOUBLE, size: 12, color: '0F172A' },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 14, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new ImageRun({
                      type: logoMojAsset.type,
                      data: logoMojAsset.bytes,
                      transformation: { width: 52, height: 64 }
                    })
                  ]
                })
              ]
            }),
            new TableCell({
              width: { size: 72, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                pText(profil.pemerintahKab || 'PEMERINTAH KABUPATEN MOJOKERTO', { align: AlignmentType.CENTER, bold: true, size: 22, after: 10 }),
                pText(profil.dinas || 'DINAS PENDIDIKAN', { align: AlignmentType.CENTER, bold: true, size: 22, after: 10 }),
                pText(profil.namaSekolah || 'SMP NEGERI 1 GONDANG', { align: AlignmentType.CENTER, bold: true, size: 26, after: 20 }),
                pText(`${profil.alamat} Telp. ${profil.telepon}`, { align: AlignmentType.CENTER, size: 16, after: 10 }),
                pText(`Email: ${profil.email} | NPSN: ${profil.npsn} NSS: ${profil.nss}`, { align: AlignmentType.CENTER, size: 16, after: 30 })
              ]
            }),
            new TableCell({
              width: { size: 14, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new ImageRun({
                      type: logoSmpAsset.type,
                      data: logoSmpAsset.bytes,
                      transformation: { width: 52, height: 64 }
                    })
                  ]
                })
              ]
            })
          ]
        })
      ]
    });

  const makeKvTable = (pairs, fontSize = 19) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        ...noBorders,
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
      },
      rows: pairs.map(
        ([k, v, bold]) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 28, type: WidthType.PERCENTAGE },
                borders: noBorders,
                children: [pText(k, { size: fontSize, after: 15 })]
              }),
              new TableCell({
                width: { size: 4, type: WidthType.PERCENTAGE },
                borders: noBorders,
                children: [pText(':', { size: fontSize, after: 15 })]
              }),
              new TableCell({
                width: { size: 68, type: WidthType.PERCENTAGE },
                borders: noBorders,
                children: [pText(v || '-', { size: fontSize, bold: Boolean(bold), after: 15 })]
              })
            ]
          })
      )
    });

  const makeTtdTable = (tgl, jab, nama, nip) => {
    const midChildren =
      options.includeStamp !== false
        ? [
            new Paragraph({
              alignment: AlignmentType.LEFT,
              children: [
                new ImageRun({
                  type: stempelAsset.type,
                  data: stempelAsset.bytes,
                  transformation: { width: 120, height: 92 }
                })
              ]
            })
          ]
        : [pText('', { after: 320 }), pText('', { after: 320 })];

    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        ...noBorders,
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({ width: { size: 55, type: WidthType.PERCENTAGE }, borders: noBorders, children: [pText('')] }),
            new TableCell({
              width: { size: 45, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                pText(tgl, { size: 19, after: 10 }),
                pText(jab, { size: 19, after: 10 }),
                ...midChildren,
                pText(nama, { size: 20, bold: true, after: 10 }),
                pText(nip, { size: 18, after: 10 })
              ]
            })
          ]
        })
      ]
    });
  };

  const makeSlotImageCell = async (dataUrl, label, maxW, maxH) => {
    const parsed = dataUrlToBytes(dataUrl);
    const content = [pText(label, { bold: true, size: 16, align: AlignmentType.CENTER, after: 30 })];
    if (parsed) {
      const sz = await getImageNaturalSize(dataUrl);
      const fit = fitDimensions(sz.w, sz.h, maxW, maxH);
      content.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new ImageRun({
              type: parsed.type,
              data: parsed.bytes,
              transformation: fit
            })
          ]
        })
      );
    } else {
      content.push(pText('(Belum diunggah)', { italic: true, size: 16, color: '64748B', align: AlignmentType.CENTER, before: 180, after: 180 }));
    }
    return new TableCell({
      borders: thinBorder,
      children: content
    });
  };

  const pushPageBreak = (arr) => {
    arr.push(new Paragraph({ children: [new PageBreak()] }));
  };

  const buildSkChildren = (s) => [
    makeKopTable(),
    pText('SURAT KETERANGAN', { align: AlignmentType.CENTER, bold: true, size: 24, before: 120, after: 10 }),
    pText(profil.noSuratKet, { align: AlignmentType.CENTER, size: 20, after: 100 }),
    pText('Yang bertanda tangan di bawah ini :'),
    makeKvTable([
      ['Nama', profil.kepalaSekolah, true],
      ['NIP', String(profil.nipKepalaSekolah || '').replace(/^NIP\.?\s*/i, '')],
      ['Jabatan', profil.jabatanKepala]
    ]),
    pText(
      `Dengan ini menerangkan dengan sebenarnya bahwa nama di bawah ini adalah benar-benar siswa ${profil.namaSekolah} Kabupaten Mojokerto pada Tahun Ajaran ${profil.tahunPelajaran}, dan anak tersebut TERCATAT DALAM SK PENERIMA PIP NOMOR : ${s.nomorSk}, Semester ${s.semesterId}, Tertanggal ${s.tanggalSk}.`,
      { align: AlignmentType.JUSTIFIED, before: 80, after: 80 }
    ),
    makeKvTable([
      ['Nomor Urut', String(s.noUrut), true],
      ['Nama', s.namaPd, true],
      ['Peserta Didik_ID', s.pesertaDidikId],
      ['Tempat / Tgl Lahir', `${s.tempatLahir}, ${s.tanggalLahir}`],
      ['NISN / NIK', `${s.nisn} / ${s.nik}`],
      ['Kelas / Rombel', `${s.kelas} / ${s.rombel}`],
      ['Nama Ayah', s.namaAyah || '-'],
      ['Nama Ibu Kandung', s.namaIbuKandung || '-'],
      ['No. Virtual Account', s.virtualAcc || '-'],
      ['No. Rekening', s.noRekening || '-', true],
      ['Nominal (Rp)', formatRupiah(s.nominal), true],
      ['Tahap / No. SK', `${s.tahapId} / ${s.nomorSk}`],
      ['Tanggal SK Tahap', s.tanggalSk],
      ['Keterangan', s.keteranganPencairan || '-'],
      ['Pengusul', s.namaPengusul || 'sekolah']
    ]),
    pText(
      'Demikian Surat Keterangan ini dibuat untuk persyaratan Pembukaan Rekening / Pencairan penerimaan PIP, dan dapat dipergunakan seperlunya.',
      { align: AlignmentType.JUSTIFIED, before: 80, after: 80 }
    ),
    makeTtdTable(profil.tglSuratKet, profil.jabatanSingkat, profil.kepalaSekolah, profil.nipKepalaSekolah)
  ];

  const buildPoChildren = (s) => [
    makeKopTable(),
    pText('SURAT PEMBERITAHUAN - KOORDINASI PENERIMA PIP', { align: AlignmentType.CENTER, bold: true, size: 22, before: 90, after: 10 }),
    pText(profil.noSuratPemberitahuan || profil.noSuratKet, { align: AlignmentType.CENTER, size: 18, after: 60 }),
    pText(`Yth. Bapak/Ibu Wali Murid dari Ananda ---- ${s.namaPd} ---- ${s.rombel} di Tempat`, { bold: true, size: 19, after: 50 }),
    pText(
      `Dengan ini Pengelola PIP ${profil.namaSekolah} memberitahukan kepada Bapak/Ibu Wali Murid bahwa Ananda tersebut di bawah ini adalah siswa ${profil.namaSekolah} Tahun Ajaran ${profil.tahunPelajaran} yang tercatat sebagai Penerima PIP dengan SK Nomor ${s.nomorSk}, Semester ${s.semesterId}, Tertanggal ${s.tanggalSk}.`,
      { align: AlignmentType.JUSTIFIED, size: 18, after: 60 }
    ),
    makeKvTable(
      [
        ['Nomor Urut / Rombel', `${s.noUrut} / ${s.rombel}`, true],
        ['Nama Rekening', s.namaRekening || s.namaPd, true],
        ['No. Rekening / VA', `${s.noRekening || '-'} / ${s.virtualAcc || '-'}`],
        ['Nama Bank Penyalur', profil.namaBankUker || 'BRI UNIT GONDANG'],
        ['Nominal (Rp)', formatRupiah(s.nominal), true],
        ['Keterangan', s.keteranganPencairan || '-'],
        ['Ket. Tahap', s.tahapKeterangan || '-']
      ],
      18
    ),
    pText(
      'NB: ATM & Buku Tabungan disimpan jangan sampai hilang. Mohon membuat laporan pembukuan pemanfaatan dana PIP (terlampir) rangkap 2 dilampiri foto pegang uang & struk, nota & foto barang, FK Akta Lahir, FK KTP Bapak/Ibu (atas-bawah 1 halaman), dan FK KK. Syarat foto: wajib FOKUS/JELAS, LURUS PRESISI, TIDAK MIRING/TERBALIK, dan tidak terpotong.',
      { size: 17, italic: true, before: 50, after: 50 }
    ),
    makeTtdTable(profil.tglSuratPemberitahuan || profil.tglSuratKet, profil.jabatanSingkat, profil.kepalaSekolah, profil.nipKepalaSekolah),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 50, after: 50 },
      children: [
        new ImageRun({
          type: 'png',
          data: bannerBytes,
          transformation: { width: 460, height: 150 }
        })
      ]
    }),
    pText('---------- Potong dan kembalikan ke sekolah ----------', { align: AlignmentType.CENTER, size: 16, after: 30 }),
    pText(
      `Saya Wali Murid dari ${s.namaPd} (${s.rombel}) telah mengetahui bahwa anak saya menerima buku tabungan & dana PIP sejumlah ${formatRupiah(s.nominal)} untuk memenuhi kebutuhan sekolah. Mohon diserahkan ke ${profil.petugasPenyerahan}.`,
      { size: 17, after: 20 }
    ),
    pText('Mojokerto, ...................... 2026     Wali Murid: ( .............................. )', { align: AlignmentType.RIGHT, size: 17 })
  ];

  const buildFormDanaChildren = async (s, u, b) => {
    const totals = computeUsageTotals(u, s.nominal);
    const items = (u.items || []).filter((it) => Number(it.jumlah) > 0 || (it.uraian && it.uraian.trim()));
    const rows = [
      new TableRow({
        children: ['NO', 'TANGGAL', 'URAIAN PENGELUARAN', 'JUMLAH (RP)'].map(
          (h) => new TableCell({ borders: thinBorder, children: [pText(h, { bold: true, size: 18, align: AlignmentType.CENTER })] })
        )
      }),
      new TableRow({
        children: [
          new TableCell({ borders: thinBorder, children: [pText('1', { align: AlignmentType.CENTER, size: 18 })] }),
          new TableCell({ borders: thinBorder, children: [pText(u.tanggalCairAktual || '-', { align: AlignmentType.CENTER, size: 18 })] }),
          new TableCell({ borders: thinBorder, children: [pText('Uang saku Harian (maksimal Rp 200.000,00)', { size: 18 })] }),
          new TableCell({ borders: thinBorder, children: [pText(formatRupiah(totals.saku), { align: AlignmentType.RIGHT, size: 18 })] })
        ]
      })
    ];
    items.forEach((it, idx) => {
      rows.push(
        new TableRow({
          children: [
            new TableCell({ borders: thinBorder, children: [pText(String(idx + 2), { align: AlignmentType.CENTER, size: 18 })] }),
            new TableCell({ borders: thinBorder, children: [pText(it.tanggal || '-', { align: AlignmentType.CENTER, size: 18 })] }),
            new TableCell({ borders: thinBorder, children: [pText(it.uraian || '-', { size: 18 })] }),
            new TableCell({ borders: thinBorder, children: [pText(Number(it.jumlah) > 0 ? formatRupiah(it.jumlah) : '-', { align: AlignmentType.RIGHT, size: 18 })] })
          ]
        })
      );
    });
    rows.push(
      new TableRow({
        children: [
          new TableCell({ columnSpan: 3, borders: thinBorder, children: [pText('TOTAL PENGELUARAN', { bold: true, align: AlignmentType.RIGHT, size: 18 })] }),
          new TableCell({ borders: thinBorder, children: [pText(formatRupiah(totals.totalPengeluaran), { bold: true, align: AlignmentType.RIGHT, size: 18 })] })
        ]
      }),
      new TableRow({
        children: [
          new TableCell({ columnSpan: 3, borders: thinBorder, children: [pText('SISA SALDO', { bold: true, align: AlignmentType.RIGHT, size: 18 })] }),
          new TableCell({ borders: thinBorder, children: [pText(formatRupiah(totals.sisaSaldo), { bold: true, align: AlignmentType.RIGHT, size: 18 })] })
        ]
      })
    );

    const waliTtdParsed = b && b.ttdWali ? dataUrlToBytes(b.ttdWali) : null;
    const waliTtdChildren = [
      pText(u.tanggalLaporan || 'Mojokerto, ................. 2026', { align: AlignmentType.CENTER, size: 18, after: 10 }),
      pText('Mengetahui, Wali Murid,', { align: AlignmentType.CENTER, size: 18, after: 10 })
    ];
    if (waliTtdParsed) {
      const sz = await getImageNaturalSize(b.ttdWali);
      const fit = fitDimensions(sz.w, sz.h, 130, 48);
      waliTtdChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new ImageRun({ type: waliTtdParsed.type, data: waliTtdParsed.bytes, transformation: fit })]
        })
      );
    } else {
      waliTtdChildren.push(pText('', { after: 240 }));
    }
    waliTtdChildren.push(pText(`( ${u.namaWaliPenandatangan || '.........................'} )`, { align: AlignmentType.CENTER, bold: true, size: 18 }));

    const bottomSignTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { ...noBorders, insideHorizontal: noBorders.top, insideVertical: noBorders.top },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 58, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                pText(
                  'Lampiran (melekat di bawah): 1. Foto pegang uang & struk; 2. Foto nota & barang; 3. FK KTP Bapak/Ibu (atas-bawah 1 hal); 4. FK KK & Akta Lahir.',
                  { size: 17, before: 40, after: 40 }
                )
              ]
            }),
            new TableCell({
              width: { size: 42, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: waliTtdChildren
            })
          ]
        })
      ]
    });

    return [
      pText('LAMPIRAN PEMBUKUAN PEMASUKAN DAN PENGELUARAN', { align: AlignmentType.CENTER, bold: true, size: 22, after: 10 }),
      pText(`DANA PIP TAHUN AJARAN ${profil.tahunPelajaran} • Semester ${s.semesterId}`, { align: AlignmentType.CENTER, size: 19, after: 80 }),
      makeKvTable(
        [
          ['Nama Sekolah', profil.namaSekolah, true],
          ['Nama Penerima / No. Urut', `${s.namaPd} (No. ${s.noUrut})`, true],
          ['No. Rekening / Tahap', `${s.noRekening || '-'} / Tahap ${s.tahapId}`],
          ['Kelas / Rombel', `${s.kelas} / ${s.rombel}`],
          ['Pemasukan Dana PIP', `${formatRupiah(totals.cair)} (SK ${s.nomorSk})`, true]
        ],
        18
      ),
      pText('Rincian Pengeluaran (Penggunaan Dana PIP):', { bold: true, size: 19, before: 80, after: 40 }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows
      }),
      pText('', { after: 40 }),
      bottomSignTable
    ];
  };

  const buildFotoChildren = async (s, b) => {
    const c1 = await makeSlotImageCell(b.fotoPegangUang, '1. FOTO PEGANG UANG + ATM', 210, 175);
    const c2 = await makeSlotImageCell(b.fotoStruk, '2. FOTO STRUK PENARIKAN', 210, 175);
    const c3 = await makeSlotImageCell(b.fotoNota, '3. FOTO NOTA PEMBELIAN', 210, 175);
    const c4 = await makeSlotImageCell(b.fotoBarang, '4. FOTO BARANG DIBELI', 210, 175);
    return [
      pText(`LAMPIRAN FOTO LAPORAN PIP — No. ${s.noUrut} • ${s.namaPd} (${s.rombel})`, { bold: true, size: 20, align: AlignmentType.CENTER, after: 80 }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [new TableRow({ children: [c1, c2] }), new TableRow({ children: [c3, c4] })]
      })
    ];
  };

  const buildBerkasChildren = async (s, b) => {
    const mode = options.modeBerkas || b.modeBerkas || 'satuhalaman';
    const header = pText(`BERKAS PENDUKUNG (KTP, KK, AKTA LAHIR) — No. ${s.noUrut} • ${s.namaPd} (${s.rombel})`, {
      bold: true,
      size: 19,
      align: AlignmentType.CENTER,
      after: 60
    });

    if (mode === 'terpisah') {
      const ktpB = await makeSlotImageCell(b.ktpBapak, '1A. FOTOKOPI KTP BAPAK', 360, 210);
      const ktpI = await makeSlotImageCell(b.ktpIbu, '1B. FOTOKOPI KTP IBU', 360, 210);
      const kk = await makeSlotImageCell(b.kartuKeluarga, '2. FOTOKOPI KARTU KELUARGA (KK)', 460, 480);
      const akta = await makeSlotImageCell(b.aktaLahir, '3. FOTOKOPI AKTA KELAHIRAN', 460, 480);
      return [
        header,
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ children: [ktpB] }), new TableRow({ children: [ktpI] })] }),
        new Paragraph({ children: [new PageBreak()] }),
        header,
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ children: [kk] })] }),
        new Paragraph({ children: [new PageBreak()] }),
        header,
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ children: [akta] })] })
      ];
    }

    // 1 halaman gabung: KTP Bapak & Ibu atas-bawah + KK + Akta
    const ktpB = await makeSlotImageCell(b.ktpBapak, '1A. FK KTP BAPAK', 200, 120);
    const ktpI = await makeSlotImageCell(b.ktpIbu, '1B. FK KTP IBU', 200, 120);
    const kk = await makeSlotImageCell(b.kartuKeluarga, '2. FK KARTU KELUARGA (KK)', 225, 255);
    const akta = await makeSlotImageCell(b.aktaLahir, '3. FK AKTA KELAHIRAN', 450, 240);

    return [
      header,
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ children: [ktpB, kk] }),
          new TableRow({
            children: [
              ktpI,
              new TableCell({
                borders: thinBorder,
                children: [
                  pText('Catatan: KTP Bapak & Ibu disusun atas-bawah pada 1 halaman bersama KK & Akta Lahir (melekat di bawah Form Penggunaan Dana PIP).', {
                    size: 16,
                    italic: true,
                    align: AlignmentType.CENTER,
                    before: 180
                  })
                ]
              })
            ]
          })
        ]
      }),
      pText('', { after: 40 }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [new TableRow({ children: [akta] })]
      })
    ];
  };

  const allChildren = [];

  if (jenis === 'nominasi_kolektif' || jenis === 'daftar_penerima_kolektif' || jenis === 'rekap_nota') {
    const isNom = jenis === 'nominasi_kolektif';
    const isNota = jenis === 'rekap_nota';
    const list = isNom ? nominasiList : students;
    allChildren.push(
      pText(
        isNom
          ? 'DAFTAR PENERIMA NOMINASI PIP'
          : isNota
          ? 'REKAPITULASI NOTA & SALDO PEMANFAATAN DANA PIP'
          : 'DAFTAR PENERIMA PIP SMPN 1 GONDANG',
        { align: AlignmentType.CENTER, bold: true, size: 22, after: 60 }
      )
    );
    const headerCols = isNota
      ? ['No', 'Nama Siswa', 'Rombel', 'Tahap', 'Cair', 'Saku', 'Belanja', 'Total', 'Saldo']
      : ['No', 'Nama Siswa', 'Rombel', 'NISN / NIK', 'No. Rekening', 'Virtual Account', 'Nominal', 'Tahap / SK'];
    const tableRows = [
      new TableRow({
        children: headerCols.map(
          (h) => new TableCell({ borders: thinBorder, children: [pText(h, { bold: true, size: 16, align: AlignmentType.CENTER })] })
        )
      })
    ];
    list.forEach((s) => {
      if (isNota) {
        const u = penggunaanMap.get(s.id) || createDefaultUsage(s);
        const t = computeUsageTotals(u, s.nominal);
        const vals = [String(s.noUrut), s.namaPd, s.rombel, s.tahapId, formatRupiah(t.cair), formatRupiah(t.saku), formatRupiah(t.itemTotal), formatRupiah(t.totalPengeluaran), formatRupiah(t.sisaSaldo)];
        tableRows.push(new TableRow({ children: vals.map((v) => new TableCell({ borders: thinBorder, children: [pText(v, { size: 15 })] })) }));
      } else {
        const vals = [String(s.noUrut), s.namaPd, s.rombel, `${s.nisn}\n${s.nik}`, s.noRekening, s.virtualAcc, formatRupiah(s.nominal), `T.${s.tahapId}\n${s.nomorSk}`];
        tableRows.push(new TableRow({ children: vals.map((v) => new TableCell({ borders: thinBorder, children: [pText(v, { size: 15 })] })) }));
      }
    });
    allChildren.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: tableRows }));
  } else if (jenis === 'sk_nominasi_aktivasi') {
    for (let i = 0; i < nominasiList.length; i++) {
      if (onProgress) onProgress(i + 1, nominasiList.length);
      const n = nominasiList[i];
      if (i > 0) pushPageBreak(allChildren);
      allChildren.push(
        makeKopTable(),
        pText('SURAT KETERANGAN AKTIVASI REKENING SIMPEL PIP', { align: AlignmentType.CENTER, bold: true, size: 22, before: 90, after: 10 }),
        pText(profil.noSuratNom, { align: AlignmentType.CENTER, size: 18, after: 60 }),
        makeKvTable([
          ['Nama Siswa', n.namaPd, true],
          ['Kelas / Rombel', `${n.kelas} / ${n.rombel}`],
          ['Nomor Rekening', n.noRekening, true],
          ['Virtual Account', n.virtualAcc],
          ['Nominal / Tahap', `${formatRupiah(n.nominal)} / Tahap ${n.tahapId}`],
          ['SK Nominasi', n.nomorSk],
          ['Keterangan', n.keteranganPencairan]
        ]),
        makeTtdTable(profil.tglSuratNom, profil.jabatanSingkat, profil.kepalaSekolah, profil.nipKepalaSekolah),
        pText('SURAT TANDA TERIMA DOKUMEN AKTIVASI', { bold: true, size: 19, before: 80, after: 30 }),
        pText(`Sudah diterima dokumen aktivasi rekening atas nama ${n.namaPd} (${n.rombel}) dengan lampiran KTP Bapak/Ibu (atas-bawah), KK, dan Akta Lahir.`, { size: 18 })
      );
    }
  } else if (jenis === 'alih_wali' && waliItem) {
    allChildren.push(
      makeKopTable(),
      pText('SURAT KETERANGAN PINDAH WALI', { align: AlignmentType.CENTER, bold: true, size: 22, before: 100, after: 10 }),
      pText(waliItem.noSurat, { align: AlignmentType.CENTER, size: 19, after: 80 }),
      makeKvTable([
        ['Kepala Sekolah', profil.kepalaSekolah, true],
        ['NIP', profil.nipKepalaSekolah],
        ['Pemberi Kuasa (Ortu)', `${waliItem.ortuNama} (${waliItem.ortuHubungan})`, true],
        ['NIK / Alamat Ortu', `${waliItem.ortuNik} — ${waliItem.ortuAlamat}`],
        ['Penerima Kuasa (Wali)', `${waliItem.waliNama} (${waliItem.waliHubungan})`, true],
        ['NIK / Alamat Wali', `${waliItem.waliNik} — ${waliItem.waliAlamat}`]
      ]),
      pText(
        `Demikian Surat Keterangan Pindah Wali ini dibuat untuk persyaratan aktivasi rekening / pencairan dana PIP atas nama ${waliItem.namaSiswa}.`,
        { before: 80, after: 80 }
      ),
      makeTtdTable(waliItem.tglSk || profil.tglSuratKet, profil.jabatanSingkat, profil.kepalaSekolah, profil.nipKepalaSekolah)
    );
  } else if (jenis === 'cover_label') {
    allChildren.push(
      pText('DOKUMEN LAPORAN PIP', { align: AlignmentType.CENTER, bold: true, size: 36, before: 400, after: 40 }),
      pText(`TAHUN ${String(profil.tahunPelajaran).slice(0, 4)} • ${profil.namaSekolah}`, { align: AlignmentType.CENTER, bold: true, size: 24, after: 200 }),
      pText('ISI DOKUMEN :', { bold: true, size: 22, after: 60 }),
      pText('1. Instrumen Monitoring & Evaluasi PIP'),
      pText(`2. SK TIM Pengelola PIP (NPSN ${profil.npsn})`),
      pText('3. Peraturan PIP / Persesjen No. 10 Tahun 2025'),
      pText('4. Dokumentasi koordinasi aktivasi dan pengambilan Dana PIP'),
      pText('5. Daftar penerima PIP & Foto bukti penarikan dana PIP'),
      pText('6. Nota penggunaan Dana PIP, foto barang, FK Akta, FK KTP Ortu & FK KK', { after: 200 }),
      pText(`${profil.namaSekolah} | ${profil.alamat} | Email: ${profil.email}`, { align: AlignmentType.CENTER, size: 18 })
    );
  } else if (jenis === 'sk_tim') {
    const skCfg = { ...DEFAULT_SK_TIM_CONFIG, ...(profil.skTimConfig || {}) };
    const tahunPel = profil.tahunPelajaran || '2026/2027';
    const fillYear = (txt) => String(txt || '').replace(/\{TAHUN\}/g, tahunPel);
    const tugasItems = Array.isArray(skCfg.tugasTim) && skCfg.tugasTim.length ? skCfg.tugasTim : DEFAULT_SK_TIM_CONFIG.tugasTim;
    allChildren.push(
      makeKopTable(),
      pText(`KEPUTUSAN KEPALA ${profil.namaSekolah}`, { align: AlignmentType.CENTER, bold: true, size: 22, before: 100, after: 10 }),
      pText(profil.noSuratTimPip || 'Nomor : 800/119/416-101.47/2026', { align: AlignmentType.CENTER, size: 19, after: 40 }),
      pText(`${skCfg.tentang} Tahun Pelajaran ${tahunPel}`, { align: AlignmentType.CENTER, bold: true, size: 19, after: 60 }),
      makeKvTable([
        ['Menimbang', fillYear(skCfg.menimbang)],
        ['Mengingat', fillYear(skCfg.mengingat)],
        ['Memperhatikan', fillYear(skCfg.memperhatikan)],
        ['Pertama', fillYear(skCfg.diktumPertama)],
        ['Kedua', fillYear(skCfg.diktumKedua)],
        ['Ketiga', fillYear(skCfg.diktumKetiga)],
        ['Keempat', fillYear(skCfg.diktumKeempat)],
        ['Kelima', fillYear(skCfg.diktumKelima)]
      ], 17),
      pText('SUSUNAN TIM PENGELOLA:', { bold: true, size: 19, before: 80, after: 40 }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: ['No', 'Nama', 'Jabatan Dinas', 'Jabatan Tim'].map(
              (h) => new TableCell({ borders: thinBorder, children: [pText(h, { bold: true, size: 18 })] })
            )
          }),
          ...(profil.timPengelola || []).map(
            (t, idx) =>
              new TableRow({
                children: [String(t.no || idx + 1), t.nama, t.jabatanDinas, t.jabatanTim].map(
                  (v) => new TableCell({ borders: thinBorder, children: [pText(v, { size: 18 })] })
                )
              })
          )
        ]
      }),
      pText('TUGAS TIM PENGELOLA:', { bold: true, size: 19, before: 80, after: 30 }),
      ...tugasItems.map((tg, idx) => pText(`${idx + 1}. ${tg}`, { size: 17, after: 15 })),
      makeTtdTable(`Gondang, ${profil.tglSuratTimPip || '13 Juli 2026'}`, 'Kepala SMPN 1 Gondang,', profil.kepalaDefinitif || profil.kepalaSekolah, profil.nipDefinitif || profil.nipKepalaSekolah)
    );
  } else if (jenis === 'instrumen_monev') {
    allChildren.push(
      pText('INSTRUMEN MONITORING DAN EVALUASI PIP', { align: AlignmentType.CENTER, bold: true, size: 22, after: 20 }),
      pText(`${profil.nomenklatur} (NPSN ${profil.npsn}) — Total Penerima: ${students.length} Siswa`, { align: AlignmentType.CENTER, size: 19, after: 80 }),
      pText('Ringkasan Larangan Temuan Tim PIP Pusat:', { bold: true, size: 19, after: 30 }),
      pText('1. Dilarang digunakan untuk menabung di sekolah.'),
      pText('2. Dilarang membeli sepatu selain warna hitam.'),
      pText('3. Dilarang membeli kostum/sepatu ekstrakurikuler.'),
      pText('4. Pembelian tanpa nota tidak diperbolehkan.'),
      pText('5. Foto barang yang dibeli wajib dilampirkan.')
    );
  } else {
    // Student-based documents (1 student or batch 55 students)
    for (let i = 0; i < students.length; i++) {
      if (onProgress) onProgress(i + 1, students.length);
      const s = students[i];
      const u = penggunaanMap.get(s.id) || createDefaultUsage(s);
      const b = berkasMap.get(s.id) || createDefaultBerkas(s.id);
      if (i > 0) pushPageBreak(allChildren);

      if (jenis === 'surat_keterangan') {
        allChildren.push(...buildSkChildren(s));
      } else if (jenis === 'surat_pemberitahuan') {
        allChildren.push(...buildPoChildren(s));
      } else if (jenis === 'form_dana_saja') {
        allChildren.push(...(await buildFormDanaChildren(s, u, b)));
      } else if (jenis === 'foto_laporan_saja') {
        allChildren.push(...(await buildFotoChildren(s, b)));
      } else if (jenis === 'berkas_pendukung_saja') {
        allChildren.push(...(await buildBerkasChildren(s, b)));
      } else if (jenis === 'form_dana_berkas') {
        allChildren.push(...(await buildFormDanaChildren(s, u, b)));
        pushPageBreak(allChildren);
        allChildren.push(...(await buildFotoChildren(s, b)));
        pushPageBreak(allChildren);
        allChildren.push(...(await buildBerkasChildren(s, b)));
      } else if (jenis === 'surat_pernyataan') {
        allChildren.push(
          makeKopTable(),
          pText('SURAT PERNYATAAN', { align: AlignmentType.CENTER, bold: true, size: 22, before: 90, after: 60 }),
          makeKvTable([
            ['Orang Tua dari', s.namaPd, true],
            ['Nama Ayah / Ibu', `${s.namaAyah || '-'} / ${s.namaIbuKandung || '-'}`],
            ['Rombel / NISN', `${s.rombel} / ${s.nisn}`],
            ['Nominal / Rekening', `${formatRupiah(s.nominal)} / ${s.noRekening}`],
            ['Status Struk', u.statusStruk || 'Ada'],
            ['Catatan', u.catatanPernyataan || 'Sesuai transaksi pencairan & nota terlampir']
          ]),
          pText('Demikian Surat Pernyataan ini dibuat dengan sebenar-benarnya sesuai Persejen No. 10 Tahun 2025.', { before: 80, after: 80 }),
          pText(`Gondang, ............. 2026   |   Yang Membuat Pernyataan: ${u.namaWaliPenandatangan || s.namaIbuKandung}`, { align: AlignmentType.RIGHT, bold: true })
        );
      } else {
        // paket_lengkap (default)
        if (options.includeSk !== false) {
          allChildren.push(...buildSkChildren(s));
          pushPageBreak(allChildren);
        }
        allChildren.push(...buildPoChildren(s));
        pushPageBreak(allChildren);
        allChildren.push(...(await buildFormDanaChildren(s, u, b)));
        pushPageBreak(allChildren);
        allChildren.push(...(await buildFotoChildren(s, b)));
        pushPageBreak(allChildren);
        allChildren.push(...(await buildBerkasChildren(s, b)));
      }
    }
  }

  const docxFooterMeta = formatPrintFooterParts(new Date());
  const footerBorders = {
    ...noBorders,
    top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  };
  const docxFooter = new Footer({
    children: [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: footerBorders,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 55, type: WidthType.PERCENTAGE },
                borders: footerBorders,
                children: [
                  pText(docxFooterMeta.leftText, {
                    align: AlignmentType.LEFT,
                    bold: true,
                    size: 14,
                    color: '475569',
                    before: 40,
                    after: 0
                  })
                ]
              }),
              new TableCell({
                width: { size: 45, type: WidthType.PERCENTAGE },
                borders: footerBorders,
                children: [
                  pText(docxFooterMeta.rightText, {
                    align: AlignmentType.RIGHT,
                    size: 14,
                    color: '475569',
                    before: 40,
                    after: 0
                  })
                ]
              })
            ]
          })
        ]
      })
    ]
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: pageSizeConfig,
            margin: pageMargins
          }
        },
        footers: {
          default: docxFooter
        },
        children: allChildren
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  triggerDownloadBlob(blob, filename);
}
