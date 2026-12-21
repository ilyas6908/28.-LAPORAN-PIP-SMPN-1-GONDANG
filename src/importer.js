// Spreadsheet (.xlsb / .xlsx / .csv) importer and mobile image compressor/rotator

const HEADER_ALIASES = {
  no: ['no', 'no.', 'nomor', 'urut', 'nomorurut'],
  peserta_didik_id: ['pesertadidikid', 'peserta_didik_id', 'pdid'],
  sekolah_id: ['sekolahid', 'sekolah_id'],
  npsn: ['npsn'],
  nomenklatur: ['nomenklatur', 'namasekolah', 'sekolah'],
  kelas: ['kelas', 'tingkat'],
  rombel: ['rombel', 'kelasrombel'],
  nama_pd: ['namapd', 'nama_pd', 'namapesertadidik', 'namasiswa', 'nama'],
  nama_ibu_kandung: ['namaibukandung', 'nama_ibu_kandung', 'namaibu', 'ibu'],
  nama_ayah: ['namaayah', 'nama_ayah', 'ayah'],
  tanggal_lahir: ['tanggallahir', 'tanggal_lahir', 'tgllahir'],
  tempat_lahir: ['tempatlahir', 'tempat_lahir', 'tmplahir'],
  nisn: ['nisn'],
  nik: ['nik'],
  jenis_kelamin: ['jeniskelamin', 'jenis_kelamin', 'jk', 'kelamin'],
  nominal: ['nominal', 'besaran', 'danapip'],
  no_rekening: ['norekening', 'no_rekening', 'rekening', 'norek'],
  tahap_id: ['tahapid', 'tahap_id', 'tahap'],
  nomor_sk: ['nomorsk', 'nomor_sk', 'nosk'],
  tanggal_sk: ['tanggalsk', 'tanggal_sk', 'tglsk'],
  nama_rekening: ['namarekening', 'nama_rekening', 'statusaktivasi'],
  tanggal_cair: ['tanggalcair', 'tanggal_cair', 'tglcair', 'tanggalaktivasi', 'tanggal_aktivasi'],
  status_cair: ['statuscair', 'status_cair'],
  no_KIP: ['nokip', 'no_kip'],
  no_KKS: ['nokks', 'no_kks'],
  no_KPS: ['nokps', 'no_kps'],
  virtual_acc: ['virtualacc', 'virtual_acc', 'va', 'pipid'],
  nama_kartu: ['namakartu', 'nama_kartu'],
  semester_id: ['semesterid', 'semester_id', 'semester'],
  layak_pip: ['layakpip', 'layak_pip'],
  keterangan_pencairan: ['keteranganpencairan', 'keterangan_pencairan', 'keterangan'],
  confirmation_text: ['confirmationtext', 'confirmation_text'],
  tahap_keterangan: ['tahapketerangan', 'tahap_keterangan', 'kettahap'],
  nama_pengusul: ['namapengusul', 'nama_pengusul', 'pengusul']
};

// Positional fallback indices (0-based) for standard 34-column SIPINTAR export
const COL_IDX_SIPINTAR = {
  no: 0,
  peserta_didik_id: 1,
  sekolah_id: 2,
  npsn: 3,
  nomenklatur: 4,
  kelas: 5,
  rombel: 6,
  nama_pd: 7,
  nama_ibu_kandung: 8,
  nama_ayah: 9,
  tanggal_lahir: 10,
  tempat_lahir: 11,
  nisn: 12,
  nik: 13,
  jenis_kelamin: 14,
  nominal: 15,
  no_rekening: 16,
  tahap_id: 17,
  nomor_sk: 18,
  tanggal_sk: 19,
  nama_rekening: 20,
  tanggal_cair: 21,
  status_cair: 22,
  no_KIP: 23,
  no_KKS: 24,
  no_KPS: 25,
  virtual_acc: 26,
  nama_kartu: 27,
  semester_id: 28,
  layak_pip: 29,
  keterangan_pencairan: 30,
  confirmation_text: 31,
  tahap_keterangan: 32,
  nama_pengusul: 33
};

