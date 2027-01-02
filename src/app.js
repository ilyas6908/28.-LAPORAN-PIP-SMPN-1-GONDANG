import {
  absorbPipSetupFromHash,
  buildFullBackupJson,
  buildPipTeamSetupUrl,
  buildStudentPackageJson,
  changeOperatorPin,
  clearSessionAdminPin,
  deleteAgenda,
  deleteAgendaFromGasCloud,
  getAllAgendas,
  getMasterSyncMeta,
  getSessionAdminPin,
  getTeamWaContacts,
  getUpcomingAgendas,
  onMasterDataChanged,
  pullAgendasFromGasCloud,
  pullMasterSnapshotFromGasCloud,
  pullPublicProfilFromGasCloud,
  pullReportsFromGasCloud,
  pushAgendaToGasCloud,
  pushMasterSnapshotToGasCloud,
  pushPublicProfilToGasCloud,
  saveAgenda,
  setMasterSyncMeta,
  setSessionAdminPin,
  submitReportToGasCloud,
  syncMasterTwoWayWithGasCloud,
  verifyOperatorPin,
  verifyStudentForPortal,
  verifyStudentViaGasCloud,
  computeDashboardStats,
  computeUsageTotals,
  createDefaultBerkas,
  createDefaultUsage,
  deleteNominasi,
  deleteStudent,
  deleteWali,
  formatRupiah,
  getBerkasReadiness,
  getCache,
  importBackupJson,
  initDatabase,
  logDocumentExport,
  mergeNominasiBulk,
  mergePenerimaBulk,
  queryNominasi,
  queryPenerima,
  replaceNominasiBulk,
  replacePenerimaBulk,
  resetAllToDefaultSeed,
  saveBerkas,
  saveNominasi,
  saveProfil,
  saveStudent,
  saveUsage,
  saveWali,
  validatePenggunaanDana
} from './db.js';
import { DEFAULT_PROFIL_SEKOLAH, DEFAULT_SK_TIM_CONFIG } from './seed-data.js';
import {
  buildStudentPortalUrl,
  downloadJsonFile,
  downloadStudentReportPdf,
  exportBackupZipFile,
  exportBatchPdfZip,
  exportToDocxNative,
  exportToExcelXlsx,
  exportToPdfDirect,
  readBackupArchiveFile,
  sendNotificationPdfToParent,
  sendStudentPackageToSchoolWa,
  triggerBrowserPrint
} from './exporters.js';
import {
  adjustPhotoPrecision,
  compressBrandAssetFile,
  compressImageFile,
  inspectSpreadsheetFile,
  parseSheetToStudentRows,
  rotateDataUrl
} from './importer.js';
import {
  DOC_CATALOG,
  esc,
  getDocMeta,
  renderDocumentPreviewHtml,
  renderFormDanaPlusBerkas,
  renderSkNominasiAktivasi,
  renderSuratPemberitahuan
} from './templates.js';
import {
  buildAgendaWhatsAppUrl,
  getAvatarInitials,
  getPipNotificationsFromCache,
  getThemeMode,
  getTodayIsoDate,
  initFloatingWhatsappWidget,
  initPipBottomDock,
  initThemeManager,
  mountCalendarGridWidget,
  playPipNotifChime,
  refreshWhatsappNotifications,
  renderPartnerLogoSlider,
  renderUpcomingAgendaBannerHtml,
  startHeroTypingLoop,
  syncPipBottomDockActive,
  syncPublicPipNotifsBridge,
  toggleThemeMode
} from './widgets.js';

const APP_VERSION = '1.18.0';
const GLOW_MODE_KEY = 'simpip_nav_glow_mode_v1';
function applyNavGlowMode(mode) {
  const m = (mode === 'calm' || mode === 'vivid') ? mode : 'normal';
  document.documentElement.setAttribute('data-nav-glow', m);
  try { localStorage.setItem(GLOW_MODE_KEY, m); } catch (e) {}
}
function initNavGlowEco() {
  try {
    applyNavGlowMode(localStorage.getItem(GLOW_MODE_KEY) || 'normal');
    if (navigator.getBattery && typeof navigator.getBattery === 'function') {
      navigator.getBattery().then((bat) => {
        const sync = () => {
          const low = !bat.charging && typeof bat.level === 'number' && bat.level < 0.2;
          if (low) document.documentElement.setAttribute('data-nav-glow-eco', '1');
          else document.documentElement.removeAttribute('data-nav-glow-eco');
        };
        sync();
        if (bat.addEventListener) {
          bat.addEventListener('levelchange', sync);
          bat.addEventListener('chargingchange', sync);
        }
      }).catch(() => {});
    }
  } catch (e) {}
}
initNavGlowEco();

let masterSyncTimer = null;
let masterSyncInFlight = false;

function scheduleAutoPushMaster() {
  if (!isOperatorUnlocked()) return;
  const prof = getCache().profil || {};
  if (!String(prof.gasWebhookUrl || '').trim() || !getSessionAdminPin()) return;
  if (masterSyncTimer) clearTimeout(masterSyncTimer);
  masterSyncTimer = setTimeout(async () => {
    if (masterSyncInFlight) return;
    masterSyncInFlight = true;
    try {
      const res = await pushMasterSnapshotToGasCloud(prof.gasWebhookUrl, prof.gasToken, getSessionAdminPin(), 'Tim PIP');
      if (res && res.ok) {
        updateDashSyncStrip();
      }
    } catch {
      // Quiet retry on next edit or manual sync
    } finally {
      masterSyncInFlight = false;
    }
  }, 1800);
}

async function runManualTwoWayMasterSync(btnEl) {
  const prof = getCache().profil || {};
  if (!String(prof.gasWebhookUrl || '').trim()) {
    showToast('URL Google Apps Script belum diisi. Buka Pengaturan terlebih dahulu.', true);
    return;
  }
  if (!getSessionAdminPin()) {
    showToast('Silakan Login Tim PIP (PIN) terlebih dahulu untuk sinkron 2 arah Master.', true);
    openOperatorLoginModal(state.activeTab);
    return;
  }
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.origLabel = btnEl.textContent;
    btnEl.textContent = 'Menyinkronkan...';
  }
  try {
    const res = await syncMasterTwoWayWithGasCloud({ force: false, updatedBy: 'Tim PIP' });
    if (!res.ok) throw new Error(res.error || 'Sinkron 2 arah gagal.');
    if (res.direction === 'pulled') {
      syncPublicPipNotifsBridge(getCache());
      refreshWhatsappNotifications();
      showToast(`Tarik data sukses (Rev #${res.rev}): ${getCache().penerima.length} siswa, ${getCache().nominasi.length} nominasi, ${getCache().waliList.length} wali.`);
      renderCurrentView();
    } else if (res.direction === 'pushed') {
      showToast(`Kirim data sukses (Rev #${res.rev}) ke Cloud! Aplikasi satunya otomatis ikut sinkron.`);
      updateDashSyncStrip();
    } else if (res.direction === 'empty_both') {
      showToast(res.message || 'Cloud Master masih 0 siswa. Dorong data dari 28. LAPORAN PIP dulu.', true);
      updateDashSyncStrip();
    } else {
      showToast(`Data sudah paling mutakhir (Cloud Rev #${res.rev || 0}).`);
      updateDashSyncStrip();
    }
  } catch (err) {
    showToast('Sinkron Cloud gagal: ' + err.message, true);
  } finally {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = btnEl.dataset.origLabel || 'Sinkron 2 Arah';
    }
  }
}

function buildDashSyncStripHtml() {
  const prof = getCache().profil || {};
  const hasGas = Boolean(String(prof.gasWebhookUrl || '').trim());
  const unlocked = isOperatorUnlocked();
  const hasPin = Boolean(getSessionAdminPin());
  const meta = getMasterSyncMeta();
  const localTotal = (getCache().penerima || []).length + (getCache().nominasi || []).length + (getCache().waliList || []).length;
  const lastStr = meta.lastSyncAt
    ? new Date(meta.lastSyncAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    : 'Belum pernah';
  let statusBadge = '';
  let hint = '';
  if (!hasGas) {
    statusBadge = '<span class="badge badge-warn">Mode Lokal</span>';
    hint = 'Hubungkan URL GAS (atau pakai Link Setup Tim PIP) agar data selalu sinkron dengan 28. LAPORAN PIP.';
  } else if (unlocked && !hasPin) {
    statusBadge = '<span class="badge badge-warn">PIN Sesi Diperlukan</span>';
    hint = 'Login ulang PIN 1x agar izin sinkron 2 arah MasterPIP aktif pada tab ini.';
  } else if (meta.localDirty && (meta.rev > 0 || localTotal > 0)) {
    statusBadge = '<span class="badge badge-warn">Rev #' + meta.rev + ' &bull; Menunggu Push</span>';
    hint = 'Ada perubahan lokal yang siap dikirim ke Cloud. Klik Sinkron 2 Arah untuk mengirim.';
  } else if (meta.rev > 0 && localTotal === 0) {
    statusBadge = '<span class="badge badge-warn">Rev #' + meta.rev + ' &bull; Data Siswa Kosong</span>';
    hint = 'Cloud Master masih 0 siswa. Buka <strong>28. LAPORAN PIP</strong> (Buka-Aplikasi-Lokal.bat), login PIN, lalu klik <strong>Sinkron 2 Arah</strong>.';
  } else if (meta.rev > 0) {
    statusBadge = '<span class="badge badge-ok">Cloud Rev #' + meta.rev + ' &bull; Tersinkron</span>';
    hint = 'Terakhir sinkron: ' + esc(lastStr);
  } else {
    statusBadge = '<span class="badge badge-blue">Siap Sinkron Cloud</span>';
    hint = unlocked ? 'Klik Sinkron 2 Arah untuk menarik / mendorong Master PIP (55 siswa, nominasi & wali).' : 'Login Tim PIP (PIN) untuk mengaktifkan sinkron otomatis 2 arah.';
  }
  return [
    '<div id="dash-sync-bar" class="card" style="padding:0.62rem 0.9rem; margin-bottom:0.85rem; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:0.55rem;">',
    '  <div style="display:flex; flex-wrap:wrap; align-items:center; gap:0.45rem; font-size:0.8rem;">',
    '    <strong>Sinkron Master PIP:</strong> ', statusBadge,
    '    <span style="color:var(--slate);">', hint, '</span>',
    '  </div>',
    '  <div class="btn-row">',
    hasGas && unlocked && !hasPin ? '    <button type="button" class="btn btn-sm btn-blue" id="dash-btn-sync-login">Aktifkan PIN Sync</button>' : '',
    hasGas && unlocked && hasPin ? '    <button type="button" class="btn btn-sm btn-emerald" id="dash-btn-sync-2way">Sinkron 2 Arah</button>' : '',
    hasGas && unlocked ? '    <button type="button" class="btn btn-sm" id="dash-btn-copy-setup">Salin Link Setup</button>' : '',
    !unlocked && hasGas ? '    <button type="button" class="btn btn-sm btn-blue" id="dash-btn-sync-login">Login PIN untuk Sync</button>' : '',
    '  </div>',
    '</div>'
  ].join('');
}

function updateDashSyncStrip() {
  const el = document.getElementById('dash-sync-bar');
  if (!el) return;
  const wrap = document.createElement('div');
  wrap.innerHTML = buildDashSyncStripHtml();
  const nextEl = wrap.firstElementChild;
  if (nextEl && el.parentNode) {
    el.parentNode.replaceChild(nextEl, el);
    bindDashSyncStripEvents();
  }
}

function bindDashSyncStripEvents() {
  const btnSync = document.getElementById('dash-btn-sync-2way');
  if (btnSync) btnSync.addEventListener('click', () => runManualTwoWayMasterSync(btnSync));
  const btnSetup = document.getElementById('dash-btn-copy-setup');
  if (btnSetup) {
    btnSetup.addEventListener('click', async () => {
      const link = buildPipTeamSetupUrl();
      if (!link) return showToast('URL GAS belum diisi.', true);
      try {
        await navigator.clipboard.writeText(link);
        showToast('Link Setup Tim PIP disalin! Buka di aplikasi satunya agar otomatis tersambung ke Cloud GAS yang sama.');
      } catch {
        window.prompt('Salin Link Setup Tim PIP berikut:', link);
      }
    });
  }
  const btnLogin = document.getElementById('dash-btn-sync-login');
  if (btnLogin) btnLogin.addEventListener('click', () => openOperatorLoginModal('dashboard'));
}

const state = {
  activeTab: 'dashboard',
  siswaQuery: { search: '', rombel: 'ALL', tahap: 'ALL', statusBerkas: 'ALL', page: 1, pageSize: 15 },
  nomQuery: { search: '', tahap: 'ALL', page: 1, pageSize: 25 },
  printConfig: {
    jenis: 'paket_lengkap',
    targetMode: 'single', // 'single' | 'filtered' | 'all'
    selectedStudentId: '',
    filterRombel: 'ALL',
    filterTahap: 'ALL',
    selectedNomId: '',
    selectedWaliId: '',
    paper: 'F4',
    orientation: 'portrait',
    scale: 100,
    modeBerkas: 'satuhalaman',
    includeStamp: true,
    includeSk: true
  },
  deferredInstallPrompt: null,
  isExporting: false,
  importPreview: null,
  petunjukTab: 'siswa',
  calendarState: {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    selectedIso: getTodayIsoDate(),
    filterKind: 'all'
  },
  avatarSampleName: 'Raka Pratama',
  avatarGradIdx: 0,
  portalState: {
    verifiedStudentId: null,
    nisnInput: '',
    dobInput: '',
    subStep: 1,
    draftUsage: null,
    draftBerkas: null,
    lastCloudResult: null,
    verifyError: '',
    showAgendaCalendar: false
  }
};

const mainEl = document.getElementById('main-content');
const modalRoot = document.getElementById('modal-root');
const moreDrawer = document.getElementById('more-drawer');
const btnMoreMenu = document.getElementById('btn-more-menu');
const btnInstallPwa = document.getElementById('btn-install-pwa');

function showToast(message, isError = false) {
  const wrap = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3800);
}

function openModal(html) {
  modalRoot.innerHTML = html;
  modalRoot.classList.remove('hidden');
}

function closeModal() {
  modalRoot.classList.add('hidden');
  modalRoot.innerHTML = '';
}

function applyBrandLogosToShell() {
  const cache = getCache();
  const profil = (cache && cache.profil) || {};
  const brandImg = document.getElementById('brand-logo-img');
  if (brandImg) {
    brandImg.src = profil.logoSekolahDataUrl || './assets/img/logo-smpn1.png';
  }
  const sliderRoot = document.getElementById('partner-slider-root');
  if (sliderRoot) renderPartnerLogoSlider(sliderRoot, profil, { onOpenTab: (tab) => setActiveTab(tab) });
}

const ADMIN_ONLY_TABS = new Set([
  'siswa',
  'cetak',
  'nominasi',
  'nota',
  'wali',
  'dokumen_tim',
  'sync',
  'pengaturan'
]);
const SESSION_OPERATOR_KEY = 'simpip_operator_unlocked';

function isOperatorUnlocked() {
  try {
    return sessionStorage.getItem(SESSION_OPERATOR_KEY) === '1';
  } catch {
    return false;
  }
}

function jumpToPipCalendarDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    state.calendarState.year = Number(m[1]);
    state.calendarState.month = Number(m[2]) - 1;
    state.calendarState.selectedIso = iso;
  }
  if (state.activeTab === 'lapor' && !isOperatorUnlocked()) {
    state.portalState.showAgendaCalendar = true;
    renderPortalSiswaView();
    const calEl = document.getElementById('portal-cal-card');
    if (calEl) calEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  setActiveTab('dashboard');
  setTimeout(() => {
    const calEl = document.getElementById('dash-calendar-root');
    if (calEl) calEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 60);
}

function mountPipWhatsappWidget() {
  initFloatingWhatsappWidget(document.getElementById('wa-float-root'), () => getCache().profil, {
    getCacheFn: () => getCache(),
    isUnlockedFn: () => isOperatorUnlocked(),
    onJumpToDate: jumpToPipCalendarDate,
    onToast: showToast
  });
}

function setOperatorUnlockedState(unlocked) {
  try {
    if (unlocked) sessionStorage.setItem(SESSION_OPERATOR_KEY, '1');
    else {
      sessionStorage.removeItem(SESSION_OPERATOR_KEY);
      clearSessionAdminPin();
    }
  } catch {}
  document.body.classList.toggle('portal-student-mode', !unlocked);
  refreshWhatsappNotifications();
  syncPipBottomDockActive(state.activeTab, unlocked);
}

function openOperatorLoginModal(targetTabAfterLogin = 'dashboard') {
  openModal([
    '<div class="modal-card" style="max-width:440px;">',
    '  <div class="modal-header">',
    '    <div><h2>Login Tim Pengelola PIP</h2><small>Masukkan PIN khusus Tim Pengelola / Operator untuk membuka menu admin &amp; Pengaturan.</small></div>',
    '    <button class="btn btn-sm" id="op-login-close" type="button">Tutup</button>',
    '  </div>',
    '  <form id="op-login-form" class="modal-body">',
    '    <div id="op-login-err" class="alert alert-danger hidden" style="margin-bottom:0.75rem;"></div>',
    '    <div class="field">',
    '      <label>PIN Tim Pengelola PIP</label>',
    '      <input class="input" id="op-pin-input" type="password" autocomplete="current-password" placeholder="Masukkan PIN Tim PIP" required>',
    '    </div>',
    '    <label style="display:inline-flex; align-items:center; gap:0.4rem; margin-top:0.55rem; font-size:0.8rem; color:var(--slate); cursor:pointer;">',
    '      <input type="checkbox" id="op-pin-show"> Tampilkan karakter PIN',
    '    </label>',
    '    <p style="font-size:0.78rem; color:var(--muted); margin:0.65rem 0 0;">Catatan: Siswa/Orang Tua tidak perlu PIN ini. Silakan gunakan <strong>Portal Siswa</strong> dengan NISN &amp; Tanggal Lahir.</p>',
    '    <div class="btn-row" style="margin-top:0.95rem; justify-content:flex-end;">',
    '      <button type="button" class="btn" id="op-login-cancel">Batal</button>',
    '      <button type="submit" class="btn btn-emerald" id="op-login-submit">Buka Menu Admin</button>',
    '    </div>',
    '  </form>',
    '</div>'
  ].join(''));

  const pinInp = document.getElementById('op-pin-input');
  const showChk = document.getElementById('op-pin-show');
  const errBox = document.getElementById('op-login-err');
  const submitBtn = document.getElementById('op-login-submit');
  if (pinInp) pinInp.focus();

  document.getElementById('op-login-close').addEventListener('click', closeModal);
  document.getElementById('op-login-cancel').addEventListener('click', closeModal);
  showChk.addEventListener('change', (e) => {
    pinInp.type = e.target.checked ? 'text' : 'password';
  });

  document.getElementById('op-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    errBox.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Memeriksa PIN...';
    try {
      const res = await verifyOperatorPin(pinInp.value);
      if (!res.ok) {
        errBox.textContent = res.error || 'PIN tidak sesuai.';
        errBox.classList.remove('hidden');
        pinInp.select();
        return;
      }
      setSessionAdminPin(pinInp.value);
      setOperatorUnlockedState(true);
      closeModal();
      try {
        if (window.location.search.includes('mode=lapor')) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      } catch {}
      const nextTab = ADMIN_ONLY_TABS.has(targetTabAfterLogin) ? targetTabAfterLogin : 'dashboard';
      showToast('Login Tim Pengelola berhasil! Memeriksa sinkron data Master PIP...');
      setActiveTab(nextTab);
      maybeNotifyUpcomingAgendas(true);
      const profLogin = getCache().profil || {};
      if (String(profLogin.gasWebhookUrl || '').trim()) {
        syncMasterTwoWayWithGasCloud({ force: false, updatedBy: 'Tim PIP' })
          .then((syncRes) => {
            if (syncRes && syncRes.direction === 'pulled') {
              syncPublicPipNotifsBridge(getCache());
              refreshWhatsappNotifications();
              showToast(`Master PIP tersinkron (Rev #${syncRes.rev}): ${getCache().penerima.length} siswa aktif.`);
              renderCurrentView();
            } else if (syncRes && syncRes.direction === 'pushed') {
              showToast(`Master PIP diunggah ke Cloud (Rev #${syncRes.rev}).`);
              updateDashSyncStrip();
            }
          })
          .catch(() => {});
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Buka Menu Admin';
    }
  });
}

function setActiveTab(tab) {
  if (ADMIN_ONLY_TABS.has(tab) && !isOperatorUnlocked()) {
    setOperatorUnlockedState(false);
    openOperatorLoginModal(tab);
    return;
  }
  state.activeTab = tab;
  moreDrawer.classList.add('hidden');
  btnMoreMenu.setAttribute('aria-expanded', 'false');
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  syncPipBottomDockActive(tab, isOperatorUnlocked());
  window.location.hash = tab;
  renderCurrentView();
}

function openInPrintCenter(jenis, opts = {}) {
  const meta = getDocMeta(jenis);
  state.printConfig.jenis = jenis;
  state.printConfig.paper = opts.paper || meta.recPaper;
  state.printConfig.orientation = opts.orientation || meta.recOrient;
  if (opts.studentId) {
    state.printConfig.selectedStudentId = opts.studentId;
    state.printConfig.targetMode = 'single';
  }
  if (opts.nomId) state.printConfig.selectedNomId = opts.nomId;
  if (opts.waliId) state.printConfig.selectedWaliId = opts.waliId;
  if (opts.targetMode) state.printConfig.targetMode = opts.targetMode;
  setActiveTab('cetak');
}

async function handleSendPdfToParent(item, isNominasi = false) {
  if (!item) return;
  const cache = getCache();
  showToast(`Menyiapkan PDF pemberitahuan untuk ${item.namaPd}...`);
  try {
    const opts = { paper: 'F4', orientation: 'portrait', scale: 100, includeStamp: true };
    const htmlString = isNominasi
      ? renderSkNominasiAktivasi(item, cache.nominasi.length, cache.profil, opts)
      : renderSuratPemberitahuan(item, cache.profil, opts);
    const res = await sendNotificationPdfToParent({
      student: item,
      htmlString,
      profil: cache.profil,
      paper: 'F4',
      orientation: 'portrait',
      isNominasi
    });
    if (res.method === 'web_share') {
      showToast(`PDF ${res.fileName} berhasil dibagikan.`);
    } else if (res.method === 'download_and_wa') {
      showToast(
        res.hasPhone
          ? `PDF diunduh & WhatsApp dibuka. Silakan lampirkan file ${res.fileName}.`
          : `PDF diunduh & WhatsApp dibuka (Isi No. HP Ortu pada tombol Ubah agar chat langsung menuju nomor ortu).`
      );
    }
  } catch (err) {
    showToast(err.message, true);
  }
}

/**
 * Shared quick Excel/CSV import modal accessible directly from Data & Foto, SK Nominasi, or Sync.
 */
function openQuickImportModal(defaultTarget = 'penerima') {
  let parsedState = null;

  const renderImportModal = () => {
    const sheetSection = parsedState
      ? [
          '<div class="alert alert-ok" style="margin-top:0.75rem;">',
          '  <strong>File siap:</strong> ', esc(parsedState.fileName), '<br>',
          '  <span>Terdeteksi <strong>', parsedState.rowCount, '</strong> baris data siswa pada sheet terpilih.</span>',
          '</div>',
          '<div class="field-grid" style="margin-top:0.65rem;">',
          '  <div class="field"><label>Pilih Sheet Sumber</label><select class="input" id="qi-sheet">',
          parsedState.sheetNames
            .map((n) => '<option value="' + esc(n) + '"' + (n === parsedState.selectedSheet ? ' selected' : '') + '>' + esc(n) + '</option>')
            .join(''),
          '  </select></div>',
          '  <div class="field"><label>Simpan Ke Tabel</label><select class="input" id="qi-target">',
          '    <option value="penerima"' + (parsedState.target === 'penerima' ? ' selected' : '') + '>Data Penerima PIP Aktif</option>',
          '    <option value="nominasi"' + (parsedState.target === 'nominasi' ? ' selected' : '') + '>Data SK Nominasi Aktivasi</option>',
          '  </select></div>',
          '  <div class="field"><label>Mode Impor</label><select class="input" id="qi-mode">',
          '    <option value="merge"' + (parsedState.mode === 'merge' ? ' selected' : '') + '>Gabung / Perbarui Data (Foto &amp; Nota lama tetap aman)</option>',
          '    <option value="replace"' + (parsedState.mode === 'replace' ? ' selected' : '') + '>Ganti Semua Daftar Tabel Ini</option>',
          '  </select></div>',
          '</div>'
        ].join('')
      : '<div class="alert alert-info" style="margin-top:0.75rem;">Mendukung file <strong>.xlsb</strong>, <strong>.xlsx</strong>, <strong>.xls</strong>, dan <strong>.csv</strong> unduhan SIPINTAR atau Excel sekolah.</div>';

    openModal([
      '<div class="modal-card" style="max-width:680px;">',
      '  <div class="modal-header"><div><h2>Import Data Excel / CSV (', defaultTarget === 'nominasi' ? 'SK Nominasi' : 'Penerima PIP', ')</h2><small>Impor cepat langsung ke tabel tanpa harus ke menu terpisah</small></div><button class="btn btn-sm" id="qi-close">Tutup</button></div>',
      '  <div class="modal-body">',
      '    <label class="btn btn-primary" style="cursor:pointer;">Pilih File Excel / CSV (.xlsb, .xlsx, .csv)<input type="file" id="qi-file" accept=".xlsb,.xlsx,.xls,.csv" class="hidden"></label>',
      sheetSection,
      '  </div>',
      '  <div class="modal-footer">',
      '    <button class="btn" id="qi-cancel">Batal</button>',
      '    <button class="btn btn-emerald" id="qi-commit"', parsedState && parsedState.rowCount > 0 ? '' : ' disabled', '>Terapkan Data Impor</button>',
      '  </div>',
      '</div>'
    ].join(''));

    document.getElementById('qi-close').addEventListener('click', closeModal);
    document.getElementById('qi-cancel').addEventListener('click', closeModal);
    document.getElementById('qi-file').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const info = await inspectSpreadsheetFile(file);
        const preferred =
          defaultTarget === 'nominasi'
            ? info.sheetNames.find((n) => /nom/i.test(n)) || info.sheetNames[0]
            : info.sheetNames.find((n) => /2026-55|full|pip/i.test(n)) || info.sheetNames[0];
        let rows = [];
        try {
          rows = parseSheetToStudentRows(info.workbook, preferred);
        } catch {
          rows = [];
        }
        parsedState = {
          ...info,
          selectedSheet: preferred,
          target: defaultTarget,
          mode: 'merge',
          rowCount: rows.length,
          rows
        };
        renderImportModal();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    if (parsedState) {
      document.getElementById('qi-sheet').addEventListener('change', (e) => {
        parsedState.selectedSheet = e.target.value;
        try {
          parsedState.rows = parseSheetToStudentRows(parsedState.workbook, parsedState.selectedSheet);
          parsedState.rowCount = parsedState.rows.length;
        } catch (err) {
          parsedState.rows = [];
          parsedState.rowCount = 0;
          showToast(err.message, true);
        }
        renderImportModal();
      });
      document.getElementById('qi-target').addEventListener('change', (e) => {
        parsedState.target = e.target.value;
      });
      document.getElementById('qi-mode').addEventListener('change', (e) => {
        parsedState.mode = e.target.value;
      });
      document.getElementById('qi-commit').addEventListener('click', async () => {
        if (!parsedState.rows.length) return;
        const count =
          parsedState.target === 'nominasi'
            ? parsedState.mode === 'replace'
              ? await replaceNominasiBulk(parsedState.rows)
              : await mergeNominasiBulk(parsedState.rows)
            : parsedState.mode === 'replace'
            ? await replacePenerimaBulk(parsedState.rows)
            : await mergePenerimaBulk(parsedState.rows);
        const targetTab = parsedState.target === 'nominasi' ? 'nominasi' : 'siswa';
        closeModal();
        showToast(`Berhasil mengimpor ${count} data (${parsedState.mode === 'replace' ? 'Ganti Semua' : 'Gabung/Update'}).`);
        setActiveTab(targetTab);
      });
    }
  };

  renderImportModal();
}

// =========================================================================
// VIEW RENDERERS
// =========================================================================

function renderCurrentView() {
  if (ADMIN_ONLY_TABS.has(state.activeTab) && !isOperatorUnlocked()) {
    state.activeTab = 'lapor';
    setOperatorUnlockedState(false);
  }
  const cache = getCache();
  if (!cache.initialized) return;

  if (!state.printConfig.selectedStudentId && cache.penerima.length) {
    state.printConfig.selectedStudentId = cache.penerima[0].id;
  }
  if (!state.printConfig.selectedNomId && cache.nominasi.length) {
    state.printConfig.selectedNomId = cache.nominasi[0].id;
  }
  if (!state.printConfig.selectedWaliId && cache.waliList.length) {
    state.printConfig.selectedWaliId = cache.waliList[0].id;
  }

  switch (state.activeTab) {
    case 'dashboard':
      renderDashboardView();
      break;
    case 'siswa':
      renderSiswaView();
      break;
    case 'cetak':
      renderCetakView();
      break;
    case 'nominasi':
      renderNominasiView();
      break;
    case 'nota':
      renderNotaView();
      break;
    case 'wali':
      renderWaliView();
      break;
    case 'dokumen_tim':
      renderDokumenTimView();
      break;
    case 'sync':
      renderSyncView();
      break;
    case 'pengaturan':
      renderPengaturanView();
      break;
    case 'lapor':
      renderPortalSiswaView();
      break;
    case 'petunjuk':
      renderPetunjukView();
      break;
    default:
      renderDashboardView();
  }
}

const AVATAR_GRADIENT_PRESETS = [
  { name: 'Emerald Sky', css: 'linear-gradient(135deg, #0d9488 0%, #0284c7 100%)' },
  { name: 'Indigo Violet', css: 'linear-gradient(135deg, #4f46e5 0%, #9333ea 100%)' },
  { name: 'Rose Amber', css: 'linear-gradient(135deg, #e11d48 0%, #d97706 100%)' },
  { name: 'Deep Forest', css: 'linear-gradient(135deg, #059669 0%, #0f766e 100%)' }
];

function syncThemeCardUi() {
  const isDark = getThemeMode() === 'dark';
  const lbl = document.getElementById('theme-card-status');
  const btn = document.getElementById('card-theme-toggle');
  if (lbl) {
    lbl.textContent = isDark
      ? 'Tema Gelap Malam aktif — nyaman di mata & kontras tinggi'
      : 'Tema Terang Siang aktif — latar bersih & optimal untuk cetak';
  }
  if (btn) {
    btn.innerHTML = isDark
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="19.78" x2="19.78" y2="4.22"/></svg><span>Mode Terang</span>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg><span>Mode Gelap</span>';
  }
}

function renderDashboardView() {
  const cache = getCache();
  const stats = computeDashboardStats();
  const profil = cache.profil;
  const unlocked = isOperatorUnlocked();
  const upcomingAgendas = getUpcomingAgendas({ includeTeamOnly: unlocked, maxDaysAhead: 45 });
  const bannerHtml = renderUpcomingAgendaBannerHtml(upcomingAgendas, {
    isStudentPortal: !unlocked,
    gasConfigured: Boolean(String(profil.gasWebhookUrl || '').trim())
  });

  const headActionsHtml = unlocked
    ? [
        '<div class="btn-row">',
        '  <button class="btn btn-emerald" id="dash-go-cetak">Buka Pusat Cetak A4/F4</button>',
        '  <button class="btn btn-primary" id="dash-go-siswa">Kelola Foto &amp; Dana Siswa</button>',
        '  <button class="btn" id="dash-go-lapor">Lihat Portal Siswa</button>',
        '</div>'
      ].join('')
    : [
        '<div class="btn-row">',
        '  <button class="btn btn-emerald" id="dash-go-lapor">Buka Portal Lapor Siswa</button>',
        '  <button class="btn btn-primary" id="dash-go-petunjuk">Petunjuk Pengisian</button>',
        '  <button class="btn" id="dash-go-login">Login Tim PIP</button>',
        '</div>'
      ].join('');

  const avName = state.avatarSampleName || 'Raka Pratama';
  const avGrad = AVATAR_GRADIENT_PRESETS[state.avatarGradIdx % AVATAR_GRADIENT_PRESETS.length] || AVATAR_GRADIENT_PRESETS[0];
  const avInitials = getAvatarInitials(avName);

  const modernShowcaseHtml = [
    '<div class="grid-2" style="margin-bottom:1rem;">',
    '  <div class="magic-border-card">',
    '    <div class="magic-border-inner">',
    '      <span class="magic-badge-pill">Linear Magic Border &bull; Fitur Unggulan</span>',
    '      <h3 style="margin:0 0 0.25rem; font-size:1.05rem; color:#f8fafc;">Laporan PIP Terpadu Berbasis Bukti Visual</h3>',
    '      <p style="margin:0; font-size:0.82rem; color:#94a3b8;">Seluruh berkas penerima, pemberitahuan wali, pembukuan dana, 4 foto bukti, dan KTP/KK/Akta tersusun rapi siap cetak.</p>',
    '      <ul class="magic-feature-list">',
    '        <li>Presisi kertas A4 &amp; F4 (Portrait &amp; Landscape) dengan footer tanggal cetak otomatis.</li>',
    '        <li>TTD Wali Murid digital &amp; Stempel Kepala Sekolah transparan menempel otomatis.</li>',
    '        <li>Ekspor 1 klik ke Print, PDF, Microsoft Word (.docx), Excel (.xlsx), JSON &amp; ZIP.</li>',
    '      </ul>',
    '    </div>',
    '  </div>',

    '  <div style="display:flex; flex-direction:column; gap:0.85rem;">',
    '    <div class="theme-toggle-card">',
    '      <div class="theme-toggle-meta">',
    '        <strong>Kontras Tema Aplikasi (Dark / Light Mode)</strong>',
    '        <small id="theme-card-status">Ubah tampilan antara mode gelap malam &amp; terang siang (dokumen cetak tetap putih).</small>',
    '      </div>',
    '      <button type="button" class="theme-switch-btn" id="card-theme-toggle">Ganti Tema</button>',
    '    </div>',

    '    <div class="avatar-gen-card">',
    '      <div class="card-title" style="margin-bottom:0.55rem; font-size:0.92rem;">Avatar Initials Generator (Real-Time)</div>',
    '      <div class="avatar-gen-row">',
    '        <div class="avatar-circle-badge" id="avatar-preview-badge" style="background:', avGrad.css, ';">', esc(avInitials), '</div>',
    '        <div style="flex:1; min-width:0;">',
    '          <label for="avatar-name-input" style="display:block; font-size:0.74rem; font-weight:700; color:var(--muted); margin-bottom:4px;">Ketik Nama Lengkap (contoh: Raka Pratama &rarr; RP)</label>',
    '          <input class="input" id="avatar-name-input" type="text" placeholder="Ketik nama lengkap..." value="', esc(avName), '">',
    '          <div class="avatar-palette-dots" aria-label="Pilih warna gradien lencana">',
    AVATAR_GRADIENT_PRESETS.map((g, idx) =>
      '<button type="button" class="avatar-palette-dot' + (idx === state.avatarGradIdx ? ' is-active' : '') + '" data-av-grad="' + idx + '" style="background:' + g.css + ';" title="' + esc(g.name) + '"></button>'
    ).join(''),
    '          </div>',
    '        </div>',
    '      </div>',
    '    </div>',
    '  </div>',
    '</div>',

    '<div class="editorial-mix-card">',
    '  <div>',
    '    <div class="editorial-kicker">Standar Tata Kelola &bull; Editorial Mix</div>',
    '    <h2 class="editorial-serif-title">Akuntabilitas Penyaluran Dana Pendidikan yang Presisi &amp; Bebas Temuan Monev</h2>',
    '    <p class="editorial-sans-copy">Dirancang selaras Persesjen No. 10/2025 untuk memadukan kemudahan lapor siswa lewat kamera galeri HP dengan ketelitian audit tim pengelola sekolah: validasi uang saku, nota belanja, berkas 1 halaman, serta sinkronisasi Cloud lintas perangkat.</p>',
    '  </div>',
    '  <div class="editorial-mono-block" aria-label="Ringkasan Teknis Sistem">',
    '    <div><span class="em-c">// Spesifikasi Teknis SIM-PIP</span></div>',
    '    <div><span class="em-k">SEKOLAH</span>   : <span class="em-v">"', esc(profil.nomenklatur || 'SMPN 1 GONDANG'), '"</span></div>',
    '    <div><span class="em-k">KERTAS</span>    : <span class="em-v">"A4 (210x297) &amp; F4 (215x330)"</span></div>',
    '    <div><span class="em-k">SAKU_MAX</span>  : <span class="em-v">"Rp 200.000 / pencairan"</span></div>',
    '    <div><span class="em-k">BERKAS</span>    : <span class="em-v">"4 Foto + KTP/KK/Akta 1 Hal"</span></div>',
    '    <div><span class="em-k">BACKUP</span>    : <span class="em-v">"JSON, ZIP &amp; Cloud GAS"</span></div>',
    '  </div>',
    '</div>'
  ].join('');

  const bottomSectionsHtml = unlocked
    ? [
        '<div class="grid-2">',
        '  <div class="card">',
        '    <div class="card-title">Akses Cepat Dokumen Siap Cetak</div>',
        '    <div class="btn-row" style="flex-direction:column; align-items:stretch;">',
        '      <button class="btn" data-quick-doc="paket_lengkap"><strong>1. Paket Lengkap Laporan Per Siswa / Massal 55 Anak</strong> <span class="badge badge-ok">F4 Portrait</span></button>',
        '      <button class="btn" data-quick-doc="surat_keterangan"><strong>2. Surat Keterangan Penerima PIP</strong> <span class="badge badge-blue">A4 Portrait</span></button>',
        '      <button class="btn" data-quick-doc="surat_pemberitahuan"><strong>3. Surat Pemberitahuan Ortu (+ Slip Potong)</strong> <span class="badge badge-ok">F4 Portrait</span></button>',
        '      <button class="btn" data-quick-doc="form_dana_berkas"><strong>4. Form Penggunaan Dana + Foto + Berkas 1 Halaman</strong> <span class="badge badge-ok">F4 Portrait</span></button>',
        '      <button class="btn" data-quick-doc="sk_nominasi_aktivasi"><strong>5. SK Nominasi: Surat Aktivasi &amp; Tanda Terima</strong> <span class="badge badge-ok">F4 Portrait</span></button>',
        '      <button class="btn" data-quick-doc="daftar_penerima_kolektif"><strong>6. Daftar Penerima PIP Kolektif 55 Siswa</strong> <span class="badge badge-warn">F4 Landscape</span></button>',
        '    </div>',
        '  </div>',
        '  <div class="card">',
        '    <div class="card-title">Saran Presisi Kertas (A4 / F4 &mdash; Portrait &amp; Landscape)</div>',
        '    <div class="table-wrap">',
        '      <table class="data-table">',
        '        <thead><tr><th>Dokumen</th><th>Saran Terbaik</th><th>Alasan Teknis</th></tr></thead>',
        '        <tbody>',
        '          <tr><td><strong>Surat Keterangan PIP</strong></td><td><span class="badge badge-blue">A4 Portrait</span></td><td>Pas 1 halaman tanpa memotong stempel &amp; TTD kepala sekolah.</td></tr>',
        '          <tr><td><strong>Surat Pemberitahuan Ortu</strong></td><td><span class="badge badge-ok">F4 Portrait</span></td><td>Memuat kop, rincian rekening, infografik, &amp; slip potong bawah secara lega.</td></tr>',
        '          <tr><td><strong>Form Dana + Foto + Berkas</strong></td><td><span class="badge badge-ok">F4 Portrait</span></td><td>Berkas 1 halaman (KTP Bapak-Ibu atas-bawah + KK + Akta) lebih tajam terbaca.</td></tr>',
        '          <tr><td><strong>Daftar 55 Siswa &amp; SK Nominasi</strong></td><td><span class="badge badge-warn">F4 Landscape</span></td><td>Menampung banyak kolom (NISN, NIK, Rekening, VA, SK) tanpa font mengecil.</td></tr>',
        '        </tbody>',
        '      </table>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('')
    : [
        '<div class="grid-2">',
        '  <div class="card">',
        '    <div class="card-title">Portal Lapor Mandiri Siswa / Wali Murid</div>',
        '    <p style="font-size:0.86rem; color:var(--slate); margin-top:0;">Siswa penerima PIP dan Orang Tua dapat melaporkan penggunaan dana, mengunggah 4 foto bukti, berkas pendukung (KTP/KK/Akta), serta membubuhkan tanda tangan wali murid langsung lewat HP.</p>',
        '    <div class="btn-row">',
        '      <button type="button" class="btn btn-emerald" id="dash-student-open-portal">Mulai Lapor Sekarang &rarr;</button>',
        '      <button type="button" class="btn btn-blue" id="dash-student-open-guide">Baca Panduan Lengkap</button>',
        '    </div>',
        '  </div>',
        '  <div class="card">',
        '    <div class="card-title">Ketentuan Foto Laporan &amp; Berkas Siswa</div>',
        '    <div class="photo-rule-box" style="margin-bottom:0;">',
        '      <strong>WAJIB FOKUS, PRESISI &amp; TIDAK MIRING:</strong><br>',
        '      1. Seluruh foto (pegang uang, struk, nota, barang, KTP, KK, Akta) harus jelas terbaca &amp; tidak buram.<br>',
        '      2. Posisi kamera sejajar dokumen (tegak lurus, tidak miring) dan seluruh sudut dokumen masuk dalam bingkai.<br>',
        '      3. Pembubuhan Tanda Tangan Wali Murid dilakukan langsung pada Step 3 di Portal Siswa.',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');

  mainEl.innerHTML = [
    '<section id="partner-slider-root" class="partner-slider-section partner-slider-dash no-print" aria-label="Mitra Layanan PIP"></section>',

    '<section class="hero-typing-banner">',
    '  <div class="hero-glow-orb" aria-hidden="true"></div>',
    '  <div class="hero-banner-inner">',
    '    <div style="flex:1; min-width:250px;">',
    '      <div class="hero-kicker">Tahun Pelajaran ', esc(profil.tahunPelajaran), ' &bull; Plt./Kepsek: ', esc(profil.kepalaSekolah), '</div>',
    '      <h1 class="gradient-text-hero">SIM-PIP ', esc(profil.nomenklatur || 'SMPN 1 GONDANG'), '</h1>',
    '      <div class="hero-typing-row">',
    '        <span class="hero-typing-prefix">Unggulan:</span>',
    '        <span class="hero-typing-word" id="hero-typing-text">Cetak Presisi A4 &amp; F4 Siap Jilid</span>',
    '        <span class="hero-cursor" aria-hidden="true"></span>',
    '      </div>',
    '      <p class="hero-subcopy">Portal terpadu pelaporan penggunaan dana PIP, dokumentasi foto &amp; berkas 1 halaman, kalender agenda interaktif, serta ekspor PDF/DOCX/Excel lintas perangkat.</p>',
    '    </div>',
    headActionsHtml,
    '  </div>',
    '</section>',

    buildDashSyncStripHtml(),

    '<div class="stats-grid">',
    '  <div class="stat-card">',
    '    <div class="stat-label">Penerima PIP Aktif</div>',
    '    <div class="stat-val">', stats.totalSiswa, ' Siswa</div>',
    '    <div class="stat-sub">Total Alokasi: <strong>', formatRupiah(stats.totalNominal), '</strong></div>',
    '  </div>',
    '  <div class="stat-card">',
    '    <div class="stat-label">Kesiapan Berkas &amp; Foto</div>',
    '    <div class="stat-val">', stats.siapCetak, ' / ', stats.totalSiswa, '</div>',
    '    <div class="stat-sub">Sebagian: ', stats.berkasSebagian, ' &bull; Belum diisi: ', stats.belumDiisi, '</div>',
    '  </div>',
    '  <div class="stat-card">',
    '    <div class="stat-label">SK Nominasi Aktivasi</div>',
    '    <div class="stat-val">', stats.totalNominasi, ' Siswa</div>',
    '    <div class="stat-sub">Perlu aktivasi rekening: ', stats.tahapAktivasi, ' penerima aktif</div>',
    '  </div>',
    '  <div class="stat-card">',
    '    <div class="stat-label">', unlocked ? 'Pengawasan Anti-Monev' : 'Total Belanja Terinput', '</div>',
    '    <div class="stat-val">', unlocked ? (stats.jumlahMonevWarn + ' Catatan') : formatRupiah(stats.totalPengeluaranAll), '</div>',
    '    <div class="stat-sub">', unlocked ? ('Total belanja terinput: <strong>' + formatRupiah(stats.totalPengeluaranAll) + '</strong>') : 'Rekap pelaporan dana PIP sekolah secara transparan', '</div>',
    '  </div>',
    '</div>',

  '<div class="agenda-red-frame">',
    '  <div class="agenda-red-head">',
    '    <h2 class="agenda-red-title">&#128197; Agenda &amp; Pengumuman Penting Kegiatan PIP Sekolah</h2>',
    '    <span class="agenda-red-badge">', unlocked ? 'Klik Tanggal untuk Tambah Agenda / Pengumuman' : 'Pengumuman Resmi Dapat Dibaca Siswa &amp; Wali', '</span>',
    '  </div>',
    bannerHtml,
    '  <div id="dash-calendar-root"></div>',
    '</div>',

    modernShowcaseHtml,
    bottomSectionsHtml
  ].join('');

  renderPartnerLogoSlider(document.getElementById('partner-slider-root'), profil, {
    onOpenTab: (tab) => setActiveTab(tab)
  });

  startHeroTypingLoop(document.getElementById('hero-typing-text'), [
    'Cetak Presisi A4 & F4 Siap Jilid',
    'Portal Lapor Mandiri Siswa & Orang Tua',
    '4 Foto Bukti + KTP/KK/Akta 1 Halaman',
    'Anti-Temuan Monev & Backup JSON/ZIP'
  ]);
  syncThemeCardUi();

  const cardThemeBtn = document.getElementById('card-theme-toggle');
  if (cardThemeBtn) {
    cardThemeBtn.addEventListener('click', () => {
      toggleThemeMode();
      syncThemeCardUi();
    });
  }

  const avInp = document.getElementById('avatar-name-input');
  const avBadge = document.getElementById('avatar-preview-badge');
  if (avInp && avBadge) {
    avInp.addEventListener('input', (e) => {
      state.avatarSampleName = e.target.value;
      avBadge.textContent = getAvatarInitials(state.avatarSampleName);
    });
  }
  mainEl.querySelectorAll('[data-av-grad]').forEach((dotBtn) => {
    dotBtn.addEventListener('click', () => {
      const idx = Number(dotBtn.dataset.avGrad) || 0;
      state.avatarGradIdx = idx;
      const g = AVATAR_GRADIENT_PRESETS[idx] || AVATAR_GRADIENT_PRESETS[0];
      if (avBadge) avBadge.style.background = g.css;
      mainEl.querySelectorAll('[data-av-grad]').forEach((b, i) => b.classList.toggle('is-active', i === idx));
    });
  });

  mountCalendarGridWidget({
    containerEl: document.getElementById('dash-calendar-root'),
    calState: state.calendarState,
    cache,
    editable: unlocked,
    includeTeamOnly: unlocked,
    onRequestLogin: () => openOperatorLoginModal('dashboard'),
    onSaveAgenda: async (payload) => {
      const saved = await saveAgenda(payload);
      const prof = getCache().profil || {};
      if (String(prof.gasWebhookUrl || '').trim()) {
        try {
          await pushAgendaToGasCloud(prof.gasWebhookUrl, prof.gasToken, saved);
          showToast('Agenda "' + saved.judul + '" disimpan & disinkronkan ke Cloud Sekolah!');
        } catch (err) {
          showToast('Tersimpan lokal, namun gagal kirim ke Cloud: ' + err.message, true);
        }
      } else {
        showToast('Agenda "' + saved.judul + '" tersimpan. Aktifkan GAS / Ekspor JSON agar tampil di HP lain.');
      }
      syncPublicPipNotifsBridge(getCache());
      refreshWhatsappNotifications();
      renderDashboardView();
      return saved;
    },
    onDeleteAgenda: async (id) => {
      if (!confirm('Hapus agenda kegiatan PIP ini?')) return;
      await deleteAgenda(id);
      const prof = getCache().profil || {};
      if (String(prof.gasWebhookUrl || '').trim()) {
        try {
          await deleteAgendaFromGasCloud(prof.gasWebhookUrl, prof.gasToken, id);
        } catch (err) {
          showToast('Terhapus lokal, Cloud error: ' + err.message, true);
        }
      }
      syncPublicPipNotifsBridge(getCache());
      refreshWhatsappNotifications();
      showToast('Agenda PIP dihapus.');
      renderDashboardView();
    },
    onShareAgendaWa: (ag) => {
      const waUrl = buildAgendaWhatsAppUrl(ag, getCache().profil);
      window.open(waUrl, '_blank', 'noopener');
    },
    onToast: showToast
  });

  mainEl.querySelectorAll('[data-jump-agenda-iso]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const iso = btn.dataset.jumpAgendaIso;
      const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) {
        state.calendarState.year = Number(m[1]);
        state.calendarState.month = Number(m[2]) - 1;
        state.calendarState.selectedIso = iso;
      }
      renderDashboardView();
      const calEl = document.getElementById('dash-calendar-root');
      if (calEl) calEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  const bindClick = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  };
  bindDashSyncStripEvents();
  bindClick('dash-go-cetak', () => setActiveTab('cetak'));
  bindClick('dash-go-siswa', () => setActiveTab('siswa'));
  bindClick('dash-go-lapor', () => setActiveTab('lapor'));
  bindClick('dash-go-petunjuk', () => setActiveTab('petunjuk'));
  bindClick('dash-go-login', () => openOperatorLoginModal('dashboard'));
  bindClick('dash-student-open-portal', () => setActiveTab('lapor'));
  bindClick('dash-student-open-guide', () => setActiveTab('petunjuk'));

  mainEl.querySelectorAll('[data-quick-doc]').forEach((btn) => {
    btn.addEventListener('click', () => openInPrintCenter(btn.dataset.quickDoc));
  });
}

// =========================================================================
// TAB: DATA & FOTO SISWA
// =========================================================================

function renderSiswaView() {
  const cache = getCache();
  const rombels = Array.from(new Set(cache.penerima.map((s) => s.rombel).filter(Boolean))).sort();
  const tahaps = Array.from(new Set(cache.penerima.map((s) => s.tahapId).filter(Boolean))).sort();
  const res = queryPenerima(state.siswaQuery);

  const rowsHtml = res.items
    .map((s) => {
      const ready = getBerkasReadiness(s.id);
      const u = cache.penggunaanMap.get(s.id) || createDefaultUsage(s);
      const b = cache.berkasMap.get(s.id);
      const val = validatePenggunaanDana(u, b, s);
      const badgeCls = ready.status === 'Lengkap' ? 'badge-ok' : ready.status === 'Sebagian' ? 'badge-warn' : 'badge-empty';
      const monevNote = !val.valid
        ? '<span class="badge badge-red">Saldo Minus</span>'
        : val.warnings.length && ready.hasUsageInput
        ? '<span class="badge badge-warn">' + val.warnings.length + ' Peringatan Monev</span>'
        : '';

      return (
        '<tr>' +
        '<td class="ta-center fw-bold">' + esc(s.noUrut) + '</td>' +
        '<td><strong>' + esc(s.namaPd) + '</strong><span class="sub-meta">NISN: ' + esc(s.nisn) + ' &bull; Ibu: ' + esc(s.namaIbuKandung) + (s.noHpOrtu ? ' &bull; WA: ' + esc(s.noHpOrtu) : '') + '</span></td>' +
        '<td><strong>' + esc(s.rombel) + '</strong><span class="sub-meta">Tahap ' + esc(s.tahapId) + '</span></td>' +
        '<td class="fw-mono">' + esc(s.noRekening) + '<span class="sub-meta">VA: ' + esc(s.virtualAcc) + '</span></td>' +
        '<td><strong>' + formatRupiah(s.nominal) + '</strong><span class="sub-meta">' + esc(s.statusCair) + '</span></td>' +
        '<td>' +
        '  <span class="badge ' + badgeCls + '">' + esc(ready.status) + '</span>' +
        '  <span class="sub-meta">Foto: ' + ready.fotoCount + '/4 &bull; Berkas: ' + ready.docCount + '/3 &bull; TTD: ' + (ready.hasTtdWali ? 'Ada' : 'Belum') + '</span>' +
        (ready.verifiedTim
          ? '<span class="verify-badge ok">Terverifikasi Tim</span>'
          : (ready.hasUsageInput || ready.fotoCount > 0 || ready.docCount > 0)
          ? '<span class="verify-badge pending">Perlu Cek Tim</span>'
          : '') +
        (ready.catatanTim ? '<span class="sub-meta" style="color:#991b1b;">Catatan: ' + esc(ready.catatanTim) + '</span>' : '') +
        (s.statusBerkasFisik && s.statusBerkasFisik !== 'Belum Setor' ? '<span class="badge badge-blue">' + esc(s.statusBerkasFisik) + (s.penerimaBerkasFisik ? ' (' + esc(s.penerimaBerkasFisik) + ')' : '') + '</span>' : '') +
        '  ' + monevNote +
        '</td>' +
        '<td>' +
        '  <div class="btn-row">' +
        '    <button class="btn btn-sm btn-primary" data-edit-student="' + esc(s.id) + '">Dana, Foto &amp; Berkas</button>' +
        '    <button class="btn btn-sm btn-emerald" data-send-wa="' + esc(s.id) + '" title="Kirim Pemberitahuan PDF ke Ortu/Siswa">Kirim PDF WA</button>' +
        '    <button class="btn btn-sm" data-print-student="' + esc(s.id) + '">Cetak</button>' +
        '    <button class="btn btn-sm" data-edit-bio="' + esc(s.id) + '">Ubah</button>' +
        '    <button class="btn btn-sm btn-danger" data-del-student="' + esc(s.id) + '">Hapus</button>' +
        '  </div>' +
        '</td>' +
        '</tr>'
      );
    })
    .join('');

  mainEl.innerHTML = [
    '<div class="page-head">',
    '  <div>',
    '    <h1>Data Siswa, Penggunaan Dana, Foto &amp; Berkas Pendukung</h1>',
    '    <p>Kelola biodata, penggunaan dana, foto laporan, berkas 1 halaman, impor Excel/CSV, atau kirim PDF pemberitahuan langsung ke WhatsApp ortu.</p>',
    '  </div>',
    '  <div class="btn-row">',
    '    <button class="btn btn-emerald" id="btn-add-student">+ Tambah Siswa</button>',
    '    <button class="btn btn-blue" id="btn-import-pip">Import Excel / CSV</button>',
    '    <label class="btn btn-primary" style="cursor:pointer;" title="Terima file Paket-Lapor-PIP-*.json yang dikirim siswa via WhatsApp">Terima Paket Siswa (.json)<input type="file" id="inp-import-student-pkg" accept=".json" class="hidden"></label>',
    '    <button class="btn btn-emerald" id="btn-pull-cloud-siswa" title="Tarik laporan online siswa dari Google Apps Script (Jika Cloud diaktifkan)">Tarik Laporan Cloud</button>',
    '    <button class="btn" id="btn-export-xlsx-siswa">Ekspor Excel (.xlsx)</button>',
    '  </div>',
    '</div>',

    '<div class="card">',
    '  <div class="filter-bar">',
    '    <input class="input" id="q-search" type="search" placeholder="Cari nama siswa, NISN, NIK, No. Rekening, atau No. Urut..." value="', esc(state.siswaQuery.search), '">',
    '    <select class="input" id="q-rombel"><option value="ALL">Semua Rombel</option>',
    rombels.map((r) => '<option value="' + esc(r) + '"' + (state.siswaQuery.rombel === r ? ' selected' : '') + '>' + esc(r) + '</option>').join(''),
    '    </select>',
    '    <select class="input" id="q-tahap"><option value="ALL">Semua Tahap</option>',
    tahaps.map((t) => '<option value="' + esc(t) + '"' + (state.siswaQuery.tahap === t ? ' selected' : '') + '>Tahap ' + esc(t) + '</option>').join(''),
    '    </select>',
    '    <select class="input" id="q-berkas">',
    '      <option value="ALL">Semua Status Berkas</option>',
    '      <option value="Lengkap"' + (state.siswaQuery.statusBerkas === 'Lengkap' ? ' selected' : '') + '>Lengkap</option>',
    '      <option value="Sebagian"' + (state.siswaQuery.statusBerkas === 'Sebagian' ? ' selected' : '') + '>Sebagian</option>',
    '      <option value="Belum Lengkap"' + (state.siswaQuery.statusBerkas === 'Belum Lengkap' ? ' selected' : '') + '>Belum Lengkap</option>',
    '    </select>',
    '  </div>',

    '  <div class="table-wrap">',
    '    <table class="data-table">',
    '      <thead><tr><th>No</th><th>Nama Siswa &amp; Ibu</th><th>Rombel / Tahap</th><th>No. Rekening &amp; VA</th><th>Nominal</th><th>Kelengkapan</th><th>Aksi</th></tr></thead>',
    '      <tbody>',
    rowsHtml || '<tr><td colspan="7" class="ta-center">Tidak ada data siswa yang cocok dengan pencarian.</td></tr>',
    '      </tbody>',
    '    </table>',
    '  </div>',

    '  <div class="pagination-bar">',
    '    <span>Menampilkan ', res.items.length, ' dari ', res.total, ' siswa (Halaman ', res.page, ' / ', res.totalPages, ')</span>',
    '    <div class="btn-row">',
    '      <button class="btn btn-sm" id="pg-prev"', res.page <= 1 ? ' disabled' : '', '>Sebelumnya</button>',
    '      <button class="btn btn-sm" id="pg-next"', res.page >= res.totalPages ? ' disabled' : '', '>Berikutnya</button>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('');

  const searchInput = document.getElementById('q-search');
  searchInput.addEventListener('input', (e) => {
    state.siswaQuery.search = e.target.value;
    state.siswaQuery.page = 1;
    renderSiswaView();
    const el = document.getElementById('q-search');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  });
  document.getElementById('q-rombel').addEventListener('change', (e) => {
    state.siswaQuery.rombel = e.target.value;
    state.siswaQuery.page = 1;
    renderSiswaView();
  });
  document.getElementById('q-tahap').addEventListener('change', (e) => {
    state.siswaQuery.tahap = e.target.value;
    state.siswaQuery.page = 1;
    renderSiswaView();
  });
  document.getElementById('q-berkas').addEventListener('change', (e) => {
    state.siswaQuery.statusBerkas = e.target.value;
    state.siswaQuery.page = 1;
    renderSiswaView();
  });
  document.getElementById('pg-prev').addEventListener('click', () => {
    if (state.siswaQuery.page > 1) {
      state.siswaQuery.page--;
      renderSiswaView();
    }
  });
  document.getElementById('pg-next').addEventListener('click', () => {
    if (state.siswaQuery.page < res.totalPages) {
      state.siswaQuery.page++;
      renderSiswaView();
    }
  });

  document.getElementById('btn-add-student').addEventListener('click', () => openStudentFormModal(null));
  document.getElementById('btn-import-pip').addEventListener('click', () => openQuickImportModal('penerima'));
  document.getElementById('inp-import-student-pkg').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      const res = await importBackupJson(payload, 'merge');
      showToast(`Berhasil menerima paket laporan (${res.count} entri) & menggabungkan foto/data!`);
      renderSiswaView();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      e.target.value = '';
    }
  });
  document.getElementById('btn-pull-cloud-siswa').addEventListener('click', async () => {
    const prof = getCache().profil || {};
    if (!prof.gasWebhookUrl) {
      showToast('URL Cloud Google Apps Script belum diisi. Buka Menu Pengaturan / Petunjuk atau gunakan tombol Terima Paket Siswa (.json).', true);
      return;
    }
    const btn = document.getElementById('btn-pull-cloud-siswa');
    try {
      btn.disabled = true;
      btn.textContent = 'Menarik Cloud...';
      const res = await pullReportsFromGasCloud(prof.gasWebhookUrl, prof.gasToken, (idx, tot) => {
        btn.textContent = `Menarik ${idx}/${tot}...`;
      });
      showToast(`Cloud selesai: ${res.pulled} dari ${res.totalCloud} laporan siswa digabungkan!`);
      renderSiswaView();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Tarik Laporan Cloud';
      }
    }
  });
  document.getElementById('btn-export-xlsx-siswa').addEventListener('click', handleExportExcel);

  mainEl.querySelectorAll('[data-edit-student]').forEach((b) => {
    b.addEventListener('click', () => openStudentEditorModal(b.dataset.editStudent));
  });
  mainEl.querySelectorAll('[data-send-wa]').forEach((b) => {
    b.addEventListener('click', () => {
      const stu = cache.penerima.find((x) => x.id === b.dataset.sendWa);
      handleSendPdfToParent(stu, false);
    });
  });
  mainEl.querySelectorAll('[data-print-student]').forEach((b) => {
    b.addEventListener('click', () => openInPrintCenter('paket_lengkap', { studentId: b.dataset.printStudent }));
  });
  mainEl.querySelectorAll('[data-edit-bio]').forEach((b) => {
    b.addEventListener('click', () => {
      const stu = cache.penerima.find((x) => x.id === b.dataset.editBio);
      if (stu) openStudentFormModal(stu);
    });
  });
  mainEl.querySelectorAll('[data-del-student]').forEach((b) => {
    b.addEventListener('click', async () => {
      const stu = cache.penerima.find((x) => x.id === b.dataset.delStudent);
      if (!stu) return;
      if (confirm(`Hapus siswa "${stu.namaPd}" beserta data penggunaan dana & fotonya?`)) {
        await deleteStudent(stu.id);
        showToast(`Siswa ${stu.namaPd} berhasil dihapus.`);
        renderSiswaView();
      }
    });
  });
}

function openStudentFormModal(existing = null) {
  const cache = getCache();
  const isEdit = Boolean(existing);
  const nextNo = existing ? existing.noUrut : cache.penerima.reduce((m, s) => Math.max(m, s.noUrut || 0), 0) + 1;
  const s = existing || {
    noUrut: nextNo,
    namaPd: '',
    kelas: '7',
    rombel: 'Kelas 7A',
    nisn: '',
    nik: '',
    jenisKelamin: 'L',
    tempatLahir: 'MOJOKERTO',
    tanggalLahir: '',
    namaIbuKandung: '',
    namaAyah: '',
    nominal: 750000,
    noRekening: '',
    virtualAcc: '',
    tahapId: '215',
    nomorSk: '762/PLPP.1.2/BP/SK.215/2026',
    tanggalSk: '2026-11-13',
    statusCair: 'Belum Cair',
    keteranganPencairan: 'Mulai bisa dicairkan PALING CEPAT tanggal 7 Desember 2026',
    noHpOrtu: '',
    statusBerkasFisik: 'Belum Setor',
    penerimaBerkasFisik: ''
  };

  openModal([
    '<div class="modal-card" style="max-width:760px;">',
    '  <div class="modal-header"><div><h2>', isEdit ? 'Ubah Data Siswa Penerima PIP' : 'Tambah Penerima PIP Baru', '</h2><small>No. Urut: ', esc(s.noUrut), isEdit ? ' &bull; ' + esc(s.namaPd) : '', '</small></div><button class="btn btn-sm" id="m-close">Tutup</button></div>',
    '  <form id="form-student-crud" class="modal-body">',
    '    <div class="field-grid">',
    '      <div class="field"><label>No. Urut</label><input class="input" name="noUrut" type="number" value="', esc(s.noUrut), '" required></div>',
    '      <div class="field"><label>Nama Lengkap Siswa</label><input class="input" name="namaPd" value="', esc(s.namaPd), '" required></div>',
    '      <div class="field"><label>Kelas (7/8/9)</label><input class="input" name="kelas" value="', esc(s.kelas), '" required></div>',
    '      <div class="field"><label>Rombel (mis. Kelas 7A)</label><input class="input" name="rombel" value="', esc(s.rombel), '" required></div>',
    '      <div class="field"><label>Jenis Kelamin (L/P)</label><select class="input" name="jenisKelamin"><option value="L"' + (s.jenisKelamin === 'L' ? ' selected' : '') + '>L</option><option value="P"' + (s.jenisKelamin === 'P' ? ' selected' : '') + '>P</option></select></div>',
    '      <div class="field"><label>NISN</label><input class="input" name="nisn" value="', esc(s.nisn), '"></div>',
    '      <div class="field"><label>NIK</label><input class="input" name="nik" value="', esc(s.nik), '"></div>',
    '      <div class="field"><label>Tempat Lahir</label><input class="input" name="tempatLahir" value="', esc(s.tempatLahir), '"></div>',
    '      <div class="field"><label>Tanggal Lahir (YYYY-MM-DD)</label><input class="input" name="tanggalLahir" value="', esc(s.tanggalLahir), '" placeholder="2013-05-10"></div>',
    '      <div class="field"><label>Nama Ibu Kandung</label><input class="input" name="namaIbuKandung" value="', esc(s.namaIbuKandung), '"></div>',
    '      <div class="field"><label>Nama Ayah</label><input class="input" name="namaAyah" value="', esc(s.namaAyah), '"></div>',
    '      <div class="field"><label>No. HP / WhatsApp Ortu (untuk Kirim PDF)</label><input class="input" name="noHpOrtu" value="', esc(s.noHpOrtu || ''), '" placeholder="0812xxxxxxxx"></div>',
    '      <div class="field"><label>Nominal (Rp)</label><input class="input" name="nominal" type="number" value="', esc(s.nominal), '"></div>',
    '      <div class="field"><label>No. Rekening</label><input class="input" name="noRekening" value="', esc(s.noRekening), '"></div>',
    '      <div class="field"><label>Virtual Account</label><input class="input" name="virtualAcc" value="', esc(s.virtualAcc), '"></div>',
    '      <div class="field"><label>Tahap ID</label><input class="input" name="tahapId" value="', esc(s.tahapId), '"></div>',
    '      <div class="field"><label>Nomor SK</label><input class="input" name="nomorSk" value="', esc(s.nomorSk), '"></div>',
    '      <div class="field"><label>Tanggal SK</label><input class="input" name="tanggalSk" value="', esc(s.tanggalSk), '"></div>',
    '      <div class="field"><label>Status Pencairan</label><select class="input" name="statusCair"><option value="Belum Cair"' + (!/sudah/i.test(s.statusCair) ? ' selected' : '') + '>Belum Cair</option><option value="Sudah Cair"' + (/sudah/i.test(s.statusCair) ? ' selected' : '') + '>Sudah Cair</option></select></div>',
    '      <div class="field"><label>Status Berkas Fisik (Rangkap 2)</label><select class="input" name="statusBerkasFisik"><option value="Belum Setor"' + (s.statusBerkasFisik === 'Belum Setor' ? ' selected' : '') + '>Belum Setor</option><option value="Sudah Setor"' + (s.statusBerkasFisik === 'Sudah Setor' ? ' selected' : '') + '>Sudah Setor</option></select></div>',
    '      <div class="field"><label>Diserahkan Ke Petugas</label><select class="input" name="penerimaBerkasFisik"><option value="">- Pilih -</option><option value="Pak Ilyas"' + (s.penerimaBerkasFisik === 'Pak Ilyas' ? ' selected' : '') + '>Pak Ilyas</option><option value="Bu Auliya"' + (s.penerimaBerkasFisik === 'Bu Auliya' ? ' selected' : '') + '>Bu Auliya</option><option value="Bu Rika"' + (s.penerimaBerkasFisik === 'Bu Rika' ? ' selected' : '') + '>Bu Rika Drastistiyantika</option></select></div>',
    '    </div>',
    '    <div class="field" style="margin-top:0.65rem;"><label>Keterangan Pencairan / Aktivasi</label><input class="input" name="keteranganPencairan" value="', esc(s.keteranganPencairan), '"></div>',
    '  </form>',
    '  <div class="modal-footer">',
    '    <button class="btn" id="m-cancel">Batal</button>',
    '    <button class="btn btn-emerald" type="submit" form="form-student-crud">', isEdit ? 'Simpan Perubahan' : 'Simpan Siswa', '</button>',
    '  </div>',
    '</div>'
  ].join(''));

  document.getElementById('m-close').addEventListener('click', closeModal);
  document.getElementById('m-cancel').addEventListener('click', closeModal);
  document.getElementById('form-student-crud').addEventListener('submit', async (e) => {
    e.preventDefault();
    const obj = Object.fromEntries(new FormData(e.target).entries());
    if (isEdit) {
      obj.id = existing.id;
      obj.pesertaDidikId = existing.pesertaDidikId;
    } else {
      obj.id = `manual-${Date.now()}`;
      obj.pesertaDidikId = obj.id;
    }
    await saveStudent(obj);
    closeModal();
    showToast(isEdit ? `Data ${obj.namaPd} diperbarui.` : 'Siswa baru berhasil ditambahkan.');
    renderSiswaView();
  });
}

