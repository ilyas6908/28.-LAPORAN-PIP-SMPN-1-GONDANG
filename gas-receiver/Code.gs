/**
 * Google Apps Script Receiver untuk SIM-PIP SMPN 1 Gondang
 * Berfungsi menerima laporan & foto dari HP siswa langsung ke Google Sheets + Google Drive sekolah.
 * Mematuhi standar Safe Migration (tanpa underscore pada nama sheet) dan Index Mapping (COL).
 */

const SHEET_NAME = 'LaporanSiswa';
const DRIVE_ROOT_FOLDER = 'SIM-PIP-SMPN1-Lampiran';
const DEFAULT_TOKEN = 'PIP-SMPN1-2026';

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
  'aktaLahir'
];

function getConfiguredToken() {
  const prop = PropertiesService.getScriptProperties().getProperty('SIMPIP_TOKEN');
  return prop || DEFAULT_TOKEN;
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

  const existing = folder.getFilesByName(fileNameBase + '.' + ext);
  while (existing.hasNext()) {
    existing.next().setTrashed(true);
  }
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

  const sheet = setupSheetIfNeeded();
  const action = params.action || 'list';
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