function normKey(v) {
  return String(v || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function formatCellValue(v) {
  if (v === null || v === undefined) return '';
  let s = String(v).trim();
  if (s.startsWith("'")) s = s.slice(1);
  return s;
}

export async function inspectSpreadsheetFile(file) {
  if (!window.XLSX) {
    throw new Error('Library pembaca Excel (SheetJS) belum termuat.');
  }
  const buffer = await file.arrayBuffer();
  const wb = window.XLSX.read(buffer, { type: 'array', cellDates: false });
  return {
    fileName: file.name,
    sheetNames: wb.SheetNames,
    workbook: wb
  };
}

/**
 * Extracts normalized student rows from a workbook sheet.
 * Automatically finds the header row containing nama_pd / nisn / peserta_didik_id.
 */
export function parseSheetToStudentRows(wb, sheetName) {
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error(`Sheet "${sheetName}" tidak ditemukan.`);
  const aoa = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });

  let headerRowIdx = -1;
  for (let r = 0; r < Math.min(35, aoa.length); r++) {
    const row = aoa[r] || [];
    const normalizedCells = row.map(normKey);
    if (
      normalizedCells.includes('namapd') ||
      normalizedCells.includes('pesertadidikid') ||
      (normalizedCells.includes('nisn') && normalizedCells.includes('nik'))
    ) {
      headerRowIdx = r;
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error(
      `Baris header SIPINTAR (nama_pd / nisn / peserta_didik_id) tidak ditemukan pada sheet "${sheetName}".`
    );
  }

  const headerRow = aoa[headerRowIdx];
  const fieldColMap = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const idx = headerRow.findIndex((cell) => aliases.includes(normKey(cell)));
    if (idx !== -1) {
      fieldColMap[field] = idx;
    }
  }

  // Detect optional numeric column subheader row (1, 2, 3, ..., 34) right below header
  let startRow = headerRowIdx + 1;
  if (aoa[startRow] && normKey(aoa[startRow][0]) === '1' && normKey(aoa[startRow][1]) === '2') {
    startRow++;
  }

  const results = [];
  for (let r = startRow; r < aoa.length; r++) {
    const row = aoa[r];
    if (!row || row.length === 0) continue;

    const getVal = (field) => {
      const col = fieldColMap[field] !== undefined ? fieldColMap[field] : COL_IDX_SIPINTAR[field];
      return col !== undefined && col < row.length ? formatCellValue(row[col]) : '';
    };

    const nama = getVal('nama_pd');
    if (!nama || /^total$/i.test(nama)) continue;

    results.push({
      'No.': getVal('no') || String(results.length + 1),
      peserta_didik_id: getVal('peserta_didik_id'),
      sekolah_id: getVal('sekolah_id'),
      npsn: getVal('npsn'),
      nomenklatur: getVal('nomenklatur'),
      kelas: getVal('kelas'),
      rombel: getVal('rombel'),
      nama_pd: nama,
      nama_ibu_kandung: getVal('nama_ibu_kandung'),
      nama_ayah: getVal('nama_ayah'),
      tanggal_lahir: getVal('tanggal_lahir'),
      tempat_lahir: getVal('tempat_lahir'),
      nisn: getVal('nisn'),
      nik: getVal('nik'),
      jenis_kelamin: getVal('jenis_kelamin'),
      nominal: getVal('nominal'),
      no_rekening: getVal('no_rekening'),
      tahap_id: getVal('tahap_id'),
      nomor_sk: getVal('nomor_sk'),
      tanggal_sk: getVal('tanggal_sk'),
      nama_rekening: getVal('nama_rekening'),
      tanggal_cair: getVal('tanggal_cair'),
      status_cair: getVal('status_cair'),
      no_KIP: getVal('no_KIP'),
      no_KKS: getVal('no_KKS'),
      no_KPS: getVal('no_KPS'),
      virtual_acc: getVal('virtual_acc'),
      nama_kartu: getVal('nama_kartu'),
      semester_id: getVal('semester_id'),
      layak_pip: getVal('layak_pip'),
      keterangan_pencairan: getVal('keterangan_pencairan'),
      confirmation_text: getVal('confirmation_text'),
      tahap_keterangan: getVal('tahap_keterangan'),
      nama_pengusul: getVal('nama_pengusul')
    });
  }

  return results;
}