// =========================================================================
// SIGNATURE PAD WALI & PRECISION PHOTO EDITOR MODALS
// =========================================================================

function openWaliSignaturePadModal({ title = 'Tanda Tangan Wali Murid', initialDataUrl = '', onSave, onCancel }) {
  openModal([
    '<div class="modal-card" style="max-width:560px;">',
    '  <div class="modal-header">',
    '    <div><h2>', esc(title), '</h2><small>Tanda tangan langsung dengan jari (HP/Layar Sentuh) atau mouse di area putih berikut.</small></div>',
    '    <button type="button" class="btn btn-sm" id="sig-close">Tutup</button>',
    '  </div>',
    '  <div class="modal-body">',
    initialDataUrl
      ? '<div class="alert alert-info" style="margin-bottom:0.65rem;"><strong>TTD Tersimpan Saat Ini:</strong><br><img src="' + initialDataUrl + '" alt="TTD Tersimpan" style="max-height:54px; margin-top:4px; border:1px solid #cbd5e1; background:#fff; padding:4px; border-radius:6px;"></div>'
      : '',
    '    <div class="sig-pad-wrap">',
    '      <canvas id="sig-canvas" class="sig-pad-canvas" width="520" height="190"></canvas>',
    '      <div class="sig-pad-actions">',
    '        <button type="button" class="btn btn-sm" id="sig-clear">Bersihkan Kanvas</button>',
    '        <span style="font-size:0.78rem; color:var(--slate);">Hasil disimpan transparan (PNG) agar rapi di atas garis pembukuan.</span>',
    '      </div>',
    '    </div>',
    '  </div>',
    '  <div class="modal-footer">',
    '    <button type="button" class="btn" id="sig-cancel">Batal</button>',
    '    <button type="button" class="btn btn-emerald" id="sig-save">Simpan Tanda Tangan</button>',
    '  </div>',
    '</div>'
  ].join(''));

  const canvas = document.getElementById('sig-canvas');
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0f172a';

  let drawing = false;
  let hasStroke = false;

  const getPoint = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    drawing = true;
    hasStroke = true;
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    e.preventDefault();
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  });
  const stopDraw = (e) => {
    if (!drawing) return;
    drawing = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch {}
  };
  canvas.addEventListener('pointerup', stopDraw);
  canvas.addEventListener('pointercancel', stopDraw);

  document.getElementById('sig-clear').addEventListener('click', () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasStroke = false;
  });

  const handleCancel = () => {
    if (onCancel) onCancel();
    else closeModal();
  };
  document.getElementById('sig-close').addEventListener('click', handleCancel);
  document.getElementById('sig-cancel').addEventListener('click', handleCancel);

  document.getElementById('sig-save').addEventListener('click', () => {
    if (!hasStroke) {
      showToast('Silakan goreskan tanda tangan di kanvas terlebih dahulu.', true);
      return;
    }
    const pngDataUrl = canvas.toDataURL('image/png');
    if (onSave) onSave(pngDataUrl);
  });
}

function openPhotoPrecisionModal({ title = 'Edit Presisi Foto', dataUrl, onApply, onCancel }) {
  if (!dataUrl) return;
  const opts = {
    rotateDeg: 0,
    cropTop: 0,
    cropBottom: 0,
    cropLeft: 0,
    cropRight: 0,
    brightness: 100,
    contrast: 105,
    maxDim: 1400
  };
  let previewTimer = null;

  openModal([
    '<div class="modal-card" style="max-width:860px;">',
    '  <div class="modal-header">',
    '    <div><h2>Edit &amp; Presisikan Foto &mdash; ', esc(title), '</h2><small>Perbaiki rotasi, potong pinggiran (crop), serta atur ketajaman agar dokumen terbaca presisi.</small></div>',
    '    <button type="button" class="btn btn-sm" id="pe-close">Tutup</button>',
    '  </div>',
    '  <div class="modal-body">',
    '    <div class="photo-editor-grid">',
    '      <div class="photo-editor-preview"><img id="pe-preview-img" src="', dataUrl, '" alt="Preview Edit Foto"></div>',
    '      <div class="photo-editor-controls">',
    '        <div class="field"><label>Rotasi Foto (Sekarang: <strong id="pe-rot-lbl">0&deg;</strong>)</label>',
    '          <div class="btn-row">',
    '            <button type="button" class="btn btn-sm" data-pe-rot="-90">Putar Kiri (-90&deg;)</button>',
    '            <button type="button" class="btn btn-sm" data-pe-rot="90">Putar Kanan (+90&deg;)</button>',
    '            <button type="button" class="btn btn-sm" data-pe-rot="180">Balik 180&deg;</button>',
    '          </div>',
    '        </div>',
    '        <div class="field"><label>Potong Atas (<span id="pe-lbl-top">0</span>%)</label><input type="range" id="pe-crop-top" min="0" max="35" value="0"></div>',
    '        <div class="field"><label>Potong Bawah (<span id="pe-lbl-bottom">0</span>%)</label><input type="range" id="pe-crop-bottom" min="0" max="35" value="0"></div>',
    '        <div class="field"><label>Potong Kiri (<span id="pe-lbl-left">0</span>%)</label><input type="range" id="pe-crop-left" min="0" max="35" value="0"></div>',
    '        <div class="field"><label>Potong Kanan (<span id="pe-lbl-right">0</span>%)</label><input type="range" id="pe-crop-right" min="0" max="35" value="0"></div>',
    '        <div class="field"><label>Kecerahan (<span id="pe-lbl-bright">100</span>%)</label><input type="range" id="pe-bright" min="70" max="145" value="100"></div>',
    '        <div class="field"><label>Kontras / Kejelasan (<span id="pe-lbl-contrast">105</span>%)</label><input type="range" id="pe-contrast" min="80" max="160" value="105"></div>',
    '        <button type="button" class="btn btn-sm" id="pe-reset">Reset ke Foto Asli</button>',
    '      </div>',
    '    </div>',
    '  </div>',
    '  <div class="modal-footer">',
    '    <button type="button" class="btn" id="pe-cancel">Batal</button>',
    '    <button type="button" class="btn btn-emerald" id="pe-apply">Terapkan Foto Presisi</button>',
    '  </div>',
    '</div>'
  ].join(''));

  const refreshPreview = () => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      try {
        const res = await adjustPhotoPrecision(dataUrl, { ...opts, maxDim: 900 });
        const img = document.getElementById('pe-preview-img');
        if (img) img.src = res;
      } catch {}
    }, 90);
  };

  modalRoot.querySelectorAll('[data-pe-rot]').forEach((b) => {
    b.addEventListener('click', () => {
      opts.rotateDeg = (opts.rotateDeg + Number(b.dataset.peRot) + 360) % 360;
      const lbl = document.getElementById('pe-rot-lbl');
      if (lbl) lbl.textContent = opts.rotateDeg + '\u00b0';
      refreshPreview();
    });
  });

  const bindRange = (id, key, lblId) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', (e) => {
      opts[key] = Number(e.target.value) || 0;
      const l = document.getElementById(lblId);
      if (l) l.textContent = String(opts[key]);
      refreshPreview();
    });
  };
  bindRange('pe-crop-top', 'cropTop', 'pe-lbl-top');
  bindRange('pe-crop-bottom', 'cropBottom', 'pe-lbl-bottom');
  bindRange('pe-crop-left', 'cropLeft', 'pe-lbl-left');
  bindRange('pe-crop-right', 'cropRight', 'pe-lbl-right');
  bindRange('pe-bright', 'brightness', 'pe-lbl-bright');
  bindRange('pe-contrast', 'contrast', 'pe-lbl-contrast');

  document.getElementById('pe-reset').addEventListener('click', () => {
    Object.assign(opts, { rotateDeg: 0, cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0, brightness: 100, contrast: 105 });
    document.getElementById('pe-rot-lbl').textContent = '0\u00b0';
    document.getElementById('pe-crop-top').value = 0;
    document.getElementById('pe-crop-bottom').value = 0;
    document.getElementById('pe-crop-left').value = 0;
    document.getElementById('pe-crop-right').value = 0;
    document.getElementById('pe-bright').value = 100;
    document.getElementById('pe-contrast').value = 105;
    document.getElementById('pe-lbl-top').textContent = '0';
    document.getElementById('pe-lbl-bottom').textContent = '0';
    document.getElementById('pe-lbl-left').textContent = '0';
    document.getElementById('pe-lbl-right').textContent = '0';
    document.getElementById('pe-lbl-bright').textContent = '100';
    document.getElementById('pe-lbl-contrast').textContent = '105';
    const img = document.getElementById('pe-preview-img');
    if (img) img.src = dataUrl;
  });

  const handleCancel = () => {
    if (onCancel) onCancel();
    else closeModal();
  };
  document.getElementById('pe-close').addEventListener('click', handleCancel);
  document.getElementById('pe-cancel').addEventListener('click', handleCancel);

  document.getElementById('pe-apply').addEventListener('click', async () => {
    const btn = document.getElementById('pe-apply');
    try {
      btn.disabled = true;
      btn.textContent = 'Memproses...';
      const finalImg = await adjustPhotoPrecision(dataUrl, { ...opts, maxDim: 1400 });
      if (onApply) onApply(finalImg);
    } catch (err) {
      showToast('Gagal memproses foto: ' + err.message, true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Terapkan Foto Presisi';
      }
    }
  });
}

// =========================================================================
// STUDENT MODAL EDITOR (DANA + 4 FOTO LAPORAN + BERKAS 1 HALAMAN)
// =========================================================================

function openStudentEditorModal(studentId, activeSubTab = 'dana') {
  const cache = getCache();
  const student = cache.penerima.find((s) => s.id === studentId);
  if (!student) return;

  const workingUsage = JSON.parse(JSON.stringify(cache.penggunaanMap.get(studentId) || createDefaultUsage(student)));
  const workingBerkas = JSON.parse(JSON.stringify(cache.berkasMap.get(studentId) || createDefaultBerkas(studentId)));
  let subTab = activeSubTab;

  const renderModalContent = () => {
    const val = validatePenggunaanDana(workingUsage, workingBerkas, student);

    const validationBanner =
      val.errors.length || val.warnings.length
        ? [
            '<div class="alert ', val.errors.length ? 'alert-danger' : 'alert-warn', '">',
            '  <strong>Pemeriksaan Anti-Temuan Monev:</strong>',
            '  <ul style="margin:4px 0 0 18px;">',
            ...val.errors.map((e) => '<li>' + esc(e) + '</li>'),
            ...val.warnings.map((w) => '<li>' + esc(w) + '</li>'),
            '  </ul>',
            '</div>'
          ].join('')
        : '<div class="alert alert-ok">Penggunaan dana dan kelengkapan sesuai pedoman Persesjen No. 10/2025 &amp; bebas temuan Monev.</div>';

    let bodyHtml = '';
    if (subTab === 'dana') {
      const itemsRows = (workingUsage.items || [])
        .map(
          (it, idx) =>
            '<tr>' +
            '<td class="ta-center">' + (idx + 2) + '</td>' +
            '<td><input class="input" data-item-idx="' + idx + '" data-item-field="tanggal" placeholder="tgl/bln/2026" value="' + esc(it.tanggal) + '"></td>' +
            '<td><input class="input" data-item-idx="' + idx + '" data-item-field="uraian" value="' + esc(it.uraian) + '"></td>' +
            '<td><input class="input" type="number" min="0" step="1000" data-item-idx="' + idx + '" data-item-field="jumlah" value="' + esc(it.jumlah) + '"></td>' +
            '<td class="ta-center"><label><input type="checkbox" data-item-idx="' + idx + '" data-item-field="adaNota"' + (it.adaNota !== false ? ' checked' : '') + '> Nota</label></td>' +
            '<td><button type="button" class="btn btn-sm btn-danger" data-del-item="' + idx + '">Hapus</button></td>' +
            '</tr>'
        )
        .join('');

      bodyHtml = [
        validationBanner,
        '<div class="field-grid" style="margin-bottom:0.85rem;">',
        '  <div class="field"><label>Kode Laporan (Otomatis)</label><input class="input" value="', esc(workingUsage.kodeLaporan), '" readonly></div>',
        '  <div class="field"><label>Nominal Cair PIP (Rp)</label><input class="input" id="u-cair" type="number" value="', esc(workingUsage.nominalCair), '"></div>',
        '  <div class="field"><label>Tanggal Pencairan Aktual</label><input class="input" id="u-tgl-cair" placeholder="mis. 10 Des 2026" value="', esc(workingUsage.tanggalCairAktual), '"></div>',
        '  <div class="field"><label>Uang Saku Harian (Maks Rp 200.000)</label><input class="input" id="u-saku" type="number" min="0" step="5000" value="', esc(workingUsage.uangSaku), '"></div>',
        '  <div class="field"><label>Nama Wali Penandatangan</label><input class="input" id="u-wali" value="', esc(workingUsage.namaWaliPenandatangan), '"></div>',
        '  <div class="field"><label>Tanggal Laporan</label><input class="input" id="u-tgl-lap" value="', esc(workingUsage.tanggalLaporan), '"></div>',
        '  <div class="field"><label>Status Struk Bank (Untuk Pernyataan)</label><select class="input" id="u-struk"><option value="Ada"' + (workingUsage.statusStruk === 'Ada' ? ' selected' : '') + '>Ada</option><option value="Tidak Ada / Hilang"' + (workingUsage.statusStruk !== 'Ada' ? ' selected' : '') + '>Tidak Ada / Hilang</option></select></div>',
        '  <div class="field"><label>No. HP Wali Murid</label><input class="input" id="u-hp" value="', esc(workingUsage.noHpWali), '"></div>',
        '</div>',
        '<div class="card" style="background:#f8fafc; margin-bottom:0.85rem; padding:0.75rem;">',
        '  <div class="field-grid">',
        '    <div class="field"><label style="display:flex; align-items:center; gap:0.45rem; cursor:pointer;"><input type="checkbox" id="u-verified-tim"', workingBerkas.verifiedTim ? ' checked' : '', '> <strong>Laporan &amp; Foto Sudah Diperiksa / Diperbaiki Tim PIP</strong></label></div>',
        '    <div class="field"><label>Catatan Verifikasi / Perbaikan Tim PIP</label><input class="input" id="u-catatan-tim" placeholder="mis. Foto nota dirapikan Tim PIP / TTD wali siap" value="', esc(workingBerkas.catatanTim || ''), '"></div>',
        '  </div>',
        '  <div class="btn-row" style="margin-top:0.5rem;">',
        '    <span style="font-size:0.82rem; color:var(--slate);">TTD Wali Murid: <strong>', workingBerkas.ttdWali ? 'Sudah Ada' : 'Belum Dibubuhkan', '</strong></span>',
        '    <button type="button" class="btn btn-sm btn-primary" id="ed-jump-ttd-wali">', workingBerkas.ttdWali ? 'Ubah TTD Wali Murid' : 'Buat TTD Wali Murid', '</button>',
        '  </div>',
        '</div>',
        '<div class="card-title">Rincian Pembelian Kebutuhan Sekolah <button type="button" class="btn btn-sm btn-emerald" id="btn-add-item">+ Tambah Baris Belanja</button></div>',
        '<div class="table-wrap">',
        '  <table class="data-table">',
        '    <thead><tr><th>No</th><th>Tanggal</th><th>Uraian Pengeluaran</th><th>Jumlah (Rp)</th><th>Bukti</th><th>Aksi</th></tr></thead>',
        '    <tbody>',
        '      <tr style="background:#f8fafc;"><td class="ta-center">1</td><td>' + esc(workingUsage.tanggalCairAktual || '-') + '</td><td>Uang saku Harian (maksimal Rp 200.000,00)</td><td class="fw-bold">' + formatRupiah(workingUsage.uangSaku) + '</td><td class="ta-center">-</td><td>Bawaan</td></tr>',
        itemsRows,
        '    </tbody>',
        '  </table>',
        '</div>',
        '<div class="stats-grid" style="margin-top:0.85rem;">',
        '  <div class="stat-card"><div class="stat-label">Total Pengeluaran</div><div class="stat-val">' + formatRupiah(val.totals.totalPengeluaran) + '</div></div>',
        '  <div class="stat-card"><div class="stat-label">Sisa Saldo</div><div class="stat-val">' + formatRupiah(val.totals.sisaSaldo) + '</div></div>',
        '</div>'
      ].join('');
    } else if (subTab === 'foto') {
      const slots = [
        { key: 'fotoPegangUang', title: '1. Foto Ananda Pegang Uang + ATM/Tabungan' },
        { key: 'fotoStruk', title: '2. Foto Struk / Bukti Penarikan' },
        { key: 'fotoNota', title: '3. Foto Nota Pembelian' },
        { key: 'fotoBarang', title: '4. Foto Barang yang Dibeli' }
      ];
      bodyHtml = [
        '<div class="photo-rule-box"><strong>Panduan Tim PIP (Kualitas &amp; Perbaikan Foto):</strong> Pastikan 4 foto laporan fokus, terbaca jelas, dan tegak lurus / tidak miring. Jika foto kiriman siswa buram, terpotong, atau miring, klik <strong>Edit / Presisikan</strong> untuk merapikan atau unggah ulang.</div>',
        '<div class="upload-grid">',
        slots
          .map((sl) => {
            const img = workingBerkas[sl.key];
            return (
              '<div class="upload-card">' +
              '  <div class="upload-card-title">' + esc(sl.title) + '</div>' +
              '  <div class="upload-preview">' + (img ? '<img src="' + img + '" alt="preview">' : '<span>Belum ada foto</span>') + '</div>' +
              '  <div class="btn-row">' +
              '    <label class="btn btn-sm btn-primary" style="cursor:pointer;">Ambil dari Galeri<input type="file" accept="image/*" class="file-input-sr" data-upload-slot="' + sl.key + '"></label>' +
              '    <label class="btn btn-sm" style="cursor:pointer;">Jepret Kamera<input type="file" accept="image/*" capture="environment" class="file-input-sr" data-upload-slot="' + sl.key + '"></label>' +
              (img ? '<button type="button" class="btn btn-sm btn-blue" data-precision-slot="' + sl.key + '">Edit / Presisikan</button><button type="button" class="btn btn-sm" data-rotate-slot="' + sl.key + '">Putar 90&deg;</button><button type="button" class="btn btn-sm btn-danger" data-clear-slot="' + sl.key + '">Hapus</button>' : '') +
              '  </div>' +
              '</div>'
            );
          })
          .join(''),
        '</div>'
      ].join('');
    } else {
      const slots = [
        { key: 'ktpBapak', title: '1A. Fotokopi KTP Bapak (Atas)' },
        { key: 'ktpIbu', title: '1B. Fotokopi KTP Ibu (Bawah)' },
        { key: 'kartuKeluarga', title: '2. Fotokopi Kartu Keluarga (KK)' },
        { key: 'aktaLahir', title: '3. Fotokopi Akta Lahir Siswa' }
      ];
      bodyHtml = [
        '<div class="alert alert-info">',
        '  <strong>Mode Berkas Melekat di Bawah Form:</strong> ',
        '  Pilih apakah KTP Bapak &amp; Ibu (atas-bawah), KK, dan Akta Lahir disatukan menjadi <strong>1 Halaman</strong> atau dipisah per halaman. Gunakan <strong>Edit / Presisikan</strong> jika foto kiriman siswa miring atau kurang jelas.',
        '</div>',
        '<div class="field" style="max-width:420px; margin-bottom:0.85rem;">',
        '  <label>Tata Letak Berkas Pendukung Saat Cetak</label>',
        '  <select class="input" id="b-mode">',
        '    <option value="satuhalaman"' + (workingBerkas.modeBerkas !== 'terpisah' ? ' selected' : '') + '>1 Halaman Gabung (KTP Atas-Bawah + KK + Akta dalam 1 lembar)</option>',
        '    <option value="terpisah"' + (workingBerkas.modeBerkas === 'terpisah' ? ' selected' : '') + '>Terpisah (KTP, KK, &amp; Akta masing-masing halaman besar)</option>',
        '  </select>',
        '</div>',
        '<div class="upload-grid">',
        slots
          .map((sl) => {
            const img = workingBerkas[sl.key];
            return (
              '<div class="upload-card">' +
              '  <div class="upload-card-title">' + esc(sl.title) + '</div>' +
              '  <div class="upload-preview">' + (img ? '<img src="' + img + '" alt="berkas">' : '<span>Belum diunggah</span>') + '</div>' +
              '  <div class="btn-row">' +
              '    <label class="btn btn-sm btn-primary" style="cursor:pointer;">Ambil dari Galeri<input type="file" accept="image/*" class="file-input-sr" data-upload-slot="' + sl.key + '"></label>' +
              '    <label class="btn btn-sm" style="cursor:pointer;">Kamera<input type="file" accept="image/*" capture="environment" class="file-input-sr" data-upload-slot="' + sl.key + '"></label>' +
              (img ? '<button type="button" class="btn btn-sm btn-blue" data-precision-slot="' + sl.key + '">Edit / Presisikan</button><button type="button" class="btn btn-sm" data-rotate-slot="' + sl.key + '">Putar 90&deg;</button><button type="button" class="btn btn-sm btn-danger" data-clear-slot="' + sl.key + '">Hapus</button>' : '') +
              '  </div>' +
              '</div>'
            );
          })
          .join(''),
        '</div>',
        '<div class="card" style="margin-top:0.9rem; background:#f8fafc;">',
        '  <div class="card-title">Tanda Tangan Wali Murid (Melekat Presisi di Lampiran Pembukuan &amp; Surat Pernyataan)</div>',
        '  <div style="display:flex; flex-wrap:wrap; align-items:center; gap:0.85rem;">',
        '    <div class="brand-asset-preview" style="width:200px; height:86px;">',
        workingBerkas.ttdWali ? '<img src="' + workingBerkas.ttdWali + '" alt="TTD Wali Murid">' : '<span style="font-size:0.78rem; color:var(--muted);">Belum ada TTD Wali</span>',
        '    </div>',
        '    <div class="btn-row">',
        '      <button type="button" class="btn btn-sm btn-emerald" id="ed-draw-ttd-wali">Tanda Tangan di Layar</button>',
        '      <label class="btn btn-sm btn-primary" style="cursor:pointer;">Unggah Foto TTD<input type="file" accept="image/*" class="file-input-sr" id="ed-upload-ttd-wali"></label>',
        workingBerkas.ttdWali ? '<button type="button" class="btn btn-sm btn-danger" id="ed-clear-ttd-wali">Hapus TTD</button>' : '',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');
    }

    openModal([
      '<div class="modal-card">',
      '  <div class="modal-header">',
      '    <div><h2>No. ', esc(student.noUrut), ' &mdash; ', esc(student.namaPd), '</h2><small>', esc(student.rombel), ' &bull; Rek: ', esc(student.noRekening), ' &bull; Nominal: ', formatRupiah(student.nominal), '</small></div>',
      '    <button class="btn btn-sm" id="ed-close">Tutup</button>',
      '  </div>',
      '  <div class="modal-tabs">',
      '    <button class="modal-tab', subTab === 'dana' ? ' active' : '', '" data-sub="dana">1. Penggunaan Dana</button>',
      '    <button class="modal-tab', subTab === 'foto' ? ' active' : '', '" data-sub="foto">2. Foto Laporan (4 Slot)</button>',
      '    <button class="modal-tab', subTab === 'berkas' ? ' active' : '', '" data-sub="berkas">3. Berkas Pendukung (KTP, KK, Akta)</button>',
      '  </div>',
      '  <div class="modal-body">', bodyHtml, '</div>',
      '  <div class="modal-footer">',
      '    <div class="btn-row">',
      '      <button class="btn btn-sm" id="ed-share-pkg" title="Ekspor data & foto 1 siswa ini untuk dikirim ke PC pencetak">Kirim Paket (.json)</button>',
      '      <button class="btn btn-sm" id="ed-copy-portal-link" title="Salin tautan khusus Portal Lapor Siswa (NISN otomatis terisi)">Salin Link Lapor</button>',
      '      <button class="btn btn-sm btn-emerald" id="ed-send-wa-pdf">Kirim PDF ke Ortu (WA)</button>',
      '      <button class="btn btn-sm btn-blue" id="ed-print-now">Simpan &amp; Pratinjau Cetak</button>',
      '    </div>',
      '    <div class="btn-row">',
      '      <button class="btn" id="ed-cancel">Batal</button>',
      '      <button class="btn btn-emerald" id="ed-save">Simpan Perubahan</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join(''));

    document.getElementById('ed-close').addEventListener('click', closeModal);
    document.getElementById('ed-cancel').addEventListener('click', closeModal);

    modalRoot.querySelectorAll('[data-sub]').forEach((b) => {
      b.addEventListener('click', () => {
        subTab = b.dataset.sub;
        renderModalContent();
      });
    });

    if (subTab === 'dana') {
      document.getElementById('u-cair').addEventListener('change', (e) => {
        workingUsage.nominalCair = Number(e.target.value) || 0;
        renderModalContent();
      });
      document.getElementById('u-tgl-cair').addEventListener('input', (e) => {
        workingUsage.tanggalCairAktual = e.target.value;
      });
      document.getElementById('u-saku').addEventListener('change', (e) => {
        workingUsage.uangSaku = Number(e.target.value) || 0;
        renderModalContent();
      });
      document.getElementById('u-wali').addEventListener('input', (e) => {
        workingUsage.namaWaliPenandatangan = e.target.value;
      });
      document.getElementById('u-tgl-lap').addEventListener('input', (e) => {
        workingUsage.tanggalLaporan = e.target.value;
      });
      document.getElementById('u-struk').addEventListener('change', (e) => {
        workingUsage.statusStruk = e.target.value;
      });
      document.getElementById('u-hp').addEventListener('input', (e) => {
        workingUsage.noHpWali = e.target.value;
      });
      const verEl = document.getElementById('u-verified-tim');
      if (verEl) {
        verEl.addEventListener('change', (e) => {
          workingBerkas.verifiedTim = e.target.checked;
        });
      }
      const catEl = document.getElementById('u-catatan-tim');
      if (catEl) {
        catEl.addEventListener('input', (e) => {
          workingBerkas.catatanTim = e.target.value;
        });
      }
      const jumpTtdBtn = document.getElementById('ed-jump-ttd-wali');
      if (jumpTtdBtn) {
        jumpTtdBtn.addEventListener('click', () => {
          openWaliSignaturePadModal({
            title: 'Tanda Tangan Wali — ' + (workingUsage.namaWaliPenandatangan || student.namaPd),
            initialDataUrl: workingBerkas.ttdWali || '',
            onSave: (pngUrl) => {
              workingBerkas.ttdWali = pngUrl;
              renderModalContent();
              showToast('Tanda tangan wali murid disimpan di draft.');
            },
            onCancel: () => renderModalContent()
          });
        });
      }
      document.getElementById('btn-add-item').addEventListener('click', () => {
        workingUsage.items.push({ id: `it-${Date.now()}`, tanggal: '', uraian: '', jumlah: 0, adaNota: true });
        renderModalContent();
      });
      modalRoot.querySelectorAll('[data-item-idx]').forEach((inp) => {
        const idx = Number(inp.dataset.itemIdx);
        const field = inp.dataset.itemField;
        const evName = inp.type === 'checkbox' || inp.type === 'number' ? 'change' : 'input';
        inp.addEventListener(evName, (e) => {
          if (field === 'adaNota') workingUsage.items[idx].adaNota = e.target.checked;
          else if (field === 'jumlah') workingUsage.items[idx].jumlah = Number(e.target.value) || 0;
          else workingUsage.items[idx][field] = e.target.value;
          if (field === 'jumlah' || field === 'adaNota') renderModalContent();
        });
      });
      modalRoot.querySelectorAll('[data-del-item]').forEach((b) => {
        b.addEventListener('click', () => {
          workingUsage.items.splice(Number(b.dataset.delItem), 1);
          renderModalContent();
        });
      });
    } else {
      const modeSel = document.getElementById('b-mode');
      if (modeSel) {
        modeSel.addEventListener('change', (e) => {
          workingBerkas.modeBerkas = e.target.value;
        });
      }
      modalRoot.querySelectorAll('[data-upload-slot]').forEach((inp) => {
        inp.addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          try {
            const compressed = await compressImageFile(file, 1400, 0.82);
            workingBerkas[inp.dataset.uploadSlot] = compressed;
            renderModalContent();
            showToast('Foto berhasil dikompresi & ditempel ke slot.');
          } catch (err) {
            showToast(err.message, true);
          } finally {
            e.target.value = '';
          }
        });
      });
      modalRoot.querySelectorAll('[data-rotate-slot]').forEach((b) => {
        b.addEventListener('click', async () => {
          const slot = b.dataset.rotateSlot;
          if (!workingBerkas[slot]) return;
          workingBerkas[slot] = await rotateDataUrl(workingBerkas[slot], 90);
          renderModalContent();
        });
      });
      modalRoot.querySelectorAll('[data-precision-slot]').forEach((b) => {
        b.addEventListener('click', () => {
          const slot = b.dataset.precisionSlot;
          if (!workingBerkas[slot]) return;
          openPhotoPrecisionModal({
            title: student.namaPd + ' — ' + slot,
            dataUrl: workingBerkas[slot],
            onApply: (adjusted) => {
              workingBerkas[slot] = adjusted;
              renderModalContent();
              showToast('Foto berhasil dipresisikan!');
            },
            onCancel: () => renderModalContent()
          });
        });
      });
      modalRoot.querySelectorAll('[data-clear-slot]').forEach((b) => {
        b.addEventListener('click', () => {
          workingBerkas[b.dataset.clearSlot] = '';
          renderModalContent();
        });
      });

      const edDrawTtd = document.getElementById('ed-draw-ttd-wali');
      if (edDrawTtd) {
        edDrawTtd.addEventListener('click', () => {
          openWaliSignaturePadModal({
            title: 'Tanda Tangan Wali — ' + (workingUsage.namaWaliPenandatangan || student.namaPd),
            initialDataUrl: workingBerkas.ttdWali || '',
            onSave: (pngUrl) => {
              workingBerkas.ttdWali = pngUrl;
              renderModalContent();
              showToast('Tanda tangan wali murid siap ditempel di pembukuan.');
            },
            onCancel: () => renderModalContent()
          });
        });
      }
      const edUpTtd = document.getElementById('ed-upload-ttd-wali');
      if (edUpTtd) {
        edUpTtd.addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          try {
            workingBerkas.ttdWali = await compressBrandAssetFile(file, 480);
            renderModalContent();
            showToast('Foto TTD wali berhasil diunggah.');
          } catch (err) {
            showToast(err.message, true);
          }
        });
      }
      const edClrTtd = document.getElementById('ed-clear-ttd-wali');
      if (edClrTtd) {
        edClrTtd.addEventListener('click', () => {
          workingBerkas.ttdWali = '';
          renderModalContent();
        });
      }
    }

    const doSave = async () => {
      if (workingUsage.noHpWali && workingUsage.noHpWali !== student.noHpOrtu) {
        student.noHpOrtu = workingUsage.noHpWali;
        await saveStudent({ id: student.id, noHpOrtu: workingUsage.noHpWali });
      }
      await saveUsage(workingUsage);
      await saveBerkas(workingBerkas);
    };

    document.getElementById('ed-save').addEventListener('click', async () => {
      await doSave();
      closeModal();
      showToast(`Data & berkas ${student.namaPd} tersimpan.`);
      renderCurrentView();
    });

    document.getElementById('ed-send-wa-pdf').addEventListener('click', async () => {
      await doSave();
      handleSendPdfToParent(student, false);
    });

    document.getElementById('ed-print-now').addEventListener('click', async () => {
      await doSave();
      closeModal();
      openInPrintCenter('form_dana_berkas', { studentId: student.id });
    });

    document.getElementById('ed-share-pkg').addEventListener('click', async () => {
      await doSave();
      const pkg = buildStudentPackageJson(student.id);
      downloadJsonFile(pkg, `Paket-PIP-${student.noUrut}-${student.namaPd.replace(/\s+/g, '_')}.json`);
      showToast('Paket 1 siswa (.json) diunduh. Kirim ke PC pencetak lalu Impor di menu Sync.');
    });

    document.getElementById('ed-copy-portal-link').addEventListener('click', async () => {
      const url = buildStudentPortalUrl(student.nisn || '');
      try {
        await navigator.clipboard.writeText(url);
        showToast(`Link Portal Siswa untuk ${student.namaPd} disalin! Kirim ke WA bersama info Tanggal Lahir.`);
      } catch {
        window.prompt('Salin tautan Portal Lapor Siswa berikut:', url);
      }
    });
  };

  renderModalContent();
}

// =========================================================================
// TAB: PUSAT CETAK & EKSPOR PRESISI A4 / F4
// =========================================================================

function getSelectedPrintTargets() {
  const cache = getCache();
  const cfg = state.printConfig;
  const meta = getDocMeta(cfg.jenis);

  let students = [];
  if (meta.scope === 'student' || meta.scope === 'global') {
    if (cfg.targetMode === 'all' && meta.scope === 'student') {
      students = cache.penerima;
    } else if (cfg.targetMode === 'filtered' && meta.scope === 'student') {
      students = cache.penerima.filter((s) => {
        if (cfg.filterRombel !== 'ALL' && s.rombel !== cfg.filterRombel) return false;
        if (cfg.filterTahap !== 'ALL' && s.tahapId !== cfg.filterTahap) return false;
        return true;
      });
    } else if (meta.scope === 'global') {
      students = cache.penerima;
    } else {
      const found = cache.penerima.find((s) => s.id === cfg.selectedStudentId) || cache.penerima[0];
      if (found) students = [found];
    }
  }

  let nominasiList = [];
  if (cfg.jenis === 'sk_nominasi_aktivasi') {
    if (cfg.targetMode === 'all') nominasiList = cache.nominasi;
    else {
      const foundNom = cache.nominasi.find((n) => n.id === cfg.selectedNomId) || cache.nominasi[0];
      if (foundNom) nominasiList = [foundNom];
    }
  } else {
    nominasiList = cache.nominasi;
  }

  const waliItem = cache.waliList.find((w) => w.id === cfg.selectedWaliId) || cache.waliList[0] || null;
  return { students, nominasiList, waliItem, meta };
}

