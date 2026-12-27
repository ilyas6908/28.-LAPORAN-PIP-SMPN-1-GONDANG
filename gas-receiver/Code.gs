/**
 * Google Apps Script Receiver untuk SIM-PIP SMPN 1 Gondang
 * Berfungsi menerima laporan & foto dari HP siswa langsung ke Google Sheets + Google Drive sekolah.
 * Mematuhi standar Safe Migration (tanpa underscore pada nama sheet) dan Index Mapping (COL).
 */

const SHEET_NAME = 'LaporanSiswa';
const AGENDA_SHEET_NAME = 'AgendaPIP';
const PUBLIC_SHEET_NAME = 'PengaturanPublik';
const MASTER_SHEET_NAME = 'MasterPIP';
const MASTER_CHUNK_SIZE = 30000;
const DRIVE_ROOT_FOLDER = 'SIM-PIP-SMPN1-Lampiran';
const DEFAULT_TOKEN = 'PIP-SMPN1-2026';
const DEFAULT_ADMIN_PIN = 'PIP2026';

// Index-based column mapping (0-based) untuk sheet MasterPIP (chunked snapshot 2 arah)
const MASTER_COL = {
  CHUNK_IDX: 0,    // A
  REV: 1,          // B
  CHUNK_DATA: 2,   // C
  UPDATED_AT: 3,   // D
  UPDATED_BY: 4,   // E
  SUMMARY_JSON: 5  // F
};
const MASTER_HEADERS = ['Chunk Index', 'Revisi', 'Chunk Data JSON', 'Terakhir Diperbarui', 'Oleh', 'Ringkasan JSON'];

// Index-based column mapping (0-based) untuk sheet PengaturanPublik
const PUB_COL = {
  KEY: 0,           // A
  VAL_JSON: 1,      // B
  FILE_IDS_JSON: 2, // C
  UPDATED_AT: 3     // D
};
const PUB_HEADERS = ['Kunci Pengaturan', 'JSON Konfigurasi', 'JSON ID File Aset Drive', 'Terakhir Diperbarui'];

// Index-based column mapping (0-based) untuk sheet AgendaPIP
const AGENDA_COL = {
  ID: 0,            // A
  TANGGAL: 1,       // B
  JUDUL: 2,         // C
  WAKTU: 3,         // D
  LOKASI: 4,        // E
  AUDIENCE: 5,      // F ('all' | 'team')
  NOTIFY_ACTIVE: 6, // G (true | false)
  CATATAN: 7,       // H
  UPDATED_AT: 8     // I
};

const AGENDA_HEADERS = [
  'ID Agenda',
  'Tanggal (YYYY-MM-DD)',
  'Judul Agenda PIP',
  'Waktu',
  'Lokasi',
  'Sasaran Pembaca',
  'Aktifkan Notifikasi',
  'Catatan',
  'Terakhir Diperbarui'
];

// Index-based column mapping (0-based) agar kebal terhadap perubahan teks header di Google Sheets
const COL = {
  SISWA_ID: 0,       // A
  NO_URUT: 1,        // B
  NAMA_PD: 2,        // C
  ROMBEL: 3,         // D
  NISN: 4,           // E
  NO_HP_ORTU: 5,     // F
  TOTAL_PAKAI: 6,    // G
  SISA_SALDO: 7,     // H
  FOLDER_URL: 8,     // I
  PENGGUNAAN_JSON: 9,// J
  FILE_IDS_JSON: 10, // K
  UPDATED_AT: 11     // L
};

const HEADERS = [
  'Siswa ID',
  'No Urut',
  'Nama Siswa',
  'Rombel',
  'NISN',
  'No HP Ortu',
  'Total Pengeluaran',
  'Sisa Saldo',
  'Link Folder Drive',
  'JSON Penggunaan Dana',
  'JSON ID File Drive',
  'Terakhir Diperbarui'
];

const FILE_SLOTS = [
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

function getConfiguredToken() {
  const prop = PropertiesService.getScriptProperties().getProperty('SIMPIP_TOKEN');
  return prop || DEFAULT_TOKEN;
}

function getAdminPin() {
  const prop = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  return prop || DEFAULT_ADMIN_PIN;
}

function setupSheetIfNeeded() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return sheet;
  }
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  } else if (lastCol < HEADERS.length) {
    const missing = HEADERS.slice(lastCol);
    sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
  }
  return sheet;
}