function loadImageElementFromFile(file) {
  return new Promise((resolve, reject) => {
    const useObjUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';
    if (useObjUrl) {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Gambar tidak dapat dibaca (bila foto format HEIC iPhone, simpan/ubah ke JPG atau screenshot dulu).'));
      };
      img.src = objUrl;
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses an uploaded photo or document scan so IndexedDB can easily store 300+ images
 * while keeping crisp print legibility for KTP, KK, Akta, and receipts.
 */
export async function compressImageFile(file, maxDim = 1400, quality = 0.82) {
  const img = await loadImageElementFromFile(file);
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (w > maxDim || h > maxDim) {
    const ratio = Math.min(maxDim / w, maxDim / h);
    w = Math.round(w * ratio);
    h = Math.round(h * ratio);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

export function rotateDataUrl(dataUrl, degrees = 90) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const rad = (degrees * Math.PI) / 180;
      const swap = Math.abs(degrees) % 180 === 90;
      const w = swap ? img.height : img.width;
      const h = swap ? img.width : img.height;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.rotate(rad);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => reject(new Error('Gagal memutar gambar.'));
    img.src = dataUrl;
  });
}

/**
 * Compresses brand/stamp assets while preserving PNG transparency for stamps & school/district logos.
 */
export async function compressBrandAssetFile(file, maxDim = 640) {
  const img = await loadImageElementFromFile(file);
  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (w > maxDim || h > maxDim) {
    const ratio = Math.min(maxDim / w, maxDim / h);
    w = Math.round(w * ratio);
    h = Math.round(h * ratio);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const isPng = /png/i.test(file.type || '') || /\.png$/i.test(file.name || '');
  if (!isPng) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);
  return isPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
}

/**
 * Applies crop percentages (left/top/right/bottom 0..0.4), rotation (0/90/180/270),
 * and brightness/contrast enhancement for precision Tim PIP photo correction.
 */
export function adjustPhotoPrecision(
  dataUrl,
  { cropLeft = 0, cropTop = 0, cropRight = 0, cropBottom = 0, rotateDeg = 0, brightness = 100, contrast = 100, maxDim = 1400 } = {}
) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;

      const sx = Math.round(srcW * Math.max(0, Math.min(0.45, cropLeft)));
      const sy = Math.round(srcH * Math.max(0, Math.min(0.45, cropTop)));
      const rx = Math.round(srcW * Math.max(0, Math.min(0.45, cropRight)));
      const by = Math.round(srcH * Math.max(0, Math.min(0.45, cropBottom)));
      const cw = Math.max(40, srcW - sx - rx);
      const ch = Math.max(40, srcH - sy - by);

      const normDeg = ((rotateDeg % 360) + 360) % 360;
      const swap = normDeg === 90 || normDeg === 270;
      let outW = swap ? ch : cw;
      let outH = swap ? cw : ch;
      if (outW > maxDim || outH > maxDim) {
        const ratio = Math.min(maxDim / outW, maxDim / outH);
        outW = Math.round(outW * ratio);
        outH = Math.round(outH * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
      ctx.filter = 'brightness(' + brightness + '%) contrast(' + contrast + '%)';
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate((normDeg * Math.PI) / 180);
      const drawW = swap ? outH : outW;
      const drawH = swap ? outW : outH;
      ctx.drawImage(img, sx, sy, cw, ch, -drawW / 2, -drawH / 2, drawW, drawH);

      const keepPng = typeof dataUrl === 'string' && dataUrl.startsWith('data:image/png');
      resolve(keepPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88));
    };
    img.onerror = () => reject(new Error('Gagal memproses penyesuaian foto.'));
    img.src = dataUrl;
  });
}