function renderCetakView() {
  const cache = getCache();
  const cfg = state.printConfig;
  const meta = getDocMeta(cfg.jenis);
  const rombels = Array.from(new Set(cache.penerima.map((s) => s.rombel).filter(Boolean))).sort();
  const tahaps = Array.from(new Set(cache.penerima.map((s) => s.tahapId).filter(Boolean))).sort();

  const isRecommendedMatch = cfg.paper === meta.recPaper && cfg.orientation === meta.recOrient;

  let targetControls = '';
  if (meta.scope === 'student') {
    targetControls = [
      '<div class="field">',
      '  <label>Cakupan Siswa</label>',
      '  <select class="input" id="pc-target-mode">',
      '    <option value="single"' + (cfg.targetMode === 'single' ? ' selected' : '') + '>1 Siswa Tertentu (Cepat &amp; Presisi)</option>',
      '    <option value="filtered"' + (cfg.targetMode === 'filtered' ? ' selected' : '') + '>Filter Per Rombel / Tahap</option>',
      '    <option value="all"' + (cfg.targetMode === 'all' ? ' selected' : '') + '>Semua ' + cache.penerima.length + ' Siswa (Batch Massal)</option>',
      '  </select>',
      '</div>',
      cfg.targetMode === 'single'
        ? '<div class="field"><label>Pilih Siswa</label><select class="input" id="pc-student">' +
          cache.penerima
            .map((s) => '<option value="' + esc(s.id) + '"' + (cfg.selectedStudentId === s.id ? ' selected' : '') + '>' + esc(s.noUrut) + '. ' + esc(s.namaPd) + ' (' + esc(s.rombel) + ')</option>')
            .join('') +
          '</select></div>'
        : cfg.targetMode === 'filtered'
        ? '<div class="field-grid">' +
          '<div class="field"><label>Filter Rombel</label><select class="input" id="pc-rombel"><option value="ALL">Semua</option>' +
          rombels.map((r) => '<option value="' + esc(r) + '"' + (cfg.filterRombel === r ? ' selected' : '') + '>' + esc(r) + '</option>').join('') +
          '</select></div>' +
          '<div class="field"><label>Filter Tahap</label><select class="input" id="pc-tahap"><option value="ALL">Semua</option>' +
          tahaps.map((t) => '<option value="' + esc(t) + '"' + (cfg.filterTahap === t ? ' selected' : '') + '>' + esc(t) + '</option>').join('') +
          '</select></div></div>'
        : '<div class="alert alert-warn" style="margin:0;">Mode Batch Massal mencetak seluruh <strong>' + cache.penerima.length + ' siswa</strong> sekaligus.</div>'
    ].join('');
  } else if (meta.scope === 'nominasi') {
    targetControls = [
      '<div class="field"><label>Mode Cetak SK Nominasi</label><select class="input" id="pc-target-mode">',
      '  <option value="single"' + (cfg.targetMode === 'single' ? ' selected' : '') + '>1 Siswa Nominasi</option>',
      '  <option value="all"' + (cfg.targetMode === 'all' ? ' selected' : '') + '>Semua ' + cache.nominasi.length + ' Siswa Nominasi</option>',
      '</select></div>',
      cfg.targetMode === 'single'
        ? '<div class="field"><label>Pilih Siswa Nominasi</label><select class="input" id="pc-nom">' +
          cache.nominasi.map((n) => '<option value="' + esc(n.id) + '"' + (cfg.selectedNomId === n.id ? ' selected' : '') + '>' + esc(n.noUrut) + '. ' + esc(n.namaPd) + ' (' + esc(n.rombel) + ')</option>').join('') +
          '</select></div>'
        : ''
    ].join('');
  } else if (meta.scope === 'wali') {
    targetControls = [
      '<div class="field"><label>Pilih Surat Alih Wali</label><select class="input" id="pc-wali">',
      cache.waliList.map((w) => '<option value="' + esc(w.id) + '"' + (cfg.selectedWaliId === w.id ? ' selected' : '') + '>' + esc(w.noUrut) + '. ' + esc(w.namaSiswa) + ' &rarr; ' + esc(w.waliNama) + '</option>').join(''),
      '</select></div>'
    ].join('');
  }

  const showSingleWaBtn = (meta.scope === 'student' || meta.scope === 'nominasi') && cfg.targetMode === 'single';
  const showBatchZipBtn = meta.scope === 'student' || meta.scope === 'nominasi';

  mainEl.innerHTML = [
    '<div class="page-head no-print">',
    '  <div><h1>Pusat Cetak Presisi A4 / F4 &amp; Ekspor Dokumen</h1><p>Atur ukuran kertas Portrait/Landscape, stempel digital, dan unduh PDF, Word (.docx), atau Excel (.xlsx).</p></div>',
    '  <div class="btn-row">',
    '    <button class="btn btn-primary" id="act-print">Cetak / Print Presisi</button>',
    '    <button class="btn btn-emerald" id="act-pdf">Unduh PDF</button>',
    showSingleWaBtn ? '    <button class="btn btn-emerald" id="act-send-wa">Kirim PDF ke Ortu (WA)</button>' : '',
    showBatchZipBtn ? '    <button class="btn" id="act-zip-pdf">Unduh ZIP PDF Per Anak</button>' : '',
    '    <button class="btn btn-blue" id="act-docx">Unduh Word (.docx)</button>',
    '    <button class="btn" id="act-xlsx">Unduh Excel (.xlsx)</button>',
    '  </div>',
    '</div>',

    '<div class="print-workspace">',
    '  <aside class="card print-sidebar no-print">',
    '    <div class="card-title">Pengaturan Dokumen &amp; Kertas</div>',
    '    <div style="display:flex; flex-direction:column; gap:0.72rem;">',
    '      <div class="field"><label>Jenis Dokumen</label><select class="input" id="pc-jenis">',
    DOC_CATALOG.map((d) => '<option value="' + esc(d.id) + '"' + (cfg.jenis === d.id ? ' selected' : '') + '>' + esc(d.title) + '</option>').join(''),
    '      </select></div>',
    '      <div class="alert ', isRecommendedMatch ? 'alert-ok' : 'alert-warn', '" style="margin:0; font-size:0.8rem;">',
    '        <strong>Saran Kertas: ', esc(meta.recPaper), ' ', meta.recOrient === 'landscape' ? 'Landscape' : 'Portrait', '</strong><br>',
    '        <span>', esc(meta.recReason), '</span>',
    isRecommendedMatch ? '' : '<div style="margin-top:6px;"><button type="button" class="btn btn-sm btn-emerald" id="btn-apply-rec">Terapkan Saran Ini</button></div>',
    '      </div>',
    targetControls,
    '      <div class="field-grid">',
    '        <div class="field"><label>Ukuran Kertas</label><select class="input" id="pc-paper">',
    '          <option value="A4"' + (cfg.paper === 'A4' ? ' selected' : '') + '>A4 (210 &times; 297 mm)</option>',
    '          <option value="F4"' + (cfg.paper === 'F4' ? ' selected' : '') + '>F4 / Folio (215 &times; 330 mm)</option>',
    '        </select></div>',
    '        <div class="field"><label>Orientasi</label><select class="input" id="pc-orient">',
    '          <option value="portrait"' + (cfg.orientation === 'portrait' ? ' selected' : '') + '>Portrait (Tegak)</option>',
    '          <option value="landscape"' + (cfg.orientation === 'landscape' ? ' selected' : '') + '>Landscape (Mendatar)</option>',
    '        </select></div>',
    '      </div>',
    '      <div class="field"><label>Skala Cetak Halus (<span id="lbl-scale">', cfg.scale, '%</span>)</label><input type="range" id="pc-scale" min="85" max="105" value="', cfg.scale, '"></div>',
    '      <div class="field"><label>Berkas Pendukung (KTP, KK, Akta)</label><select class="input" id="pc-mode-berkas">',
    '        <option value="satuhalaman"' + (cfg.modeBerkas === 'satuhalaman' ? ' selected' : '') + '>1 Halaman Gabung (KTP Atas-Bawah + KK + Akta)</option>',
    '        <option value="terpisah"' + (cfg.modeBerkas === 'terpisah' ? ' selected' : '') + '>Terpisah Per Halaman</option>',
    '      </select></div>',
    '      <label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; font-weight:600;"><input type="checkbox" id="pc-stamp"', cfg.includeStamp ? ' checked' : '', '> Tempel Stempel &amp; TTD Digital Kepala Sekolah</label>',
    cfg.jenis === 'sk_tim'
      ? '      <button type="button" class="btn btn-sm btn-emerald" id="pc-edit-sk-tim">Edit Isi &amp; Susunan SK Tim PIP</button>'
      : '',
    cfg.jenis === 'paket_lengkap'
      ? '<label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; font-weight:600;"><input type="checkbox" id="pc-inc-sk"' + (cfg.includeSk ? ' checked' : '') + '> Sertakan Surat Keterangan di Halaman 1</label>'
      : '',
    '      <div id="export-progress" class="alert alert-info hidden" style="margin:0;"></div>',
    '    </div>',
    '  </aside>',

    '  <div class="paper-stage-wrap">',
    '    <div id="print-preview-stage"></div>',
    '  </div>',
    '</div>'
  ].join('');

  const updateStage = () => {
    const stage = document.getElementById('print-preview-stage');
    if (!stage) return;
    try {
      const { students, nominasiList, waliItem } = getSelectedPrintTargets();
      stage.innerHTML = renderDocumentPreviewHtml({
        jenis: cfg.jenis,
        students,
        nominasiList,
        waliItem,
        profil: cache.profil,
        penggunaanMap: cache.penggunaanMap,
        berkasMap: cache.berkasMap,
        options: {
          paper: cfg.paper,
          orientation: cfg.orientation,
          scale: cfg.scale,
          modeBerkas: cfg.modeBerkas,
          includeStamp: cfg.includeStamp,
          includeSk: cfg.includeSk
        }
      });
    } catch (err) {
      stage.innerHTML = '<div class="alert alert-danger" style="max-width:680px; margin:1rem;">Gagal memuat pratinjau dokumen: ' + esc(err && err.message ? err.message : String(err)) + '</div>';
      console.error('Preview render error:', err);
    }
  };

  updateStage();

  document.getElementById('pc-jenis').addEventListener('change', (e) => {
    const newJenis = e.target.value;
    const newMeta = getDocMeta(newJenis);
    cfg.jenis = newJenis;
    cfg.paper = newMeta.recPaper;
    cfg.orientation = newMeta.recOrient;
    renderCetakView();
  });

  const btnRec = document.getElementById('btn-apply-rec');
  if (btnRec) {
    btnRec.addEventListener('click', () => {
      cfg.paper = meta.recPaper;
      cfg.orientation = meta.recOrient;
      renderCetakView();
    });
  }

  const tModeEl = document.getElementById('pc-target-mode');
  if (tModeEl) tModeEl.addEventListener('change', (e) => { cfg.targetMode = e.target.value; renderCetakView(); });

  const stuEl = document.getElementById('pc-student');
  if (stuEl) stuEl.addEventListener('change', (e) => { cfg.selectedStudentId = e.target.value; updateStage(); });

  const romEl = document.getElementById('pc-rombel');
  if (romEl) romEl.addEventListener('change', (e) => { cfg.filterRombel = e.target.value; updateStage(); });

  const thpEl = document.getElementById('pc-tahap');
  if (thpEl) thpEl.addEventListener('change', (e) => { cfg.filterTahap = e.target.value; updateStage(); });

  const nomEl = document.getElementById('pc-nom');
  if (nomEl) nomEl.addEventListener('change', (e) => { cfg.selectedNomId = e.target.value; updateStage(); });

  const walEl = document.getElementById('pc-wali');
  if (walEl) walEl.addEventListener('change', (e) => { cfg.selectedWaliId = e.target.value; updateStage(); });

  document.getElementById('pc-paper').addEventListener('change', (e) => { cfg.paper = e.target.value; renderCetakView(); });
  document.getElementById('pc-orient').addEventListener('change', (e) => { cfg.orientation = e.target.value; renderCetakView(); });
  document.getElementById('pc-scale').addEventListener('input', (e) => {
    cfg.scale = Number(e.target.value);
    document.getElementById('lbl-scale').textContent = `${cfg.scale}%`;
    updateStage();
  });
  document.getElementById('pc-mode-berkas').addEventListener('change', (e) => { cfg.modeBerkas = e.target.value; updateStage(); });
  document.getElementById('pc-stamp').addEventListener('change', (e) => { cfg.includeStamp = e.target.checked; updateStage(); });
  const editSkBtn = document.getElementById('pc-edit-sk-tim');
  if (editSkBtn) editSkBtn.addEventListener('click', () => openSkTimEditorModal());
  const incSkEl = document.getElementById('pc-inc-sk');
  if (incSkEl) incSkEl.addEventListener('change', (e) => { cfg.includeSk = e.target.checked; updateStage(); });

  // Actions
  document.getElementById('act-print').addEventListener('click', () => {
    logDocumentExport(cfg.jenis, cfg.targetMode === 'single' ? cfg.selectedStudentId : 'BATCH', cfg.paper, cfg.orientation);
    triggerBrowserPrint(cfg.paper, cfg.orientation);
  });

  document.getElementById('act-xlsx').addEventListener('click', handleExportExcel);

  document.getElementById('act-pdf').addEventListener('click', async () => {
    if (state.isExporting) return;
    const prog = document.getElementById('export-progress');
    state.isExporting = true;
    prog.classList.remove('hidden');
    prog.textContent = 'Menyiapkan dokumen PDF...';
    try {
      const stage = document.getElementById('print-preview-stage');
      const count = await exportToPdfDirect({
        stageEl: stage,
        paper: cfg.paper,
        orientation: cfg.orientation,
        filename: `PIP-${cfg.jenis}-${cfg.paper}-${cfg.orientation}.pdf`,
        onProgress: (cur, tot) => {
          prog.textContent = `Merender halaman PDF ${cur} dari ${tot}...`;
        }
      });
      await logDocumentExport(cfg.jenis, cfg.targetMode, cfg.paper, cfg.orientation);
      showToast(`PDF (${count} halaman) berhasil diunduh.`);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      state.isExporting = false;
      prog.classList.add('hidden');
    }
  });

  const btnSendWa = document.getElementById('act-send-wa');
  if (btnSendWa) {
    btnSendWa.addEventListener('click', () => {
      const { students, nominasiList } = getSelectedPrintTargets();
      if (meta.scope === 'nominasi' && nominasiList[0]) {
        handleSendPdfToParent(nominasiList[0], true);
      } else if (students[0]) {
        handleSendPdfToParent(students[0], false);
      }
    });
  }

  const btnZipPdf = document.getElementById('act-zip-pdf');
  if (btnZipPdf) {
    btnZipPdf.addEventListener('click', async () => {
      if (state.isExporting) return;
      const { students, nominasiList } = getSelectedPrintTargets();
      const targetItems = meta.scope === 'nominasi' ? nominasiList : students;
      if (!targetItems.length) return;
      const prog = document.getElementById('export-progress');
      state.isExporting = true;
      prog.classList.remove('hidden');
      try {
        const count = await exportBatchPdfZip({
          items: targetItems,
          paper: cfg.paper,
          orientation: cfg.orientation,
          zipFilename: `PIP-${cfg.jenis}-Per-Anak-${cfg.paper}.zip`,
          renderItemHtml: (item) =>
            renderDocumentPreviewHtml({
              jenis: cfg.jenis,
              students: meta.scope === 'nominasi' ? [] : [item],
              nominasiList: meta.scope === 'nominasi' ? [item] : [],
              profil: cache.profil,
              penggunaanMap: cache.penggunaanMap,
              berkasMap: cache.berkasMap,
              options: {
                paper: cfg.paper,
                orientation: cfg.orientation,
                scale: cfg.scale,
                modeBerkas: cfg.modeBerkas,
                includeStamp: cfg.includeStamp,
                includeSk: cfg.includeSk
              }
            }),
          onProgress: (cur, tot, it) => {
            prog.textContent = `Membuat PDF ZIP (${cur}/${tot}): ${it.namaPd}...`;
          }
        });
        showToast(`ZIP berisi ${count} file PDF terpisah berhasil diunduh.`);
      } catch (err) {
        showToast(err.message, true);
      } finally {
        state.isExporting = false;
        prog.classList.add('hidden');
      }
    });
  }

  document.getElementById('act-docx').addEventListener('click', async () => {
    if (state.isExporting) return;
    const prog = document.getElementById('export-progress');
    state.isExporting = true;
    prog.classList.remove('hidden');
    prog.textContent = 'Menyusun file Microsoft Word (.docx)...';
    try {
      const { students, nominasiList, waliItem } = getSelectedPrintTargets();
      await exportToDocxNative({
        jenis: cfg.jenis,
        students,
        nominasiList,
        waliItem,
        profil: cache.profil,
        penggunaanMap: cache.penggunaanMap,
        berkasMap: cache.berkasMap,
        options: {
          paper: cfg.paper,
          orientation: cfg.orientation,
          modeBerkas: cfg.modeBerkas,
          includeStamp: cfg.includeStamp,
          includeSk: cfg.includeSk
        },
        filename: `PIP-${cfg.jenis}-${cfg.paper}-${cfg.orientation}.docx`,
        onProgress: (cur, tot) => {
          prog.textContent = `Menyusun data Word ${cur} dari ${tot}...`;
        }
      });
      await logDocumentExport(cfg.jenis, cfg.targetMode, cfg.paper, cfg.orientation);
      showToast('File Word (.docx) berhasil diunduh dan siap diedit.');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      state.isExporting = false;
      prog.classList.add('hidden');
    }
  });
}

function handleExportExcel() {
  const cache = getCache();
  try {
    exportToExcelXlsx({
      profil: cache.profil,
      penerima: cache.penerima,
      nominasi: cache.nominasi,
      penggunaanMap: cache.penggunaanMap,
      waliList: cache.waliList,
      filename: `Laporan-PIP-${cache.profil.nomenklatur.replace(/\s+/g, '-')}.xlsx`
    });
    showToast('File Excel (.xlsx) bersih beserta rumus saldo berhasil diunduh.');
  } catch (err) {
    showToast(err.message, true);
  }
}

// =========================================================================
// TAB: SK NOMINASI
// =========================================================================

function renderNominasiView() {
  const cache = getCache();
  const res = queryNominasi(state.nomQuery);
  const tahaps = Array.from(new Set(cache.nominasi.map((n) => n.tahapId).filter(Boolean))).sort();

  const rowsHtml = res.items
    .map(
      (n) =>
        '<tr>' +
        '<td class="ta-center fw-bold">' + esc(n.noUrut) + '</td>' +
        '<td><strong>' + esc(n.namaPd) + '</strong><span class="sub-meta">NISN: ' + esc(n.nisn) + ' &bull; Ibu: ' + esc(n.namaIbuKandung) + (n.noHpOrtu ? ' &bull; WA: ' + esc(n.noHpOrtu) : '') + '</span></td>' +
        '<td>' + esc(n.rombel) + '<span class="sub-meta">Tahap ' + esc(n.tahapId) + '</span></td>' +
        '<td class="fw-mono">' + esc(n.noRekening) + '<span class="sub-meta">VA: ' + esc(n.virtualAcc) + '</span></td>' +
        '<td><strong>' + formatRupiah(n.nominal) + '</strong><span class="sub-meta">' + esc(n.nomorSk) + '</span></td>' +
        '<td><span class="badge ' + (/sudah/i.test(n.statusAktivasi) ? 'badge-ok' : 'badge-warn') + '">' + esc(n.statusAktivasi) + '</span></td>' +
        '<td><div class="btn-row">' +
        '  <button class="btn btn-sm btn-primary" data-print-nom="' + esc(n.id) + '">Surat Aktivasi</button>' +
        '  <button class="btn btn-sm btn-emerald" data-wa-nom="' + esc(n.id) + '">Kirim PDF WA</button>' +
        '  <button class="btn btn-sm" data-edit-nom="' + esc(n.id) + '">Ubah</button>' +
        '  <button class="btn btn-sm btn-danger" data-del-nom="' + esc(n.id) + '">Hapus</button>' +
        '</div></td>' +
        '</tr>'
    )
    .join('');

  mainEl.innerHTML = [
    '<div class="page-head">',
    '  <div><h1>SK Nominasi &amp; Surat Keterangan Aktivasi Rekening SimPel PIP</h1><p>Kelola data nominasi, impor Excel/CSV, cetak surat aktivasi, atau kirim PDF langsung ke ortu.</p></div>',
    '  <div class="btn-row">',
    '    <button class="btn btn-emerald" id="btn-add-nom">+ Tambah Nominasi</button>',
    '    <button class="btn btn-blue" id="btn-import-nom">Import Excel / CSV</button>',
    '    <button class="btn" id="btn-cetak-nom-kolektif">Daftar Kolektif (Landscape)</button>',
    '    <button class="btn btn-primary" id="btn-cetak-nom-batch">Cetak Semua Aktivasi</button>',
    '  </div>',
    '</div>',
    '<div class="card">',
    '  <div class="filter-bar">',
    '    <input class="input" id="nom-search" type="search" placeholder="Cari siswa nominasi, NISN, Rekening..." value="', esc(state.nomQuery.search), '">',
    '    <select class="input" id="nom-tahap"><option value="ALL">Semua Tahap</option>',
    tahaps.map((t) => '<option value="' + esc(t) + '"' + (state.nomQuery.tahap === t ? ' selected' : '') + '>Tahap ' + esc(t) + '</option>').join(''),
    '    </select>',
    '  </div>',
    '  <div class="table-wrap">',
    '    <table class="data-table">',
    '      <thead><tr><th>No</th><th>Nama Siswa</th><th>Rombel / Tahap</th><th>Rekening / VA</th><th>Nominal &amp; SK</th><th>Status</th><th>Aksi</th></tr></thead>',
    '      <tbody>', rowsHtml || '<tr><td colspan="7" class="ta-center">Belum ada data SK Nominasi.</td></tr>', '</tbody>',
    '    </table>',
    '  </div>',
    '</div>'
  ].join('');

  const nomSearch = document.getElementById('nom-search');
  nomSearch.addEventListener('input', (e) => {
    state.nomQuery.search = e.target.value;
    renderNominasiView();
    const el = document.getElementById('nom-search');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  });
  document.getElementById('nom-tahap').addEventListener('change', (e) => {
    state.nomQuery.tahap = e.target.value;
    renderNominasiView();
  });
  document.getElementById('btn-add-nom').addEventListener('click', () => openNominasiFormModal(null));
  document.getElementById('btn-import-nom').addEventListener('click', () => openQuickImportModal('nominasi'));
  document.getElementById('btn-cetak-nom-kolektif').addEventListener('click', () => openInPrintCenter('nominasi_kolektif'));
  document.getElementById('btn-cetak-nom-batch').addEventListener('click', () => openInPrintCenter('sk_nominasi_aktivasi', { targetMode: 'all' }));
  mainEl.querySelectorAll('[data-print-nom]').forEach((b) => {
    b.addEventListener('click', () => openInPrintCenter('sk_nominasi_aktivasi', { nomId: b.dataset.printNom, targetMode: 'single' }));
  });
  mainEl.querySelectorAll('[data-wa-nom]').forEach((b) => {
    b.addEventListener('click', () => {
      const nom = cache.nominasi.find((x) => x.id === b.dataset.waNom);
      handleSendPdfToParent(nom, true);
    });
  });
  mainEl.querySelectorAll('[data-edit-nom]').forEach((b) => {
    b.addEventListener('click', () => {
      const nom = cache.nominasi.find((x) => x.id === b.dataset.editNom);
      if (nom) openNominasiFormModal(nom);
    });
  });
  mainEl.querySelectorAll('[data-del-nom]').forEach((b) => {
    b.addEventListener('click', async () => {
      const nom = cache.nominasi.find((x) => x.id === b.dataset.delNom);
      if (!nom) return;
      if (confirm(`Hapus siswa SK Nominasi "${nom.namaPd}"?`)) {
        await deleteNominasi(nom.id);
        showToast(`Data nominasi ${nom.namaPd} dihapus.`);
        renderNominasiView();
      }
    });
  });
}

function openNominasiFormModal(existing = null) {
  const cache = getCache();
  const isEdit = Boolean(existing);
  const nextNo = existing ? existing.noUrut : cache.nominasi.reduce((m, n) => Math.max(m, n.noUrut || 0), 0) + 1;
  const n = existing || {
    noUrut: nextNo,
    namaPd: '',
    kelas: '7',
    rombel: 'VII-A',
    nisn: '',
    nik: '',
    jenisKelamin: 'L',
    tempatLahir: 'MOJOKERTO',
    tanggalLahir: '',
    namaIbuKandung: '',
    namaAyah: '',
    nominal: 375000,
    noRekening: '',
    virtualAcc: '',
    tahapId: '49',
    nomorSk: '204/PLPP.1.2/BP/SK.NOM49/2025',
    tanggalSk: '2025-11-12',
    statusAktivasi: 'Belum Aktivasi',
    keteranganPencairan: 'Bisa diaktivasi sesuai jadwal bank penyalur',
    noHpOrtu: ''
  };

  openModal([
    '<div class="modal-card" style="max-width:740px;">',
    '  <div class="modal-header"><div><h2>', isEdit ? 'Ubah Data Siswa SK Nominasi' : 'Tambah Siswa SK Nominasi', '</h2><small>No. Urut: ', esc(n.noUrut), '</small></div><button class="btn btn-sm" id="nm-close">Tutup</button></div>',
    '  <form id="form-nom-crud" class="modal-body">',
    '    <div class="field-grid">',
    '      <div class="field"><label>No. Urut</label><input class="input" name="noUrut" type="number" value="', esc(n.noUrut), '" required></div>',
    '      <div class="field"><label>Nama Lengkap Siswa</label><input class="input" name="namaPd" value="', esc(n.namaPd), '" required></div>',
    '      <div class="field"><label>Kelas</label><input class="input" name="kelas" value="', esc(n.kelas), '" required></div>',
    '      <div class="field"><label>Rombel</label><input class="input" name="rombel" value="', esc(n.rombel), '" required></div>',
    '      <div class="field"><label>NISN</label><input class="input" name="nisn" value="', esc(n.nisn), '"></div>',
    '      <div class="field"><label>NIK</label><input class="input" name="nik" value="', esc(n.nik), '"></div>',
    '      <div class="field"><label>Nama Ibu Kandung</label><input class="input" name="namaIbuKandung" value="', esc(n.namaIbuKandung), '"></div>',
    '      <div class="field"><label>Nama Ayah</label><input class="input" name="namaAyah" value="', esc(n.namaAyah), '"></div>',
    '      <div class="field"><label>No. HP / WhatsApp Ortu</label><input class="input" name="noHpOrtu" value="', esc(n.noHpOrtu || ''), '" placeholder="0812xxxxxxxx"></div>',
    '      <div class="field"><label>Nominal (Rp)</label><input class="input" name="nominal" type="number" value="', esc(n.nominal), '"></div>',
    '      <div class="field"><label>No. Rekening</label><input class="input" name="noRekening" value="', esc(n.noRekening), '"></div>',
    '      <div class="field"><label>Virtual Account / PIP ID</label><input class="input" name="virtualAcc" value="', esc(n.virtualAcc), '"></div>',
    '      <div class="field"><label>Tahap ID</label><input class="input" name="tahapId" value="', esc(n.tahapId), '"></div>',
    '      <div class="field"><label>Nomor SK Nominasi</label><input class="input" name="nomorSk" value="', esc(n.nomorSk), '"></div>',
    '      <div class="field"><label>Status Aktivasi</label><select class="input" name="statusAktivasi"><option value="Belum Aktivasi"' + (!/sudah/i.test(n.statusAktivasi) ? ' selected' : '') + '>Belum Aktivasi</option><option value="Sudah Aktivasi"' + (/sudah/i.test(n.statusAktivasi) ? ' selected' : '') + '>Sudah Aktivasi</option></select></div>',
    '    </div>',
    '    <div class="field" style="margin-top:0.65rem;"><label>Keterangan Batas Aktivasi</label><input class="input" name="keteranganPencairan" value="', esc(n.keteranganPencairan), '"></div>',
    '  </form>',
    '  <div class="modal-footer">',
    '    <button class="btn" id="nm-cancel">Batal</button>',
    '    <button class="btn btn-emerald" type="submit" form="form-nom-crud">', isEdit ? 'Simpan Perubahan' : 'Simpan Nominasi', '</button>',
    '  </div>',
    '</div>'
  ].join(''));

  document.getElementById('nm-close').addEventListener('click', closeModal);
  document.getElementById('nm-cancel').addEventListener('click', closeModal);
  document.getElementById('form-nom-crud').addEventListener('submit', async (e) => {
    e.preventDefault();
    const obj = Object.fromEntries(new FormData(e.target).entries());
    if (isEdit) {
      obj.id = existing.id;
      obj.pesertaDidikId = existing.pesertaDidikId;
    } else {
      obj.id = `nom-manual-${Date.now()}`;
      obj.pesertaDidikId = obj.id;
    }
    await saveNominasi(obj);
    closeModal();
    showToast(isEdit ? `Data nominasi ${obj.namaPd} diperbarui.` : 'Data nominasi baru ditambahkan.');
    renderNominasiView();
  });
}

// =========================================================================
// TAB: REKAP NOTA & SALDO
// =========================================================================

function renderNotaView() {
  const cache = getCache();
  let sumCair = 0;
  let sumPakai = 0;
  let sumSaldo = 0;

  const rowsHtml = cache.penerima
    .map((s) => {
      const u = cache.penggunaanMap.get(s.id) || createDefaultUsage(s);
      const t = computeUsageTotals(u, s.nominal);
      sumCair += t.cair;
      sumPakai += t.totalPengeluaran;
      sumSaldo += t.sisaSaldo;
      return (
        '<tr>' +
        '<td class="ta-center fw-bold">' + esc(s.noUrut) + '</td>' +
        '<td><strong>' + esc(s.namaPd) + '</strong><span class="sub-meta">' + esc(s.rombel) + ' &bull; Tahap ' + esc(s.tahapId) + '</span></td>' +
        '<td>' + formatRupiah(t.cair) + '</td>' +
        '<td>' + formatRupiah(t.saku) + '</td>' +
        '<td>' + formatRupiah(t.itemTotal) + '</td>' +
        '<td class="fw-bold">' + formatRupiah(t.totalPengeluaran) + '</td>' +
        '<td class="fw-bold ' + (t.sisaSaldo < 0 ? 'badge-red' : '') + '">' + formatRupiah(t.sisaSaldo) + '</td>' +
        '<td><button class="btn btn-sm btn-primary" data-edit-u="' + esc(s.id) + '">Isi Nota</button></td>' +
        '</tr>'
      );
    })
    .join('');

  mainEl.innerHTML = [
    '<div class="page-head">',
    '  <div><h1>Rekap Nota &amp; Pemanfaatan Dana PIP</h1><p>Pantauan saldo real-time seluruh penerima PIP tanpa rumus manual Excel.</p></div>',
    '  <div class="btn-row">',
    '    <button class="btn btn-emerald" id="nota-cetak">Cetak Rekap Landscape</button>',
    '    <button class="btn" id="nota-xlsx">Unduh Excel (.xlsx)</button>',
    '  </div>',
    '</div>',
    '<div class="stats-grid">',
    '  <div class="stat-card"><div class="stat-label">Total Dana Alokasi</div><div class="stat-val">', formatRupiah(sumCair), '</div></div>',
    '  <div class="stat-card"><div class="stat-label">Total Pemanfaatan Terinput</div><div class="stat-val">', formatRupiah(sumPakai), '</div></div>',
    '  <div class="stat-card"><div class="stat-label">Total Sisa Saldo</div><div class="stat-val">', formatRupiah(sumSaldo), '</div></div>',
    '</div>',
    '<div class="card"><div class="table-wrap"><table class="data-table">',
    '  <thead><tr><th>No</th><th>Nama Siswa</th><th>Dana Cair</th><th>Uang Saku</th><th>Belanja Nota</th><th>Total Pakai</th><th>Sisa Saldo</th><th>Aksi</th></tr></thead>',
    '  <tbody>', rowsHtml, '</tbody>',
    '</table></div></div>'
  ].join('');

  document.getElementById('nota-cetak').addEventListener('click', () => openInPrintCenter('rekap_nota'));
  document.getElementById('nota-xlsx').addEventListener('click', handleExportExcel);
  mainEl.querySelectorAll('[data-edit-u]').forEach((b) => {
    b.addEventListener('click', () => openStudentEditorModal(b.dataset.editU, 'dana'));
  });
}

// =========================================================================
// TAB: ALIH WALI & SURAT PERNYATAAN
// =========================================================================