function setupPublicSheetIfNeeded() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(PUBLIC_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(PUBLIC_SHEET_NAME);
    sheet.getRange(1, 1, 1, PUB_HEADERS.length).setValues([PUB_HEADERS]);
    sheet.getRange(1, 1, 1, PUB_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return sheet;
  }
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, PUB_HEADERS.length).setValues([PUB_HEADERS]);
    sheet.getRange(1, 1, 1, PUB_HEADERS.length).setFontWeight('bold');
  } else if (lastCol < PUB_HEADERS.length) {
    const missing = PUB_HEADERS.slice(lastCol);
    sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
  }
  return sheet;
}

function setupAgendaSheetIfNeeded() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(AGENDA_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(AGENDA_SHEET_NAME);
    sheet.getRange(1, 1, 1, AGENDA_HEADERS.length).setValues([AGENDA_HEADERS]);
    sheet.getRange(1, 1, 1, AGENDA_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return sheet;
  }
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, AGENDA_HEADERS.length).setValues([AGENDA_HEADERS]);
    sheet.getRange(1, 1, 1, AGENDA_HEADERS.length).setFontWeight('bold');
  } else if (lastCol < AGENDA_HEADERS.length) {
    const missing = AGENDA_HEADERS.slice(lastCol);
    sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
  }
  return sheet;
}

function setupMasterSheetIfNeeded() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(MASTER_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(MASTER_SHEET_NAME);
    sheet.getRange(1, 1, 1, MASTER_HEADERS.length).setValues([MASTER_HEADERS]);
    sheet.getRange(1, 1, 1, MASTER_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return sheet;
  }
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, MASTER_HEADERS.length).setValues([MASTER_HEADERS]);
    sheet.getRange(1, 1, 1, MASTER_HEADERS.length).setFontWeight('bold');
  } else if (lastCol < MASTER_HEADERS.length) {
    const missing = MASTER_HEADERS.slice(lastCol);
    sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
  }
  return sheet;
}

function getMasterMeta_() {
  const sheet = setupMasterSheetIfNeeded();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { rev: 0, updatedAt: '', updatedBy: '', summary: null, chunks: 0 };
  }
  const firstRow = sheet.getRange(2, 1, 1, MASTER_HEADERS.length).getValues()[0];
  let summary = null;
  try {
    summary = firstRow[MASTER_COL.SUMMARY_JSON] ? JSON.parse(String(firstRow[MASTER_COL.SUMMARY_JSON])) : null;
  } catch (err) {
    summary = null;
  }
  return {
    rev: Number(firstRow[MASTER_COL.REV] || 0),
    updatedAt: String(firstRow[MASTER_COL.UPDATED_AT] || ''),
    updatedBy: String(firstRow[MASTER_COL.UPDATED_BY] || ''),
    summary: summary,
    chunks: lastRow - 1
  };
}

function readMasterSnapshot_() {
  const sheet = setupMasterSheetIfNeeded();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { rev: 0, updatedAt: '', updatedBy: '', summary: null, snapshot: null };
  }
  const rows = sheet.getRange(2, 1, lastRow - 1, MASTER_HEADERS.length).getValues();
  rows.sort(function (a, b) {
    return Number(a[MASTER_COL.CHUNK_IDX] || 0) - Number(b[MASTER_COL.CHUNK_IDX] || 0);
  });
  let rawJson = '';
  for (var i = 0; i < rows.length; i++) {
    rawJson += String(rows[i][MASTER_COL.CHUNK_DATA] || '');
  }
  let snapshot = null;
  try {
    snapshot = rawJson ? JSON.parse(rawJson) : null;
  } catch (err) {
    snapshot = null;
  }
  let summary = null;
  try {
    summary = rows[0][MASTER_COL.SUMMARY_JSON] ? JSON.parse(String(rows[0][MASTER_COL.SUMMARY_JSON])) : null;
  } catch (err) {
    summary = null;
  }
  return {
    rev: Number(rows[0][MASTER_COL.REV] || 0),
    updatedAt: String(rows[0][MASTER_COL.UPDATED_AT] || ''),
    updatedBy: String(rows[0][MASTER_COL.UPDATED_BY] || ''),
    summary: summary,
    snapshot: snapshot
  };
}

