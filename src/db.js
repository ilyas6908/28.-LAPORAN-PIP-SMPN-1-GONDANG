import { DEFAULT_ADMIN_PIN, DEFAULT_AGENDA_PIP, DEFAULT_PROFIL_SEKOLAH, DEFAULT_SK_TIM_CONFIG, RAW_SEED_DATA } from './seed-data.js';

const DB_NAME = 'SimPipSmpn1GondangDB';
const DB_VERSION = 2;

// Object store names intentionally contain NO underscore (_) characters
export const STORES = {
  PROFIL: 'ProfilSekolah',
  PENERIMA: 'PenerimaPIP',
  NOMINASI: 'SKNominasi',
  PENGGUNAAN: 'PenggunaanDana',
  BERKAS: 'BerkasDanFoto',
  WALI: 'DataAlihWali',
  LOG: 'LogDokumen',
  AGENDA: 'AgendaPIP'
};

// Client-side in-memory cache for zero-latency menu switching
const memCache = {
  initialized: false,
  profil: null,
  penerima: null,
  nominasi: null,
  penggunaanMap: null,
  berkasMap: null,
  waliList: null,
  logList: null,
  agendaList: null
};

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORES.PROFIL)) {
        db.createObjectStore(STORES.PROFIL, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.PENERIMA)) {
        db.createObjectStore(STORES.PENERIMA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.NOMINASI)) {
        db.createObjectStore(STORES.NOMINASI, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.PENGGUNAAN)) {
        db.createObjectStore(STORES.PENGGUNAAN, { keyPath: 'siswaId' });
      }
      if (!db.objectStoreNames.contains(STORES.BERKAS)) {
        db.createObjectStore(STORES.BERKAS, { keyPath: 'siswaId' });
      }
      if (!db.objectStoreNames.contains(STORES.WALI)) {
        db.createObjectStore(STORES.WALI, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.LOG)) {
        db.createObjectStore(STORES.LOG, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.AGENDA)) {
        db.createObjectStore(STORES.AGENDA, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function txGetAll(storeName) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      })
  );
}

function txPut(storeName, item) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(item);
        tx.oncomplete = () => resolve(item);
        tx.onerror = () => reject(tx.error);
      })
  );
}

function txPutMany(storeName, items, clearFirst = false) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        if (clearFirst) store.clear();
        for (const item of items) {
          store.put(item);
        }
        tx.oncomplete = () => resolve(items.length);
        tx.onerror = () => reject(tx.error);
      })
  );
}

function txDelete(storeName, key) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      })
  );
}