function renderWaliView() {
  const cache = getCache();
  const rowsHtml = cache.waliList
    .map(
      (w) =>
        '<tr>' +
        '<td class="ta-center fw-bold">' + esc(w.noUrut) + '</td>' +
        '<td><strong>' + esc(w.namaSiswa) + '</strong><span class="sub-meta">' + esc(w.noSurat) + ' &bull; ' + esc(w.tglSk) + '</span></td>' +
        '<td>' + esc(w.ortuNama) + '<span class="sub-meta">' + esc(w.ortuHubungan) + '</span></td>' +
        '<td><strong>' + esc(w.waliNama) + '</strong><span class="sub-meta">' + esc(w.waliHubungan) + '</span></td>' +
        '<td><div class="btn-row">' +
        '  <button class="btn btn-sm btn-primary" data-print-wali="' + esc(w.id) + '">Cetak Surat</button>' +
        '  <button class="btn btn-sm" data-edit-wali="' + esc(w.id) + '">Ubah</button>' +
        '  <button class="btn btn-sm btn-danger" data-del-wali="' + esc(w.id) + '">Hapus</button>' +
        '</div></td>' +
        '</tr>'
    )
    .join('');

  mainEl.innerHTML = [
    '<div class="page-head">',
    '  <div><h1>Surat Alih Wali &amp; Surat Pernyataan Orang Tua</h1><p>Kelola data pindah wali pencairan PIP serta akses cetak Surat Pernyataan.</p></div>',
    '  <div class="btn-row">',
    '    <button class="btn btn-emerald" id="btn-add-wali">+ Buat Surat Alih Wali</button>',
    '    <button class="btn btn-primary" id="btn-go-pernyataan">Buka Surat Pernyataan</button>',
    '  </div>',
    '</div>',
    '<div class="card"><div class="table-wrap"><table class="data-table">',
    '  <thead><tr><th>No</th><th>Siswa &amp; Nomor Surat</th><th>Pemberi Kuasa (Ortu)</th><th>Penerima Kuasa (Wali)</th><th>Aksi</th></tr></thead>',
    '  <tbody>', rowsHtml, '</tbody>',
    '</table></div></div>'
  ].join('');

  document.getElementById('btn-go-pernyataan').addEventListener('click', () => openInPrintCenter('surat_pernyataan'));
  document.getElementById('btn-add-wali').addEventListener('click', () => openWaliFormModal(null));
  mainEl.querySelectorAll('[data-print-wali]').forEach((b) => {
    b.addEventListener('click', () => openInPrintCenter('alih_wali', { waliId: b.dataset.printWali }));
  });
  mainEl.querySelectorAll('[data-edit-wali]').forEach((b) => {
    b.addEventListener('click', () => {
      const w = cache.waliList.find((x) => x.id === b.dataset.editWali);
      if (w) openWaliFormModal(w);
    });
  });
  mainEl.querySelectorAll('[data-del-wali]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (confirm('Hapus data surat alih wali ini?')) {
        await deleteWali(b.dataset.delWali);
        renderWaliView();
        showToast('Data alih wali dihapus.');
      }
    });
  });
}

function openWaliFormModal(existing = null) {
  const isEdit = Boolean(existing);
  const w = existing || {
    namaSiswa: '',
    noSurat: 'Nomor : 420/.../416-101.47/2026',
    tglSk: 'Mojokerto, 04 Desember 2026',
    ortuNama: '',
    ortuTtl: '',
    ortuNik: '',
    ortuHubungan: 'IBU KANDUNG',
    ortuAlamat: '',
    waliNama: '',
    waliTtl: '',
    waliNik: '',
    waliHubungan: 'KAKAK KANDUNG',
    waliAlamat: ''
  };
  openModal([
    '<div class="modal-card" style="max-width:720px;">',
    '  <div class="modal-header"><div><h2>', isEdit ? 'Ubah Surat Pindah / Alih Wali' : 'Buat Surat Keterangan Pindah / Alih Wali', '</h2><small>', isEdit ? esc(w.kodeSurat) : 'Nomor urut dan kode surat dibuat otomatis', '</small></div><button class="btn btn-sm" id="w-close">Tutup</button></div>',
    '  <form id="form-add-wali" class="modal-body">',
    '    <div class="field-grid">',
    '      <div class="field"><label>Nama Siswa Penerima PIP</label><input class="input" name="namaSiswa" value="', esc(w.namaSiswa), '" required></div>',
    '      <div class="field"><label>Nomor Surat</label><input class="input" name="noSurat" value="', esc(w.noSurat), '" required></div>',
    '      <div class="field"><label>Tanggal Surat</label><input class="input" name="tglSk" value="', esc(w.tglSk), '" required></div>',
    '    </div>',
    '    <h3 style="margin:0.85rem 0 0.4rem; font-size:0.95rem;">Data Pemberi Kuasa (Orang Tua)</h3>',
    '    <div class="field-grid">',
    '      <div class="field"><label>Nama Orang Tua</label><input class="input" name="ortuNama" value="', esc(w.ortuNama), '" required></div>',
    '      <div class="field"><label>Tempat, Tgl Lahir</label><input class="input" name="ortuTtl" value="', esc(w.ortuTtl), '"></div>',
    '      <div class="field"><label>NIK</label><input class="input" name="ortuNik" value="', esc(w.ortuNik), '"></div>',
    '      <div class="field"><label>Hubungan Keluarga</label><input class="input" name="ortuHubungan" value="', esc(w.ortuHubungan), '"></div>',
    '      <div class="field"><label>Alamat</label><input class="input" name="ortuAlamat" value="', esc(w.ortuAlamat), '"></div>',
    '    </div>',
    '    <h3 style="margin:0.85rem 0 0.4rem; font-size:0.95rem;">Data Penerima Kuasa (Wali)</h3>',
    '    <div class="field-grid">',
    '      <div class="field"><label>Nama Wali</label><input class="input" name="waliNama" value="', esc(w.waliNama), '" required></div>',
    '      <div class="field"><label>Tempat, Tgl Lahir</label><input class="input" name="waliTtl" value="', esc(w.waliTtl), '"></div>',
    '      <div class="field"><label>NIK</label><input class="input" name="waliNik" value="', esc(w.waliNik), '"></div>',
    '      <div class="field"><label>Hubungan Keluarga</label><input class="input" name="waliHubungan" value="', esc(w.waliHubungan), '"></div>',
    '      <div class="field"><label>Alamat</label><input class="input" name="waliAlamat" value="', esc(w.waliAlamat), '"></div>',
    '    </div>',
    '  </form>',
    '  <div class="modal-footer">',
    '    <button class="btn" id="w-cancel">Batal</button>',
    '    <button class="btn btn-emerald" type="submit" form="form-add-wali">', isEdit ? 'Simpan Perubahan' : 'Simpan &amp; Siapkan Surat', '</button>',
    '  </div>',
    '</div>'
  ].join(''));

  document.getElementById('w-close').addEventListener('click', closeModal);
  document.getElementById('w-cancel').addEventListener('click', closeModal);
  document.getElementById('form-add-wali').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    if (isEdit) {
      data.id = existing.id;
      data.noUrut = existing.noUrut;
      data.kodeSurat = existing.kodeSurat;
    }
    const saved = await saveWali(data);
    closeModal();
    showToast(isEdit ? 'Data Alih Wali diperbarui.' : 'Surat Alih Wali tersimpan.');
    if (isEdit) renderWaliView();
    else openInPrintCenter('alih_wali', { waliId: saved.id });
  });
}

// =========================================================================
// TAB: DOKUMEN TIM, COVER, LABEL & MONEV
// =========================================================================

// =========================================================================
// EDITOR SK TIM PIP EDITABEL + TAB DOKUMEN TIM
// =========================================================================

function openSkTimEditorModal() {
  const profil = getCache().profil || {};
  const skCfg = JSON.parse(JSON.stringify({ ...DEFAULT_SK_TIM_CONFIG, ...(profil.skTimConfig || {}) }));
  const workingMeta = {
    noSuratTimPip: profil.noSuratTimPip || DEFAULT_PROFIL_SEKOLAH.noSuratTimPip,
    tglSuratTimPip: profil.tglSuratTimPip || DEFAULT_PROFIL_SEKOLAH.tglSuratTimPip,
    kepalaDefinitif: profil.kepalaDefinitif || DEFAULT_PROFIL_SEKOLAH.kepalaDefinitif,
    nipDefinitif: profil.nipDefinitif || DEFAULT_PROFIL_SEKOLAH.nipDefinitif,
    tentang: skCfg.tentang || DEFAULT_SK_TIM_CONFIG.tentang,
    menimbang: skCfg.menimbang || DEFAULT_SK_TIM_CONFIG.menimbang,
    mengingat: skCfg.mengingat || DEFAULT_SK_TIM_CONFIG.mengingat,
    memperhatikan: skCfg.memperhatikan || DEFAULT_SK_TIM_CONFIG.memperhatikan,
    diktumPertama: skCfg.diktumPertama || DEFAULT_SK_TIM_CONFIG.diktumPertama,
    diktumKedua: skCfg.diktumKedua || DEFAULT_SK_TIM_CONFIG.diktumKedua,
    diktumKetiga: skCfg.diktumKetiga || DEFAULT_SK_TIM_CONFIG.diktumKetiga,
    diktumKeempat: skCfg.diktumKeempat || DEFAULT_SK_TIM_CONFIG.diktumKeempat,
    diktumKelima: skCfg.diktumKelima || DEFAULT_SK_TIM_CONFIG.diktumKelima
  };
  let timRows = JSON.parse(JSON.stringify(
    Array.isArray(profil.timPengelola) && profil.timPengelola.length
      ? profil.timPengelola
      : DEFAULT_PROFIL_SEKOLAH.timPengelola
  ));
  let tugasRows = JSON.parse(JSON.stringify(
    Array.isArray(skCfg.tugasTim) && skCfg.tugasTim.length
      ? skCfg.tugasTim
      : DEFAULT_SK_TIM_CONFIG.tugasTim
  ));

  const renderSkModal = () => {
    const timTableRows = timRows
      .map(
        (t, idx) =>
          '<tr>' +
          '<td class="ta-center">' + (idx + 1) + '</td>' +
          '<td><input class="input" data-sk-tim-idx="' + idx + '" data-sk-tim-field="nama" value="' + esc(t.nama || '') + '"></td>' +
          '<td><input class="input" data-sk-tim-idx="' + idx + '" data-sk-tim-field="jabatanDinas" value="' + esc(t.jabatanDinas || '') + '"></td>' +
          '<td><input class="input" data-sk-tim-idx="' + idx + '" data-sk-tim-field="jabatanTim" value="' + esc(t.jabatanTim || '') + '"></td>' +
          '<td><button type="button" class="btn btn-sm btn-danger" data-sk-del-tim="' + idx + '">Hapus</button></td>' +
          '</tr>'
      )
      .join('');

    const tugasListRows = tugasRows
      .map(
        (txt, idx) =>
          '<div style="display:flex; gap:0.45rem; align-items:flex-start; margin-bottom:0.45rem;">' +
          '  <span class="badge badge-blue" style="margin-top:6px;">' + (idx + 1) + '</span>' +
          '  <input class="input" style="flex:1;" data-sk-tugas-idx="' + idx + '" value="' + esc(txt) + '">' +
          '  <button type="button" class="btn btn-sm btn-danger" data-sk-del-tugas="' + idx + '">Hapus</button>' +
          '</div>'
      )
      .join('');

    openModal([
      '<div class="modal-card" style="max-width:960px;">',
      '  <div class="modal-header">',
      '    <div><h2>Edit Dokumen SK Tim Pengelola PIP</h2><small>Ubah nomor SK, konsiderans, diktum keputusan, susunan tim (Lampiran 1), dan uraian tugas.</small></div>',
      '    <button type="button" class="btn btn-sm" id="sk-close">Tutup</button>',
      '  </div>',
      '  <div class="modal-body">',
      '    <div class="field-grid" style="margin-bottom:0.85rem;">',
      '      <div class="field"><label>Nomor SK Tim PIP</label><input class="input" id="sk-no" value="', esc(workingMeta.noSuratTimPip), '"></div>',
      '      <div class="field"><label>Tanggal Penetapan SK</label><input class="input" id="sk-tgl" value="', esc(workingMeta.tglSuratTimPip), '"></div>',
      '      <div class="field"><label>Kepala Sekolah Definitif (TTD SK)</label><input class="input" id="sk-ks" value="', esc(workingMeta.kepalaDefinitif), '"></div>',
      '      <div class="field"><label>NIP Kepala Sekolah Definitif</label><input class="input" id="sk-nip" value="', esc(workingMeta.nipDefinitif), '"></div>',
      '      <div class="field" style="grid-column:1/-1;"><label>Judul / Tentang SK</label><input class="input" id="sk-tentang" value="', esc(workingMeta.tentang), '"></div>',
      '      <div class="field" style="grid-column:1/-1;"><label>Menimbang</label><textarea class="input" id="sk-menimbang" rows="2">', esc(workingMeta.menimbang), '</textarea></div>',
      '      <div class="field" style="grid-column:1/-1;"><label>Mengingat (Dasar Hukum)</label><textarea class="input" id="sk-mengingat" rows="2">', esc(workingMeta.mengingat), '</textarea></div>',
      '      <div class="field" style="grid-column:1/-1;"><label>Memperhatikan</label><input class="input" id="sk-memperhatikan" value="', esc(workingMeta.memperhatikan), '"></div>',
      '    </div>',
      '    <div class="card" style="background:#f8fafc; margin-bottom:0.85rem;">',
      '      <div class="card-title" style="font-size:0.9rem;">Diktum Memutuskan (Gunakan {TAHUN} untuk Tahun Pelajaran otomatis)</div>',
      '      <div class="field-grid">',
      '        <div class="field" style="grid-column:1/-1;"><label>Pertama</label><input class="input" id="sk-d1" value="', esc(workingMeta.diktumPertama), '"></div>',
      '        <div class="field"><label>Kedua</label><input class="input" id="sk-d2" value="', esc(workingMeta.diktumKedua), '"></div>',
      '        <div class="field"><label>Ketiga</label><input class="input" id="sk-d3" value="', esc(workingMeta.diktumKetiga), '"></div>',
      '        <div class="field"><label>Keempat</label><input class="input" id="sk-d4" value="', esc(workingMeta.diktumKeempat), '"></div>',
      '        <div class="field"><label>Kelima</label><input class="input" id="sk-d5" value="', esc(workingMeta.diktumKelima), '"></div>',
      '      </div>',
      '    </div>',
      '    <div class="card" style="margin-bottom:0.85rem;">',
      '      <div class="card-title" style="font-size:0.9rem;">Lampiran 1 &mdash; Susunan Tim Pengelola PIP <button type="button" class="btn btn-sm btn-emerald" id="sk-add-tim">+ Tambah Anggota</button></div>',
      '      <div class="table-wrap">',
      '        <table class="data-table">',
      '          <thead><tr><th>No</th><th>Nama &amp; Gelar</th><th>Jabatan dalam Dinas</th><th>Jabatan dalam Tim</th><th>Aksi</th></tr></thead>',
      '          <tbody>', timTableRows || '<tr><td colspan="5" class="ta-center">Belum ada anggota tim.</td></tr>', '</tbody>',
      '        </table>',
      '      </div>',
      '    </div>',
      '    <div class="card" style="margin-bottom:0;">',
      '      <div class="card-title" style="font-size:0.9rem;">Uraian Tugas Tim Pengelola PIP <button type="button" class="btn btn-sm btn-blue" id="sk-add-tugas">+ Tambah Tugas</button></div>',
      tugasListRows,
      '    </div>',
      '  </div>',
      '  <div class="modal-footer">',
      '    <button type="button" class="btn btn-danger" id="sk-reset-default">Reset ke Bawaan XLSB</button>',
      '    <div class="btn-row">',
      '      <button type="button" class="btn" id="sk-cancel">Batal</button>',
      '      <button type="button" class="btn btn-blue" id="sk-save-preview">Simpan &amp; Pratinjau Cetak</button>',
      '      <button type="button" class="btn btn-emerald" id="sk-save">Simpan Perubahan SK</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join(''));

    const syncInputsToWorking = () => {
      const val = (id) => (document.getElementById(id) ? document.getElementById(id).value : '');
      workingMeta.noSuratTimPip = val('sk-no');
      workingMeta.tglSuratTimPip = val('sk-tgl');
      workingMeta.kepalaDefinitif = val('sk-ks');
      workingMeta.nipDefinitif = val('sk-nip');
      workingMeta.tentang = val('sk-tentang');
      workingMeta.menimbang = val('sk-menimbang');
      workingMeta.mengingat = val('sk-mengingat');
      workingMeta.memperhatikan = val('sk-memperhatikan');
      workingMeta.diktumPertama = val('sk-d1');
      workingMeta.diktumKedua = val('sk-d2');
      workingMeta.diktumKetiga = val('sk-d3');
      workingMeta.diktumKeempat = val('sk-d4');
      workingMeta.diktumKelima = val('sk-d5');
    };

    document.getElementById('sk-close').addEventListener('click', closeModal);
    document.getElementById('sk-cancel').addEventListener('click', closeModal);

    modalRoot.querySelectorAll('[data-sk-tim-idx]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        timRows[Number(inp.dataset.skTimIdx)][inp.dataset.skTimField] = e.target.value;
      });
    });
    modalRoot.querySelectorAll('[data-sk-del-tim]').forEach((b) => {
      b.addEventListener('click', () => {
        syncInputsToWorking();
        timRows.splice(Number(b.dataset.skDelTim), 1);
        renderSkModal();
      });
    });
    document.getElementById('sk-add-tim').addEventListener('click', () => {
      syncInputsToWorking();
      timRows.push({ no: timRows.length + 1, nama: '', jabatanDinas: 'Guru', jabatanTim: 'Anggota' });
      renderSkModal();
    });

    modalRoot.querySelectorAll('[data-sk-tugas-idx]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        tugasRows[Number(inp.dataset.skTugasIdx)] = e.target.value;
      });
    });
    modalRoot.querySelectorAll('[data-sk-del-tugas]').forEach((b) => {
      b.addEventListener('click', () => {
        syncInputsToWorking();
        tugasRows.splice(Number(b.dataset.skDelTugas), 1);
        renderSkModal();
      });
    });
    document.getElementById('sk-add-tugas').addEventListener('click', () => {
      syncInputsToWorking();
      tugasRows.push('');
      renderSkModal();
    });

    document.getElementById('sk-reset-default').addEventListener('click', () => {
      if (!confirm('Kembalikan seluruh isi SK Tim PIP ke naskah bawaan XLSB awal?')) return;
      Object.assign(workingMeta, {
        noSuratTimPip: DEFAULT_PROFIL_SEKOLAH.noSuratTimPip,
        tglSuratTimPip: DEFAULT_PROFIL_SEKOLAH.tglSuratTimPip,
        kepalaDefinitif: DEFAULT_PROFIL_SEKOLAH.kepalaDefinitif,
        nipDefinitif: DEFAULT_PROFIL_SEKOLAH.nipDefinitif,
        tentang: DEFAULT_SK_TIM_CONFIG.tentang,
        menimbang: DEFAULT_SK_TIM_CONFIG.menimbang,
        mengingat: DEFAULT_SK_TIM_CONFIG.mengingat,
        memperhatikan: DEFAULT_SK_TIM_CONFIG.memperhatikan,
        diktumPertama: DEFAULT_SK_TIM_CONFIG.diktumPertama,
        diktumKedua: DEFAULT_SK_TIM_CONFIG.diktumKedua,
        diktumKetiga: DEFAULT_SK_TIM_CONFIG.diktumKetiga,
        diktumKeempat: DEFAULT_SK_TIM_CONFIG.diktumKeempat,
        diktumKelima: DEFAULT_SK_TIM_CONFIG.diktumKelima
      });
      timRows = JSON.parse(JSON.stringify(DEFAULT_PROFIL_SEKOLAH.timPengelola));
      tugasRows = JSON.parse(JSON.stringify(DEFAULT_SK_TIM_CONFIG.tugasTim));
      renderSkModal();
      showToast('Naskah SK Tim dikembalikan ke bawaan awal (klik Simpan untuk menerapkan).');
    });

    const persistSkChanges = async () => {
      syncInputsToWorking();
      const cleanedTim = timRows
        .map((t, i) => ({
          no: i + 1,
          nama: String(t.nama || '').trim(),
          jabatanDinas: String(t.jabatanDinas || '').trim(),
          jabatanTim: String(t.jabatanTim || '').trim()
        }))
        .filter((t) => t.nama);
      const cleanedTugas = tugasRows.map((x) => String(x || '').trim()).filter(Boolean);

      await saveProfil({
        noSuratTimPip: workingMeta.noSuratTimPip.trim(),
        tglSuratTimPip: workingMeta.tglSuratTimPip.trim(),
        kepalaDefinitif: workingMeta.kepalaDefinitif.trim(),
        nipDefinitif: workingMeta.nipDefinitif.trim(),
        timPengelola: cleanedTim,
        skTimConfig: {
          tentang: workingMeta.tentang.trim(),
          menimbang: workingMeta.menimbang.trim(),
          mengingat: workingMeta.mengingat.trim(),
          memperhatikan: workingMeta.memperhatikan.trim(),
          diktumPertama: workingMeta.diktumPertama.trim(),
          diktumKedua: workingMeta.diktumKedua.trim(),
          diktumKetiga: workingMeta.diktumKetiga.trim(),
          diktumKeempat: workingMeta.diktumKeempat.trim(),
          diktumKelima: workingMeta.diktumKelima.trim(),
          tugasTim: cleanedTugas.length ? cleanedTugas : DEFAULT_SK_TIM_CONFIG.tugasTim
        }
      });

      const profNow = getCache().profil || {};
      if (String(profNow.gasWebhookUrl || '').trim()) {
        try {
          await pushPublicProfilToGasCloud(profNow.gasWebhookUrl, profNow.gasToken, profNow);
        } catch {}
      }
    };

    document.getElementById('sk-save').addEventListener('click', async () => {
      await persistSkChanges();
      closeModal();
      showToast('Dokumen SK Tim Pengelola PIP berhasil diperbarui!');
      renderCurrentView();
    });

    document.getElementById('sk-save-preview').addEventListener('click', async () => {
      await persistSkChanges();
      closeModal();
      showToast('SK Tim PIP diperbarui! Membuka Pusat Cetak...');
      openInPrintCenter('sk_tim');
    });
  };

  renderSkModal();
}

function renderDokumenTimView() {
  mainEl.innerHTML = [
    '<div class="page-head"><div><h1>Dokumen Pelengkap XLSB (SK Tim, Cover, Label &amp; Monev)</h1><p>Seluruh arsip administrasi tambahan yang ada di file Excel kini tersedia rapi dan siap cetak.</p></div></div>',
    '<div class="grid-2">',
    '  <div class="card"><div class="card-title">SK Tim Pengelola GNOTA Mandiri &amp; PIP <span class="badge badge-ok">Editabel</span></div><p>Keputusan Kepala Sekolah lengkap dengan Lampiran 1 Susunan Tim dan Uraian Tugas Tim. Kini isi SK &amp; anggota bisa diedit langsung.</p><div class="btn-row"><button class="btn btn-primary" data-open-doc="sk_tim">Buka &amp; Cetak SK Tim</button><button class="btn btn-emerald" id="btn-edit-sk-tim">Edit Isi SK Tim PIP</button></div></div>',
    '  <div class="card"><div class="card-title">Cover Laporan &amp; Label Map Dokumen</div><p>Sampul depan bundel dokumen PIP beserta 5 label ordner siap tempel.</p><button class="btn btn-primary" data-open-doc="cover_label">Buka &amp; Cetak Cover + Label</button></div>',
    '  <div class="card"><div class="card-title">Instrumen Monitoring &amp; Evaluasi (Monev)</div><p>Formulir evaluasi tingkat satuan pendidikan beserta ringkasan larangan Temuan Tim PIP Pusat.</p><button class="btn btn-primary" data-open-doc="instrumen_monev">Buka &amp; Cetak Instrumen Monev</button></div>',
    '  <div class="card"><div class="card-title">Daftar Penerima PIP Kolektif 55 Anak</div><p>Rekap seluruh penerima PIP dengan catatan batas aktivasi &amp; kelengkapan berkas rangkap 2.</p><button class="btn btn-primary" data-open-doc="daftar_penerima_kolektif">Buka &amp; Cetak Daftar Kolektif</button></div>',
    '</div>'
  ].join('');

  mainEl.querySelectorAll('[data-open-doc]').forEach((b) => {
    b.addEventListener('click', () => openInPrintCenter(b.dataset.openDoc));
  });
  const editSkBtn = document.getElementById('btn-edit-sk-tim');
  if (editSkBtn) editSkBtn.addEventListener('click', () => openSkTimEditorModal());
}

// =========================================================================
// TAB: IMPOR XLSB, EKSPOR & MULTI-DEVICE SYNC
// =========================================================================

async function handleDownloadBackupFile(format = 'zip', triggerBtn = null) {
  const payload = buildFullBackupJson();
  const dateTag = new Date().toISOString().slice(0, 10);
  if (format === 'json') {
    downloadJsonFile(payload, `Backup-SIM-PIP-${dateTag}.json`);
    showToast('Backup JSON lengkap berhasil diunduh.');
    return;
  }
  const origText = triggerBtn ? triggerBtn.textContent : '';
  try {
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = 'Membuat ZIP...';
    }
    const res = await exportBackupZipFile(payload, `Backup-SIM-PIP-${dateTag}.zip`);
    const sizeKb = Math.max(1, Math.round((res.sizeBytes || 0) / 1024));
    showToast(`Backup ZIP berhasil diunduh (${sizeKb} KB, ${res.mediaCount} foto/aset media).`);
  } catch (err) {
    showToast('Gagal membuat backup ZIP: ' + err.message, true);
  } finally {
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = origText;
    }
  }
}

async function handleRestoreBackupArchive(file, mode = 'merge', onSuccess) {
  const payload = await readBackupArchiveFile(file);
  const isStudentPkg = payload.packageType === 'STUDENT_SYNC' && payload.student;
  const exportTime = payload.exportedAt ? payload.exportedAt.slice(0, 19).replace('T', ' ') : '-';
  const summaryLines = isStudentPkg
    ? [
        `File: ${file.name}`,
        `Jenis: Paket 1 Siswa (${payload.student.namaPd || '-'})`,
        `Tanggal Ekspor: ${exportTime}`
      ]
    : [
        `File: ${file.name}`,
        `Isi Backup: ${(payload.penerima || []).length} Penerima PIP, ${(payload.nominasi || []).length} Nominasi, ${(payload.berkas || []).length} Berkas/Foto, ${(payload.agenda || []).length} Agenda`,
        `Tanggal Ekspor: ${exportTime}`,
        `Mode Restore: ${mode === 'replace' ? 'Pulihkan Penuh (MENIMPA data lokal saat ini)' : 'Gabung Cerdas (Smart Merge)'}`
      ];
  if (!confirm(summaryLines.join('\n') + '\n\nLanjutkan proses Restore sekarang?')) {
    return { cancelled: true };
  }
  const res = await importBackupJson(payload, mode);
  applyBrandLogosToShell();
  mountPipWhatsappWidget();
  showToast(`Restore (${res.mode}) berhasil: ${res.count} entri diproses.`);
  if (onSuccess) onSuccess(res);
  return res;
}