function writeMasterSnapshot_(snapshotObj, updatedBy) {
  const sheet = setupMasterSheetIfNeeded();
  const curMeta = getMasterMeta_();
  const nextRev = Number(curMeta.rev || 0) + 1;
  const nowIso = new Date().toISOString();
  const safeSnap = snapshotObj || {};
  const summary = {
    penerimaCount: Array.isArray(safeSnap.penerima) ? safeSnap.penerima.length : 0,
    nominasiCount: Array.isArray(safeSnap.nominasi) ? safeSnap.nominasi.length : 0,
    waliCount: Array.isArray(safeSnap.wali) ? safeSnap.wali.length : 0,
    penggunaanCount: Array.isArray(safeSnap.penggunaan) ? safeSnap.penggunaan.length : 0,
    agendaCount: Array.isArray(safeSnap.agenda) ? safeSnap.agenda.length : 0
  };
  const summaryJson = JSON.stringify(summary);
  const fullJson = JSON.stringify(safeSnap);
  const chunks = [];
  for (var i = 0; i < fullJson.length; i += MASTER_CHUNK_SIZE) {
    chunks.push(fullJson.slice(i, i + MASTER_CHUNK_SIZE));
  }
  if (!chunks.length) chunks.push('{}');

  const outRows = chunks.map(function (c, idx) {
    return [idx, nextRev, c, nowIso, String(updatedBy || 'Tim PIP'), idx === 0 ? summaryJson : ''];
  });

  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, MASTER_HEADERS.length).clearContent();
  }
  sheet.getRange(2, 1, outRows.length, MASTER_HEADERS.length).setValues(outRows);
  return { rev: nextRev, updatedAt: nowIso, updatedBy: String(updatedBy || 'Tim PIP'), summary: summary, chunks: outRows.length };
}

function normalizeDateToken_(raw) {
  var s = String(raw || '').trim();
  if (!s) return '';
  var mIso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (mIso) {
    return mIso[1] + '-' + ('0' + Number(mIso[2])).slice(-2) + '-' + ('0' + Number(mIso[3])).slice(-2);
  }
  var mDmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (mDmy) {
    return mDmy[3] + '-' + ('0' + Number(mDmy[2])).slice(-2) + '-' + ('0' + Number(mDmy[1])).slice(-2);
  }
  return s.replace(/\D/g, '');
}

function getOrCreateFolder(parent, name) {
  const it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent.createFolder(name);
}

function saveBase64ImageToDrive(folder, fileNameBase, dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || dataUrl.indexOf('base64,') === -1) return '';
  const parts = dataUrl.split('base64,');
  const mimeMatch = parts[0].match(/data:([^;]+);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const ext = mime.indexOf('png') !== -1 ? 'png' : 'jpg';
  const bytes = Utilities.base64Decode(parts[1]);
  const blob = Utilities.newBlob(bytes, mime, fileNameBase + '.' + ext);

  ['png', 'jpg'].forEach(function (eExt) {
    var existing = folder.getFilesByName(fileNameBase + '.' + eExt);
    while (existing.hasNext()) {
      existing.next().setTrashed(true);
    }
  });
  const file = folder.createFile(blob);
  return file.getId();
}