function normalizePenerimaRow(raw, idx) {
  const noUrut = parseInt(raw['No.'] || raw.noUrut || idx + 1, 10) || idx + 1;
  const id = String(raw.peserta_didik_id || raw.id || `pip-${noUrut}-${Date.now()}`);
  const nominalNum = parseInt(String(raw.nominal || '0').replace(/[^\d]/g, ''), 10) || 0;
  return {
    id,
    noUrut,
    pesertaDidikId: String(raw.peserta_didik_id || raw.pesertaDidikId || id),
    sekolahId: String(raw.sekolah_id || raw.sekolahId || DEFAULT_PROFIL_SEKOLAH.sekolahId),
    npsn: String(raw.npsn || DEFAULT_PROFIL_SEKOLAH.npsn),
    nomenklatur: String(raw.nomenklatur || DEFAULT_PROFIL_SEKOLAH.nomenklatur),
    kelas: String(raw.kelas || ''),
    rombel: String(raw.rombel || ''),
    namaPd: String(raw.nama_pd || raw.namaPd || ''),
    namaIbuKandung: String(raw.nama_ibu_kandung || raw.namaIbuKandung || ''),
    namaAyah: String(raw.nama_ayah || raw.namaAyah || ''),
    tanggalLahir: String(raw.tanggal_lahir || raw.tanggalLahir || ''),
    tempatLahir: String(raw.tempat_lahir || raw.tempatLahir || ''),
    nisn: String(raw.nisn || ''),
    nik: String(raw.nik || ''),
    jenisKelamin: String(raw.jenis_kelamin || raw.jenisKelamin || ''),
    nominal: nominalNum,
    noRekening: String(raw.no_rekening || raw.noRekening || '').replace(/^'/, ''),
    tahapId: String(raw.tahap_id || raw.tahapId || ''),
    nomorSk: String(raw.nomor_sk || raw.nomorSk || ''),
    tanggalSk: String(raw.tanggal_sk || raw.tanggalSk || ''),
    namaRekening: String(raw.nama_rekening || raw.namaRekening || raw.nama_pd || ''),
    tanggalCair: String(raw.tanggal_cair || raw.tanggalCair || 'Belum Cair'),
    statusCair: String(raw.status_cair || raw.statusCair || 'Belum Cair'),
    noKip: String(raw.no_KIP || raw.noKip || ''),
    noKks: String(raw.no_KKS || raw.noKks || ''),
    noKps: String(raw.no_KPS || raw.noKps || ''),
    virtualAcc: String(raw.virtual_acc || raw.virtualAcc || ''),
    namaKartu: String(raw.nama_kartu || raw.namaKartu || ''),
    semesterId: String(raw.semester_id || raw.semesterId || '20261'),
    layakPip: String(raw.layak_pip || raw.layakPip || ''),
    keteranganPencairan: String(raw.keterangan_pencairan || raw.keteranganPencairan || ''),
    confirmationText: String(raw.confirmation_text || raw.confirmationText || ''),
    tahapKeterangan: String(raw.tahap_keterangan || raw.tahapKeterangan || ''),
    namaPengusul: String(raw.nama_pengusul || raw.namaPengusul || 'sekolah'),
    noHpOrtu: String(raw.noHpOrtu || raw.no_hp || raw.noHpWali || ''),
    statusBerkasFisik: String(raw.statusBerkasFisik || 'Belum Setor'),
    penerimaBerkasFisik: String(raw.penerimaBerkasFisik || ''),
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
}

function normalizeNominasiRow(raw, idx) {
  const noUrut = parseInt(raw['No.'] || raw.noUrut || idx + 1, 10) || idx + 1;
  const id = String(raw.peserta_didik_id || raw.id || `nom-${noUrut}-${Date.now()}`);
  const nominalNum = parseInt(String(raw.nominal || '0').replace(/[^\d]/g, ''), 10) || 0;
  return {
    id,
    noUrut,
    pesertaDidikId: String(raw.peserta_didik_id || raw.pesertaDidikId || id),
    kelas: String(raw.kelas || ''),
    rombel: String(raw.rombel || ''),
    namaPd: String(raw.nama_pd || raw.namaPd || ''),
    namaIbuKandung: String(raw.nama_ibu_kandung || raw.namaIbuKandung || ''),
    namaAyah: String(raw.nama_ayah || raw.namaAyah || ''),
    tanggalLahir: String(raw.tanggal_lahir || raw.tanggalLahir || ''),
    tempatLahir: String(raw.tempat_lahir || raw.tempatLahir || ''),
    nisn: String(raw.nisn || ''),
    nik: String(raw.nik || ''),
    jenisKelamin: String(raw.jenis_kelamin || raw.jenisKelamin || ''),
    nominal: nominalNum,
    noRekening: String(raw.no_rekening || raw.noRekening || '').replace(/^'/, ''),
    tahapId: String(raw.tahap_id || raw.tahapId || ''),
    nomorSk: String(raw.nomor_sk || raw.nomorSk || ''),
    tanggalSk: String(raw.tanggal_sk || raw.tanggalSk || ''),
    statusAktivasi: String(raw.nama_rekening || raw.statusAktivasi || 'Belum Aktivasi'),
    tanggalAktivasi: String(raw.tanggal_aktivasi || raw.tanggalAktivasi || ''),
    virtualAcc: String(raw.virtual_acc || raw.virtualAcc || ''),
    semesterId: String(raw.semester_id || raw.semesterId || ''),
    keteranganPencairan: String(raw.keterangan_pencairan || raw.keteranganPencairan || ''),
    tahapKeterangan: String(raw.tahap_keterangan || raw.tahapKeterangan || ''),
    namaPengusul: String(raw.nama_pengusul || raw.namaPengusul || ''),
    noHpOrtu: String(raw.noHpOrtu || raw.no_hp || '')
  };
}

function normalizeWaliRow(raw, idx) {
  const noUrut = parseInt(raw.no || raw.noUrut || idx + 1, 10) || idx + 1;
  const id = String(raw.id || `aw-${noUrut}`);
  return {
    id,
    kodeSurat: String(raw.kodeSurat || `AW-202612-${String(noUrut).padStart(3, '0')}`),
    noUrut,
    namaSiswa: String(raw.nama_siswa || raw.namaSiswa || ''),
    ortuNama: String(raw.ortu_nama || raw.ortuNama || ''),
    ortuTtl: String(raw.ortu_ttl || raw.ortuTtl || ''),
    ortuNik: String(raw.ortu_nik || raw.ortuNik || ''),
    ortuHubungan: String(raw.ortu_hubungan || raw.ortuHubungan || 'ORANG TUA KANDUNG'),
    ortuAlamat: String(raw.ortu_alamat || raw.ortuAlamat || ''),
    waliNama: String(raw.wali_nama || raw.waliNama || ''),
    waliTtl: String(raw.wali_ttl || raw.waliTtl || ''),
    waliNik: String(raw.wali_nik || raw.waliNik || ''),
    waliHubungan: String(raw.wali_hubungan || raw.waliHubungan || ''),
    waliAlamat: String(raw.wali_alamat || raw.waliAlamat || ''),
    tglSk: String(raw.tgl_sk || raw.tglSk || ''),
    noSurat: String(raw.no_surat || raw.noSurat || ''),
    keperluan: String(raw.keperluan || 'aktivasi')
  };
}

function normalizeAgendaRow(raw = {}) {
  return {
    id: String(raw.id || ''),
    tanggal: normalizeDob(raw.tanggal) || '',
    judul: String(raw.judul || '').trim(),
    waktu: String(raw.waktu || '').trim(),
    lokasi: String(raw.lokasi || '').trim(),
    audience: raw.audience === 'team' ? 'team' : 'all',
    notifyActive: raw.notifyActive !== false && String(raw.notifyActive) !== 'false',
    catatan: String(raw.catatan || '').trim(),
    cloudSynced: Boolean(raw.cloudSynced),
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
}

/**
 * Generates an incremental sequential unique ID in format PREFIX-YYYYMM-XXX
 * using MAX + 1 over existing period entries to prevent collisions after deletion.
 */
export function generateNextCode(prefix, existingList = [], field = 'kodeLaporan') {
  const now = new Date();
  const yyyymm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const codePrefix = `${prefix}-${yyyymm}-`;
  let maxSeq = 0;
  for (const item of existingList) {
    const val = item && item[field];
    if (typeof val === 'string' && val.startsWith(codePrefix)) {
      const num = parseInt(val.slice(codePrefix.length), 10);
      if (!Number.isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }
  return `${codePrefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export async function initDatabase(forceRefresh = false) {
  if (memCache.initialized && !forceRefresh) return memCache;

  const [profiles, penerima, nominasi, penggunaanList, berkasList, waliList, logList, agendaListRaw] = await Promise.all([
    txGetAll(STORES.PROFIL),
    txGetAll(STORES.PENERIMA),
    txGetAll(STORES.NOMINASI),
    txGetAll(STORES.PENGGUNAAN),
    txGetAll(STORES.BERKAS),
    txGetAll(STORES.WALI),
    txGetAll(STORES.LOG),
    txGetAll(STORES.AGENDA)
  ]);

  let profil = profiles.find((p) => p.id === 'default');
  if (!profil) {
    profil = { ...DEFAULT_PROFIL_SEKOLAH };
    await txPut(STORES.PROFIL, profil);
  } else {
    profil = {
      ...DEFAULT_PROFIL_SEKOLAH,
      ...profil,
      gasWebhookUrl: profil.gasWebhookUrl || DEFAULT_PROFIL_SEKOLAH.gasWebhookUrl,
      gasToken: profil.gasToken || DEFAULT_PROFIL_SEKOLAH.gasToken,
      waPetugasIlyas: profil.waPetugasIlyas || DEFAULT_PROFIL_SEKOLAH.waPetugasIlyas,
      waPetugasAuliya: profil.waPetugasAuliya || DEFAULT_PROFIL_SEKOLAH.waPetugasAuliya,
      waPetugasRika: profil.waPetugasRika || DEFAULT_PROFIL_SEKOLAH.waPetugasRika,
      waTimList: Array.isArray(profil.waTimList) && profil.waTimList.length
        ? profil.waTimList
        : DEFAULT_PROFIL_SEKOLAH.waTimList.map((item) => ({ ...item })),
      skTimConfig: { ...DEFAULT_SK_TIM_CONFIG, ...(profil.skTimConfig || {}) },
      timPengelola: Array.isArray(profil.timPengelola) && profil.timPengelola.length
        ? profil.timPengelola
        : DEFAULT_PROFIL_SEKOLAH.timPengelola.map((t) => ({ ...t })),
      logoKabDataUrl: profil.logoKabDataUrl || '',
      logoSekolahDataUrl: profil.logoSekolahDataUrl || '',
      stempelTtdDataUrl: profil.stempelTtdDataUrl || '',
      operatorPin: profil.operatorPin || DEFAULT_ADMIN_PIN,
      id: 'default'
    };
  }

  let finalPenerima = penerima;
  if (!finalPenerima.length && Array.isArray(RAW_SEED_DATA.penerima_2026_55)) {
    finalPenerima = RAW_SEED_DATA.penerima_2026_55.map((r, i) => normalizePenerimaRow(r, i));
    await txPutMany(STORES.PENERIMA, finalPenerima, false);
  }
  finalPenerima.sort((a, b) => a.noUrut - b.noUrut);

  let finalNominasi = nominasi;
  if (!finalNominasi.length && Array.isArray(RAW_SEED_DATA.nominasi_46_49)) {
    finalNominasi = RAW_SEED_DATA.nominasi_46_49.map((r, i) => normalizeNominasiRow(r, i));
    await txPutMany(STORES.NOMINASI, finalNominasi, false);
  }
  finalNominasi.sort((a, b) => a.noUrut - b.noUrut);

  let finalWali = waliList;
  if (!finalWali.length && Array.isArray(RAW_SEED_DATA.data_wali)) {
    finalWali = RAW_SEED_DATA.data_wali.map((r, i) => normalizeWaliRow(r, i));
    await txPutMany(STORES.WALI, finalWali, false);
  }
  finalWali.sort((a, b) => a.noUrut - b.noUrut);

  let finalAgenda = (agendaListRaw || []).map((a) => normalizeAgendaRow(a)).filter((a) => a.id && a.judul);
  if (!finalAgenda.length && Array.isArray(DEFAULT_AGENDA_PIP) && DEFAULT_AGENDA_PIP.length) {
    finalAgenda = DEFAULT_AGENDA_PIP.map((a, idx) =>
      normalizeAgendaRow({ ...a, id: a.id || generateNextCode('AGD', [], 'id').replace(/\d{3}$/, String(idx + 1).padStart(3, '0')) })
    );
    await txPutMany(STORES.AGENDA, finalAgenda, false);
  }
  finalAgenda.sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || '') || (a.waktu || '').localeCompare(b.waktu || ''));

  memCache.profil = profil;
  memCache.penerima = finalPenerima;
  memCache.nominasi = finalNominasi;
  memCache.penggunaanMap = new Map(penggunaanList.map((u) => [u.siswaId, u]));
  memCache.berkasMap = new Map(berkasList.map((b) => [b.siswaId, b]));
  memCache.waliList = finalWali;
  memCache.logList = logList.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  memCache.agendaList = finalAgenda;
  memCache.initialized = true;

  return memCache;
}

export function getCache() {
  return memCache;
}

export function createDefaultUsage(student) {
  const existingAll = Array.from(memCache.penggunaanMap ? memCache.penggunaanMap.values() : []);
  const defaultSaku = Math.min(200000, student.nominal || 200000);
  return {
    siswaId: student.id,
    kodeLaporan: generateNextCode('LAP', existingAll, 'kodeLaporan'),
    tanggalCairAktual: student.tanggalCair && student.tanggalCair !== 'Belum Cair' ? student.tanggalCair : '',
    nominalCair: student.nominal || 0,
    uangSaku: defaultSaku,
    items: [
      { id: 'it-1', tanggal: '', uraian: 'Pembelian Sepatu Sekolah Warna Hitam', jumlah: 0, adaNota: true },
      { id: 'it-2', tanggal: '', uraian: 'Pembelian Tas / Seragam Sekolah', jumlah: 0, adaNota: true },
      { id: 'it-3', tanggal: '', uraian: 'Pembelian Buku & Alat Tulis Sekolah', jumlah: 0, adaNota: true }
    ],
    totalPengeluaran: defaultSaku,
    sisaSaldo: (student.nominal || 0) - defaultSaku,
    tanggalLaporan: 'Mojokerto, .................... 2026',
    namaWaliPenandatangan: student.namaIbuKandung || student.namaAyah || '',
    noHpWali: '',
    statusStruk: 'Ada',
    catatanPernyataan: '',
    updatedAt: ''
  };
}

export function createDefaultBerkas(studentId) {
  return {
    siswaId: siswaIdFallback(studentId),
    fotoPegangUang: '',
    fotoStruk: '',
    fotoNota: '',
    fotoBarang: '',
    ktpBapak: '',
    ktpIbu: '',
    kartuKeluarga: '',
    aktaLahir: '',
    ttdWali: '',
    verifiedTim: false,
    catatanTim: '',
    modeBerkas: 'satuhalaman',
    updatedAt: ''
  };
}

function siswaIdFallback(id) {
  return String(id || '');
}

export function computeUsageTotals(usage, nominalCairFallback = 0) {
  const cair = Number(usage.nominalCair ?? nominalCairFallback) || 0;
  const saku = Number(usage.uangSaku) || 0;
  const itemTotal = (usage.items || []).reduce((acc, it) => acc + (Number(it.jumlah) || 0), 0);
  const totalPengeluaran = saku + itemTotal;
  const sisaSaldo = cair - totalPengeluaran;
  return { cair, saku, itemTotal, totalPengeluaran, sisaSaldo };
}

/**
 * Validates usage record against official TEMUAN MONEV TIM PIP PUSAT rules.
 */
export function validatePenggunaanDana(usage, berkas, student) {
  const warnings = [];
  const errors = [];
  const { cair, saku, totalPengeluaran, sisaSaldo } = computeUsageTotals(usage, student ? student.nominal : 0);

  if (saku > 200000) {
    warnings.push('Uang saku harian melebihi batas maksimal Rp 200.000.');
  }
  if (totalPengeluaran > cair) {
    errors.push(`Total pengeluaran (${formatRupiah(totalPengeluaran)}) melebihi dana cair (${formatRupiah(cair)}).`);
  }

  const forbiddenTerms = [
    { rx: /\b(nabung|menabung)\b/i, msg: 'Temuan Monev #1: Dana PIP dilarang digunakan untuk menabung di sekolah.' },
    { rx: /sepatu\s+(putih|merah|biru|kuning|hijau|abu|warna|olahraga|ekskul)/i, msg: 'Temuan Monev #2/#4: Dilarang membeli sepatu selain warna hitam atau sepatu ekstrakurikuler.' },
    { rx: /(kostum|seragam)\s+(ekskul|ekstrakurikuler|futsal|voli|basket)/i, msg: 'Temuan Monev #3: Dilarang membeli kostum ekstrakurikuler.' },
    { rx: /\b(spp|iuran|sumbangan|infak)\b/i, msg: 'Dana PIP tidak boleh digunakan untuk membayar SPP, iuran, atau sumbangan sekolah.' }
  ];

  let hasPositivePurchase = false;
  for (const item of usage.items || []) {
    const qty = Number(item.jumlah) || 0;
    const text = String(item.uraian || '');
    for (const rule of forbiddenTerms) {
      if (rule.rx.test(text) && qty > 0) {
        warnings.push(rule.msg);
      }
    }
    if (qty > 0) {
      hasPositivePurchase = true;
      if (item.adaNota === false) {
        warnings.push(`Temuan Monev #5: Item "${text || 'Belanja'}" belum memiliki nota pembelian.`);
      }
    }
  }

  if (hasPositivePurchase && (!berkas || !berkas.fotoBarang)) {
    warnings.push('Temuan Monev #6: Foto barang yang dibeli wajib dilampirkan.');
  }
  if (hasPositivePurchase && (!berkas || !berkas.fotoNota)) {
    warnings.push('Foto nota pembelian belum diunggah.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    totals: { cair, saku, totalPengeluaran, sisaSaldo }
  };
}

export function getBerkasReadiness(studentId) {
  const b = memCache.berkasMap ? memCache.berkasMap.get(studentId) : null;
  const u = memCache.penggunaanMap ? memCache.penggunaanMap.get(studentId) : null;
  const hasFotoUang = Boolean(b && b.fotoPegangUang);
  const hasFotoStruk = Boolean(b && b.fotoStruk);
  const hasFotoNota = Boolean(b && b.fotoNota);
  const hasFotoBarang = Boolean(b && b.fotoBarang);
  const hasKtp = Boolean(b && (b.ktpBapak || b.ktpIbu));
  const hasKk = Boolean(b && b.kartuKeluarga);
  const hasAkta = Boolean(b && b.aktaLahir);
  const hasTtdWali = Boolean(b && b.ttdWali);
  const verifiedTim = Boolean(b && b.verifiedTim);
  const catatanTim = String((b && b.catatanTim) || '');

  const fotoCount = [hasFotoUang, hasFotoStruk, hasFotoNota, hasFotoBarang].filter(Boolean).length;
  const docCount = [hasKtp, hasKk, hasAkta].filter(Boolean).length;
  const hasUsageInput = Boolean(u && ((u.items || []).some((it) => Number(it.jumlah) > 0) || u.updatedAt));

  let status = 'Belum Lengkap';
  if (fotoCount === 4 && docCount === 3 && hasUsageInput) status = 'Lengkap';
  else if (fotoCount > 0 || docCount > 0 || hasUsageInput) status = 'Sebagian';

  return {
    status,
    fotoCount,
    docCount,
    hasUsageInput,
    hasTtdWali,
    verifiedTim,
    catatanTim,
    hasKtp,
    hasKk,
    hasAkta,
    hasFotoUang,
    hasFotoStruk,
    hasFotoNota,
    hasFotoBarang
  };
}

/**
 * Backend-style search, filter, and pagination over PenerimaPIP store.
 */
export function queryPenerima({
  search = '',
  rombel = 'ALL',
  tahap = 'ALL',
  statusBerkas = 'ALL',
  statusCair = 'ALL',
  page = 1,
  pageSize = 15
} = {}) {
  const list = memCache.penerima || [];
  const q = search.trim().toLowerCase();

  const filtered = list.filter((s) => {
    if (rombel !== 'ALL' && s.rombel !== rombel) return false;
    if (tahap !== 'ALL' && s.tahapId !== tahap) return false;
    if (statusCair !== 'ALL') {
      const isSudah = /sudah/i.test(s.statusCair);
      if (statusCair === 'SUDAH' && !isSudah) return false;
      if (statusCair === 'BELUM' && isSudah) return false;
    }
    if (statusBerkas !== 'ALL') {
      const ready = getBerkasReadiness(s.id).status;
      if (statusBerkas !== ready) return false;
    }
    if (q) {
      const hay = `${s.noUrut} ${s.namaPd} ${s.rombel} ${s.nisn} ${s.nik} ${s.noRekening} ${s.virtualAcc} ${s.namaIbuKandung} ${s.namaAyah}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const total = filtered.length;
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const offset = (safePage - 1) * safeSize;
  const items = filtered.slice(offset, offset + safeSize);

  return { items, filtered, total, page: safePage, totalPages, pageSize: safeSize };
}

export function queryNominasi({ search = '', tahap = 'ALL', page = 1, pageSize = 25 } = {}) {
  const list = memCache.nominasi || [];
  const q = search.trim().toLowerCase();
  const filtered = list.filter((s) => {
    if (tahap !== 'ALL' && s.tahapId !== tahap) return false;
    if (q) {
      const hay = `${s.noUrut} ${s.namaPd} ${s.rombel} ${s.nisn} ${s.nik} ${s.noRekening} ${s.virtualAcc}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const offset = (safePage - 1) * pageSize;
  return { items: filtered.slice(offset, offset + pageSize), filtered, total, page: safePage, totalPages };
}

export function computeDashboardStats() {
  const list = memCache.penerima || [];
  const nominasi = memCache.nominasi || [];
  let totalNominal = 0;
  let totalPengeluaranAll = 0;
  let siapCetak = 0;
  let berkasSebagian = 0;
  let jumlahMonevWarn = 0;
  let tahapAktivasi = 0;

  for (const s of list) {
    totalNominal += s.nominal || 0;
    const u = memCache.penggunaanMap.get(s.id) || createDefaultUsage(s);
    const b = memCache.berkasMap.get(s.id);
    const ready = getBerkasReadiness(s.id);
    if (ready.status === 'Lengkap') siapCetak++;
    else if (ready.status === 'Sebagian') berkasSebagian++;

    const val = validatePenggunaanDana(u, b, s);
    if (!val.valid || val.warnings.length > 0) {
      if (ready.hasUsageInput) jumlahMonevWarn++;
    }
    totalPengeluaranAll += val.totals.totalPengeluaran;
    if (/aktivasi/i.test(s.keteranganPencairan)) tahapAktivasi++;
  }

  return {
    totalSiswa: list.length,
    totalNominal,
    totalPengeluaranAll,
    siapCetak,
    berkasSebagian,
    belumDiisi: list.length - siapCetak - berkasSebagian,
    totalNominasi: nominasi.length,
    tahapAktivasi,
    jumlahMonevWarn
  };
}

const MASTER_SYNC_META_KEY = 'simpip_master_sync_meta_v1';
const SESSION_PIN_KEY = 'simpip_session_pin_v1';
let masterChangeListeners = [];
let suppressMasterNotify = false;

export function onMasterDataChanged(fn) {
  if (typeof fn === 'function') masterChangeListeners.push(fn);
}

function notifyMasterChanged(reason = 'mutation') {
  if (suppressMasterNotify) return;
  setMasterSyncMeta({ localDirty: true, lastLocalChangeAt: new Date().toISOString() });
  masterChangeListeners.forEach((fn) => {
    try { fn(reason); } catch {}
  });
}

export function setSessionAdminPin(pin) {
  try {
    const clean = String(pin || '').trim();
    if (clean) sessionStorage.setItem(SESSION_PIN_KEY, clean);
    else sessionStorage.removeItem(SESSION_PIN_KEY);
  } catch {}
}

export function getSessionAdminPin() {
  try {
    return String(sessionStorage.getItem(SESSION_PIN_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function clearSessionAdminPin() {
  try { sessionStorage.removeItem(SESSION_PIN_KEY); } catch {}
}

export function getMasterSyncMeta() {
  try {
    const raw = localStorage.getItem(MASTER_SYNC_META_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      rev: Number(parsed.rev || 0),
      updatedAt: String(parsed.updatedAt || ''),
      updatedBy: String(parsed.updatedBy || ''),
      lastSyncAt: String(parsed.lastSyncAt || ''),
      lastLocalChangeAt: String(parsed.lastLocalChangeAt || ''),
      localDirty: Boolean(parsed.localDirty),
      summary: parsed.summary || null
    };
  } catch {
    return { rev: 0, updatedAt: '', updatedBy: '', lastSyncAt: '', lastLocalChangeAt: '', localDirty: false, summary: null };
  }
}

export function setMasterSyncMeta(partial = {}) {
  try {
    const next = { ...getMasterSyncMeta(), ...partial };
    localStorage.setItem(MASTER_SYNC_META_KEY, JSON.stringify(next));
    return next;
  } catch {
    return getMasterSyncMeta();
  }
}

export async function saveProfil(profilData) {
  const merged = { ...memCache.profil, ...profilData, id: 'default' };
  await txPut(STORES.PROFIL, merged);
  memCache.profil = merged;
  notifyMasterChanged('profil');
  return merged;
}

export async function saveStudent(studentData) {
  const existing = (memCache.penerima || []).find((s) => s.id === studentData.id);
  const mergedInput = existing ? { ...existing, ...studentData } : studentData;
  const normalized = normalizePenerimaRow(mergedInput, (memCache.penerima || []).length);
  await txPut(STORES.PENERIMA, normalized);
  const idx = memCache.penerima.findIndex((s) => s.id === normalized.id);
  if (idx >= 0) memCache.penerima[idx] = normalized;
  else memCache.penerima.push(normalized);
  memCache.penerima.sort((a, b) => a.noUrut - b.noUrut);
  notifyMasterChanged('student');
  return normalized;
}

export async function deleteStudent(id) {
  await Promise.all([
    txDelete(STORES.PENERIMA, id),
    txDelete(STORES.PENGGUNAAN, id),
    txDelete(STORES.BERKAS, id)
  ]);
  memCache.penerima = (memCache.penerima || []).filter((s) => s.id !== id);
  memCache.penggunaanMap.delete(id);
  memCache.berkasMap.delete(id);
  notifyMasterChanged('student_delete');
}

export async function replacePenerimaBulk(rows) {
  const normalized = rows.map((r, i) => normalizePenerimaRow(r, i));
  await txPutMany(STORES.PENERIMA, normalized, true);
  memCache.penerima = normalized.sort((a, b) => a.noUrut - b.noUrut);
  notifyMasterChanged('penerima_replace');
  return normalized.length;
}

export async function mergePenerimaBulk(rows) {
  let count = 0;
  for (let i = 0; i < rows.length; i++) {
    const incoming = normalizePenerimaRow(rows[i], (memCache.penerima || []).length + i);
    const existing = (memCache.penerima || []).find(
      (s) => s.id === incoming.id || (incoming.nisn && s.nisn === incoming.nisn)
    );
    const merged = existing
      ? {
          ...existing,
          ...incoming,
          id: existing.id,
          noHpOrtu: incoming.noHpOrtu || existing.noHpOrtu,
          statusBerkasFisik: existing.statusBerkasFisik || incoming.statusBerkasFisik,
          penerimaBerkasFisik: existing.penerimaBerkasFisik || incoming.penerimaBerkasFisik
        }
      : incoming;
    await txPut(STORES.PENERIMA, merged);
    const idx = memCache.penerima.findIndex((s) => s.id === merged.id);
    if (idx >= 0) memCache.penerima[idx] = merged;
    else memCache.penerima.push(merged);
    count++;
  }
  memCache.penerima.sort((a, b) => a.noUrut - b.noUrut);
  notifyMasterChanged('penerima_merge');
  return count;
}

export async function saveNominasi(nomData) {
  const existing = (memCache.nominasi || []).find((n) => n.id === nomData.id);
  const mergedInput = existing ? { ...existing, ...nomData } : nomData;
  const normalized = normalizeNominasiRow(mergedInput, (memCache.nominasi || []).length);
  await txPut(STORES.NOMINASI, normalized);
  const idx = memCache.nominasi.findIndex((n) => n.id === normalized.id);
  if (idx >= 0) memCache.nominasi[idx] = normalized;
  else memCache.nominasi.push(normalized);
  memCache.nominasi.sort((a, b) => a.noUrut - b.noUrut);
  notifyMasterChanged('nominasi');
  return normalized;
}

export async function deleteNominasi(id) {
  await txDelete(STORES.NOMINASI, id);
  memCache.nominasi = (memCache.nominasi || []).filter((n) => n.id !== id);
  notifyMasterChanged('nominasi_delete');
}

export async function replaceNominasiBulk(rows) {
  const normalized = rows.map((r, i) => normalizeNominasiRow(r, i));
  await txPutMany(STORES.NOMINASI, normalized, true);
  memCache.nominasi = normalized.sort((a, b) => a.noUrut - b.noUrut);
  notifyMasterChanged('nominasi_replace');
  return normalized.length;
}

export async function mergeNominasiBulk(rows) {
  let count = 0;
  for (let i = 0; i < rows.length; i++) {
    const incoming = normalizeNominasiRow(rows[i], (memCache.nominasi || []).length + i);
    const existing = (memCache.nominasi || []).find(
      (n) => n.id === incoming.id || (incoming.nisn && n.nisn === incoming.nisn)
    );
    const merged = existing
      ? { ...existing, ...incoming, id: existing.id, noHpOrtu: incoming.noHpOrtu || existing.noHpOrtu }
      : incoming;
    await txPut(STORES.NOMINASI, merged);
    const idx = memCache.nominasi.findIndex((n) => n.id === merged.id);
    if (idx >= 0) memCache.nominasi[idx] = merged;
    else memCache.nominasi.push(merged);
    count++;
  }
  memCache.nominasi.sort((a, b) => a.noUrut - b.noUrut);
  notifyMasterChanged('nominasi_merge');
  return count;
}

export async function saveUsage(usageData) {
  const student = memCache.penerima.find((s) => s.id === usageData.siswaId);
  const totals = computeUsageTotals(usageData, student ? student.nominal : 0);
  const kode = usageData.kodeLaporan || generateNextCode('LAP', Array.from(memCache.penggunaanMap.values()), 'kodeLaporan');
  const record = {
    ...usageData,
    kodeLaporan: kode,
    nominalCair: totals.cair,
    totalPengeluaran: totals.totalPengeluaran,
    sisaSaldo: totals.sisaSaldo,
    updatedAt: new Date().toISOString()
  };
  await txPut(STORES.PENGGUNAAN, record);
  memCache.penggunaanMap.set(record.siswaId, record);
  notifyMasterChanged('usage');
  return record;
}

export async function saveBerkas(berkasData) {
  const record = {
    ...createDefaultBerkas(berkasData.siswaId),
    ...berkasData,
    updatedAt: new Date().toISOString()
  };
  await txPut(STORES.BERKAS, record);
  memCache.berkasMap.set(record.siswaId, record);
  return record;
}

export async function saveWali(waliData) {
  const nextNo =
    waliData.noUrut ||
    (memCache.waliList.reduce((m, w) => Math.max(m, Number(w.noUrut) || 0), 0) + 1);
  const record = normalizeWaliRow(
    {
      ...waliData,
      noUrut: nextNo,
      id: waliData.id || `aw-${Date.now()}`,
      kodeSurat: waliData.kodeSurat || generateNextCode('AW', memCache.waliList, 'kodeSurat')
    },
    nextNo - 1
  );
  await txPut(STORES.WALI, record);
  const idx = memCache.waliList.findIndex((w) => w.id === record.id);
  if (idx >= 0) memCache.waliList[idx] = record;
  else memCache.waliList.push(record);
  memCache.waliList.sort((a, b) => a.noUrut - b.noUrut);
  notifyMasterChanged('wali');
  return record;
}

export async function deleteWali(id) {
  await txDelete(STORES.WALI, id);
  memCache.waliList = memCache.waliList.filter((w) => w.id !== id);
  notifyMasterChanged('wali_delete');
}

export async function logDocumentExport(jenis, siswaId, kertas, orientasi) {
  const entry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kodeDokumen: generateNextCode('DOC', memCache.logList, 'kodeDokumen'),
    jenis,
    siswaId: siswaId || 'BATCH',
    kertas,
    orientasi,
    createdAt: new Date().toISOString()
  };
  await txPut(STORES.LOG, entry);
  memCache.logList.unshift(entry);
  if (memCache.logList.length > 200) memCache.logList.length = 200;
  return entry;
}

export function buildFullBackupJson() {
  return {
    app: 'SIM-PIP-SMPN1-GONDANG',
    version: '1.8.2',
    exportedAt: new Date().toISOString(),
    profil: memCache.profil,
    penerima: memCache.penerima,
    nominasi: memCache.nominasi,
    penggunaan: Array.from(memCache.penggunaanMap.values()),
    berkas: Array.from(memCache.berkasMap.values()),
    wali: memCache.waliList,
    agenda: memCache.agendaList || []
  };
}

export function buildStudentPackageJson(siswaId) {
  const student = memCache.penerima.find((s) => s.id === siswaId);
  if (!student) return null;
  return {
    app: 'SIM-PIP-SMPN1-GONDANG',
    packageType: 'STUDENT_SYNC',
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    student,
    penggunaan: memCache.penggunaanMap.get(siswaId) || null,
    berkas: memCache.berkasMap.get(siswaId) || null
  };
}

export async function importBackupJson(payload, mode = 'merge') {
  if (!payload || payload.app !== 'SIM-PIP-SMPN1-GONDANG') {
    throw new Error('Format file backup tidak dikenali sebagai paket data SIM-PIP SMPN 1 Gondang.');
  }

  // Single student sync package from mobile device
  if (payload.packageType === 'STUDENT_SYNC' && payload.student) {
    await saveStudent(payload.student);
    if (payload.penggunaan) await saveUsage(payload.penggunaan);
    if (payload.berkas) {
      const existing = memCache.berkasMap.get(payload.student.id) || createDefaultBerkas(payload.student.id);
      const mergedBerkas = { ...existing };
      for (const k of ['fotoPegangUang', 'fotoStruk', 'fotoNota', 'fotoBarang', 'ktpBapak', 'ktpIbu', 'kartuKeluarga', 'aktaLahir', 'ttdWali']) {
        if (payload.berkas[k]) mergedBerkas[k] = payload.berkas[k];
      }
      if (payload.berkas.modeBerkas) mergedBerkas.modeBerkas = payload.berkas.modeBerkas;
      if (typeof payload.berkas.verifiedTim === 'boolean') mergedBerkas.verifiedTim = payload.berkas.verifiedTim;
      if (payload.berkas.catatanTim) mergedBerkas.catatanTim = payload.berkas.catatanTim;
      await saveBerkas(mergedBerkas);
    }
    return { mode: 'student_sync', count: 1 };
  }

  if (mode === 'replace') {
    if (payload.profil) {
      const mergedProfil = { ...DEFAULT_PROFIL_SEKOLAH, ...payload.profil };
      await txPut(STORES.PROFIL, mergedProfil);
      memCache.profil = mergedProfil;
    }
    if (Array.isArray(payload.penerima)) await replacePenerimaBulk(payload.penerima);
    if (Array.isArray(payload.nominasi)) await replaceNominasiBulk(payload.nominasi);
    if (Array.isArray(payload.penggunaan)) {
      await txPutMany(STORES.PENGGUNAAN, payload.penggunaan, true);
      memCache.penggunaanMap = new Map(payload.penggunaan.map((u) => [u.siswaId, u]));
    }
    if (Array.isArray(payload.berkas)) {
      await txPutMany(STORES.BERKAS, payload.berkas, true);
      memCache.berkasMap = new Map(payload.berkas.map((b) => [b.siswaId, b]));
    }
    if (Array.isArray(payload.wali)) {
      await txPutMany(STORES.WALI, payload.wali, true);
      memCache.waliList = payload.wali;
    }
    if (Array.isArray(payload.agenda)) {
      const normalizedAgenda = payload.agenda.map((a) => normalizeAgendaRow(a)).filter((a) => a.id && a.judul);
      await txPutMany(STORES.AGENDA, normalizedAgenda, true);
      memCache.agendaList = normalizedAgenda.sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));
    }
    return { mode: 'replace', count: (payload.penerima || []).length };
  }

  // Smart Merge mode: keeps existing records and adds/updates non-empty incoming slots
  let updated = 0;
  if (Array.isArray(payload.penerima)) {
    for (const s of payload.penerima) {
      const exists = memCache.penerima.find((x) => x.id === s.id || (x.nisn && x.nisn === s.nisn));
      if (!exists) {
        await saveStudent(s);
        updated++;
      }
    }
  }
  if (Array.isArray(payload.nominasi)) {
    for (const n of payload.nominasi) {
      const exists = memCache.nominasi.find((x) => x.id === n.id || (x.nisn && x.nisn === n.nisn));
      if (!exists) {
        await saveNominasi(n);
        updated++;
      }
    }
  }
  if (Array.isArray(payload.wali)) {
    for (const w of payload.wali) {
      const exists = memCache.waliList.find((x) => x.id === w.id || (w.kodeSurat && x.kodeSurat === w.kodeSurat));
      if (!exists) {
        await saveWali(w);
        updated++;
      }
    }
  }
  if (Array.isArray(payload.penggunaan)) {
    for (const u of payload.penggunaan) {
      const cur = memCache.penggunaanMap.get(u.siswaId);
      if (!cur || (u.updatedAt && (!cur.updatedAt || u.updatedAt > cur.updatedAt))) {
        await saveUsage(u);
        updated++;
      }
    }
  }
  if (Array.isArray(payload.berkas)) {
    for (const b of payload.berkas) {
      const cur = memCache.berkasMap.get(b.siswaId) || createDefaultBerkas(b.siswaId);
      const merged = { ...cur };
      let changed = false;
      for (const k of ['fotoPegangUang', 'fotoStruk', 'fotoNota', 'fotoBarang', 'ktpBapak', 'ktpIbu', 'kartuKeluarga', 'aktaLahir', 'ttdWali']) {
        if (b[k] && (!cur[k] || (b.updatedAt && (!cur.updatedAt || b.updatedAt >= cur.updatedAt)))) {
          merged[k] = b[k];
          changed = true;
        }
      }
      if (changed) {
        await saveBerkas(merged);
        updated++;
      }
    }
  }
  if (Array.isArray(payload.agenda)) {
    for (const a of payload.agenda) {
      const norm = normalizeAgendaRow(a);
      if (!norm.id || !norm.judul) continue;
      const cur = (memCache.agendaList || []).find((x) => x.id === norm.id);
      if (!cur || (norm.updatedAt && (!cur.updatedAt || norm.updatedAt >= cur.updatedAt))) {
        await saveAgenda(norm);
        updated++;
      }
    }
  }
  return { mode: 'merge', count: updated };
}

export async function resetAllToDefaultSeed() {
  const profil = { ...DEFAULT_PROFIL_SEKOLAH };
  await txPut(STORES.PROFIL, profil);
  await txPutMany(STORES.PENERIMA, RAW_SEED_DATA.penerima_2026_55.map((r, i) => normalizePenerimaRow(r, i)), true);
  await txPutMany(STORES.NOMINASI, RAW_SEED_DATA.nominasi_46_49.map((r, i) => normalizeNominasiRow(r, i)), true);
  await txPutMany(STORES.WALI, RAW_SEED_DATA.data_wali.map((r, i) => normalizeWaliRow(r, i)), true);
  await txPutMany(STORES.PENGGUNAAN, [], true);
  await txPutMany(STORES.BERKAS, [], true);
  await txPutMany(STORES.AGENDA, [], true);
  memCache.initialized = false;
  return initDatabase(true);
}

export function formatRupiah(num) {
  const n = Number(num) || 0;
  const neg = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n));
  return `${neg}Rp ${abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

function normalizeDob(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s;
}

/**
 * Verifies a student by NISN + Date of Birth for self-service Portal Lapor Siswa
 * so students only access their own record without exposing classmates' NIK/Rekening.
 */
export function verifyStudentForPortal(nisnInput, dobInput) {
  const cleanNisn = String(nisnInput || '').trim().replace(/^0+/, '');
  const cleanDob = normalizeDob(dobInput);
  if (!cleanNisn || !cleanDob) {
    return { ok: false, error: 'Masukkan NISN dan Tanggal Lahir siswa terlebih dahulu.' };
  }
  const list = memCache.penerima || [];
  const found = list.find((s) => String(s.nisn || '').trim().replace(/^0+/, '') === cleanNisn);
  if (!found) {
    return { ok: false, error: 'NISN tidak ditemukan pada daftar penerima PIP aktif.' };
  }
  const studentDob = normalizeDob(found.tanggalLahir);
  if (studentDob && studentDob !== cleanDob) {
    return { ok: false, error: 'Tanggal lahir tidak cocok dengan data NISN tersebut.' };
  }
  return { ok: true, student: found };
}

/**
 * Submits a STUDENT_SYNC payload directly to the school's optional Google Apps Script Web App.
 * Uses text/plain body to avoid CORS preflight rejection on GAS /exec endpoints.
 */
export async function submitReportToGasCloud(gasUrl, gasToken, studentSyncPayload) {
  const url = String(gasUrl || '').trim();
  if (!url) throw new Error('URL Google Apps Script belum diatur di Pengaturan Sekolah.');
  const body = JSON.stringify({
    action: 'submitReport',
    token: String(gasToken || '').trim(),
    payload: studentSyncPayload
  });
  const res = await fetch(url, {
    method: 'POST',
    body
  });
  if (!res.ok) {
    throw new Error(`Gagal menghubungi server cloud sekolah (HTTP ${res.status}).`);
  }
  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || 'Server Google Apps Script menolak permintaan.');
  }
  return json;
}

/**
 * Pulls list of student reports stored in Google Apps Script cloud and merges them locally.
 */
export async function pullReportsFromGasCloud(gasUrl, gasToken, onProgress) {
  const url = String(gasUrl || '').trim();
  if (!url) throw new Error('URL Google Apps Script belum diatur di Pengaturan Sekolah.');
  const sep = url.includes('?') ? '&' : '?';
  const listRes = await fetch(`${url}${sep}action=list&token=${encodeURIComponent(gasToken || '')}`);
  if (!listRes.ok) throw new Error(`Gagal membaca daftar laporan cloud (HTTP ${listRes.status}).`);
  const listJson = await listRes.json();
  if (!listJson.ok) throw new Error(listJson.error || 'Token cloud tidak cocok.');

  const entries = listJson.items || [];
  let pulled = 0;
  for (let i = 0; i < entries.length; i++) {
    const row = entries[i];
    if (onProgress) onProgress(i + 1, entries.length, row);
    const detRes = await fetch(
      `${url}${sep}action=detail&siswaId=${encodeURIComponent(row.siswaId)}&token=${encodeURIComponent(gasToken || '')}`
    );
    if (!detRes.ok) continue;
    const detJson = await detRes.json();
    if (detJson.ok && detJson.payload) {
      await importBackupJson(detJson.payload, 'merge');
      pulled++;
    }
  }
  return { totalCloud: entries.length, pulled };
}

// =========================================================================
// AGENDA KEGIATAN PIP (CRUD LOKAL INDEXEDDB + SINKRONISASI CLOUD GAS)
// =========================================================================

export function getAllAgendas() {
  return memCache.agendaList || [];
}

export function getUpcomingAgendas({ includeTeamOnly = true, maxDaysAhead = 30 } = {}) {
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const limitDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + maxDaysAhead);
  const maxIso = `${limitDate.getFullYear()}-${String(limitDate.getMonth() + 1).padStart(2, '0')}-${String(limitDate.getDate()).padStart(2, '0')}`;

  return (memCache.agendaList || [])
    .filter((a) => {
      if (!includeTeamOnly && a.audience === 'team') return false;
      if (!a.tanggal) return false;
      return a.tanggal >= todayIso && a.tanggal <= maxIso;
    })
    .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || '') || (a.waktu || '').localeCompare(b.waktu || ''));
}

export async function saveAgenda(agendaData) {
  const list = memCache.agendaList || [];
  const nextId = agendaData.id || generateNextCode('AGD', list, 'id');
  const record = normalizeAgendaRow({
    ...agendaData,
    id: nextId,
    updatedAt: new Date().toISOString()
  });
  if (!record.judul) throw new Error('Judul agenda wajib diisi.');
  if (!record.tanggal) throw new Error('Tanggal agenda wajib dipilih.');
  await txPut(STORES.AGENDA, record);
  const idx = list.findIndex((a) => a.id === record.id);
  if (idx >= 0) list[idx] = record;
  else list.push(record);
  list.sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || '') || (a.waktu || '').localeCompare(b.waktu || ''));
  memCache.agendaList = list;
  notifyMasterChanged('agenda');
  return record;
}

export async function deleteAgenda(id) {
  await txDelete(STORES.AGENDA, id);
  memCache.agendaList = (memCache.agendaList || []).filter((a) => a.id !== id);
  notifyMasterChanged('agenda_delete');
}

export async function pushAgendaToGasCloud(gasUrl, gasToken, agendaRecord) {
  const url = String(gasUrl || '').trim();
  if (!url) return { ok: false, skipped: true };
  const res = await fetch(url, {
    method: 'POST',
    body: JSON.stringify({
      action: 'saveAgenda',
      token: String(gasToken || '').trim(),
      agenda: agendaRecord
    })
  });
  if (!res.ok) throw new Error(`Gagal mengirim agenda ke Cloud (HTTP ${res.status}).`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Server Cloud menolak simpan agenda.');
  const synced = { ...agendaRecord, cloudSynced: true };
  await txPut(STORES.AGENDA, synced);
  const idx = (memCache.agendaList || []).findIndex((a) => a.id === synced.id);
  if (idx >= 0) memCache.agendaList[idx] = synced;
  return json;
}

export async function deleteAgendaFromGasCloud(gasUrl, gasToken, agendaId) {
  const url = String(gasUrl || '').trim();
  if (!url) return { ok: false, skipped: true };
  const res = await fetch(url, {
    method: 'POST',
    body: JSON.stringify({
      action: 'deleteAgenda',
      token: String(gasToken || '').trim(),
      id: agendaId
    })
  });
  if (!res.ok) throw new Error(`Gagal menghapus agenda Cloud (HTTP ${res.status}).`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Server Cloud menolak hapus agenda.');
  return json;
}

export async function pullAgendasFromGasCloud(gasUrl, gasToken) {
  const url = String(gasUrl || '').trim();
  if (!url) return { ok: false, skipped: true, items: [] };
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${sep}action=agendaList&token=${encodeURIComponent(gasToken || '')}`);
  if (!res.ok) throw new Error(`Gagal menarik agenda Cloud (HTTP ${res.status}).`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Gagal membaca agenda Cloud.');
  if (!Array.isArray(json.items)) return { ok: true, items: [] };

  const cloudItems = json.items.map((a) => normalizeAgendaRow({ ...a, cloudSynced: true })).filter((a) => a.id && a.judul);
  const cloudMap = new Map(cloudItems.map((a) => [a.id, a]));
  const localUnsynced = (memCache.agendaList || []).filter((a) => !a.cloudSynced && !cloudMap.has(a.id));
  const merged = [...cloudItems, ...localUnsynced].sort(
    (a, b) => (a.tanggal || '').localeCompare(b.tanggal || '') || (a.waktu || '').localeCompare(b.waktu || '')
  );
  await txPutMany(STORES.AGENDA, merged, true);
  memCache.agendaList = merged;
  return { ok: true, items: merged, cloudCount: cloudItems.length };
}

// =========================================================================
// KEAMANAN PIN TIM PENGELOLA PIP (LOKAL INDEXEDDB + CLOUD GAS OPSIONAL)
// =========================================================================

export async function verifyOperatorPin(pinInput) {
  const cleanPin = String(pinInput || '').trim();
  if (!cleanPin) {
    return { ok: false, error: 'Masukkan PIN Tim Pengelola PIP terlebih dahulu.' };
  }
  const prof = memCache.profil || DEFAULT_PROFIL_SEKOLAH;
  const gasUrl = String(prof.gasWebhookUrl || '').trim();

  if (gasUrl) {
    try {
      const res = await fetch(gasUrl, {
        method: 'POST',
        body: JSON.stringify({
          action: 'verifyAdminPin',
          token: String(prof.gasToken || '').trim(),
          pin: cleanPin
        })
      });
      if (res.ok) {
        const json = await res.json();
        if (json.ok) {
          return { ok: true, mode: 'cloud' };
        }
        if (json.code === 'INVALID_PIN') {
          return { ok: false, error: json.error || 'PIN Tim Pengelola PIP salah.' };
        }
      }
    } catch {
      // Fallback to local PIN verification when offline
    }
  }

  const localPin = String(prof.operatorPin || DEFAULT_ADMIN_PIN);
  if (cleanPin !== localPin) {
    return { ok: false, error: 'PIN Tim Pengelola PIP tidak cocok.' };
  }
  return { ok: true, mode: 'local' };
}

export async function changeOperatorPin({ oldPin, newPin }) {
  const cleanOld = String(oldPin || '').trim();
  const cleanNew = String(newPin || '').trim();
  if (cleanNew.length < 4) {
    throw new Error('PIN baru minimal terdiri dari 4 huruf/angka.');
  }
  const check = await verifyOperatorPin(cleanOld);
  if (!check.ok) {
    throw new Error('PIN saat ini salah. Gagal mengubah PIN.');
  }

  const prof = memCache.profil || DEFAULT_PROFIL_SEKOLAH;
  const gasUrl = String(prof.gasWebhookUrl || '').trim();
  let cloudUpdated = false;
  if (gasUrl) {
    try {
      const res = await fetch(gasUrl, {
        method: 'POST',
        body: JSON.stringify({
          action: 'updateAdminPin',
          token: String(prof.gasToken || '').trim(),
          oldPin: cleanOld,
          newPin: cleanNew
        })
      });
      if (res.ok) {
        const json = await res.json();
        if (json.ok) cloudUpdated = true;
        else if (json.code === 'INVALID_PIN') throw new Error(json.error || 'PIN lama ditolak server Cloud.');
      }
    } catch (err) {
      if (err && /ditolak server Cloud/i.test(err.message)) throw err;
    }
  }

  await saveProfil({ operatorPin: cleanNew });
  return { ok: true, cloudUpdated };
}

// =========================================================================
// SINKRONISASI PENGATURAN PUBLIK (WA TIM PIP, SK TIM, LOGO & STEMPEL) KE CLOUD GAS
// =========================================================================

export function getTeamWaContacts(profil) {
  const p = profil || memCache.profil || DEFAULT_PROFIL_SEKOLAH;
  if (Array.isArray(p.waTimList) && p.waTimList.length) {
    return p.waTimList.filter((item) => item && item.nama && item.wa);
  }
  return [
    { id: 'wa-ilyas', nama: 'Pak Ilyas', jabatan: 'Ketua Tim PIP', wa: p.waPetugasIlyas || '628315882350' },
    { id: 'wa-auliya', nama: 'Bu Auliya', jabatan: 'Bendahara PIP', wa: p.waPetugasAuliya || '6285748232833' },
    { id: 'wa-rika', nama: 'Bu Rika', jabatan: 'Anggota Tim PIP', wa: p.waPetugasRika || '6282232531986' }
  ];
}

export async function pushPublicProfilToGasCloud(gasUrl, gasToken, profilObj) {
  const url = String(gasUrl || '').trim();
  if (!url) return { ok: false, skipped: true };
  const p = profilObj || memCache.profil || {};
  const publicData = {
    namaSekolah: p.namaSekolah,
    nomenklatur: p.nomenklatur,
    alamat: p.alamat,
    telepon: p.telepon,
    email: p.email,
    namaBankUker: p.namaBankUker,
    petugasPenyerahan: p.petugasPenyerahan,
    waPetugasIlyas: p.waPetugasIlyas,
    waPetugasAuliya: p.waPetugasAuliya,
    waPetugasRika: p.waPetugasRika,
    waTimList: getTeamWaContacts(p),
    noSuratTimPip: p.noSuratTimPip,
    tglSuratTimPip: p.tglSuratTimPip,
    kepalaDefinitif: p.kepalaDefinitif,
    nipDefinitif: p.nipDefinitif,
    timPengelola: p.timPengelola || [],
    skTimConfig: p.skTimConfig || DEFAULT_SK_TIM_CONFIG,
    logoKabDataUrl: p.logoKabDataUrl || '',
    logoSekolahDataUrl: p.logoSekolahDataUrl || '',
    stempelTtdDataUrl: p.stempelTtdDataUrl || ''
  };
  const res = await fetch(url, {
    method: 'POST',
    body: JSON.stringify({
      action: 'savePublicProfil',
      token: String(gasToken || '').trim(),
      publicProfil: publicData
    })
  });
  if (!res.ok) throw new Error(`Gagal menyimpan pengaturan publik ke Cloud (HTTP ${res.status}).`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Server Cloud menolak simpan pengaturan publik.');
  return json;
}

export async function pullPublicProfilFromGasCloud(gasUrl, gasToken) {
  const url = String(gasUrl || '').trim();
  if (!url) return { ok: false, skipped: true };
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${sep}action=publicMeta&token=${encodeURIComponent(gasToken || '')}`);
  if (!res.ok) return { ok: false };
  const json = await res.json();
  if (!json.ok || !json.publicProfil) return { ok: false };
  suppressMasterNotify = true;
  try {
    await saveProfil(json.publicProfil);
  } finally {
    suppressMasterNotify = false;
  }
  return { ok: true, publicProfil: memCache.profil };
}

// =========================================================================
// SINKRONISASI 2 ARAH MASTER PIP (28. LAPORAN PIP <-> SIM SEKOLAH PRO)
// =========================================================================

export function buildMasterSnapshotPayload() {
  const p = { ...(memCache.profil || DEFAULT_PROFIL_SEKOLAH) };
  delete p.operatorPin;
  delete p.gasWebhookUrl;
  delete p.gasToken;
  delete p.logoKabDataUrl;
  delete p.logoSekolahDataUrl;
  delete p.stempelTtdDataUrl;

  return {
    format: 'SIMPIP_MASTER_V1',
    savedAt: new Date().toISOString(),
    profil: p,
    penerima: memCache.penerima || [],
    nominasi: memCache.nominasi || [],
    wali: memCache.waliList || [],
    penggunaan: Array.from((memCache.penggunaanMap || new Map()).values()),
    agenda: memCache.agendaList || []
  };
}

export async function applyMasterSnapshotPayload(snapshot, meta = {}, { allowEmptyOverwrite = false } = {}) {
  if (!snapshot || typeof snapshot !== 'object') return { ok: false };
  const localStuCount = (memCache.penerima || []).length + (memCache.nominasi || []).length + (memCache.waliList || []).length;
  const remoteStuCount =
    (Array.isArray(snapshot.penerima) ? snapshot.penerima.length : 0) +
    (Array.isArray(snapshot.nominasi) ? snapshot.nominasi.length : 0) +
    (Array.isArray(snapshot.wali) ? snapshot.wali.length : 0);
  if (localStuCount > 0 && remoteStuCount === 0 && !allowEmptyOverwrite) {
    return { ok: false, blockedEmptyRemote: true, error: 'Snapshot Cloud kosong (0 siswa). Data lokal dilindungi agar tidak tertimpa!' };
  }
  suppressMasterNotify = true;
  try {
    if (Array.isArray(snapshot.penerima)) {
      const normP = snapshot.penerima.map((r, i) => normalizePenerimaRow(r, i));
      await txPutMany(STORES.PENERIMA, normP, true);
      memCache.penerima = normP.sort((a, b) => a.noUrut - b.noUrut);
    }
    if (Array.isArray(snapshot.nominasi)) {
      const normN = snapshot.nominasi.map((r, i) => normalizeNominasiRow(r, i));
      await txPutMany(STORES.NOMINASI, normN, true);
      memCache.nominasi = normN.sort((a, b) => a.noUrut - b.noUrut);
    }
    if (Array.isArray(snapshot.wali)) {
      const normW = snapshot.wali.map((r, i) => normalizeWaliRow(r, i));
      await txPutMany(STORES.WALI, normW, true);
      memCache.waliList = normW.sort((a, b) => a.noUrut - b.noUrut);
    }
    if (Array.isArray(snapshot.agenda)) {
      const normA = snapshot.agenda.map((a) => normalizeAgendaRow(a)).filter((a) => a.id && a.judul);
      await txPutMany(STORES.AGENDA, normA, true);
      memCache.agendaList = normA.sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));
    }
    if (Array.isArray(snapshot.penggunaan)) {
      for (const u of snapshot.penggunaan) {
        if (!u || !u.siswaId) continue;
        const cur = memCache.penggunaanMap.get(u.siswaId);
        const incTime = String(u.updatedAt || '');
        const curTime = String((cur && cur.updatedAt) || '');
        if (!cur || !curTime || incTime >= curTime) {
          await txPut(STORES.PENGGUNAAN, u);
          memCache.penggunaanMap.set(u.siswaId, u);
        }
      }
    }
    if (snapshot.profil && typeof snapshot.profil === 'object') {
      const curProf = memCache.profil || DEFAULT_PROFIL_SEKOLAH;
      const merged = {
        ...curProf,
        ...snapshot.profil,
        id: 'default',
        gasWebhookUrl: curProf.gasWebhookUrl,
        gasToken: curProf.gasToken,
        operatorPin: curProf.operatorPin,
        logoKabDataUrl: curProf.logoKabDataUrl,
        logoSekolahDataUrl: curProf.logoSekolahDataUrl,
        stempelTtdDataUrl: curProf.stempelTtdDataUrl
      };
      await txPut(STORES.PROFIL, merged);
      memCache.profil = merged;
    }
    setMasterSyncMeta({
      rev: Number(meta.rev || 0),
      updatedAt: String(meta.updatedAt || new Date().toISOString()),
      updatedBy: String(meta.updatedBy || 'Cloud GAS'),
      lastSyncAt: new Date().toISOString(),
      localDirty: false,
      summary: meta.summary || {
        penerimaCount: (memCache.penerima || []).length,
        nominasiCount: (memCache.nominasi || []).length,
        waliCount: (memCache.waliList || []).length,
        penggunaanCount: (memCache.penggunaanMap || new Map()).size,
        agendaCount: (memCache.agendaList || []).length
      }
    });
    return { ok: true };
  } finally {
    suppressMasterNotify = false;
  }
}

export async function fetchMasterMetaFromGasCloud(gasUrl, gasToken) {
  const url = String(gasUrl || '').trim();
  if (!url) return { ok: false, skipped: true };
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${sep}action=masterMeta&token=${encodeURIComponent(String(gasToken || '').trim())}`);
  if (!res.ok) throw new Error(`Gagal cek status Master Cloud (HTTP ${res.status}).`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Server Cloud belum diperbarui untuk masterMeta.');
  return json;
}

export async function pushMasterSnapshotToGasCloud(gasUrl, gasToken, pin, updatedBy = 'Tim PIP', { allowEmpty = false } = {}) {
  const url = String(gasUrl || '').trim();
  if (!url) return { ok: false, skipped: true };
  const safePin = String(pin || getSessionAdminPin() || '').trim();
  if (!safePin) return { ok: false, needPin: true, error: 'PIN Tim PIP belum aktif pada sesi ini.' };
  const snapshot = buildMasterSnapshotPayload();
  const snapTotal = snapshot.penerima.length + snapshot.nominasi.length + snapshot.wali.length;
  if (snapTotal === 0 && !allowEmpty) {
    return { ok: false, blockedEmptyLocal: true, error: 'Data lokal masih 0 siswa. Dorong ke Cloud dari proyek 28. LAPORAN PIP yang berisi 55 siswa.' };
  }
  const res = await fetch(url, {
    method: 'POST',
    body: JSON.stringify({
      action: 'saveMasterSnapshot',
      token: String(gasToken || '').trim(),
      pin: safePin,
      updatedBy,
      snapshot
    })
  });
  if (!res.ok) throw new Error(`Gagal menyimpan Master PIP ke Cloud (HTTP ${res.status}).`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Server Cloud menolak simpan Master PIP.');
  setMasterSyncMeta({
    rev: Number(json.rev || 0),
    updatedAt: String(json.updatedAt || new Date().toISOString()),
    updatedBy: String(json.updatedBy || updatedBy),
    lastSyncAt: new Date().toISOString(),
    localDirty: false,
    summary: json.summary || null
  });
  return json;
}

export async function pullMasterSnapshotFromGasCloud(gasUrl, gasToken, pin, { force = false } = {}) {
  const url = String(gasUrl || '').trim();
  if (!url) return { ok: false, skipped: true };
  const safePin = String(pin || getSessionAdminPin() || '').trim();
  if (!safePin) return { ok: false, needPin: true, error: 'PIN Tim PIP belum aktif pada sesi ini.' };

  if (!force) {
    const meta = await fetchMasterMetaFromGasCloud(url, gasToken);
    const localMeta = getMasterSyncMeta();
    if (!meta.rev || (meta.rev <= localMeta.rev && (memCache.penerima || []).length > 0)) {
      return { ok: true, upToDate: true, rev: meta.rev, updatedAt: meta.updatedAt, summary: meta.summary };
    }
  }

  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(
    `${url}${sep}action=getMasterSnapshot&token=${encodeURIComponent(String(gasToken || '').trim())}&pin=${encodeURIComponent(safePin)}`
  );
  if (!res.ok) throw new Error(`Gagal menarik Master PIP dari Cloud (HTTP ${res.status}).`);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Server Cloud menolak tarik Master PIP.');
  if (!json.snapshot) return { ok: true, emptyRemote: true, rev: 0 };

  const resSnap = await applyMasterSnapshotPayload(json.snapshot, json, { allowEmptyOverwrite: false });
  if (resSnap && resSnap.blockedEmptyRemote) return resSnap;
  return { ok: true, pulled: true, rev: json.rev, updatedAt: json.updatedAt, summary: json.summary };
}

export async function syncMasterTwoWayWithGasCloud({ force = false, updatedBy = 'Tim PIP' } = {}) {
  const prof = memCache.profil || DEFAULT_PROFIL_SEKOLAH;
  const gasUrl = String(prof.gasWebhookUrl || '').trim();
  const gasToken = String(prof.gasToken || '').trim();
  const pin = getSessionAdminPin();
  if (!gasUrl) return { ok: false, skipped: true, reason: 'no_gas_url' };
  if (!pin) return { ok: false, needPin: true, reason: 'no_session_pin' };

  const localMeta = getMasterSyncMeta();
  const remoteMeta = await fetchMasterMetaFromGasCloud(gasUrl, gasToken);
  const localCount = (memCache.penerima || []).length + (memCache.nominasi || []).length + (memCache.waliList || []).length;
  const remoteSum = remoteMeta.summary || {};
  const remoteCount = Number(remoteSum.penerimaCount || 0) + Number(remoteSum.nominasiCount || 0) + Number(remoteSum.waliCount || 0);

  // Safety Guard: if local has real student data and Cloud snapshot is empty (0 students), push local instead of pulling 0!
  if (localCount > 0 && (Number(remoteMeta.rev || 0) === 0 || remoteCount === 0)) {
    const pushRes = await pushMasterSnapshotToGasCloud(gasUrl, gasToken, pin, updatedBy);
    return { ...pushRes, direction: 'pushed' };
  }

  // If both local & Cloud have 0 students -> do NOT push blank data!
  if (localCount === 0 && remoteCount === 0) {
    setMasterSyncMeta({
      rev: Number(remoteMeta.rev || 0),
      updatedAt: String(remoteMeta.updatedAt || ''),
      summary: remoteMeta.summary || null,
      lastSyncAt: new Date().toISOString(),
      localDirty: false
    });
    return {
      ok: true,
      direction: 'empty_both',
      rev: Number(remoteMeta.rev || 0),
      summary: remoteMeta.summary || null,
      message: 'Cloud Master belum berisi data 55 siswa (masih 0). Buka 28. LAPORAN PIP lalu klik Sinkron 2 Arah.'
    };
  }

  // If Cloud has newer non-empty data (or local is empty & Cloud has real data) -> Pull!
  if (remoteCount > 0 && (Number(remoteMeta.rev || 0) > Number(localMeta.rev || 0) || localCount === 0)) {
    const pullRes = await pullMasterSnapshotFromGasCloud(gasUrl, gasToken, pin, { force: true });
    return { ...pullRes, direction: 'pulled' };
  }

  // If local has edits to push
  if (localCount > 0 && (localMeta.localDirty || force)) {
    const pushRes = await pushMasterSnapshotToGasCloud(gasUrl, gasToken, pin, updatedBy);
    return { ...pushRes, direction: 'pushed' };
  }

  return { ok: true, direction: 'up_to_date', rev: remoteMeta.rev, updatedAt: remoteMeta.updatedAt, summary: remoteMeta.summary };
}

export async function verifyStudentViaGasCloud(gasUrl, gasToken, nisnInput, dobInput) {
  const url = String(gasUrl || '').trim();
  if (!url) return { ok: false, skipped: true };
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(
    `${url}${sep}action=verifyStudent&token=${encodeURIComponent(String(gasToken || '').trim())}&nisn=${encodeURIComponent(String(nisnInput || '').trim())}&dob=${encodeURIComponent(String(dobInput || '').trim())}`
  );
  if (!res.ok) return { ok: false, error: `Server verifikasi tidak merespons (HTTP ${res.status}).` };
  const json = await res.json();
  if (!json.ok || !json.student) return { ok: false, error: json.error || 'Data siswa tidak ditemukan di Cloud.' };

  suppressMasterNotify = true;
  try {
    const normStu = normalizePenerimaRow(json.student, (memCache.penerima || []).length);
    const existsIdx = (memCache.penerima || []).findIndex((s) => s.id === normStu.id);
    if (existsIdx >= 0) memCache.penerima[existsIdx] = normStu;
    else memCache.penerima.push(normStu);
    if (json.penggunaan && json.penggunaan.siswaId) {
      memCache.penggunaanMap.set(json.penggunaan.siswaId, json.penggunaan);
    }
    return { ok: true, student: normStu };
  } finally {
    suppressMasterNotify = false;
  }
}

export function buildPipTeamSetupUrl(targetBaseUrl) {
  const prof = memCache.profil || DEFAULT_PROFIL_SEKOLAH;
  const gasUrl = String(prof.gasWebhookUrl || '').trim();
  const token = String(prof.gasToken || '').trim();
  if (!gasUrl) return '';
  const base = String(targetBaseUrl || (window.location.origin + window.location.pathname)).split('#')[0];
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ gasUrl, token }))));
  return `${base}#setup=${payload}`;
}

export async function absorbPipSetupFromHash() {
  try {
    const hash = String(window.location.hash || '');
    const m = hash.match(/#setup=([A-Za-z0-9+/=_-]+)/);
    if (!m) return { ok: false, skipped: true };
    const decoded = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    const gasUrl = String(decoded.gasUrl || '').trim();
    const token = String(decoded.token || '').trim();
    if (!gasUrl.startsWith('https://script.google.com/')) {
      return { ok: false, error: 'URL GAS pada link setup tidak valid.' };
    }
    suppressMasterNotify = true;
    try {
      await saveProfil({ gasWebhookUrl: gasUrl, gasToken: token || DEFAULT_PROFIL_SEKOLAH.gasToken });
    } finally {
      suppressMasterNotify = false;
    }
    try {
      window.history.replaceState({}, '', window.location.pathname + window.location.search);
    } catch {}
    return { ok: true, absorbed: true, gasUrl };
  } catch (err) {
    return { ok: false, error: err && err.message };
  }
}