function renderSyncView() {
  const prev = state.importPreview;
  const cache = getCache();
  const berkasFilled = Array.from(cache.berkasMap.values()).filter((b) =>
    ['fotoPegangUang', 'fotoStruk', 'fotoNota', 'fotoBarang', 'ktpBapak', 'ktpIbu', 'kartuKeluarga', 'aktaLahir', 'ttdWali'].some((k) => Boolean(b[k]))
  ).length;
  const previewHtml = prev
    ? [
        '<div class="alert alert-ok" style="margin-top:0.8rem;">',
        '  <strong>File terdeteksi:</strong> ', esc(prev.fileName), '<br>',
        '  <div class="field-grid" style="margin-top:0.5rem;">',
        '    <div class="field"><label>Pilih Sheet Sumber Data</label><select class="input" id="imp-sheet">',
        prev.sheetNames.map((n) => '<option value="' + esc(n) + '"' + (n === prev.selectedSheet ? ' selected' : '') + '>' + esc(n) + '</option>').join(''),
        '    </select></div>',
        '    <div class="field"><label>Masukkan Ke Tabel</label><select class="input" id="imp-target">',
        '      <option value="penerima">Data Penerima PIP Aktif</option>',
        '      <option value="nominasi">Data SK Nominasi Aktivasi</option>',
        '    </select></div>',
        '    <div class="field"><label>Mode Impor</label><select class="input" id="imp-mode">',
        '      <option value="merge">Gabung / Update Data</option>',
        '      <option value="replace">Ganti Semua Daftar Tabel Ini</option>',
        '    </select></div>',
        '  </div>',
        '  <div class="btn-row" style="margin-top:0.65rem;"><button class="btn btn-emerald" id="btn-commit-import">Impor Data Sekarang</button></div>',
        '</div>'
      ].join('')
    : '';

  const masterMeta = getMasterSyncMeta();
  const hasGasUrl = Boolean(String(cache.profil?.gasWebhookUrl || '').trim());
  const masterCardHtml = [
    '<div class="card" style="margin-bottom:1rem; border-left:4px solid #14b8a6;">',
    '  <div class="card-title">0. Sinkron 2 Arah Cloud Master (28. LAPORAN PIP &harr; SIM Sekolah Pro)</div>',
    '  <div class="btn-row" style="margin-bottom:0.55rem;">',
    hasGasUrl ? '    <span class="badge badge-ok">GAS Terhubung</span>' : '    <span class="badge badge-warn">URL GAS Belum Diisi</span>',
    '    <span class="badge badge-blue">Cloud Rev #' + masterMeta.rev + '</span>',
    masterMeta.localDirty ? '    <span class="badge badge-warn">Ada Perubahan Lokal Belum Terkirim</span>' : '',
    '  </div>',
    '  <p style="font-size:0.83rem; color:var(--slate); margin-top:0;">Setiap perubahan <strong>Penerima PIP, SK Nominasi, Alih Wali, Penggunaan Dana, &amp; Agenda</strong> otomatis saling sinkron 2 arah lewat Google Sheets privat sekolah Anda &mdash; <strong>tanpa</strong> mempublikasikan data siswa ke GitHub publik.</p>',
    '  <div class="btn-row">',
    '    <button type="button" class="btn btn-emerald" id="btn-sync-master-2way">Sinkron 2 Arah Sekarang</button>',
    '    <button type="button" class="btn btn-sm btn-blue" id="btn-sync-master-pull">Tarik dari Cloud</button>',
    '    <button type="button" class="btn btn-sm" id="btn-sync-master-push">Dorong ke Cloud</button>',
    '    <button type="button" class="btn btn-sm" id="btn-copy-setup-link">Salin Link Setup Tim PIP</button>',
    '  </div>',
    '</div>'
  ].join('');

  mainEl.innerHTML = [
    '<div class="page-head"><div><h1>Impor Excel (.xlsb / .xlsx), Backup (.json / .zip) &amp; Restore Multi-Device</h1><p>Perbarui data langsung dari file SIPINTAR, sinkron 2 arah via Cloud GAS, cadangkan database beserta foto ke JSON/ZIP, dan pulihkan antar perangkat.</p></div></div>',
    masterCardHtml,
    '<div class="grid-2">',
    '  <div class="card">',
    '    <div class="card-title">1. Impor Data dari File Excel (.xlsb / .xlsx / .csv)</div>',
    '    <p style="font-size:0.86rem; color:var(--slate);">Mendukung file <code>.xlsb</code> aplikasi lama maupun file unduhan langsung dari aplikasi <strong>SIPINTAR</strong> Kemendikbud.</p>',
    '    <label class="btn btn-primary" style="cursor:pointer;">Pilih File .xlsb / .xlsx<input type="file" id="inp-import-excel" accept=".xlsb,.xlsx,.xls,.csv" class="hidden"></label>',
    previewHtml,
    '  </div>',

    '  <div class="card">',
    '    <div class="card-title">2. Backup &amp; Restore Database (Pilihan: .json &amp; .zip)</div>',
    '    <div class="btn-row" style="margin-bottom:0.65rem;">',
    '      <span class="badge badge-blue">', cache.penerima.length, ' Penerima</span>',
    '      <span class="badge badge-ok">', cache.nominasi.length, ' Nominasi</span>',
    '      <span class="badge badge-warn">', berkasFilled, ' Siswa Berfoto/TTD</span>',
    '      <span class="badge badge-blue">', (cache.agendaList || []).length, ' Agenda</span>',
    '    </div>',
    '    <div style="background:#f8fafc; border:1px solid var(--border-soft); border-radius:10px; padding:0.75rem; margin-bottom:0.85rem;">',
    '      <strong style="font-size:0.86rem; color:var(--navy); display:block; margin-bottom:0.45rem;">A. Backup File (Unduh Cadangan Data + Foto)</strong>',
    '      <div class="field" style="margin-bottom:0.55rem;">',
    '        <label>Pilih Format File Backup</label>',
    '        <select class="input" id="backup-format">',
    '          <option value="zip">ZIP (.zip) &mdash; Arsip Terkompresi Hemat Penyimpanan (JSON + Folder Foto/TTD)</option>',
    '          <option value="json">JSON (.json) &mdash; File Tunggal Teks Portabel Standar</option>',
    '        </select>',
    '      </div>',
    '      <div class="btn-row">',
    '        <button class="btn btn-emerald" id="btn-export-backup">Unduh File Backup</button>',
    '        <button class="btn btn-sm" id="btn-export-backup-json">Cepat .JSON</button>',
    '        <button class="btn btn-sm btn-blue" id="btn-export-backup-zip">Cepat .ZIP</button>',
    '      </div>',
    '      <div class="btn-row" style="margin-top:0.55rem;">',
    '        <button class="btn btn-sm" id="btn-export-xlsx-sync">Unduh Rekap Excel (.xlsx)</button>',
    '        <button class="btn btn-sm" id="btn-copy-agenda-seed" title="Salin JSON agenda untuk ditanam permanen di DEFAULT_AGENDA_PIP src/seed-data.js">Salin Agenda (Static GitHub)</button>',
    '      </div>',
    '    </div>',
    '    <div style="background:#f8fafc; border:1px solid var(--border-soft); border-radius:10px; padding:0.75rem;">',
    '      <strong style="font-size:0.86rem; color:var(--navy); display:block; margin-bottom:0.45rem;">B. Restore / Pulihkan dari File (.json atau .zip)</strong>',
    '      <div class="field" style="margin-bottom:0.6rem;">',
    '        <label>Mode Saat Restore File Backup / Paket Siswa</label>',
    '        <select class="input" id="sync-mode">',
    '          <option value="merge">Gabung Cerdas (Smart Merge &mdash; gabungkan foto/data dari HP atau backup tanpa menghapus data lain)</option>',
    '          <option value="replace">Pulihkan Penuh (Replace &mdash; timpa seluruh database lokal dengan isi file backup)</option>',
    '        </select>',
    '      </div>',
    '      <label class="btn btn-blue" style="cursor:pointer;">Pilih File Restore (.json / .zip)<input type="file" id="inp-import-json" accept=".json,.zip" class="hidden"></label>',
    '      <small style="display:block; color:var(--muted); margin-top:0.4rem;">Format <code>.json</code> dan <code>.zip</code> dideteksi otomatis.</small>',
    '    </div>',
    '  </div>',
    '</div>',

    '<div class="card">',
    '  <div class="card-title">Reset ke Data Bawaan XLSB Awal</div>',
    '  <p style="font-size:0.85rem; color:var(--slate);">Kembalikan 55 penerima PIP, 21 SK Nominasi, dan 12 data Alih Wali ke kondisi awal. <strong>Perhatian:</strong> foto &amp; isian penggunaan dana yang belum dibackup akan terhapus.</p>',
    '  <button class="btn btn-danger" id="btn-reset-seed">Reset Data Awal SMPN 1 Gondang</button>',
    '</div>'
  ].join('');

  document.getElementById('btn-sync-master-2way')?.addEventListener('click', (e) => {
    runManualTwoWayMasterSync(e.currentTarget);
  });
  document.getElementById('btn-sync-master-pull')?.addEventListener('click', async () => {
    const prof = getCache().profil || {};
    try {
      const res = await pullMasterSnapshotFromGasCloud(prof.gasWebhookUrl, prof.gasToken, getSessionAdminPin(), { force: true });
      if (!res.ok) throw new Error(res.error || 'Gagal menarik data.');
      if (res.emptyRemote) return showToast('Cloud Master masih kosong. Klik "Dorong ke Cloud" dari 28. LAPORAN PIP dulu.', true);
      syncPublicPipNotifsBridge(getCache());
      refreshWhatsappNotifications();
      showToast(`Tarik penuh sukses (Rev #${res.rev}): ${getCache().penerima.length} siswa aktif.`);
      renderSyncView();
    } catch (err) {
      showToast(err.message, true);
    }
  });
  document.getElementById('btn-sync-master-push')?.addEventListener('click', async () => {
    const prof = getCache().profil || {};
    try {
      const res = await pushMasterSnapshotToGasCloud(prof.gasWebhookUrl, prof.gasToken, getSessionAdminPin(), 'Tim PIP');
      if (!res.ok) throw new Error(res.error || 'Gagal mendorong data.');
      showToast(`Data master berhasil dikirim ke Cloud (Rev #${res.rev})!`);
      renderSyncView();
    } catch (err) {
      showToast(err.message, true);
    }
  });
  document.getElementById('btn-copy-setup-link')?.addEventListener('click', async () => {
    const link = buildPipTeamSetupUrl();
    if (!link) return showToast('URL GAS belum diisi di menu Pengaturan.', true);
    try {
      await navigator.clipboard.writeText(link);
      showToast('Link Setup Tim PIP disalin! Buka link tersebut di perangkat / aplikasi satunya.');
    } catch {
      window.prompt('Salin Link Setup Tim PIP berikut:', link);
    }
  });

  document.getElementById('inp-import-excel').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const info = await inspectSpreadsheetFile(file);
      const preferred = info.sheetNames.find((n) => /2026-55|nom|full|pip/i.test(n)) || info.sheetNames[0];
      state.importPreview = { ...info, selectedSheet: preferred };
      renderSyncView();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  if (prev) {
    document.getElementById('imp-sheet').addEventListener('change', (e) => {
      state.importPreview.selectedSheet = e.target.value;
    });
    document.getElementById('btn-commit-import').addEventListener('click', async () => {
      try {
        const target = document.getElementById('imp-target').value;
        const mode = document.getElementById('imp-mode').value;
        const rows = parseSheetToStudentRows(prev.workbook, prev.selectedSheet);
        if (!rows.length) throw new Error('Tidak ada baris siswa terbaca pada sheet tersebut.');
        const count =
          target === 'nominasi'
            ? mode === 'replace'
              ? await replaceNominasiBulk(rows)
              : await mergeNominasiBulk(rows)
            : mode === 'replace'
            ? await replacePenerimaBulk(rows)
            : await mergePenerimaBulk(rows);
        state.importPreview = null;
        showToast(`Berhasil mengimpor ${count} siswa (${mode === 'replace' ? 'Ganti Semua' : 'Gabung/Update'}) dari "${prev.selectedSheet}".`);
        setActiveTab(target === 'nominasi' ? 'nominasi' : 'siswa');
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  document.getElementById('btn-export-backup').addEventListener('click', (e) => {
    const fmt = document.getElementById('backup-format')?.value || 'zip';
    handleDownloadBackupFile(fmt, e.currentTarget);
  });
  document.getElementById('btn-export-backup-json').addEventListener('click', (e) => {
    handleDownloadBackupFile('json', e.currentTarget);
  });
  document.getElementById('btn-export-backup-zip').addEventListener('click', (e) => {
    handleDownloadBackupFile('zip', e.currentTarget);
  });
  document.getElementById('btn-copy-agenda-seed').addEventListener('click', async () => {
    const agendas = getAllAgendas();
    const snippet = 'export const DEFAULT_AGENDA_PIP = ' + JSON.stringify(agendas, null, 2) + ';';
    try {
      await navigator.clipboard.writeText(snippet);
      showToast('Kode DEFAULT_AGENDA_PIP (' + agendas.length + ' agenda) disalin! Tempel ke src/seed-data.js lalu jalankan Sync-Folder-GitHub.bat.');
    } catch {
      window.prompt('Salin kode DEFAULT_AGENDA_PIP berikut ke src/seed-data.js:', snippet);
    }
  });
  document.getElementById('btn-export-xlsx-sync').addEventListener('click', handleExportExcel);

  document.getElementById('inp-import-json').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const mode = document.getElementById('sync-mode').value;
      await handleRestoreBackupArchive(file, mode, () => renderSyncView());
    } catch (err) {
      showToast(err.message, true);
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('btn-reset-seed').addEventListener('click', async () => {
    if (confirm('Yakin reset database ke 55 siswa bawaan awal? Pastikan sudah Backup JSON atau ZIP jika ada foto penting.')) {
      await resetAllToDefaultSeed();
      applyBrandLogosToShell();
      mountPipWhatsappWidget();
      showToast('Database dikembalikan ke data awal XLSB.');
      setActiveTab('dashboard');
    }
  });
}

// =========================================================================
// TAB: PORTAL LAPOR MANDIRI SISWA / ORANG TUA (JALUR A WA/PDF + JALUR B CLOUD)
// =========================================================================

function syncPortalDraftToDbQuietly(student, usage, berkas) {
  if (!student || !usage || !berkas) return Promise.resolve();
  const tasks = [saveUsage(usage), saveBerkas(berkas)];
  if (usage.noHpWali && usage.noHpWali !== student.noHpOrtu) {
    student.noHpOrtu = usage.noHpWali;
    tasks.push(saveStudent({ id: student.id, noHpOrtu: usage.noHpWali }));
  }
  return Promise.all(tasks);
}

function renderPortalSiswaView() {
  const cache = getCache();
  const profil = cache.profil || {};
  const ps = state.portalState;
  const student = ps.verifiedStudentId ? cache.penerima.find((s) => s.id === ps.verifiedStudentId) : null;
  const isStudentMode = document.body.classList.contains('portal-student-mode');

  if (ps.verifiedStudentId && !student) {
    ps.verifiedStudentId = null;
    ps.subStep = 1;
  }

  const headerModeBtn = '';

  const stepsHtml = [
    '<div class="wizard-steps">',
    '  <div class="wizard-step ', ps.subStep === 1 ? 'active' : student ? 'done' : '', '" data-pstep="1"><strong>1. Verifikasi</strong><span>NISN &amp; Tgl Lahir</span></div>',
    '  <div class="wizard-step ', ps.subStep === 2 ? 'active' : student && ps.subStep > 2 ? 'done' : '', '" data-pstep="2"><strong>2. Penggunaan Dana</strong><span>Rincian Belanja</span></div>',
    '  <div class="wizard-step ', ps.subStep === 3 ? 'active' : student && ps.subStep > 3 ? 'done' : '', '" data-pstep="3"><strong>3. Foto &amp; Berkas</strong><span>4 Foto + KTP/KK/Akta</span></div>',
    '  <div class="wizard-step ', ps.subStep === 4 ? 'active' : '', '" data-pstep="4"><strong>4. Kirim Laporan</strong><span>Online / WA / PDF</span></div>',
    '</div>'
  ].join('');

  let stepBodyHtml = '';

  if (!student || ps.subStep === 1) {
    stepBodyHtml = [
      '<div class="card">',
      '  <div class="card-title">Langkah 1 &mdash; Verifikasi Identitas Penerima PIP</div>',
      '  <p style="font-size:0.88rem; color:var(--slate); margin-top:0;">Masukkan <strong>NISN</strong> dan <strong>Tanggal Lahir</strong> ananda untuk membuka formulir laporan milik sendiri (data teman sekelas otomatis tersembunyi).</p>',
      ps.verifyError ? '<div class="alert alert-danger" style="margin-bottom:0.75rem;">' + esc(ps.verifyError) + '</div>' : '',
      '  <form id="portal-verify-form">',
      '    <div class="field-grid">',
      '      <div class="field"><label>NISN Siswa (10 Digit)</label><input class="input" id="portal-nisn" inputmode="numeric" placeholder="contoh: 0112345678" value="', esc(ps.nisnInput), '" required></div>',
      '      <div class="field"><label>Tanggal Lahir Siswa</label><input class="input" id="portal-dob" type="date" value="', esc(ps.dobInput), '" required></div>',
      '    </div>',
      '    <div class="btn-row" style="margin-top:0.85rem;">',
      '      <button type="submit" class="btn btn-emerald">Verifikasi &amp; Buka Formulir Saya</button>',
      '      <button type="button" class="btn" id="portal-open-guide-1">Lihat Petunjuk Lengkap</button>',
      '    </div>',
      '  </form>',
      '</div>'
    ].join('');
  } else {
    if (!ps.draftUsage || ps.draftUsage.siswaId !== student.id) {
      ps.draftUsage = JSON.parse(JSON.stringify(cache.penggunaanMap.get(student.id) || createDefaultUsage(student)));
    }
    if (!ps.draftBerkas || ps.draftBerkas.siswaId !== student.id) {
      ps.draftBerkas = JSON.parse(JSON.stringify(cache.berkasMap.get(student.id) || createDefaultBerkas(student.id)));
    }
    const u = ps.draftUsage;
    const b = ps.draftBerkas;
    const val = validatePenggunaanDana(u, b, student);
    const fotoKeys = ['fotoPegangUang', 'fotoStruk', 'fotoNota', 'fotoBarang'];
    const docKeys = ['ktpBapak', 'ktpIbu', 'kartuKeluarga', 'aktaLahir'];
    const fotoCount = fotoKeys.filter((k) => Boolean(b[k])).length;
    const docCount = docKeys.filter((k) => Boolean(b[k])).length;

    const studentCard = [
      '<div class="card" style="background:linear-gradient(135deg,#f8fafc,#eef2ff); border-color:#cbd5e1;">',
      '  <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.75rem;">',
      '    <div>',
      '      <div style="font-size:0.78rem; color:var(--slate); font-weight:700;">PENERIMA PIP TERVERIFIKASI</div>',
      '      <div style="font-size:1.12rem; font-weight:800; color:var(--navy);">', esc(student.namaPd), ' &mdash; Kelas ', esc(student.rombel), '</div>',
      '      <div style="font-size:0.84rem; color:var(--slate);">NISN: <strong>', esc(student.nisn), '</strong> &bull; Rekening: <strong>', esc(student.noRekening), '</strong> &bull; Dana: <strong>', formatRupiah(student.nominal), '</strong></div>',
      '    </div>',
      '    <button type="button" class="btn btn-sm btn-danger" id="portal-btn-logout">Ganti Siswa / Keluar</button>',
      '  </div>',
      '</div>'
    ].join('');

    const validationBanner =
      val.errors.length || val.warnings.length
        ? [
            '<div class="alert ', val.errors.length ? 'alert-danger' : 'alert-warn', '">',
            '  <strong>Catatan Pemeriksaan Kelengkapan Laporan:</strong>',
            '  <ul style="margin:4px 0 0 18px;">',
            ...val.errors.map((errMsg) => '<li>' + esc(errMsg) + '</li>'),
            ...val.warnings.map((warnMsg) => '<li>' + esc(warnMsg) + '</li>'),
            '  </ul>',
            '</div>'
          ].join('')
        : '<div class="alert alert-ok">Rincian dana dan kelengkapan sesuai aturan PIP &amp; bebas temuan Monev.</div>';

    if (ps.subStep === 2) {
      const itemsRows = (u.items || [])
        .map(
          (it, idx) =>
            '<tr>' +
            '<td class="ta-center">' + (idx + 2) + '</td>' +
            '<td><input class="input" data-p-idx="' + idx + '" data-p-field="tanggal" placeholder="tgl/bln/2026" value="' + esc(it.tanggal) + '"></td>' +
            '<td><input class="input" data-p-idx="' + idx + '" data-p-field="uraian" placeholder="mis. Sepatu sekolah / Tas / Seragam" value="' + esc(it.uraian) + '"></td>' +
            '<td><input class="input" type="number" min="0" step="1000" data-p-idx="' + idx + '" data-p-field="jumlah" value="' + esc(it.jumlah) + '"></td>' +
            '<td class="ta-center"><label><input type="checkbox" data-p-idx="' + idx + '" data-p-field="adaNota"' + (it.adaNota !== false ? ' checked' : '') + '> Nota</label></td>' +
            '<td><button type="button" class="btn btn-sm btn-danger" data-p-del="' + idx + '">Hapus</button></td>' +
            '</tr>'
        )
        .join('');

      stepBodyHtml = [
        studentCard,
        '<div class="card">',
        '  <div class="card-title">Langkah 2 &mdash; Isi Rincian Penggunaan Dana PIP</div>',
        validationBanner,
        '  <div class="field-grid" style="margin:0.75rem 0;">',
        '    <div class="field"><label>Tanggal Pencairan di Bank</label><input class="input" id="p-tgl-cair" placeholder="mis. 15 Mei 2026" value="', esc(u.tanggalCairAktual), '"></div>',
        '    <div class="field"><label>Uang Saku Harian (Maks Rp 200.000)</label><input class="input" id="p-saku" type="number" min="0" max="200000" step="5000" value="', esc(u.uangSaku), '"></div>',
        '    <div class="field"><label>Nama Orang Tua / Wali Penandatangan</label><input class="input" id="p-wali" value="', esc(u.namaWaliPenandatangan), '"></div>',
        '    <div class="field"><label>No. HP / WhatsApp Orang Tua</label><input class="input" id="p-hp" inputmode="tel" placeholder="08xxxxxxxxxx" value="', esc(u.noHpWali), '"></div>',
        '    <div class="field"><label>Tanggal Laporan</label><input class="input" id="p-tgl-lap" value="', esc(u.tanggalLaporan), '"></div>',
        '    <div class="field"><label>Status Struk Penarikan Bank</label><select class="input" id="p-struk"><option value="Ada"', u.statusStruk === 'Ada' ? ' selected' : '', '>Ada</option><option value="Tidak Ada / Hilang"', u.statusStruk !== 'Ada' ? ' selected' : '', '>Tidak Ada / Hilang</option></select></div>',
        '  </div>',
        '  <div class="card-title">Daftar Belanja Kebutuhan Sekolah <button type="button" class="btn btn-sm btn-emerald" id="p-btn-add-item">+ Tambah Baris Belanja</button></div>',
        '  <div class="table-wrap">',
        '    <table class="data-table">',
        '      <thead><tr><th>No</th><th>Tanggal</th><th>Uraian Pembelian</th><th>Jumlah (Rp)</th><th>Bukti Nota</th><th>Aksi</th></tr></thead>',
        '      <tbody>',
        '        <tr style="background:#f8fafc;"><td class="ta-center">1</td><td>', esc(u.tanggalCairAktual || '-'), '</td><td>Uang saku Harian (maksimal Rp 200.000,00)</td><td class="fw-bold">', formatRupiah(u.uangSaku), '</td><td class="ta-center">-</td><td>Otomatis</td></tr>',
        itemsRows,
        '      </tbody>',
        '    </table>',
        '  </div>',
        '  <div class="stats-grid" style="margin-top:0.85rem;">',
        '    <div class="stat-card"><div class="stat-label">Dana Cair PIP</div><div class="stat-val">', formatRupiah(val.totals.cair), '</div></div>',
        '    <div class="stat-card"><div class="stat-label">Total Belanja + Saku</div><div class="stat-val">', formatRupiah(val.totals.totalPengeluaran), '</div></div>',
        '    <div class="stat-card"><div class="stat-label">Sisa Saldo</div><div class="stat-val">', formatRupiah(val.totals.sisaSaldo), '</div></div>',
        '  </div>',
        '  <div class="btn-row" style="margin-top:1rem; justify-content:flex-end;">',
        '    <button type="button" class="btn btn-emerald" id="portal-to-step-3">Simpan &amp; Lanjut ke Unggah Foto &rarr;</button>',
        '  </div>',
        '</div>'
      ].join('');
    } else if (ps.subStep === 3) {
      const renderPortalSlotGrid = (slots) =>
        [
          '<div class="upload-grid">',
          slots
            .map((sl) => {
              const img = b[sl.key];
              return (
                '<div class="upload-card">' +
                '  <div class="upload-card-title">' + esc(sl.title) + '</div>' +
                '  <div class="upload-preview">' + (img ? '<img src="' + img + '" alt="preview">' : '<span>Belum ada foto</span>') + '</div>' +
                '  <div class="photo-precision-hint">Wajib: fokus jelas, utuh &amp; tidak miring.</div>' +
                '  <div class="btn-row">' +
                '    <label class="btn btn-sm btn-primary" style="cursor:pointer;">Pilih dari Galeri<input type="file" accept="image/*" class="file-input-sr" data-p-upload="' + sl.key + '"></label>' +
                '    <label class="btn btn-sm" style="cursor:pointer;">Kamera<input type="file" accept="image/*" capture="environment" class="file-input-sr" data-p-upload="' + sl.key + '"></label>' +
                (img ? '<button type="button" class="btn btn-sm" data-p-rotate="' + sl.key + '">Putar 90&deg;</button><button type="button" class="btn btn-sm btn-danger" data-p-clear="' + sl.key + '">Hapus</button>' : '') +
                '  </div>' +
                '</div>'
              );
            })
            .join(''),
          '</div>'
        ].join('');

      const reportPhotoSlots = [
        { key: 'fotoPegangUang', title: '1. Foto Anak Pegang Uang + ATM/Tabungan' },
        { key: 'fotoStruk', title: '2. Foto Struk / Bukti Penarikan Bank' },
        { key: 'fotoNota', title: '3. Foto Nota / Kuitansi Pembelian' },
        { key: 'fotoBarang', title: '4. Foto Barang / Seragam / Sepatu' }
      ];
      const docPhotoSlots = [
        { key: 'ktpBapak', title: '1A. Foto / Scan KTP Bapak' },
        { key: 'ktpIbu', title: '1B. Foto / Scan KTP Ibu' },
        { key: 'kartuKeluarga', title: '2. Foto / Scan Kartu Keluarga (KK)' },
        { key: 'aktaLahir', title: '3. Foto / Scan Akta Lahir Anak' }
      ];

      stepBodyHtml = [
        studentCard,
        '<div class="card">',
        '  <div class="card-title">Langkah 3 &mdash; Foto Laporan (', fotoCount, '/4), Berkas Pendukung (', docCount, '/4) &amp; TTD Wali</div>',
        '  <div class="photo-rule-box">',
        '    <strong>SYARAT WAJIB FOTO LAPORAN &amp; BERKAS PIP:</strong><br>',
        '    Seluruh foto yang diunggah siswa/orang tua <strong>WAJIB FOKUS (tidak blur/buram), PRESISI (seluruh dokumen terlihat utuh dan tidak terpotong), serta TIDAK MIRING (posisi kamera tegak lurus sejajar dokumen)</strong> dengan pencahayaan terang agar langsung sah tercetak pada dokumen laporan.',
        '  </div>',
        '  <h3 style="margin:0.5rem 0; font-size:0.95rem; color:var(--navy);">A. 4 Foto Wajib Bukti Penggunaan Dana PIP</h3>',
        renderPortalSlotGrid(reportPhotoSlots),
        '  <h3 style="margin:1.1rem 0 0.5rem; font-size:0.95rem; color:var(--navy);">B. Berkas Pendukung (Melekat di Bawah Form)</h3>',
        '  <div class="field" style="max-width:440px; margin-bottom:0.75rem;">',
        '    <label>Susunan Cetak KTP, KK &amp; Akta Lahir</label>',
        '    <select class="input" id="p-b-mode">',
        '      <option value="satuhalaman"', b.modeBerkas !== 'terpisah' ? ' selected' : '', '>1 Halaman Gabung (KTP Bapak-Ibu + KK + Akta)</option>',
        '      <option value="terpisah"', b.modeBerkas === 'terpisah' ? ' selected' : '', '>Terpisah Per Halaman Besar</option>',
        '    </select>',
        '  </div>',
        renderPortalSlotGrid(docPhotoSlots),
        '  <h3 style="margin:1.1rem 0 0.5rem; font-size:0.95rem; color:var(--navy);">C. Tanda Tangan Orang Tua / Wali Murid (Melekat pada Lampiran Pembukuan)</h3>',
        '  <div class="card" style="background:#f8fafc; margin-bottom:0;">',
        '    <div style="display:flex; flex-wrap:wrap; align-items:center; gap:0.85rem;">',
        '      <div class="brand-asset-preview" style="width:210px; height:86px;">',
        b.ttdWali ? '<img src="' + b.ttdWali + '" alt="Tanda Tangan Wali Murid">' : '<span style="font-size:0.78rem; color:var(--muted);">Belum ada TTD Wali Murid</span>',
        '      </div>',
        '      <div class="btn-row">',
        '        <button type="button" class="btn btn-sm btn-emerald" id="p-draw-ttd-wali">Tanda Tangan di Layar HP</button>',
        '        <label class="btn btn-sm btn-primary" style="cursor:pointer;">Unggah Foto TTD Kertas Putih<input type="file" accept="image/*" class="file-input-sr" id="p-upload-ttd-wali"></label>',
        b.ttdWali ? '<button type="button" class="btn btn-sm btn-danger" id="p-clear-ttd-wali">Hapus TTD</button>' : '',
        '      </div>',
        '    </div>',
        '  </div>',
        '  <div class="btn-row" style="margin-top:1rem; justify-content:space-between;">',
        '    <button type="button" class="btn" id="portal-back-step-2">&larr; Kembali ke Rincian Dana</button>',
        '    <button type="button" class="btn btn-emerald" id="portal-to-step-4">Simpan &amp; Lanjut ke Pengiriman &rarr;</button>',
        '  </div>',
        '</div>'
      ].join('');
    } else {
      const hasGasCloud = Boolean(String(profil.gasWebhookUrl || '').trim());
      const teamContacts = getTeamWaContacts(profil);
      const cloudStatusHtml = ps.lastCloudResult
        ? '<div class="alert alert-ok" style="margin-top:0.65rem;"><strong>Terkirim Online ke Server Sekolah!</strong> ' + esc(ps.lastCloudResult.message || 'Data tersimpan di Google Drive &amp; Sheets sekolah.') + '</div>'
        : '';

      stepBodyHtml = [
        studentCard,
        '<div class="card">',
        '  <div class="card-title">Langkah 4 &mdash; Kirim Laporan ke Sekolah &amp; Unduh Bukti PDF</div>',
        validationBanner,
        '  <div class="stats-grid" style="margin:0.75rem 0;">',
        '    <div class="stat-card"><div class="stat-label">Foto Laporan Terisi</div><div class="stat-val">', fotoCount, ' / 4</div></div>',
        '    <div class="stat-card"><div class="stat-label">Berkas (KTP/KK/Akta)</div><div class="stat-val">', docCount, ' / 4</div></div>',
        '    <div class="stat-card"><div class="stat-label">Tanda Tangan Wali</div><div class="stat-val">', b.ttdWali ? 'Siap Cetak' : 'Belum Diisi', '</div></div>',
        '    <div class="stat-card"><div class="stat-label">Total Belanja Tercatat</div><div class="stat-val">', formatRupiah(val.totals.totalPengeluaran), '</div></div>',
        '  </div>',
        '  <div class="grid-2" style="margin-top:0.75rem;">',
        '    <div class="card" style="margin:0; background:#f8fafc;">',
        '      <div class="card-title">Opsi A &mdash; Kirim Paket via WhatsApp Petugas</div>',
        '      <p style="font-size:0.84rem; color:var(--slate); margin-top:0;">Menghasilkan paket data + seluruh foto (<code>.json</code>) untuk dikirim langsung ke WhatsApp petugas PIP sekolah. Di HP Android/iOS, file otomatis dibagikan atau terunduh lalu WhatsApp terbuka.</p>',
        '      <div class="btn-row">',
        teamContacts
          .map((c) => '<button type="button" class="btn btn-emerald" data-wa-officer="' + esc(c.nama) + '" data-wa-phone="' + esc(c.wa || '') + '">Kirim ke ' + esc(c.nama) + '</button>')
          .join(''),
        '      </div>',
        '    </div>',
        '    <div class="card" style="margin:0; background:#f8fafc;">',
        '      <div class="card-title">Opsi B &mdash; Kirim Langsung Online (Cloud Sekolah)</div>',
        hasGasCloud
          ? '<p style="font-size:0.84rem; color:var(--slate); margin-top:0;">Mode Cloud Google Apps Script aktif! Tekan tombol di bawah untuk menyimpan foto &amp; laporan langsung ke Google Drive sekolah.</p><button type="button" class="btn btn-blue" id="portal-submit-cloud">Kirim Langsung Online ke Sekolah</button>'
          : '<div class="alert alert-warn" style="margin:0;">Mode Cloud Online belum diaktifkan Operator sekolah. Silakan gunakan <strong>Opsi A (Kirim via WhatsApp Petugas)</strong> dan <strong>Opsi C (Unduh PDF)</strong>.</div>',
        cloudStatusHtml,
        '    </div>',
        '  </div>',
        '  <div class="card" style="margin-top:0.9rem; background:#ffffff;">',
        '    <div class="card-title">Opsi C &mdash; Unduh Arsip Mandiri (PDF Cetak &amp; Backup JSON)</div>',
        '    <div class="btn-row">',
        '      <button type="button" class="btn btn-primary" id="portal-download-pdf">Unduh PDF Form Laporan + Foto + Berkas (F4)</button>',
        '      <button type="button" class="btn" id="portal-download-json">Unduh File Paket Mentah (.json)</button>',
        '    </div>',
        '  </div>',
        '  <div class="btn-row" style="margin-top:0.9rem;">',
        '    <button type="button" class="btn" id="portal-back-step-3">&larr; Kembali Ubah Foto / Berkas</button>',
        '  </div>',
        '</div>'
      ].join('');
    }
  }

  const studentAgendas = getUpcomingAgendas({ includeTeamOnly: false, maxDaysAhead: 45 });
  const portalNoticeHtml = renderUpcomingAgendaBannerHtml(studentAgendas, {
    isStudentPortal: true,
    gasConfigured: Boolean(String(profil.gasWebhookUrl || '').trim())
  });
  const portalCalendarCardHtml = ps.showAgendaCalendar
    ? [
        '<div class="card" id="portal-cal-card">',
        '  <div class="card-title">Kalender Jadwal &amp; Agenda PIP Sekolah <button type="button" class="btn btn-sm" id="portal-close-cal">Tutup Kalender</button></div>',
        '  <div id="portal-calendar-root"></div>',
        '</div>'
      ].join('')
    : '';

  mainEl.innerHTML = [
    '<div class="portal-shell">',
    '  <div class="page-head">',
    '    <div>',
    '      <h1>Portal Lapor Mandiri Siswa / Orang Tua PIP</h1>',
    '      <p>Isi penggunaan dana, jepret 4 foto laporan &amp; berkas (KTP/KK/Akta), lalu kirim ke petugas PIP SMPN 1 Gondang.</p>',
    '    </div>',
    '    <div class="btn-row">',
    headerModeBtn,
    '      <button type="button" class="btn btn-sm btn-blue" id="portal-toggle-cal">', ps.showAgendaCalendar ? 'Sembunyikan Kalender' : 'Kalender Agenda PIP', '</button>',
    '      <button type="button" class="btn btn-sm" id="portal-open-guide">Petunjuk Pengisian</button>',
    '    </div>',
    '  </div>',
    portalNoticeHtml,
    portalCalendarCardHtml,
    stepsHtml,
    stepBodyHtml,
    '</div>'
  ].join('');

  if (ps.showAgendaCalendar) {
    mountCalendarGridWidget({
      containerEl: document.getElementById('portal-calendar-root'),
      calState: state.calendarState,
      cache,
      editable: false,
      includeTeamOnly: false,
      onToast: showToast
    });
    const closeCalBtn = document.getElementById('portal-close-cal');
    if (closeCalBtn) {
      closeCalBtn.addEventListener('click', () => {
        ps.showAgendaCalendar = false;
        renderPortalSiswaView();
      });
    }
  }

  const toggleCalBtn = document.getElementById('portal-toggle-cal');
  if (toggleCalBtn) {
    toggleCalBtn.addEventListener('click', () => {
      ps.showAgendaCalendar = !ps.showAgendaCalendar;
      renderPortalSiswaView();
    });
  }

  mainEl.querySelectorAll('[data-jump-agenda-iso]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const iso = btn.dataset.jumpAgendaIso;
      const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (m) {
        state.calendarState.year = Number(m[1]);
        state.calendarState.month = Number(m[2]) - 1;
        state.calendarState.selectedIso = iso;
      }
      ps.showAgendaCalendar = true;
      renderPortalSiswaView();
      const calEl = document.getElementById('portal-cal-card');
      if (calEl) calEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });

  const exitBtn = document.getElementById('portal-exit-student-mode');
  if (exitBtn) {
    exitBtn.addEventListener('click', () => {
      if (confirm('Tutup Mode Siswa untuk membuka menu Operator lengkap?')) {
        document.body.classList.remove('portal-student-mode');
        try {
          window.history.replaceState({}, '', window.location.pathname);
        } catch {}
        renderPortalSiswaView();
      }
    });
  }

  const openGuideBtn = document.getElementById('portal-open-guide');
  if (openGuideBtn) {
    openGuideBtn.addEventListener('click', () => {
      state.petunjukTab = 'siswa';
      setActiveTab('petunjuk');
    });
  }
  const openGuide1 = document.getElementById('portal-open-guide-1');
  if (openGuide1) {
    openGuide1.addEventListener('click', () => {
      state.petunjukTab = 'siswa';
      setActiveTab('petunjuk');
    });
  }

  mainEl.querySelectorAll('[data-pstep]').forEach((el) => {
    el.addEventListener('click', async () => {
      const targetStep = Number(el.dataset.pstep) || 1;
      if (targetStep > 1 && !student) {
        showToast('Verifikasi NISN & Tanggal Lahir terlebih dahulu.', true);
        return;
      }
      if (student && ps.draftUsage && ps.draftBerkas) {
        await syncPortalDraftToDbQuietly(student, ps.draftUsage, ps.draftBerkas);
      }
      ps.subStep = targetStep;
      renderPortalSiswaView();
    });
  });

  if (!student || ps.subStep === 1) {
    const formVerify = document.getElementById('portal-verify-form');
    if (formVerify) {
      formVerify.addEventListener('submit', async (e) => {
        e.preventDefault();
        const nisnVal = document.getElementById('portal-nisn').value.trim();
        const dobVal = document.getElementById('portal-dob').value.trim();
        ps.nisnInput = nisnVal;
        ps.dobInput = dobVal;
        let res = verifyStudentForPortal(nisnVal, dobVal);
        if (!res.ok && String((getCache().profil || {}).gasWebhookUrl || '').trim()) {
          const btnSub = formVerify.querySelector('button[type="submit"]');
          if (btnSub) { btnSub.disabled = true; btnSub.textContent = 'Memeriksa Cloud...'; }
          try {
            const cRes = await verifyStudentViaGasCloud(getCache().profil.gasWebhookUrl, getCache().profil.gasToken, nisnVal, dobVal);
            if (cRes && cRes.ok && cRes.student) res = cRes;
            else if (cRes && cRes.error) res = { ok: false, error: cRes.error };
          } finally {
            if (btnSub) { btnSub.disabled = false; btnSub.textContent = 'Masuk Portal'; }
          }
        }
        if (!res.ok) {
          ps.verifyError = res.error;
          renderPortalSiswaView();
          return;
        }
        ps.verifyError = '';
        ps.verifiedStudentId = res.student.id;
        ps.draftUsage = JSON.parse(JSON.stringify(getCache().penggunaanMap.get(res.student.id) || createDefaultUsage(res.student)));
        ps.draftBerkas = JSON.parse(JSON.stringify(getCache().berkasMap.get(res.student.id) || createDefaultBerkas(res.student.id)));
        ps.lastCloudResult = null;
        ps.subStep = 2;
        showToast('Selamat datang, ' + res.student.namaPd + '. Silakan lengkapi laporan Anda.');
        renderPortalSiswaView();
      });
    }
    return;
  }

  const logoutBtn = document.getElementById('portal-btn-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      ps.verifiedStudentId = null;
      ps.draftUsage = null;
      ps.draftBerkas = null;
      ps.lastCloudResult = null;
      ps.verifyError = '';
      ps.subStep = 1;
      renderPortalSiswaView();
    });
  }

  if (ps.subStep === 2) {
    const u = ps.draftUsage;
    document.getElementById('p-tgl-cair').addEventListener('input', (e) => {
      u.tanggalCairAktual = e.target.value;
    });
    document.getElementById('p-saku').addEventListener('change', (e) => {
      u.uangSaku = Number(e.target.value) || 0;
      renderPortalSiswaView();
    });
    document.getElementById('p-wali').addEventListener('input', (e) => {
      u.namaWaliPenandatangan = e.target.value;
    });
    document.getElementById('p-hp').addEventListener('input', (e) => {
      u.noHpWali = e.target.value;
    });
    document.getElementById('p-tgl-lap').addEventListener('input', (e) => {
      u.tanggalLaporan = e.target.value;
    });
    document.getElementById('p-struk').addEventListener('change', (e) => {
      u.statusStruk = e.target.value;
    });
    document.getElementById('p-btn-add-item').addEventListener('click', () => {
      u.items.push({ id: 'it-' + Date.now(), tanggal: '', uraian: '', jumlah: 0, adaNota: true });
      renderPortalSiswaView();
    });
    mainEl.querySelectorAll('[data-p-idx]').forEach((inp) => {
      const idx = Number(inp.dataset.pIdx);
      const field = inp.dataset.pField;
      const evName = inp.type === 'checkbox' || inp.type === 'number' ? 'change' : 'input';
      inp.addEventListener(evName, (e) => {
        if (field === 'adaNota') u.items[idx].adaNota = e.target.checked;
        else if (field === 'jumlah') u.items[idx].jumlah = Number(e.target.value) || 0;
        else u.items[idx][field] = e.target.value;
        if (field === 'jumlah' || field === 'adaNota') renderPortalSiswaView();
      });
    });
    mainEl.querySelectorAll('[data-p-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        u.items.splice(Number(btn.dataset.pDel), 1);
        renderPortalSiswaView();
      });
    });
    document.getElementById('portal-to-step-3').addEventListener('click', async () => {
      await syncPortalDraftToDbQuietly(student, ps.draftUsage, ps.draftBerkas);
      ps.subStep = 3;
      renderPortalSiswaView();
    });
  } else if (ps.subStep === 3) {
    const b = ps.draftBerkas;
    const modeEl = document.getElementById('p-b-mode');
    if (modeEl) {
      modeEl.addEventListener('change', (e) => {
        b.modeBerkas = e.target.value;
      });
    }
    mainEl.querySelectorAll('[data-p-upload]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          b[inp.dataset.pUpload] = await compressImageFile(file, 1400, 0.82);
          await syncPortalDraftToDbQuietly(student, ps.draftUsage, b);
          showToast('Foto tersimpan & dikompresi rapi.');
          renderPortalSiswaView();
        } catch (err) {
          showToast(err.message, true);
        } finally {
          e.target.value = '';
        }
      });
    });
    mainEl.querySelectorAll('[data-p-rotate]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const slot = btn.dataset.pRotate;
        if (!b[slot]) return;
        b[slot] = await rotateDataUrl(b[slot], 90);
        await syncPortalDraftToDbQuietly(student, ps.draftUsage, b);
        renderPortalSiswaView();
      });
    });
    mainEl.querySelectorAll('[data-p-clear]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        b[btn.dataset.pClear] = '';
        await syncPortalDraftToDbQuietly(student, ps.draftUsage, b);
        renderPortalSiswaView();
      });
    });
    const pDrawTtd = document.getElementById('p-draw-ttd-wali');
    if (pDrawTtd) {
      pDrawTtd.addEventListener('click', () => {
        openWaliSignaturePadModal({
          title: 'Tanda Tangan Orang Tua / Wali Murid',
          initialDataUrl: b.ttdWali || '',
          onSave: async (pngUrl) => {
            b.ttdWali = pngUrl;
            await syncPortalDraftToDbQuietly(student, ps.draftUsage, b);
            closeModal();
            showToast('Tanda tangan wali murid berhasil disimpan!');
            renderPortalSiswaView();
          },
          onCancel: () => closeModal()
        });
      });
    }
    const pUpTtd = document.getElementById('p-upload-ttd-wali');
    if (pUpTtd) {
      pUpTtd.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          b.ttdWali = await compressBrandAssetFile(file, 480);
          await syncPortalDraftToDbQuietly(student, ps.draftUsage, b);
          showToast('Foto tanda tangan wali tersimpan.');
          renderPortalSiswaView();
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }
    const pClrTtd = document.getElementById('p-clear-ttd-wali');
    if (pClrTtd) {
      pClrTtd.addEventListener('click', async () => {
        b.ttdWali = '';
        await syncPortalDraftToDbQuietly(student, ps.draftUsage, b);
        renderPortalSiswaView();
      });
    }
    document.getElementById('portal-back-step-2').addEventListener('click', async () => {
      await syncPortalDraftToDbQuietly(student, ps.draftUsage, ps.draftBerkas);
      ps.subStep = 2;
      renderPortalSiswaView();
    });
    document.getElementById('portal-to-step-4').addEventListener('click', async () => {
      await syncPortalDraftToDbQuietly(student, ps.draftUsage, ps.draftBerkas);
      ps.subStep = 4;
      renderPortalSiswaView();
    });
  } else if (ps.subStep === 4) {
    document.getElementById('portal-back-step-3').addEventListener('click', () => {
      ps.subStep = 3;
      renderPortalSiswaView();
    });

    mainEl.querySelectorAll('[data-wa-officer]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await syncPortalDraftToDbQuietly(student, ps.draftUsage, ps.draftBerkas);
        const pkg = buildStudentPackageJson(student.id);
        const officerName = btn.dataset.waOfficer;
        const officerPhone = btn.dataset.waPhone;
        const res = await sendStudentPackageToSchoolWa({
          student,
          pkgPayload: pkg,
          officerName,
          officerPhone
        });
        if (res.method === 'web_share') {
          showToast('Paket laporan ' + res.fileName + ' dibagikan! Silakan pilih chat ' + officerName + '.');
        } else {
          showToast('File ' + res.fileName + ' terunduh & WhatsApp dibuka. Silakan lampirkan file tersebut ke chat ' + officerName + '.');
        }
      });
    });

    const cloudBtn = document.getElementById('portal-submit-cloud');
    if (cloudBtn) {
      cloudBtn.addEventListener('click', async () => {
        try {
          cloudBtn.disabled = true;
          cloudBtn.textContent = 'Mengunggah foto & laporan ke Google Drive...';
          await syncPortalDraftToDbQuietly(student, ps.draftUsage, ps.draftBerkas);
          const pkg = buildStudentPackageJson(student.id);
          const res = await submitReportToGasCloud(profil.gasWebhookUrl, profil.gasToken, pkg);
          ps.lastCloudResult = res;
          showToast('Berhasil terkirim online ke server sekolah!');
          renderPortalSiswaView();
        } catch (err) {
          showToast(err.message, true);
        } finally {
          if (cloudBtn) {
            cloudBtn.disabled = false;
            cloudBtn.textContent = 'Kirim Langsung Online ke Sekolah';
          }
        }
      });
    }

    document.getElementById('portal-download-pdf').addEventListener('click', async () => {
      try {
        await syncPortalDraftToDbQuietly(student, ps.draftUsage, ps.draftBerkas);
        const htmlString = renderFormDanaPlusBerkas(student, ps.draftUsage, ps.draftBerkas, profil, {
          paper: 'F4',
          orientation: 'portrait'
        });
        const fileName = await downloadStudentReportPdf({
          student,
          htmlString,
          paper: 'F4',
          orientation: 'portrait'
        });
        showToast('PDF laporan ' + fileName + ' berhasil diunduh!');
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById('portal-download-json').addEventListener('click', async () => {
      await syncPortalDraftToDbQuietly(student, ps.draftUsage, ps.draftBerkas);
      const pkg = buildStudentPackageJson(student.id);
      const safeName = String(student.namaPd || 'Siswa').replace(/[^a-zA-Z0-9]+/g, '_');
      downloadJsonFile(pkg, 'Paket-Lapor-PIP-' + student.noUrut + '-' + safeName + '.json');
      showToast('File paket laporan (.json) berhasil diunduh.');
    });
  }
}

// =========================================================================
// TAB: MENU PETUNJUK INTERAKTIF (SISWA, OPERATOR & SERVER CLOUD GRATIS)
// =========================================================================

function renderPetunjukView() {
  const tab = state.petunjukTab || 'siswa';
  const portalUrl = buildStudentPortalUrl('');
  const isStudentMode = document.body.classList.contains('portal-student-mode');

  const tabContentHtml =
    tab === 'siswa'
      ? [
          '<div class="card">',
          '  <div class="card-title">Panduan Melapor Mandiri PIP (Untuk Siswa &amp; Orang Tua)</div>',
          '  <div class="guide-step-list">',
          '    <div class="guide-step-item"><div class="guide-num">1</div><div><strong>Buka Portal Siswa &amp; Verifikasi Identitas</strong><br>Buka tab <strong>Portal Siswa</strong> (atau tautan langsung <code>?mode=lapor</code> dari wali kelas/grup WA sekolah), lalu masukkan <strong>NISN (10 digit)</strong> dan <strong>Tanggal Lahir</strong> ananda. Jika data belum ada di HP, sistem otomatis memeriksa ke server Cloud sekolah (<em>verifyStudent</em>) sehingga hanya data ananda sendiri yang tampil.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">2</div><div><strong>Isi Rincian Penggunaan Dana PIP</strong><br>Catat tanggal pencairan bank, uang saku (maksimal Rp 200.000), nama &amp; nomor WA wali (format otomatis <strong>+628...</strong>), lalu tambahkan rincian belanja kebutuhan sekolah (seragam, sepatu hitam, tas, buku/LKS, ATK). Pastikan sisa saldo tidak negatif.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">3</div><div><strong>Foto Langsung 4 Bukti Laporan + Berkas KTP/KK/Akta &amp; TTD Wali</strong><br>Gunakan kamera HP atau tombol Galeri untuk mengambil: (1) Foto ananda memegang uang + buku tabungan/ATM, (2) Foto struk penarikan bank, (3) Foto nota belanja, (4) Foto barang yang dibeli; serta foto <strong>KTP Bapak &amp; Ibu (atas-bawah)</strong>, <strong>Kartu Keluarga</strong>, <strong>Akta Lahir</strong>, dan bubuhkan <strong>Tanda Tangan Wali Murid</strong>. <span style="color:#991b1b; font-weight:700;">Syarat mutlak: Semua foto wajib FOKUS (tidak blur), PRESISI (tidak terpotong), jelas terbaca, dan TIDAK MIRING!</span></div></div>',
          '    <div class="guide-step-item"><div class="guide-num">4</div><div><strong>Pantau Kalender Modern, Bar Bawah &amp; Notifikasi Gelembung WA</strong><br>Gunakan <strong>bar navigasi bawah 5 tombol</strong> (<em>Beranda, Lapor PIP, Kalender, Petunjuk, Lainnya</em>) untuk pindah menu cepat dari HP/desktop. Kalender 2 kolom menampilkan <strong>hitung mundur otomatis</strong> (<em>HARI INI / BESOK / H-x</em>), <strong>legenda titik warna</strong>, serta filter cepat. Ketuk <strong>Gelembung WA</strong> (<strong>titik merah + angka</strong>) untuk membaca pengumuman atau menghubungi Tim PIP.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">5</div><div><strong>Kirim ke Petugas PIP, Unduh PDF &amp; Kembali ke SIM Utama</strong><br>Pilih <strong>Kirim Langsung Online</strong> (jika GAS aktif) atau kirim file <code>Paket-Lapor-PIP-*.json</code> via WhatsApp ke Tim PIP. Unduh file <strong>PDF</strong> untuk arsip orang tua, serahkan berkas fisik rangkap 2 ke sekolah, dan gunakan tombol <strong>&larr; SIM Utama</strong> di pojok kanan atas untuk kembali ke Portal Sekolah.</div></div>',
          '  </div>',
          '  <div class="btn-row" style="margin-top:1rem;"><button type="button" class="btn btn-emerald" id="guide-go-portal">Buka Portal Siswa Sekarang &rarr;</button></div>',
          '</div>'
        ].join('')
      : tab === 'operator'
      ? [
          '<div class="card">',
          '  <div class="card-title">Panduan Operator / Tim Pengelola PIP Sekolah</div>',
          '  <div class="guide-step-list">',
          '    <div class="guide-step-item"><div class="guide-num">1</div><div><strong>Bagikan Link Portal Siswa ke Grup WA Orang Tua</strong><br>Gunakan tautan global <code>' + esc(portalUrl) + '</code> atau kirim tautan khusus per anak lewat menu <strong>Data &amp; Foto &rarr; Ubah / Foto &rarr; Salin Link Lapor</strong> (atau tombol <strong>Kirim PDF ke Ortu</strong> yang otomatis melampirkan tautan Portal Siswa).</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">2</div><div><strong>Terima Kiriman Paket Siswa via WhatsApp (.json)</strong><br>Saat orang tua mengirim file <code>Paket-Lapor-PIP-*.json</code> ke WhatsApp Pak Ilyas / Bu Auliya / Bu Rika, buka tab <strong>Data &amp; Foto &rarr; Terima Paket Siswa (.json)</strong>. Seluruh isian belanja &amp; 8 foto otomatis masuk ke database lokal tanpa menimpa data anak lain!</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">3</div><div><strong>Atau Tarik Laporan dari Server Cloud (Jika GAS Diaktifkan)</strong><br>Klik tombol <strong>Tarik Laporan Cloud</strong> di tab <strong>Data &amp; Foto</strong> untuk mengunduh otomatis semua laporan siswa yang masuk lewat Google Apps Script ke laptop operator.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">4</div><div><strong>Import Pembaruan Data Excel / XLSB / SIPINTAR &amp; Kelola CRUD</strong><br>Klik <strong>Import Excel / CSV</strong> pada tab <strong>Data &amp; Foto</strong> maupun <strong>SK Nominasi</strong> untuk menambah/memperbarui data penerima, atau gunakan tombol <strong>Edit Data</strong> / <strong>Hapus</strong> di setiap baris tabel.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">5</div><div><strong>Cetak Presisi F4 / A4, Ekspor PDF, DOCX, ZIP &amp; Backup</strong><br>Masuk ke <strong>Pusat Cetak</strong> untuk mencetak satuan atau massal pada kertas <strong>F4 (215 &times; 330 mm)</strong> / A4 Portrait maupun Landscape, lalu unduh backup lengkap JSON/ZIP secara berkala.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">6</div><div><strong>Sinkron 2 Arah Master PIP (28. LAPORAN PIP &harr; SIM Sekolah Pro)</strong><br>Setelah Login PIN, setiap perubahan Penerima, Nominasi, Alih Wali, Penggunaan Dana, &amp; Agenda otomatis terkirim ke sheet <code>MasterPIP</code> (status <strong>Cloud Rev #X</strong> di Dashboard). Klik <strong>Sinkron 2 Arah</strong> untuk menyamakan data antar perangkat, atau klik <strong>Salin Link Setup</strong> (berakhiran <code>#setup=...</code>) untuk menghubungkan aplikasi satunya dalam 1 klik tanpa mengetik URL GAS.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">7</div><div><strong>Kalender Agenda, Bar Bawah &amp; Jembatan Notif SIM Utama</strong><br>Akses seluruh menu admin dari <strong>bar bawah 5 slot</strong> (<em>Beranda, Data &amp; Foto, Cetak, Nominasi, Lainnya</em>). Agenda publik yang ditambah lewat kalender 2 kolom (bingkai warna mengalir) otomatis tampil di <strong>Kalender &amp; Gelembung WA</strong> halaman utama <strong>SIM Sekolah Pro</strong>.</div></div>',
          '  </div>',
          '  <div class="btn-row" style="margin-top:1rem;">',
          '    <button type="button" class="btn btn-primary" id="guide-copy-portal-url">Salin Link Portal Siswa Global</button>',
          '    <button type="button" class="btn" id="guide-go-siswa">Buka Tab Data &amp; Foto</button>',
          '  </div>',
          '</div>'
        ].join('')
      : [
          '<div class="card">',
          '  <div class="card-title">Cara Aktifkan Penerima Laporan Online 24/7 Gratis (Google Apps Script)</div>',
          '  <p style="font-size:0.86rem; color:var(--slate); margin-top:0;">Karena GitHub Pages bersifat statis, secara bawaan laporan dikirim lewat file paket WhatsApp (<code>.json</code>). Agar siswa bisa menekan <strong>Kirim Langsung Online ke Sekolah</strong> tanpa biaya server apa pun, aktifkan penerima gratis di Google Drive sekolah:</p>',
          '  <div class="guide-step-list" style="margin-bottom:0.9rem;">',
          '    <div class="guide-step-item"><div class="guide-num">1</div><div>Buat <strong>Google Spreadsheet</strong> baru di Google Drive tim PIP sekolah (misalnya beri nama <em>Laporan PIP SMPN 1 Gondang</em>).</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">2</div><div>Di menu atas Spreadsheet, klik <strong>Ekstensi &rarr; Apps Script</strong>, lalu hapus semua teks kode bawaan.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">3</div><div>Klik tombol <strong>Salin Kode Code.gs</strong> di bawah ini lalu tempel ke editor Apps Script, pastikan <code>DEFAULT_TOKEN</code> cocok dengan di Pengaturan Aplikasi (bawaan: <code>PIP-SMPN1-2026</code>), lalu Simpan.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">4</div><div>Klik <strong>Terapkan (Deploy) &rarr; Deployment Baru &rarr; Aplikasi Web (Web App)</strong>. Atur <em>Jalankan sebagai</em> = <strong>Saya (Me)</strong> dan <em>Yang memiliki akses</em> = <strong>Siapa saja (Anyone)</strong>, lalu klik Terapkan &amp; izinkan akses Google.</div></div>',
          '    <div class="guide-step-item"><div class="guide-num">5</div><div><strong>Deploy Ulang &amp; Hubungkan Kedua Aplikasi (Aman Privasi)</strong><br>Salin <strong>URL Web App</strong> (berakhiran <code>/exec</code>), tempel ke menu <strong>Pengaturan &rarr; Cloud GAS</strong> di <em>28. LAPORAN PIP</em> (bila memperbarui kode lama, pilih <strong>Deploy &rarr; Manage deployments &rarr; Edit &rarr; New version</strong>). Klik <strong>Dorong ke Cloud</strong> di tab <strong>Impor, Backup &amp; Sync</strong> (membuat sheet <code>MasterPIP</code> ber-PIN &amp; endpoint <code>verifyStudent</code>), lalu klik <strong>Salin Link Setup</strong> dan buka di <code>sim-sekolah-pro/pip/index.html</code> (pertahankan <code>#setup=...</code>). <strong>Jangan</strong> menanam data 55 siswa atau URL GAS produksi ke repo GitHub publik.</div></div>',
          '  </div>',
          '  <div class="btn-row" style="margin-bottom:0.75rem;">',
          '    <button type="button" class="btn btn-emerald" id="guide-copy-gas-code">Salin Kode Code.gs</button>',
          '    <button type="button" class="btn btn-blue" id="guide-download-gas-code">Unduh File Code.gs</button>',
          '    <button type="button" class="btn" id="guide-go-settings">Buka Pengaturan Sekolah &rarr;</button>',
          '  </div>',
          '  <pre class="code-box" id="guide-gas-preview">Memuat isi file gas-receiver/Code.gs...</pre>',
          '</div>'
        ].join('');

  mainEl.innerHTML = [
    '<div class="page-head">',
    '  <div>',
    '    <h1>Pusat Petunjuk Penggunaan Aplikasi SIM-PIP</h1>',
    '    <p>Panduan langkah demi langkah untuk Siswa/Orang Tua, Operator Sekolah, dan Pengaturan Cloud Gratis.</p>',
    '  </div>',
    '</div>',
    '<div class="modal-tabs" style="margin-bottom:0.9rem;">',
    '  <button type="button" class="modal-tab ', tab === 'siswa' ? 'active' : '', '" data-ptab="siswa">1. Untuk Siswa &amp; Orang Tua</button>',
    isStudentMode ? '' : '  <button type="button" class="modal-tab ' + (tab === 'operator' ? 'active' : '') + '" data-ptab="operator">2. Untuk Operator / Tim PIP</button>',
    isStudentMode ? '' : '  <button type="button" class="modal-tab ' + (tab === 'cloud' ? 'active' : '') + '" data-ptab="cloud">3. Aktifkan Server Online (Google Apps Script)</button>',
    '</div>',
    tabContentHtml
  ].join('');

  mainEl.querySelectorAll('[data-ptab]').forEach((b) => {
    b.addEventListener('click', () => {
      state.petunjukTab = b.dataset.ptab;
      renderPetunjukView();
    });
  });

  const goPortal = document.getElementById('guide-go-portal');
  if (goPortal) goPortal.addEventListener('click', () => setActiveTab('lapor'));

  const goSiswa = document.getElementById('guide-go-siswa');
  if (goSiswa) goSiswa.addEventListener('click', () => setActiveTab('siswa'));

  const goSettings = document.getElementById('guide-go-settings');
  if (goSettings) goSettings.addEventListener('click', () => setActiveTab('pengaturan'));

  const copyUrlBtn = document.getElementById('guide-copy-portal-url');
  if (copyUrlBtn) {
    copyUrlBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(portalUrl);
        showToast('Tautan Portal Siswa global berhasil disalin!');
      } catch {
        window.prompt('Salin tautan Portal Siswa:', portalUrl);
      }
    });
  }

  if (tab === 'cloud') {
    const preEl = document.getElementById('guide-gas-preview');
    let gasSourceText = '';
    fetch('./gas-receiver/Code.gs')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error('File Code.gs tidak ditemukan'))))
      .then((txt) => {
        gasSourceText = txt;
        if (preEl) preEl.textContent = txt;
      })
      .catch((err) => {
        if (preEl) preEl.textContent = 'Gagal memuat ./gas-receiver/Code.gs: ' + err.message;
      });

    const copyGasBtn = document.getElementById('guide-copy-gas-code');
    if (copyGasBtn) {
      copyGasBtn.addEventListener('click', async () => {
        try {
          if (!gasSourceText) {
            const res = await fetch('./gas-receiver/Code.gs');
            gasSourceText = await res.text();
          }
          await navigator.clipboard.writeText(gasSourceText);
          showToast('Kode gas-receiver/Code.gs disalin ke clipboard!');
        } catch (err) {
          showToast('Gagal menyalin: ' + err.message, true);
        }
      });
    }

    const dlGasBtn = document.getElementById('guide-download-gas-code');
    if (dlGasBtn) {
      dlGasBtn.addEventListener('click', async () => {
        try {
          if (!gasSourceText) {
            const res = await fetch('./gas-receiver/Code.gs');
            gasSourceText = await res.text();
          }
          const blob = new Blob([gasSourceText], { type: 'text/plain;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'Code.gs';
          a.click();
          showToast('File Code.gs berhasil diunduh.');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }
  }
}

// =========================================================================
// TAB: PENGATURAN SEKOLAH & PANDUAN INSTALL MULTI-DEVICE PWA
// =========================================================================

function renderPengaturanView() {
  const p = getCache().profil || DEFAULT_PROFIL_SEKOLAH;
  let workingWaList = JSON.parse(JSON.stringify(getTeamWaContacts(p)));

  const renderWaRowsHtml = () =>
    workingWaList
      .map(
        (w, idx) =>
          '<div class="field-grid" style="grid-template-columns:1fr 1fr 1fr auto; align-items:end; gap:0.5rem; margin-bottom:0.5rem; padding:0.55rem; background:#f8fafc; border:1px solid var(--border-soft); border-radius:10px;">' +
          '  <div class="field"><label>Nama Petugas #' + (idx + 1) + '</label><input class="input" data-wa-idx="' + idx + '" data-wa-field="nama" placeholder="mis. Pak Ilyas" value="' + esc(w.nama || '') + '"></div>' +
          '  <div class="field"><label>Jabatan / Peran</label><input class="input" data-wa-idx="' + idx + '" data-wa-field="jabatan" placeholder="Ketua Tim PIP" value="' + esc(w.jabatan || '') + '"></div>' +
          '  <div class="field"><label>No. WhatsApp (08... / 628...)</label><input class="input" data-wa-idx="' + idx + '" data-wa-field="wa" placeholder="08315882350" value="' + esc(w.wa || '') + '"></div>' +
          '  <div><button type="button" class="btn btn-sm btn-danger" data-wa-del="' + idx + '">Hapus</button></div>' +
          '</div>'
      )
      .join('');

  mainEl.innerHTML = [
    '<div class="page-head"><div><h1>Pengaturan Sekolah, Logo, Stempel, WA Tim &amp; Cloud</h1><p>Ubah identitas sekolah, nomor WhatsApp Tim PIP (langsung terhubung ke Gelembung WA), logo kabupaten/sekolah, stempel/TTD kepala sekolah, serta SK Tim.</p></div></div>',
    '<div class="grid-2">',
    '  <form id="form-profil" class="card">',
    '    <div class="card-title">Identitas Sekolah, Pejabat Penandatangan &amp; Nomor WA Tim PIP</div>',
    '    <div class="field-grid">',
    '      <div class="field"><label>Nama Sekolah (Kop)</label><input class="input" name="namaSekolah" value="', esc(p.namaSekolah), '"></div>',
    '      <div class="field"><label>Nomenklatur Singkat</label><input class="input" name="nomenklatur" value="', esc(p.nomenklatur), '"></div>',
    '      <div class="field"><label>NPSN</label><input class="input" name="npsn" value="', esc(p.npsn), '"></div>',
    '      <div class="field"><label>Tahun Pelajaran</label><input class="input" name="tahunPelajaran" value="', esc(p.tahunPelajaran), '"></div>',
    '      <div class="field"><label>Kepala Sekolah / Plt. (Surat PIP)</label><input class="input" name="kepalaSekolah" value="', esc(p.kepalaSekolah), '"></div>',
    '      <div class="field"><label>NIP Kepala / Plt.</label><input class="input" name="nipKepalaSekolah" value="', esc(p.nipKepalaSekolah), '"></div>',
    '      <div class="field"><label>Jabatan Lengkap</label><input class="input" name="jabatanKepala" value="', esc(p.jabatanKepala), '"></div>',
    '      <div class="field"><label>Jabatan Singkat (Blok TTD)</label><input class="input" name="jabatanSingkat" value="', esc(p.jabatanSingkat), '"></div>',
    '      <div class="field"><label>No. Surat Keterangan / Pemberitahuan</label><input class="input" name="noSuratKet" value="', esc(p.noSuratKet), '"></div>',
    '      <div class="field"><label>Tanggal Surat Keterangan / Pemberitahuan</label><input class="input" name="tglSuratKet" value="', esc(p.tglSuratKet), '"></div>',
    '      <div class="field"><label>No. Surat SK Nominasi</label><input class="input" name="noSuratNom" value="', esc(p.noSuratNom), '"></div>',
    '      <div class="field"><label>Tanggal Surat SK Nominasi</label><input class="input" name="tglSuratNom" value="', esc(p.tglSuratNom), '"></div>',
    '      <div class="field"><label>Unit Bank Penyalur</label><input class="input" name="namaBankUker" value="', esc(p.namaBankUker), '"></div>',
    '      <div class="field"><label>Petugas Pengumpul Berkas</label><input class="input" name="petugasPenyerahan" value="', esc(p.petugasPenyerahan), '"></div>',
    '    </div>',
    '    <div style="margin-top:1rem; padding-top:0.85rem; border-top:1px dashed var(--border);">',
    '      <div class="card-title" style="font-size:0.92rem; margin-bottom:0.5rem;">Nomor WhatsApp Tim PIP (Terhubung ke Gelembung WA Pojok Bawah &amp; Portal Siswa) <button type="button" class="btn btn-sm btn-blue" id="btn-add-wa-tim">+ Tambah Kontak WA</button></div>',
    '      <div id="wa-tim-editor-list">', renderWaRowsHtml(), '</div>',
    '    </div>',
    '    <div class="btn-row" style="margin-top:0.9rem;"><button class="btn btn-emerald" type="submit">Simpan Identitas &amp; WA Tim PIP</button></div>',
    '  </form>',

    '  <div style="display:flex; flex-direction:column; gap:1rem;">',
    '    <div class="card" style="margin:0;">',
    '      <div class="card-title">Logo Kabupaten, Logo Sekolah &amp; Stempel / TTD Kepala Sekolah</div>',
    '      <p style="font-size:0.83rem; color:var(--slate); margin-top:0;">Unggah atau ubah logo &amp; stempel resmi. Otomatis menempel pada Kop Surat, Cover, Label, Header Aplikasi, Slider Mitra, Ekspor PDF, dan Word (.docx).</p>',
    '      <div class="brand-asset-grid">',
    '        <div class="brand-asset-card">',
    '          <strong style="font-size:0.82rem;">1. Logo Kabupaten</strong>',
    '          <div class="brand-asset-preview"><img src="', esc(p.logoKabDataUrl || './assets/img/logo-mojokerto.png'), '" alt="Logo Kabupaten"></div>',
    '          <div class="btn-row">',
    '            <label class="btn btn-sm btn-primary" style="cursor:pointer;">Ubah Logo<input type="file" accept="image/*" class="file-input-sr" data-asset-upload="logoKabDataUrl"></label>',
    p.logoKabDataUrl ? '<button type="button" class="btn btn-sm btn-danger" data-asset-reset="logoKabDataUrl">Default</button>' : '',
    '          </div>',
    '        </div>',
    '        <div class="brand-asset-card">',
    '          <strong style="font-size:0.82rem;">2. Logo Sekolah</strong>',
    '          <div class="brand-asset-preview"><img src="', esc(p.logoSekolahDataUrl || './assets/img/logo-smpn1.png'), '" alt="Logo Sekolah"></div>',
    '          <div class="btn-row">',
    '            <label class="btn btn-sm btn-primary" style="cursor:pointer;">Ubah Logo<input type="file" accept="image/*" class="file-input-sr" data-asset-upload="logoSekolahDataUrl"></label>',
    p.logoSekolahDataUrl ? '<button type="button" class="btn btn-sm btn-danger" data-asset-reset="logoSekolahDataUrl">Default</button>' : '',
    '          </div>',
    '        </div>',
    '        <div class="brand-asset-card">',
    '          <strong style="font-size:0.82rem;">3. Stempel &amp; TTD Kepsek</strong>',
    '          <div class="brand-asset-preview"><img src="', esc(p.stempelTtdDataUrl || './assets/img/stempel-ttd.png'), '" alt="Stempel & TTD Kepsek"></div>',
    '          <div class="btn-row">',
    '            <label class="btn btn-sm btn-primary" style="cursor:pointer;">Insert / Ubah<input type="file" accept="image/*" class="file-input-sr" data-asset-upload="stempelTtdDataUrl"></label>',
    p.stempelTtdDataUrl ? '<button type="button" class="btn btn-sm btn-danger" data-asset-reset="stempelTtdDataUrl">Default</button>' : '',
    '          </div>',
    '        </div>',
    '      </div>',
    '      <small style="color:var(--muted); display:block; margin-top:0.55rem;">Tips: Gunakan file PNG berlatar transparan untuk Logo Sekolah &amp; Stempel/TTD agar menempel mulus tanpa menutupi teks surat.</small>',
    '    </div>',

    '    <div class="card" style="margin:0;">',
    '      <div class="card-title">Dokumen SK Tim Pengelola PIP (Editabel)</div>',
    '      <p style="font-size:0.84rem; color:var(--slate); margin-top:0;">Sesuaikan nomor SK, tanggal, konsiderans Menimbang/Mengingat, diktum, serta daftar anggota Tim PIP &amp; uraian tugasnya.</p>',
    '      <div class="btn-row">',
    '        <button type="button" class="btn btn-emerald" id="btn-settings-edit-sk">Edit SK Tim PIP</button>',
    '        <button type="button" class="btn btn-primary" id="btn-settings-print-sk">Buka Pratinjau Cetak SK Tim</button>',
    '      </div>',
    '    </div>',

    '    <div class="card" style="margin:0;">',
    '      <div class="card-title">Backup &amp; Restore Database (Pilihan: .json &amp; .zip)</div>',
    '      <p style="font-size:0.83rem; color:var(--slate); margin-top:0;">Cadangkan atau pulihkan seluruh data sekolah, biodata siswa, penggunaan dana, foto/TTD, logo, stempel &amp; agenda.</p>',
    '      <div class="btn-row" style="margin-bottom:0.65rem;">',
    '        <button type="button" class="btn btn-emerald btn-sm" id="btn-settings-backup-zip">Backup ZIP (.zip)</button>',
    '        <button type="button" class="btn btn-sm" id="btn-settings-backup-json">Backup JSON (.json)</button>',
    '        <button type="button" class="btn btn-sm" id="btn-settings-open-sync">Buka Menu Sync Lengkap</button>',
    '      </div>',
    '      <div class="field-grid" style="grid-template-columns:1fr auto; align-items:end; gap:0.5rem;">',
    '        <div class="field"><label>Mode Restore (.json / .zip)</label><select class="input" id="settings-restore-mode"><option value="merge">Gabung Cerdas (Smart Merge)</option><option value="replace">Pulihkan Penuh (Timpa Lokal)</option></select></div>',
    '        <label class="btn btn-blue btn-sm" style="cursor:pointer;">Restore File (.json / .zip)<input type="file" id="inp-settings-restore" accept=".json,.zip" class="hidden"></label>',
    '      </div>',
    '    </div>',

    '    <div class="card" style="margin:0;">',
    '      <div class="card-title">Pasang Aplikasi Multi-Device PWA &amp; Pembaruan</div>',
    '      <ul style="font-size:0.84rem; line-height:1.58; padding-left:1.15rem; margin:0.25rem 0 0.7rem;">',
    '        <li><strong>Windows / Mac (Chrome / Edge):</strong> Klik tombol <strong>Install App</strong> di pojok kanan atas aplikasi.</li>',
    '        <li><strong>HP Android (Chrome):</strong> Ketuk titik tiga &rarr; <strong>Tambahkan ke Layar Utama / Install App</strong>.</li>',
    '        <li><strong>iPhone / iPad (Safari):</strong> Ketuk <strong>Bagikan (Share)</strong> &rarr; <strong>Add to Home Screen</strong>.</li>',
    '      </ul>',
    '      <button type="button" class="btn btn-sm btn-blue" id="btn-check-update-settings">Cek Pembaruan Aplikasi (v', APP_VERSION, ')</button>',
    '      <div class="glow-mode-group" aria-label="Gaya Animasi Glow Rail">',
    '        <span style="font-size:0.78rem;font-weight:700;opacity:0.8;">Glow Rail:</span>',
    '        <button type="button" class="glow-mode-btn', ((() => { try { return localStorage.getItem(GLOW_MODE_KEY) || 'normal'; } catch (e) { return 'normal'; } })() === 'calm' ? ' is-active' : ''), '" data-nav-glow-pick="calm">Tenang</button>',
    '        <button type="button" class="glow-mode-btn', ((() => { try { return localStorage.getItem(GLOW_MODE_KEY) || 'normal'; } catch (e) { return 'normal'; } })() === 'normal' ? ' is-active' : ''), '" data-nav-glow-pick="normal">Sedang</button>',
    '        <button type="button" class="glow-mode-btn', ((() => { try { return localStorage.getItem(GLOW_MODE_KEY) || 'normal'; } catch (e) { return 'normal'; } })() === 'vivid' ? ' is-active' : ''), '" data-nav-glow-pick="vivid">Menyala</button>',
    '        <span style="font-size:0.7rem;opacity:0.65;">(otomatis hemat saat baterai &lt;20%)</span>',
    '      </div>',
    '    </div>',
    '  </div>',
    '</div>',

    '<div class="card">',
    '  <div class="card-title">Server Cloud Gratis (Google Apps Script) &amp; Sinkronisasi Publik Multi-Perangkat</div>',
    '  <div class="field-grid">',
    '    <div class="field"><label>URL Web App Google Apps Script</label><input class="input" id="cfg-gas-url" placeholder="https://script.google.com/macros/s/.../exec" value="', esc(p.gasWebhookUrl || ''), '"></div>',
    '    <div class="field"><label>Token Keamanan Cloud GAS</label><input class="input" id="cfg-gas-token" value="', esc(p.gasToken || 'PIP-SMPN1-2026'), '"></div>',
    '  </div>',
    '  <div class="btn-row" style="margin-top:0.85rem;">',
    '    <button class="btn btn-emerald" type="button" id="btn-save-cloud-wa">Simpan &amp; Terapkan Konfigurasi Cloud</button>',
    '    <button class="btn btn-primary" type="button" id="btn-push-public-cloud">Publikasikan Identitas, Logo &amp; WA ke Cloud</button>',
    '    <button class="btn" type="button" id="btn-pull-public-cloud">Tarik Pengaturan dari Cloud</button>',
    '    <button class="btn" type="button" id="btn-copy-portal-url">Salin Link Portal Siswa</button>',
    '    <button class="btn btn-blue" type="button" id="btn-test-gas">Uji Koneksi Cloud</button>',
    '    <button class="btn" type="button" id="btn-open-cloud-guide">Petunjuk Setup Cloud</button>',
    '  </div>',
    '</div>',

    '<div class="card">',
    '  <div class="card-title">Keamanan Akses &amp; Ubah PIN Tim Pengelola PIP</div>',
    '  <p style="font-size:0.85rem; color:var(--slate); margin-top:0;">',
    '    Menu administrasi (Data &amp; Foto, Pusat Cetak, SK Nominasi, Dokumen Tim, Impor/Sync, dan Pengaturan) terkunci oleh PIN Tim Pengelola.',
    '    PIN bawaan aplikasi adalah <code>PIP2026</code> &mdash; ubah PIN berkala di bawah ini.',
    '  </p>',
    '  <form id="form-change-op-pin">',
    '    <div class="field-grid">',
    '      <div class="field"><label>PIN Saat Ini</label><input class="input" type="password" id="pin-old" placeholder="Masukkan PIN saat ini" required></div>',
    '      <div class="field"><label>PIN Baru (Min. 4 Karakter)</label><input class="input" type="password" id="pin-new" placeholder="Masukkan PIN baru" required></div>',
    '      <div class="field"><label>Ulangi PIN Baru</label><input class="input" type="password" id="pin-confirm" placeholder="Ketik ulang PIN baru" required></div>',
    '    </div>',
    '    <div class="btn-row" style="margin-top:0.85rem;">',
    '      <button type="submit" class="btn btn-emerald" id="btn-save-op-pin">Simpan PIN Baru</button>',
    '    </div>',
    '  </form>',
    '</div>'
  ].join('');

  const bindWaEditorEvents = () => {
    const host = document.getElementById('wa-tim-editor-list');
    if (!host) return;
    host.querySelectorAll('[data-wa-idx]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        workingWaList[Number(inp.dataset.waIdx)][inp.dataset.waField] = e.target.value;
      });
    });
    host.querySelectorAll('[data-wa-del]').forEach((b) => {
      b.addEventListener('click', () => {
        if (workingWaList.length <= 1) {
          showToast('Sisakan minimal 1 nomor WA petugas Tim PIP.', true);
          return;
        }
        workingWaList.splice(Number(b.dataset.waDel), 1);
        host.innerHTML = renderWaRowsHtml();
        bindWaEditorEvents();
      });
    });
  };
  bindWaEditorEvents();

  const addWaBtn = document.getElementById('btn-add-wa-tim');
  if (addWaBtn) {
    addWaBtn.addEventListener('click', () => {
      workingWaList.push({ id: 'wa-' + Date.now(), nama: '', jabatan: 'Tim PIP Sekolah', wa: '' });
      const host = document.getElementById('wa-tim-editor-list');
      if (host) {
        host.innerHTML = renderWaRowsHtml();
        bindWaEditorEvents();
      }
    });
  }

  mainEl.querySelectorAll('[data-asset-upload]').forEach((inp) => {
    inp.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const key = inp.dataset.assetUpload;
      try {
        const dataUrl = await compressBrandAssetFile(file, key === 'stempelTtdDataUrl' ? 720 : 480);
        await saveProfil({ [key]: dataUrl });
        applyBrandLogosToShell();
        const profNow = getCache().profil || {};
        if (String(profNow.gasWebhookUrl || '').trim()) {
          try {
            await pushPublicProfilToGasCloud(profNow.gasWebhookUrl, profNow.gasToken, profNow);
            showToast('Aset gambar diperbarui & disinkronkan ke Cloud Sekolah!');
          } catch {
            showToast('Aset gambar tersimpan di perangkat ini (gagal sinkron Cloud).');
          }
        } else {
          showToast('Aset gambar resmi berhasil dipasang pada semua dokumen!');
        }
        renderPengaturanView();
      } catch (err) {
        showToast(err.message, true);
      }
    });
  });

  mainEl.querySelectorAll('[data-asset-reset]').forEach((b) => {
    b.addEventListener('click', async () => {
      const key = b.dataset.assetReset;
      await saveProfil({ [key]: '' });
      applyBrandLogosToShell();
      const profNow = getCache().profil || {};
      if (String(profNow.gasWebhookUrl || '').trim()) {
        try {
          await pushPublicProfilToGasCloud(profNow.gasWebhookUrl, profNow.gasToken, profNow);
        } catch {}
      }
      showToast('Aset dikembalikan ke gambar bawaan aplikasi.');
      renderPengaturanView();
    });
  });

  const editSkBtn = document.getElementById('btn-settings-edit-sk');
  if (editSkBtn) editSkBtn.addEventListener('click', () => openSkTimEditorModal());
  const printSkBtn = document.getElementById('btn-settings-print-sk');
  if (printSkBtn) printSkBtn.addEventListener('click', () => openInPrintCenter('sk_tim'));

  const checkUpdateSettingsBtn = document.getElementById('btn-check-update-settings');
  if (checkUpdateSettingsBtn) {
    checkUpdateSettingsBtn.addEventListener('click', () => checkForAppUpdate(true));
  }
  document.querySelectorAll('[data-nav-glow-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.getAttribute('data-nav-glow-pick') || 'normal';
      applyNavGlowMode(m);
      document.querySelectorAll('[data-nav-glow-pick]').forEach((b) => b.classList.toggle('is-active', b === btn));
      showToast('Gaya Glow Rail diatur ke: ' + btn.textContent.trim() + '.');
    });
  });

  const sBkpZip = document.getElementById('btn-settings-backup-zip');
  if (sBkpZip) sBkpZip.addEventListener('click', (e) => handleDownloadBackupFile('zip', e.currentTarget));
  const sBkpJson = document.getElementById('btn-settings-backup-json');
  if (sBkpJson) sBkpJson.addEventListener('click', (e) => handleDownloadBackupFile('json', e.currentTarget));
  const sOpenSync = document.getElementById('btn-settings-open-sync');
  if (sOpenSync) sOpenSync.addEventListener('click', () => setActiveTab('sync'));
  const sRestoreInp = document.getElementById('inp-settings-restore');
  if (sRestoreInp) {
    sRestoreInp.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const mode = document.getElementById('settings-restore-mode')?.value || 'merge';
        await handleRestoreBackupArchive(file, mode, () => renderPengaturanView());
      } catch (err) {
        showToast(err.message, true);
      } finally {
        e.target.value = '';
      }
    });
  }

  document.getElementById('form-profil').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    data.noSuratPemberitahuan = data.noSuratKet;
    data.tglSuratPemberitahuan = data.tglSuratKet;
    const cleanedWa = workingWaList
      .map((w, i) => ({
        id: w.id || 'wa-' + (i + 1),
        nama: String(w.nama || '').trim(),
        jabatan: String(w.jabatan || 'Tim PIP').trim(),
        wa: String(w.wa || '').replace(/[^\d]/g, '')
      }))
      .filter((w) => w.nama && w.wa);
    data.waTimList = cleanedWa;
    if (cleanedWa[0]) data.waPetugasIlyas = cleanedWa[0].wa;
    if (cleanedWa[1]) data.waPetugasAuliya = cleanedWa[1].wa;
    if (cleanedWa[2]) data.waPetugasRika = cleanedWa[2].wa;

    await saveProfil(data);
    applyBrandLogosToShell();
    mountPipWhatsappWidget();
    initPipBottomDock({
      onSelectTab: (tab) => setActiveTab(tab),
      onOpenCalendar: () => jumpToPipCalendarDate(state.calendarState.selectedIso || getTodayIsoDate()),
      onInstall: () => triggerInstallAppFlow(),
      onLogin: () => openOperatorLoginModal('dashboard'),
      onLock: () => {
        setOperatorUnlockedState(false);
        showToast('Menu admin dikunci kembali ke Mode Aman Siswa.');
        setActiveTab('dashboard');
      },
      isUnlockedFn: () => isOperatorUnlocked(),
      getActiveTabFn: () => state.activeTab
    });

    const profNow = getCache().profil || {};
    if (String(profNow.gasWebhookUrl || '').trim()) {
      try {
        await pushPublicProfilToGasCloud(profNow.gasWebhookUrl, profNow.gasToken, profNow);
        showToast('Identitas & WA Tim PIP disimpan dan dikirim ke Cloud agar aktif di HP siswa!');
        renderPengaturanView();
        return;
      } catch {}
    }
    showToast('Pengaturan sekolah & daftar WA Tim PIP diperbarui.');
    renderPengaturanView();
  });

  const saveCloudBtn = document.getElementById('btn-save-cloud-wa');
  if (saveCloudBtn) {
    saveCloudBtn.addEventListener('click', async () => {
      const update = {
        gasWebhookUrl: (document.getElementById('cfg-gas-url')?.value || '').trim(),
        gasToken: (document.getElementById('cfg-gas-token')?.value || '').trim()
      };
      await saveProfil(update);
      showToast('URL & Token Cloud Google Apps Script tersimpan.');
    });
  }

  const pushPubBtn = document.getElementById('btn-push-public-cloud');
  if (pushPubBtn) {
    pushPubBtn.addEventListener('click', async () => {
      const gasUrl = (document.getElementById('cfg-gas-url')?.value || '').trim();
      const gasToken = (document.getElementById('cfg-gas-token')?.value || '').trim();
      await saveProfil({ gasWebhookUrl: gasUrl, gasToken });
      if (!gasUrl) {
        showToast('Isi URL Web App GAS terlebih dahulu.', true);
        return;
      }
      try {
        pushPubBtn.disabled = true;
        pushPubBtn.textContent = 'Menyinkronkan...';
        await pushPublicProfilToGasCloud(gasUrl, gasToken, getCache().profil);
        showToast('Identitas, Logo, Stempel, WA Tim & SK Tim berhasil dipublikasikan ke Cloud GAS!');
      } catch (err) {
        showToast('Gagal kirim ke Cloud GAS: ' + err.message, true);
      } finally {
        pushPubBtn.disabled = false;
        pushPubBtn.textContent = 'Publikasikan Identitas, Logo & WA ke Cloud';
      }
    });
  }

  const pullPubBtn = document.getElementById('btn-pull-public-cloud');
  if (pullPubBtn) {
    pullPubBtn.addEventListener('click', async () => {
      const gasUrl = (document.getElementById('cfg-gas-url')?.value || '').trim();
      const gasToken = (document.getElementById('cfg-gas-token')?.value || '').trim();
      if (!gasUrl) {
        showToast('Isi URL Web App GAS terlebih dahulu.', true);
        return;
      }
      try {
        pullPubBtn.disabled = true;
        pullPubBtn.textContent = 'Menarik...';
        const res = await pullPublicProfilFromGasCloud(gasUrl, gasToken);
        if (!res.ok) throw new Error('Belum ada data pengaturan tersimpan di Cloud / Code.gs belum diperbarui.');
        applyBrandLogosToShell();
        mountPipWhatsappWidget();
        showToast('Pengaturan publik (Logo, Stempel, WA Tim & SK Tim) berhasil ditarik dari Cloud!');
        renderPengaturanView();
      } catch (err) {
        showToast(err.message, true);
      } finally {
        pullPubBtn.disabled = false;
        pullPubBtn.textContent = 'Tarik Pengaturan dari Cloud';
      }
    });
  }

  const copyPortalBtn = document.getElementById('btn-copy-portal-url');
  if (copyPortalBtn) {
    copyPortalBtn.addEventListener('click', async () => {
      const url = buildStudentPortalUrl('');
      try {
        await navigator.clipboard.writeText(url);
        showToast('Link Portal Siswa disalin! Bagikan ke grup WA siswa/orang tua.');
      } catch {
        window.prompt('Salin tautan Portal Lapor Siswa berikut:', url);
      }
    });
  }

  const testGasBtn = document.getElementById('btn-test-gas');
  if (testGasBtn) {
    testGasBtn.addEventListener('click', async () => {
      const gasUrl = (document.getElementById('cfg-gas-url')?.value || '').trim();
      const gasToken = (document.getElementById('cfg-gas-token')?.value || '').trim();
      if (!gasUrl) {
        showToast('Isi URL Web App Google Apps Script terlebih dahulu.', true);
        return;
      }
      try {
        testGasBtn.disabled = true;
        testGasBtn.textContent = 'Menguji...';
        const sep = gasUrl.includes('?') ? '&' : '?';
        const res = await fetch(gasUrl + sep + 'action=list&token=' + encodeURIComponent(gasToken));
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || 'Token tidak cocok');
        const totalCloud = Array.isArray(json.items) ? json.items.length : 0;
        showToast('Koneksi Cloud GAS OK! Ditemukan ' + totalCloud + ' laporan tersimpan.');
      } catch (err) {
        showToast('Gagal terhubung ke GAS: ' + err.message, true);
      } finally {
        testGasBtn.disabled = false;
        testGasBtn.textContent = 'Uji Koneksi Cloud';
      }
    });
  }

  const openCloudGuideBtn = document.getElementById('btn-open-cloud-guide');
  if (openCloudGuideBtn) {
    openCloudGuideBtn.addEventListener('click', () => {
      state.petunjukTab = 'cloud';
      setActiveTab('petunjuk');
    });
  }

  const changePinForm = document.getElementById('form-change-op-pin');
  if (changePinForm) {
    changePinForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const oldPin = document.getElementById('pin-old').value;
      const newPin = document.getElementById('pin-new').value;
      const confPin = document.getElementById('pin-confirm').value;
      if (newPin.trim() !== confPin.trim()) {
        showToast('Konfirmasi PIN baru tidak sama.', true);
        return;
      }
      const btn = document.getElementById('btn-save-op-pin');
      try {
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Menyimpan PIN...';
        }
        const res = await changeOperatorPin({ oldPin, newPin });
        changePinForm.reset();
        showToast(
          res.cloudUpdated
            ? 'PIN Tim Pengelola berhasil diperbarui di perangkat ini & Server Cloud GAS!'
            : 'PIN Tim Pengelola berhasil diperbarui di perangkat ini.'
        );
      } catch (err) {
        showToast(err.message, true);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Simpan PIN Baru';
        }
      }
    });
  }
}