function readDriveFileAsDataUrl(fileId) {
  if (!fileId) return '';
  try {
    const file = DriveApp.getFileById(fileId);
    const blob = file.getBlob();
    const mime = blob.getContentType() || 'image/jpeg';
    const b64 = Utilities.base64Encode(blob.getBytes());
    return 'data:' + mime + ';base64,' + b64;
  } catch (err) {
    return '';
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const token = String(params.token || '');
  if (token !== getConfiguredToken()) {
    return jsonOut({ ok: false, error: 'Token keamanan tidak valid.' });
  }

  const action = params.action || 'list';

  if (action === 'agendaList') {
    const agendaSheet = setupAgendaSheetIfNeeded();
    const lastAgendaRow = agendaSheet.getLastRow();
    const agendaRows = lastAgendaRow > 1 ? agendaSheet.getRange(2, 1, lastAgendaRow - 1, AGENDA_HEADERS.length).getValues() : [];
    const agendas = agendaRows.map(function (r) {
      var rawDate = r[AGENDA_COL.TANGGAL];
      var isoDate = rawDate instanceof Date
        ? Utilities.formatDate(rawDate, Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(rawDate || '');
      return {
        id: String(r[AGENDA_COL.ID] || ''),
        tanggal: isoDate,
        judul: String(r[AGENDA_COL.JUDUL] || ''),
        waktu: String(r[AGENDA_COL.WAKTU] || ''),
        lokasi: String(r[AGENDA_COL.LOKASI] || ''),
        audience: String(r[AGENDA_COL.AUDIENCE] || 'all'),
        notifyActive: String(r[AGENDA_COL.NOTIFY_ACTIVE]) !== 'false' && r[AGENDA_COL.NOTIFY_ACTIVE] !== false,
        catatan: String(r[AGENDA_COL.CATATAN] || ''),
        updatedAt: String(r[AGENDA_COL.UPDATED_AT] || '')
      };
    }).filter(function (a) { return a.id && a.judul; });
    return jsonOut({ ok: true, items: agendas });
  }

  if (action === 'publicMeta') {
    const pSheet = setupPublicSheetIfNeeded();
    const pLast = pSheet.getLastRow();
    if (pLast < 2) return jsonOut({ ok: true, publicProfil: null });
    const pRows = pSheet.getRange(2, 1, pLast - 1, PUB_HEADERS.length).getValues();
    const row = pRows.find(function (r) { return String(r[PUB_COL.KEY]) === 'PUBLIC_PROFIL'; });
    if (!row) return jsonOut({ ok: true, publicProfil: null });
    const cfg = row[PUB_COL.VAL_JSON] ? JSON.parse(String(row[PUB_COL.VAL_JSON])) : {};
    const fIds = row[PUB_COL.FILE_IDS_JSON] ? JSON.parse(String(row[PUB_COL.FILE_IDS_JSON])) : {};
    if (fIds.logoKabDataUrl) cfg.logoKabDataUrl = readDriveFileAsDataUrl(fIds.logoKabDataUrl);
    if (fIds.logoSekolahDataUrl) cfg.logoSekolahDataUrl = readDriveFileAsDataUrl(fIds.logoSekolahDataUrl);
    if (fIds.stempelTtdDataUrl) cfg.stempelTtdDataUrl = readDriveFileAsDataUrl(fIds.stempelTtdDataUrl);
    return jsonOut({ ok: true, publicProfil: cfg, updatedAt: String(row[PUB_COL.UPDATED_AT] || '') });
  }

  if (action === 'masterMeta') {
    const meta = getMasterMeta_();
    return jsonOut({ ok: true, rev: meta.rev, updatedAt: meta.updatedAt, updatedBy: meta.updatedBy, summary: meta.summary, chunks: meta.chunks });
  }

  if (action === 'getMasterSnapshot') {
    const pin = String(params.pin || '').trim();
    if (!pin || pin !== getAdminPin()) {
      return jsonOut({ ok: false, code: 'INVALID_PIN', error: 'Akses Master PIP membutuhkan PIN Tim Pengelola yang valid.' });
    }
    const data = readMasterSnapshot_();
    return jsonOut({ ok: true, rev: data.rev, updatedAt: data.updatedAt, updatedBy: data.updatedBy, summary: data.summary, snapshot: data.snapshot });
  }

  if (action === 'verifyStudent') {
    const nisnQ = String(params.nisn || '').replace(/\D/g, '');
    const dobQ = normalizeDateToken_(params.dob || '');
    if (!nisnQ || !dobQ) {
      return jsonOut({ ok: false, error: 'NISN dan Tanggal Lahir wajib diisi.' });
    }
    const data = readMasterSnapshot_();
    const list = (data.snapshot && Array.isArray(data.snapshot.penerima)) ? data.snapshot.penerima : [];
    const matched = list.find(function (s) {
      var sNisn = String((s && s.nisn) || '').replace(/\D/g, '');
      var sDob = normalizeDateToken_((s && (s.tanggalLahir || s.tglLahir || s.dob)) || '');
      return sNisn && sNisn === nisnQ && sDob && sDob === dobQ;
    });
    if (!matched) {
      return jsonOut({ ok: false, error: 'Data siswa dengan NISN dan Tanggal Lahir tersebut tidak ditemukan.' });
    }
    const usageList = (data.snapshot && Array.isArray(data.snapshot.penggunaan)) ? data.snapshot.penggunaan : [];
    const matchedUsage = usageList.find(function (u) { return u && u.siswaId === matched.id; }) || null;
    return jsonOut({ ok: true, student: matched, penggunaan: matchedUsage });
  }

  const sheet = setupSheetIfNeeded();
  const lastRow = sheet.getLastRow();
  const rows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues() : [];

  if (action === 'list') {
    const items = rows.map(function (r) {
      return {
        siswaId: String(r[COL.SISWA_ID] || ''),
        noUrut: r[COL.NO_URUT],
        namaPd: String(r[COL.NAMA_PD] || ''),
        rombel: String(r[COL.ROMBEL] || ''),
        nisn: String(r[COL.NISN] || ''),
        totalPakai: Number(r[COL.TOTAL_PAKAI] || 0),
        folderUrl: String(r[COL.FOLDER_URL] || ''),
        updatedAt: String(r[COL.UPDATED_AT] || '')
      };
    });
    return jsonOut({ ok: true, items: items });
  }

  if (action === 'detail') {
    const siswaId = String(params.siswaId || '');
    const row = rows.find(function (r) { return String(r[COL.SISWA_ID]) === siswaId; });
    if (!row) return jsonOut({ ok: false, error: 'Data siswa tidak ditemukan di cloud.' });

    const usageObj = row[COL.PENGGUNAAN_JSON] ? JSON.parse(String(row[COL.PENGGUNAAN_JSON])) : null;
    const fileIds = row[COL.FILE_IDS_JSON] ? JSON.parse(String(row[COL.FILE_IDS_JSON])) : {};
    const berkasObj = {
      siswaId: siswaId,
      modeBerkas: fileIds.modeBerkas || 'satuhalaman',
      updatedAt: String(row[COL.UPDATED_AT] || '')
    };
    FILE_SLOTS.forEach(function (slot) {
      berkasObj[slot] = readDriveFileAsDataUrl(fileIds[slot]);
    });

    return jsonOut({
      ok: true,
      payload: {
        app: 'SIM-PIP-SMPN1-GONDANG',
        packageType: 'STUDENT_SYNC',
        version: '1.2.0',
        exportedAt: String(row[COL.UPDATED_AT] || ''),
        student: {
          id: siswaId,
          noUrut: row[COL.NO_URUT],
          namaPd: String(row[COL.NAMA_PD] || ''),
          rombel: String(row[COL.ROMBEL] || ''),
          nisn: String(row[COL.NISN] || ''),
          noHpOrtu: String(row[COL.NO_HP_ORTU] || '')
        },
        penggunaan: usageObj,
        berkas: berkasObj
      }
    });
  }

  return jsonOut({ ok: false, error: 'Aksi tidak dikenal.' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (String(body.token || '') !== getConfiguredToken()) {
      return jsonOut({ ok: false, error: 'Token keamanan tidak valid.' });
    }

    if (body.action === 'verifyAdminPin') {
      const pin = String(body.pin || '').trim();
      if (!pin || pin !== getAdminPin()) {
        return jsonOut({ ok: false, code: 'INVALID_PIN', error: 'PIN Tim Pengelola PIP tidak sesuai.' });
      }
      return jsonOut({ ok: true, mode: 'cloud' });
    }

    if (body.action === 'updateAdminPin') {
      const oldPin = String(body.oldPin || '').trim();
      const newPin = String(body.newPin || '').trim();
      if (!oldPin || oldPin !== getAdminPin()) {
        return jsonOut({ ok: false, code: 'INVALID_PIN', error: 'PIN saat ini salah.' });
      }
      if (newPin.length < 4) {
        return jsonOut({ ok: false, error: 'PIN baru minimal 4 karakter.' });
      }
      PropertiesService.getScriptProperties().setProperty('ADMIN_PIN', newPin);
      return jsonOut({ ok: true, message: 'PIN Tim Pengelola PIP berhasil diperbarui di Cloud.' });
    }

    if (body.action === 'saveMasterSnapshot' && body.snapshot) {
      const pinM = String(body.pin || '').trim();
      if (!pinM || pinM !== getAdminPin()) {
        return jsonOut({ ok: false, code: 'INVALID_PIN', error: 'PIN Tim Pengelola PIP tidak sesuai.' });
      }
      const resM = writeMasterSnapshot_(body.snapshot, body.updatedBy || 'Tim PIP');
      return jsonOut({
        ok: true,
        rev: resM.rev,
        updatedAt: resM.updatedAt,
        updatedBy: resM.updatedBy,
        summary: resM.summary,
        chunks: resM.chunks,
        message: 'Master PIP Rev #' + resM.rev + ' tersimpan ke Cloud Sekolah.'
      });
    }

    if (body.action === 'saveAgenda' && body.agenda) {
      const aSheet = setupAgendaSheetIfNeeded();
      const ag = body.agenda;
      const agId = String(ag.id || '');
      const agJudul = String(ag.judul || '').trim();
      const agTanggal = String(ag.tanggal || '').trim();
      if (!agId || !agJudul || !agTanggal) {
        return jsonOut({ ok: false, error: 'ID, Judul, dan Tanggal agenda wajib diisi.' });
      }
      const nowAgIso = new Date().toISOString();
      const agRow = [
        agId,
        agTanggal,
        agJudul,
        String(ag.waktu || ''),
        String(ag.lokasi || ''),
        ag.audience === 'team' ? 'team' : 'all',
        ag.notifyActive !== false ? 'true' : 'false',
        String(ag.catatan || ''),
        nowAgIso
      ];
      const aLast = aSheet.getLastRow();
      var foundAgRow = -1;
      if (aLast > 1) {
        var existingAgRows = aSheet.getRange(2, 1, aLast - 1, AGENDA_HEADERS.length).getValues();
        for (var j = 0; j < existingAgRows.length; j++) {
          if (String(existingAgRows[j][AGENDA_COL.ID]) === agId) {
            foundAgRow = j + 2;
            break;
          }
        }
      }
      if (foundAgRow > 0) {
        aSheet.getRange(foundAgRow, 1, 1, AGENDA_HEADERS.length).setValues([agRow]);
      } else {
        aSheet.appendRow(agRow);
      }
      return jsonOut({ ok: true, message: 'Agenda PIP tersimpan di Cloud Sekolah.', id: agId, updatedAt: nowAgIso });
    }

    if (body.action === 'deleteAgenda' && body.id) {
      const aSheet = setupAgendaSheetIfNeeded();
      const targetId = String(body.id);
      const aLast = aSheet.getLastRow();
      if (aLast > 1) {
        var existingRows = aSheet.getRange(2, 1, aLast - 1, 1).getValues();
        for (var k = existingRows.length - 1; k >= 0; k--) {
          if (String(existingRows[k][0]) === targetId) {
            aSheet.deleteRow(k + 2);
          }
        }
      }
      return jsonOut({ ok: true, message: 'Agenda PIP dihapus dari Cloud Sekolah.', id: targetId });
    }

    if (body.action === 'savePublicProfil' && body.publicProfil) {
      const pSheet = setupPublicSheetIfNeeded();
      const incoming = body.publicProfil;
      const rootFolder = getOrCreateFolder(DriveApp.getRootFolder(), DRIVE_ROOT_FOLDER);
      const assetFolder = getOrCreateFolder(rootFolder, 'AsetSekolahPublik');

      const assetFileIds = {};
      ['logoKabDataUrl', 'logoSekolahDataUrl', 'stempelTtdDataUrl'].forEach(function (k) {
        if (incoming[k] && String(incoming[k]).indexOf('base64,') !== -1) {
          assetFileIds[k] = saveBase64ImageToDrive(assetFolder, k, incoming[k]);
        }
      });

      const cleanCfg = Object.assign({}, incoming, {
        logoKabDataUrl: '',
        logoSekolahDataUrl: '',
        stempelTtdDataUrl: ''
      });
      const nowPubIso = new Date().toISOString();
      const pubRow = ['PUBLIC_PROFIL', JSON.stringify(cleanCfg), JSON.stringify(assetFileIds), nowPubIso];
      const pLast = pSheet.getLastRow();
      var foundPubRow = -1;
      if (pLast > 1) {
        var pubRows = pSheet.getRange(2, 1, pLast - 1, 1).getValues();
        for (var pIdx = 0; pIdx < pubRows.length; pIdx++) {
          if (String(pubRows[pIdx][0]) === 'PUBLIC_PROFIL') {
            foundPubRow = pIdx + 2;
            break;
          }
        }
      }
      if (foundPubRow > 0) {
        pSheet.getRange(foundPubRow, 1, 1, PUB_HEADERS.length).setValues([pubRow]);
      } else {
        pSheet.appendRow(pubRow);
      }
      return jsonOut({ ok: true, message: 'Pengaturan publik tersimpan ke Cloud Sekolah.', updatedAt: nowPubIso });
    }

    if (body.action !== 'submitReport' || !body.payload || !body.payload.student) {
      return jsonOut({ ok: false, error: 'Payload laporan siswa tidak lengkap.' });
    }

    const sheet = setupSheetIfNeeded();
    const pkg = body.payload;
    const stu = pkg.student;
    const usage = pkg.penggunaan || {};
    const berkas = pkg.berkas || {};

    const rootFolder = getOrCreateFolder(DriveApp.getRootFolder(), DRIVE_ROOT_FOLDER);
    const folderName = String(stu.noUrut || '0') + '_' + String(stu.namaPd || 'Siswa').replace(/[^\w\s-]/g, '');
    const studentFolder = getOrCreateFolder(rootFolder, folderName);

    const lastRow = sheet.getLastRow();
    let existingRowIndex = -1;
    let existingFileIds = {};
    if (lastRow > 1) {
      const existingData = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
      for (var i = 0; i < existingData.length; i++) {
        if (String(existingData[i][COL.SISWA_ID]) === String(stu.id)) {
          existingRowIndex = i + 2;
          if (existingData[i][COL.FILE_IDS_JSON]) {
            try { existingFileIds = JSON.parse(String(existingData[i][COL.FILE_IDS_JSON])); } catch (err) {}
          }
          break;
        }
      }
    }

    const fileIds = {
      modeBerkas: berkas.modeBerkas || existingFileIds.modeBerkas || 'satuhalaman'
    };
    FILE_SLOTS.forEach(function (slot) {
      if (berkas[slot]) {
        fileIds[slot] = saveBase64ImageToDrive(studentFolder, slot, berkas[slot]);
      } else if (existingFileIds[slot]) {
        fileIds[slot] = existingFileIds[slot];
      }
    });

    const nowIso = new Date().toISOString();
    const rowValues = [
      String(stu.id),
      Number(stu.noUrut) || 0,
      String(stu.namaPd || ''),
      String(stu.rombel || ''),
      String(stu.nisn || ''),
      String(stu.noHpOrtu || usage.noHpWali || ''),
      Number(usage.totalPengeluaran || 0),
      Number(usage.sisaSaldo || 0),
      studentFolder.getUrl(),
      JSON.stringify(usage),
      JSON.stringify(fileIds),
      nowIso
    ];

    if (existingRowIndex > 0) {
      sheet.getRange(existingRowIndex, 1, 1, HEADERS.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }

    return jsonOut({
      ok: true,
      message: 'Laporan berhasil dikirim dan tersimpan di Google Drive & Sheets sekolah.',
      folderUrl: studentFolder.getUrl(),
      updatedAt: nowIso
    });
  } catch (err) {
    return jsonOut({ ok: false, error: err.message });
  } finally {
    lock.releaseLock();
  }
}