// =========================================================================
// BOOTSTRAP, NAVIGATION, PWA & SERVICE WORKER
// =========================================================================

function detectPwaPlatformInfo() {
  const ua = navigator.userAgent || '';
  const isStandalone = Boolean(
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
  );
  const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isIPhone = /iPhone|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIPad;
  const isInAppWebView = /WhatsApp|Instagram|FBAN|FBAV|Line/i.test(ua);
  let deviceLabel = 'PC / Laptop (Windows)';
  if (isIPhone) deviceLabel = 'iPhone (iOS)';
  else if (isIPad) deviceLabel = 'iPad (iPadOS)';
  else if (isAndroid) deviceLabel = 'HP / Tablet Android';
  else if (isMac) deviceLabel = 'Mac / MacBook (macOS)';
  return { isStandalone, isIPad, isIPhone, isAndroid, isMac, isInAppWebView, deviceLabel };
}

function openPwaInstallGuideModal() {
  const info = detectPwaPlatformInfo();
  const appUrl = window.location.origin + window.location.pathname;
  const isAppleTouch = info.isIPhone || info.isIPad;
  openModal([
    '<div class="modal-card" style="max-width:620px;">',
    '  <div class="modal-header">',
    '    <div><h2>Pasang Aplikasi SIM-PIP (Multi-Device PWA)</h2><small>Perangkat terdeteksi: <strong>', esc(info.deviceLabel), '</strong></small></div>',
    '    <button type="button" class="btn btn-sm" id="pwa-guide-close">Tutup</button>',
    '  </div>',
    '  <div class="modal-body">',
    info.isStandalone
      ? '<div class="alert alert-ok" style="margin-bottom:0.75rem;"><strong>Aplikasi Sudah Terinstal!</strong> Anda sedang membuka SIM-PIP sebagai aplikasi terpasang di perangkat ini.</div>'
      : '',
    info.isInAppWebView
      ? '<div class="alert alert-warn" style="margin-bottom:0.75rem;"><strong>Penting (Buka di Browser Utama):</strong> Sepertinya Anda membuka tautan di dalam aplikasi chat (WhatsApp). Ketuk menu titik tiga &rarr; <strong>Buka di Chrome / Safari</strong> terlebih dahulu agar opsi <em>Install App</em> muncul.</div>'
      : '',
    '    <div class="guide-step-list">',
    '      <div class="guide-step-item" style="', info.isAndroid ? 'border:2px solid #059669; border-radius:12px; padding:0.7rem;' : '', '"><div class="guide-num">1</div><div><strong>HP &amp; Tablet Android (Chrome / Edge / Samsung Internet)</strong><br>Ketuk ikon titik tiga (&#8942;) kanan atas &rarr; pilih <strong>Tambahkan ke Layar Utama / Install App</strong> &rarr; konfirmasi <strong>Install</strong>.</div></div>',
    '      <div class="guide-step-item" style="', isAppleTouch ? 'border:2px solid #059669; border-radius:12px; padding:0.7rem;' : '', '"><div class="guide-num">2</div><div><strong>iPhone (iOS) &amp; iPad (iPadOS) &mdash; Wajib Safari</strong><br>Buka tautan ini di <strong>Safari</strong> &rarr; ketuk ikon <strong>Bagikan (Share, kotak panah ke atas)</strong> &rarr; geser ke bawah &rarr; pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong> &rarr; ketuk <strong>Tambah</strong>.</div></div>',
    '      <div class="guide-step-item" style="', (!info.isAndroid && !isAppleTouch && !info.isMac) ? 'border:2px solid #059669; border-radius:12px; padding:0.7rem;' : '', '"><div class="guide-num">3</div><div><strong>PC / Laptop Windows (Chrome / Microsoft Edge)</strong><br>Klik ikon <strong>Install / Layar Berpanah</strong> di ujung kanan kotak alamat browser (atau menu <code>&#8942;</code> &rarr; <em>Save and share / Apps &rarr; Install SIM-PIP</em>).</div></div>',
    '      <div class="guide-step-item" style="', info.isMac ? 'border:2px solid #059669; border-radius:12px; padding:0.7rem;' : '', '"><div class="guide-num">4</div><div><strong>Mac / MacBook (Safari macOS / Chrome / Edge)</strong><br>Di <strong>Safari</strong>: klik menu <strong>File &rarr; Add to Dock...</strong> (atau tombol Share &rarr; Add to Dock). Di <strong>Chrome/Edge</strong>: klik ikon Install di ujung kanan address bar.</div></div>',
    '    </div>',
    '  </div>',
    '  <div class="modal-footer">',
    '    <button type="button" class="btn btn-primary" id="pwa-guide-copy">Salin Link Aplikasi</button>',
    '    <button type="button" class="btn btn-emerald" id="pwa-guide-ok">Mengerti</button>',
    '  </div>',
    '</div>'
  ].join(''));
  const closeFn = () => closeModal();
  const c1 = document.getElementById('pwa-guide-close');
  const c2 = document.getElementById('pwa-guide-ok');
  const cp = document.getElementById('pwa-guide-copy');
  if (c1) c1.addEventListener('click', closeFn);
  if (c2) c2.addEventListener('click', closeFn);
  if (cp) {
    cp.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(appUrl);
        showToast('Link aplikasi disalin! Tempel ke Safari/Chrome untuk instalasi.');
      } catch {
        window.prompt('Salin tautan aplikasi berikut:', appUrl);
      }
    });
  }
}

async function triggerInstallAppFlow() {
  const info = detectPwaPlatformInfo();
  if (info.isStandalone) {
    openPwaInstallGuideModal();
    return;
  }
  if (state.deferredInstallPrompt) {
    state.deferredInstallPrompt.prompt();
    const choice = await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    if (choice && choice.outcome === 'accepted') {
      showToast('Aplikasi SIM-PIP berhasil dipasang ke perangkat Anda!');
      if (btnInstallPwa) btnInstallPwa.classList.add('hidden');
      return;
    }
    return;
  }
  openPwaInstallGuideModal();
}

function bindGlobalNavigation() {
  document.getElementById('btn-brand-home').addEventListener('click', () => {
    setActiveTab('dashboard');
  });

  const opLoginBtn = document.getElementById('btn-operator-login');
  if (opLoginBtn) {
    opLoginBtn.addEventListener('click', () => openOperatorLoginModal('dashboard'));
  }

  const opLockBtn = document.getElementById('btn-operator-lock');
  if (opLockBtn) {
    opLockBtn.addEventListener('click', () => {
      setOperatorUnlockedState(false);
      showToast('Menu admin dikunci kembali ke Mode Aman Siswa.');
      setActiveTab('dashboard');
    });
  }

  document.querySelectorAll('.nav-btn[data-tab], .drawer-item[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });

  btnMoreMenu.addEventListener('click', () => {
    const isHidden = moreDrawer.classList.toggle('hidden');
    btnMoreMenu.setAttribute('aria-expanded', String(!isHidden));
  });

  const themeBtn = document.getElementById('btn-theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      toggleThemeMode();
      syncThemeCardUi();
    });
  }

  document.getElementById('btn-refresh-cache').addEventListener('click', async () => {
    await initDatabase(true);
    const prof = getCache().profil || {};
    if (String(prof.gasWebhookUrl || '').trim()) {
      await Promise.allSettled([
        pullAgendasFromGasCloud(prof.gasWebhookUrl, prof.gasToken),
        pullPublicProfilFromGasCloud(prof.gasWebhookUrl, prof.gasToken)
      ]);
      applyBrandLogosToShell();
      mountPipWhatsappWidget();
    }
    renderCurrentView();
    showToast('Data, logo, WA tim & agenda disinkronkan ulang.');
    maybeNotifyUpcomingAgendas(true);
  });

  const pwaInfo = detectPwaPlatformInfo();
  if (btnInstallPwa && pwaInfo.isStandalone) {
    btnInstallPwa.classList.add('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    if (btnInstallPwa) btnInstallPwa.classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    if (btnInstallPwa) btnInstallPwa.classList.add('hidden');
    showToast('SIM-PIP telah terpasang di layar utama / desktop Anda!');
  });

  if (btnInstallPwa) {
    btnInstallPwa.addEventListener('click', () => triggerInstallAppFlow());
  }

  setupServiceWorkerAndUpdates();
}

let swRegistrationRef = null;
let pendingSwWorker = null;
let refreshingForAppUpdate = false;
let updateBannerNotifiedKey = '';
let lastUpdateCheckAt = 0;

function compareSemver(a, b) {
  const pa = String(a || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

async function applyAppUpdateNow() {
  const applyBtn = document.getElementById('btn-apply-app-update');
  if (applyBtn) {
    applyBtn.disabled = true;
    applyBtn.textContent = 'Memperbarui...';
  }
  refreshingForAppUpdate = true;

  if (pendingSwWorker) {
    try {
      pendingSwWorker.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(() => {
        if (refreshingForAppUpdate) window.location.reload();
      }, 1500);
      return;
    } catch {}
  }

  if ('caches' in window) {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {}
  }
  window.location.reload();
}

function showAppUpdateBanner({ newVersion = '', notes = '', swWorker = null } = {}) {
  if (swWorker) pendingSwWorker = swWorker;
  const bannerEl = document.getElementById('app-update-banner');
  if (!bannerEl) return;

  const verBadge = newVersion ? 'v' + newVersion : 'Versi Baru';
  const desc =
    notes ||
    'Versi baru aplikasi SIM-PIP siap dipasang. Data siswa, foto, dan agenda di perangkat tetap aman.';

  bannerEl.innerHTML = [
    '<div class="app-update-inner">',
    '  <div class="app-update-text">',
    '    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
    '    <div>',
    '      <strong>Pembaruan Aplikasi Tersedia (', esc(verBadge), ')</strong>',
    '      <small>', esc(desc), '</small>',
    '    </div>',
    '  </div>',
    '  <div class="app-update-actions">',
    '    <button type="button" class="btn btn-sm btn-emerald" id="btn-apply-app-update">Perbarui Sekarang</button>',
    '    <button type="button" class="btn btn-sm" id="btn-dismiss-app-update">Nanti</button>',
    '  </div>',
    '</div>'
  ].join('');
  bannerEl.classList.remove('hidden');

  const applyBtn = document.getElementById('btn-apply-app-update');
  const dismissBtn = document.getElementById('btn-dismiss-app-update');
  if (applyBtn) applyBtn.addEventListener('click', applyAppUpdateNow);
  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      bannerEl.classList.add('hidden');
    });
  }

  const key = verBadge + '|' + Boolean(swWorker);
  if (updateBannerNotifiedKey !== key) {
    updateBannerNotifiedKey = key;
    showToast('Pembaruan aplikasi ' + verBadge + ' tersedia! Klik "Perbarui Sekarang".');
  }
}

async function checkForAppUpdate(manual = false) {
  lastUpdateCheckAt = Date.now();
  if (swRegistrationRef && typeof swRegistrationRef.update === 'function') {
    try {
      await swRegistrationRef.update();
    } catch {}
  }

  let remoteData = null;
  if (window.location.protocol !== 'file:') {
    try {
      const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) remoteData = await res.json();
    } catch {}
  }

  if (remoteData && remoteData.version && compareSemver(remoteData.version, APP_VERSION) > 0) {
    showAppUpdateBanner({
      newVersion: remoteData.version,
      notes: remoteData.notes || ''
    });
    return true;
  }

  const waiting = pendingSwWorker || (swRegistrationRef && swRegistrationRef.waiting);
  if (waiting) {
    showAppUpdateBanner({
      newVersion: remoteData && remoteData.version ? remoteData.version : '',
      notes: remoteData && remoteData.notes ? remoteData.notes : '',
      swWorker: waiting
    });
    return true;
  }

  if (manual) {
    showToast('Aplikasi SIM-PIP sudah menggunakan versi terbaru (v' + APP_VERSION + ').');
  }
  return false;
}

function setupServiceWorkerAndUpdates() {
  const checkBtn = document.getElementById('btn-check-update');
  if (checkBtn) {
    checkBtn.addEventListener('click', () => checkForAppUpdate(true));
  }

  const verEl = document.getElementById('app-version-label');
  if (verEl) verEl.textContent = 'v' + APP_VERSION;

  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshingForAppUpdate) {
        refreshingForAppUpdate = false;
        window.location.reload();
      }
    });

    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        swRegistrationRef = reg;
        if (reg.waiting) {
          showAppUpdateBanner({ swWorker: reg.waiting });
        }
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              showAppUpdateBanner({ swWorker: newWorker });
            }
          });
        });
      })
      .catch((err) => {
        console.warn('SW registration skipped:', err);
      });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastUpdateCheckAt > 300000) {
      checkForAppUpdate(false);
    }
    if (document.visibilityState === 'visible' && isOperatorUnlocked() && getSessionAdminPin() && !masterSyncInFlight) {
      const profVis = getCache().profil || {};
      if (String(profVis.gasWebhookUrl || '').trim()) {
        syncMasterTwoWayWithGasCloud({ force: false, updatedBy: 'Tim PIP' })
          .then((syncRes) => {
            if (syncRes && syncRes.direction === 'pulled') {
              syncPublicPipNotifsBridge(getCache());
              refreshWhatsappNotifications();
              showToast(`Master PIP diperbarui otomatis (Rev #${syncRes.rev}).`);
              renderCurrentView();
            }
          })
          .catch(() => {});
      }
    }
  });
  window.addEventListener('online', () => {
    checkForAppUpdate(false);
  });
}

function maybeNotifyUpcomingAgendas(forceCheck = false) {
  syncPublicPipNotifsBridge(getCache());
  refreshWhatsappNotifications();
  const isStudentMode = !isOperatorUnlocked() || state.activeTab === 'lapor';
  const info = getPipNotificationsFromCache(getCache(), { includeTeamOnly: !isStudentMode, maxDaysAhead: 14 });
  if (!info.items.length) return;
  const sig = info.items.map((a) => a.id).join('|');
  try {
    if (!forceCheck && sessionStorage.getItem('simpip_agenda_notif_sig') === sig) return;
    sessionStorage.setItem('simpip_agenda_notif_sig', sig);
  } catch {}
  const first = info.unread[0] || info.items[0];
  const prefix = first.countdownLabel ? first.countdownLabel + ' • ' + first.kindLabel : first.kindLabel;
  const extraCount = info.unreadCount > 1 ? ' (+' + (info.unreadCount - 1) + ' info lain di gelembung WA)' : ' (Cek gelembung WA)';
  showToast(prefix + ': ' + first.title + extraCount);
  if (first.daysUntil === 0 || first.urgency === 'deadline') {
    playPipNotifChime();
  }
}

async function bootstrap() {
  initThemeManager();
  const yearEl = document.getElementById('footer-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  bindGlobalNavigation();
  try {
    await initDatabase();
    onMasterDataChanged(scheduleAutoPushMaster);
    // Clear false localDirty flag caused by earlier pullPublicProfilFromGasCloud calls when no local data exists
    const initMeta = getMasterSyncMeta();
    const initLocalTotal = (getCache().penerima || []).length + (getCache().nominasi || []).length + (getCache().waliList || []).length;
    if (initMeta.localDirty && initMeta.rev === 0 && initLocalTotal === 0) {
      setMasterSyncMeta({ localDirty: false });
    }
    const setupRes = await absorbPipSetupFromHash();
    if (setupRes && setupRes.absorbed) {
      showToast('Koneksi Cloud GAS Tim PIP berhasil dipasang otomatis dari Link Setup!');
    }
    applyBrandLogosToShell();
    mountPipWhatsappWidget();
    initPipBottomDock({
      onSelectTab: (tab) => setActiveTab(tab),
      onOpenCalendar: () => jumpToPipCalendarDate(state.calendarState.selectedIso || getTodayIsoDate()),
      onInstall: () => triggerInstallAppFlow(),
      onLogin: () => openOperatorLoginModal('dashboard'),
      onLock: () => {
        setOperatorUnlockedState(false);
        showToast('Menu admin dikunci kembali ke Mode Aman Siswa.');
        setActiveTab('dashboard');
      },
      isUnlockedFn: () => isOperatorUnlocked(),
      getActiveTabFn: () => state.activeTab
    });
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    const nisnParam = params.get('nisn');
    if (nisnParam) {
      state.portalState.nisnInput = String(nisnParam).trim();
    }
    const hashTab = window.location.hash.replace('#', '');
    const validTabs = ['dashboard', 'siswa', 'cetak', 'nominasi', 'nota', 'wali', 'dokumen_tim', 'sync', 'pengaturan', 'lapor', 'petunjuk'];
    const unlocked = isOperatorUnlocked() && modeParam !== 'lapor';
    setOperatorUnlockedState(unlocked);
    if (!unlocked) {
      if (modeParam === 'lapor' || nisnParam) {
        state.activeTab = 'lapor';
      } else if (hashTab === 'dashboard' || hashTab === 'lapor' || hashTab === 'petunjuk') {
        state.activeTab = hashTab;
      } else {
        state.activeTab = 'dashboard';
      }
    } else if (validTabs.includes(hashTab)) {
      state.activeTab = hashTab;
    } else {
      state.activeTab = 'dashboard';
    }
    setActiveTab(state.activeTab);
    maybeNotifyUpcomingAgendas(true);
    setTimeout(() => {
      checkForAppUpdate(false);
    }, 1200);

    const prof = getCache().profil || {};
    if (String(prof.gasWebhookUrl || '').trim()) {
      const initPulls = [
        pullAgendasFromGasCloud(prof.gasWebhookUrl, prof.gasToken),
        pullPublicProfilFromGasCloud(prof.gasWebhookUrl, prof.gasToken)
      ];
      if (unlocked && getSessionAdminPin()) {
        initPulls.push(syncMasterTwoWayWithGasCloud({ force: false, updatedBy: 'Tim PIP' }));
      }
      Promise.allSettled(initPulls)
        .then((results) => {
          const agOk = results[0] && results[0].status === 'fulfilled' && results[0].value && results[0].value.ok;
          const pubOk = results[1] && results[1].status === 'fulfilled' && results[1].value && results[1].value.ok;
          const masterRes = results[2] && results[2].status === 'fulfilled' ? results[2].value : null;
          if (pubOk) {
            applyBrandLogosToShell();
            mountPipWhatsappWidget();
          }
          if (agOk || pubOk || (masterRes && (masterRes.direction === 'pulled' || masterRes.direction === 'pushed'))) {
            syncPublicPipNotifsBridge(getCache());
            refreshWhatsappNotifications();
            if (state.activeTab === 'dashboard' || state.activeTab === 'lapor' || state.activeTab === 'pengaturan' || state.activeTab === 'siswa' || state.activeTab === 'nominasi' || state.activeTab === 'wali') {
              renderCurrentView();
            }
            maybeNotifyUpcomingAgendas(false);
          }
        })
        .catch(() => {});
    }
  } catch (err) {
    mainEl.innerHTML = `<div class="alert alert-danger">Gagal menginisialisasi database lokal: ${esc(err.message)}</div>`;
  }
}

bootstrap();
