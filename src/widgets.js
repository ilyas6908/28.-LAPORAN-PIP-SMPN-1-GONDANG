import { getTeamWaContacts } from './db.js';
import { formatIndonesianWaNumber } from './exporters.js';
import { esc } from './templates.js';

export const WHATSAPP_CTA_DISPLAY = '+628315882350';
export const WHATSAPP_CTA_INTL = '628315882350';
export const PIP_READ_NOTIF_KEY = 'simpip_read_notif_v1';
export const PIP_NOTIF_MUTED_KEY = 'simpip_notif_muted_v1';
export const PIP_THEME_KEY = 'simpip_theme_mode_v1';
export const SIM_PIP_BRIDGE_KEY = 'sim_pip_public_notifs_v1';

let waWidgetCtrl = null;
let heroTypingTimer = null;

export function getThemeMode() {
  try {
    return localStorage.getItem(PIP_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyThemeMode(mode = 'light') {
  const isDark = mode === 'dark';
  try {
    localStorage.setItem(PIP_THEME_KEY, isDark ? 'dark' : 'light');
  } catch {}
  document.body.classList.toggle('theme-dark', isDark);
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#070d18' : '#0f172a');
  return mode;
}

export function toggleThemeMode() {
  const next = getThemeMode() === 'dark' ? 'light' : 'dark';
  applyThemeMode(next);
  return next;
}

export function initThemeManager() {
  return applyThemeMode(getThemeMode());
}

/**
 * Extracts at most two uppercase initials from a full name (e.g. "Raka Pratama" -> "RP").
 */
export function getAvatarInitials(fullName = '') {
  const words = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) {
    return words[0].slice(0, 1).toUpperCase();
  }
  return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
}

export function startHeroTypingLoop(targetEl, phrases = []) {
  if (heroTypingTimer) {
    clearTimeout(heroTypingTimer);
    heroTypingTimer = null;
  }
  if (!targetEl || !phrases.length) return;
  let phraseIdx = 0;
  let charIdx = 0;
  let deleting = false;

  const tick = () => {
    if (!document.body.contains(targetEl)) {
      heroTypingTimer = null;
      return;
    }
    const word = String(phrases[phraseIdx] || '');
    if (!deleting) {
      charIdx = Math.min(word.length, charIdx + 1);
      targetEl.textContent = word.slice(0, charIdx);
      if (charIdx >= word.length) {
        deleting = true;
        heroTypingTimer = setTimeout(tick, 1750);
        return;
      }
      heroTypingTimer = setTimeout(tick, 52);
    } else {
      charIdx = Math.max(0, charIdx - 1);
      targetEl.textContent = word.slice(0, charIdx);
      if (charIdx === 0) {
        deleting = false;
        phraseIdx = (phraseIdx + 1) % phrases.length;
        heroTypingTimer = setTimeout(tick, 320);
        return;
      }
      heroTypingTimer = setTimeout(tick, 28);
    }
  };

  targetEl.textContent = '';
  heroTypingTimer = setTimeout(tick, 220);
}

const BULAN_INDO = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const BULAN_MAP = {
  januari: 1, jan: 1,
  februari: 2, feb: 2, peb: 2,
  maret: 3, mar: 3,
  april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, jun: 6,
  juli: 7, jul: 7,
  agustus: 8, agu: 8, agt: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  oktober: 10, okt: 10, oct: 10,
  november: 11, nov: 11, nop: 11,
  desember: 12, des: 12, dec: 12
};

const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const HARI_PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function toIsoDate(year, monthIndex, day) {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return year + '-' + mm + '-' + dd;
}

export function getTodayIsoDate() {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function getDaysUntilIso(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const targetMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const todayMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((targetMs - todayMs) / 86400000);
}

export function getCountdownMeta(isoDate) {
  const days = getDaysUntilIso(isoDate);
  if (days === null) return { days: null, label: '', tone: 'default' };
  if (days === 0) return { days: 0, label: 'HARI INI', tone: 'today' };
  if (days === 1) return { days: 1, label: 'BESOK', tone: 'soon' };
  if (days > 1 && days <= 14) return { days, label: 'H-' + days, tone: days <= 3 ? 'soon' : 'upcoming' };
  if (days > 14) return { days, label: formatIndonesianLetterDate(isoDate), tone: 'default' };
  return { days, label: 'Lewat ' + Math.abs(days) + ' hr', tone: 'past' };
}

export function formatDisplayPlus62(raw) {
  const digits = formatIndonesianWaNumber(raw);
  if (!digits) return WHATSAPP_CTA_DISPLAY;
  return '+' + digits;
}

export function isPipNotifMuted() {
  try {
    return localStorage.getItem(PIP_NOTIF_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setPipNotifMuted(muted) {
  try {
    localStorage.setItem(PIP_NOTIF_MUTED_KEY, muted ? '1' : '0');
  } catch {}
}

export function getReadPipNotifIds() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PIP_READ_NOTIF_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveReadPipNotifIds(ids) {
  try {
    const uniq = Array.from(new Set((ids || []).filter(Boolean))).slice(-200);
    localStorage.setItem(PIP_READ_NOTIF_KEY, JSON.stringify(uniq));
  } catch {}
}

export function markPipNotificationRead(id) {
  if (!id) return;
  const cur = getReadPipNotifIds();
  if (!cur.includes(id)) {
    cur.push(id);
    saveReadPipNotifIds(cur);
  }
}

export function markAllPipNotificationsRead(cache, opts = {}) {
  const info = getPipNotificationsFromCache(cache, { ...opts, maxDaysAhead: 60 });
  const cur = getReadPipNotifIds();
  info.items.forEach((it) => {
    if (!cur.includes(it.id)) cur.push(it.id);
  });
  saveReadPipNotifIds(cur);
  return 0;
}

export function playPipNotifChime() {
  if (isPipNotifMuted()) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {}
}

export function formatIndonesianFullDate(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(isoDate || '');
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(y, mo, d);
  const dayName = HARI_PANJANG[dt.getDay()] || '';
  return dayName + ', ' + d + ' ' + (BULAN_INDO[mo] || '') + ' ' + y;
}

export function formatIndonesianLetterDate(isoDate) {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  return String(d).padStart(2, '0') + ' ' + (BULAN_INDO[mo] || '') + ' ' + y;
}

/**
 * Parses common ISO, DD-MM-YYYY, DD/MM/YYYY, or Indonesian text date strings into YYYY-MM-DD.
 */
export function parseFlexibleDateToIso(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';

  const isoMatch = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return isoMatch[1] + '-' + isoMatch[2] + '-' + isoMatch[3];

  const slashMatch = text.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (slashMatch) {
    const dd = String(Number(slashMatch[1])).padStart(2, '0');
    const mm = String(Number(slashMatch[2])).padStart(2, '0');
    return slashMatch[3] + '-' + mm + '-' + dd;
  }

  const indoMatch = text.toLowerCase().match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (indoMatch && BULAN_MAP[indoMatch[2]]) {
    const dd = String(Number(indoMatch[1])).padStart(2, '0');
    const mm = String(BULAN_MAP[indoMatch[2]]).padStart(2, '0');
    return indoMatch[3] + '-' + mm + '-' + dd;
  }

  return '';
}

/**
 * Extracts real PIP schedule, custom agendas, & submission events from local IndexedDB cache.
 */
export function collectCalendarEventsFromCache(cache, { includeTeamOnly = true } = {}) {
  const map = new Map();
  const pushEvent = (iso, evt) => {
    if (!iso) return;
    if (!map.has(iso)) map.set(iso, []);
    const list = map.get(iso);
    const exists = !evt.isCustomAgenda && list.some((item) => item.title === evt.title && item.kind === evt.kind);
    if (!exists) list.push(evt);
  };

  const agendas = (cache && cache.agendaList) || [];
  agendas.forEach((ag) => {
    if (!includeTeamOnly && ag.audience === 'team') return;
    const parts = [];
    if (ag.waktu) parts.push(ag.waktu);
    if (ag.lokasi) parts.push(ag.lokasi);
    if (ag.catatan) parts.push(ag.catatan);
    pushEvent(ag.tanggal, {
      kind: 'agenda',
      isCustomAgenda: true,
      agenda: ag,
      title: ag.judul,
      detail: parts.join(' • ') || 'Agenda kegiatan PIP terjadwal'
    });
  });

  const profil = (cache && cache.profil) || {};
  const tglKetIso = parseFlexibleDateToIso(profil.tglSuratKet);
  if (tglKetIso) {
    pushEvent(tglKetIso, {
      kind: 'sk',
      title: 'Tanggal Surat Keterangan & Pemberitahuan PIP',
      detail: profil.noSuratKet || 'Dokumen surat resmi sekolah'
    });
  }

  const tglNomIso = parseFlexibleDateToIso(profil.tglSuratNom);
  if (tglNomIso) {
    pushEvent(tglNomIso, {
      kind: 'sk',
      title: 'Tanggal Surat Keterangan Aktivasi SK Nominasi',
      detail: profil.noSuratNom || 'Arsip aktivasi rekening SimPel'
    });
  }

  const tglTimIso = parseFlexibleDateToIso(profil.tglSuratTimPip);
  if (tglTimIso) {
    pushEvent(tglTimIso, {
      kind: 'sk',
      title: 'Penetapan SK Tim Pengelola GNOTA Mandiri & PIP',
      detail: profil.noSuratTimPip || 'Susunan Tim PIP SMPN 1 Gondang'
    });
  }

  const penerima = (cache && cache.penerima) || [];
  const cairCounter = new Map();
  penerima.forEach((s) => {
    const iso = parseFlexibleDateToIso(s.tanggalCair);
    if (iso) {
      cairCounter.set(iso, (cairCounter.get(iso) || 0) + 1);
    }
  });
  cairCounter.forEach((count, iso) => {
    pushEvent(iso, {
      kind: 'cair',
      title: 'Pencairan Dana PIP Tercatat (' + count + ' siswa)',
      detail: 'Tercatat pada data penerima aktif SIM-PIP'
    });
  });

  const nominasi = (cache && cache.nominasi) || [];
  const nomDeadlines = new Map();
  nominasi.forEach((n) => {
    const deadlineIso = parseFlexibleDateToIso(n.keteranganPencairan);
    if (deadlineIso) {
      nomDeadlines.set(deadlineIso, (nomDeadlines.get(deadlineIso) || 0) + 1);
    }
  });
  nomDeadlines.forEach((count, iso) => {
    pushEvent(iso, {
      kind: 'deadline',
      title: 'Batas Akhir Aktivasi Rekening Nominasi (' + count + ' siswa)',
      detail: 'Pastikan aktivasi rekening SimPel selesai sebelum tanggal ini'
    });
  });

  if (cache && cache.penggunaanMap) {
    const usageCounter = new Map();
    cache.penggunaanMap.forEach((u) => {
      const iso = parseFlexibleDateToIso(u.tanggalCairAktual) || parseFlexibleDateToIso(u.tanggalLaporan);
      if (iso) {
        usageCounter.set(iso, (usageCounter.get(iso) || 0) + 1);
      }
    });
    usageCounter.forEach((count, iso) => {
      pushEvent(iso, {
        kind: 'laporan',
        title: 'Input / Pelaporan Penggunaan Dana (' + count + ' siswa)',
        detail: 'Data rincian belanja atau laporan wali masuk pada tanggal ini'
      });
    });
  }

  return map;
}

export function getPipNotificationsFromCache(cache, { includeTeamOnly = true, maxDaysAhead = 30 } = {}) {
  const eventsMap = collectCalendarEventsFromCache(cache, { includeTeamOnly });
  const readSet = new Set(getReadPipNotifIds());
  const items = [];

  eventsMap.forEach((evts, iso) => {
    const days = getDaysUntilIso(iso);
    if (days === null || days < 0 || days > maxDaysAhead) return;
    const cd = getCountdownMeta(iso);

    evts.forEach((ev) => {
      if (ev.isCustomAgenda && ev.agenda && ev.agenda.notifyActive === false) return;
      const isTeam = Boolean(ev.isCustomAgenda && ev.agenda && ev.agenda.audience === 'team');
      const sig = ev.isCustomAgenda && ev.agenda
        ? 'ag:' + ev.agenda.id + ':' + (ev.agenda.updatedAt || iso)
        : 'ev:' + ev.kind + ':' + iso + ':' + ev.title;
      let urgency = 'upcoming';
      if (days === 0) urgency = 'today';
      else if (ev.kind === 'deadline' && days <= 7) urgency = 'deadline';
      else if (days === 1) urgency = 'soon';
      else if (ev.kind === 'cair' && days <= 7) urgency = 'cair';

      const kindLabel = ev.kind === 'deadline'
        ? 'BATAS AKTIVASI'
        : ev.kind === 'cair'
          ? 'PENCAIRAN'
          : ev.kind === 'sk'
            ? 'SK RESMI'
            : ev.kind === 'laporan'
              ? 'LAPORAN'
              : 'AGENDA';

      items.push({
        id: sig,
        date: iso,
        daysUntil: days,
        countdownLabel: cd.label,
        countdownTone: cd.tone,
        kind: ev.kind,
        kindLabel,
        isTeam,
        urgency,
        title: ev.title,
        detail: ev.detail || '',
        isRead: readSet.has(sig)
      });
    });
  });

  const rank = { today: 0, deadline: 1, soon: 2, cair: 3, upcoming: 4 };
  items.sort((a, b) => {
    const ra = rank[a.urgency] !== undefined ? rank[a.urgency] : 9;
    const rb = rank[b.urgency] !== undefined ? rank[b.urgency] : 9;
    if (ra !== rb) return ra - rb;
    return a.date.localeCompare(b.date) || a.title.localeCompare(b.title);
  });

  const unread = items.filter((it) => !it.isRead);
  return {
    items,
    unread,
    unreadCount: unread.length,
    todayCount: items.filter((it) => it.daysUntil === 0).length,
    urgentCount: items.filter((it) => it.daysUntil === 0 || it.urgency === 'deadline').length
  };
}

/**
 * Publishes ONLY public (non-team) active PIP notifications to localStorage so the parent
 * SIM Sekolah Pro WA bubble can display a unified red badge when hosted on the same origin.
 */
export function syncPublicPipNotifsBridge(cache) {
  try {
    const info = getPipNotificationsFromCache(cache, { includeTeamOnly: false, maxDaysAhead: 45 });
    const payload = {
      updatedAt: new Date().toISOString(),
      items: info.items.slice(0, 12).map((it) => ({
        id: it.id,
        date: it.date,
        kind: it.countdownLabel || it.kindLabel,
        rawKind: it.kind,
        title: it.title,
        body: it.detail,
        urgency: it.urgency === 'today' ? 'today' : (it.urgency === 'deadline' ? 'important' : (it.urgency === 'soon' ? 'soon' : 'upcoming')),
        target: 'pip'
      }))
    };
    localStorage.setItem(SIM_PIP_BRIDGE_KEY, JSON.stringify(payload));
  } catch {}
}

export function buildAgendaWhatsAppUrl(agenda, profil = {}) {
  const school = profil.nomenklatur || 'SMPN 1 Gondang';
  const lines = [
    '*INFO AGENDA PIP - ' + school + '*',
    'Agenda: *' + (agenda.judul || '') + '*',
    'Tanggal: ' + formatIndonesianFullDate(agenda.tanggal)
  ];
  if (agenda.waktu) lines.push('Waktu: ' + agenda.waktu);
  if (agenda.lokasi) lines.push('Lokasi: ' + agenda.lokasi);
  if (agenda.catatan) lines.push('Catatan: ' + agenda.catatan);
  lines.push('Sasaran: ' + (agenda.audience === 'team' ? 'Tim Pengelola PIP' : 'Siswa, Orang Tua & Tim PIP'));
  lines.push('Silakan cek aplikasi SIM-PIP untuk detail dan jadwal terbaru.');
  return 'https://wa.me/?text=' + encodeURIComponent(lines.join('\n'));
}

export function renderUpcomingAgendaBannerHtml(agendas = [], { isStudentPortal = false, gasConfigured = false } = {}) {
  const notifyItems = (agendas || []).filter((a) => a && a.notifyActive !== false);
  const todayIso = getTodayIsoDate();

  if (!notifyItems.length) {
    return '';
  }

  const topItems = notifyItems.slice(0, 3);
  const itemsHtml = topItems
    .map((ag) => {
      const cd = getCountdownMeta(ag.tanggal);
      const isToday = cd.days === 0;
      const cdClass = cd.tone === 'today' ? 'is-today' : (cd.tone === 'soon' ? 'is-soon' : '');
      const audText = ag.audience === 'team' ? 'Khusus Tim PIP' : 'Siswa & Tim';
      const metaParts = [];
      if (ag.waktu) metaParts.push(ag.waktu);
      if (ag.lokasi) metaParts.push(ag.lokasi);
      return (
        '<div class="agenda-notice-item' + (isToday ? ' is-today' : '') + '">' +
        '  <div class="agenda-notice-main">' +
        '    <div class="agenda-notice-badges">' +
        '      <span class="agenda-countdown-pill ' + cdClass + '">' + esc(cd.label || formatIndonesianLetterDate(ag.tanggal)) + '</span>' +
        '      <span class="badge badge-blue">' + esc(formatIndonesianLetterDate(ag.tanggal)) + '</span>' +
        '      <span class="badge badge-warn">' + esc(audText) + '</span>' +
        '    </div>' +
        '    <strong>' + esc(ag.judul) + '</strong>' +
        (metaParts.length ? '<div class="agenda-notice-meta">' + esc(metaParts.join(' • ')) + '</div>' : '') +
        (ag.catatan ? '<div class="agenda-notice-note">' + esc(ag.catatan) + '</div>' : '') +
        '  </div>' +
        '  <button type="button" class="btn btn-sm" data-jump-agenda-iso="' + esc(ag.tanggal) + '">' +
        (isStudentPortal ? 'Lihat Kalender' : 'Buka di Kalender') +
        '</button>' +
        '</div>'
      );
    })
    .join('');

  const syncHintHtml =
    !isStudentPortal && !gasConfigured
      ? '<div class="agenda-sync-note">Mode lokal aktif: agar agenda ini otomatis muncul di HP siswa &amp; perangkat Tim Pengelola lain, aktifkan <strong>Google Apps Script</strong> di tab Pengaturan (atau ekspor Backup / salin ke <code>DEFAULT_AGENDA_PIP</code> di <code>src/seed-data.js</code>).</div>'
      : '';

  return [
    '<div class="agenda-notice-strip no-print">',
    '  <div class="agenda-notice-header">',
    '    <div class="agenda-notice-title">',
    '      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    '      <span>', isStudentPortal ? 'Pengumuman &amp; Agenda Kegiatan PIP Sekolah' : 'Pengumuman Agenda Kegiatan PIP Aktif (' + notifyItems.length + ')', '</span>',
    '    </div>',
    notifyItems.length > 3 ? '<span class="badge badge-blue">+' + (notifyItems.length - 3) + ' agenda lainnya di kalender</span>' : '',
    '  </div>',
    '  <div class="agenda-notice-list">', itemsHtml, '</div>',
    syncHintHtml,
    '</div>'
  ].join('');
}

/**
 * Renders a compact, modern 2-column Calendar Grid (Min - Sab, 7 columns)
 * with flowing gradient border wrapper, multi-color event dots, legend, category filters,
 * countdown badges, and optional Agenda CRUD.
 */
export function renderCalendarGridHtml({ year, month, selectedIso, eventsMap, editable = false, editorAgenda = null, filterKind = 'all' }) {
  const safeYear = Number.isFinite(year) ? year : new Date().getFullYear();
  const safeMonth = Number.isFinite(month) ? month : new Date().getMonth();
  const todayIso = getTodayIsoDate();
  const activeFilter = filterKind || 'all';

  const firstWeekday = new Date(safeYear, safeMonth, 1).getDay(); // 0 (Min) .. 6 (Sab)
  const daysInMonth = new Date(safeYear, safeMonth + 1, 0).getDate();
  const daysInPrevMonth = new Date(safeYear, safeMonth, 0).getDate();

  const prevMonthYear = safeMonth === 0 ? safeYear - 1 : safeYear;
  const prevMonthIdx = safeMonth === 0 ? 11 : safeMonth - 1;
  const nextMonthYear = safeMonth === 11 ? safeYear + 1 : safeYear;
  const nextMonthIdx = safeMonth === 11 ? 0 : safeMonth + 1;

  const cells = [];

  for (let i = firstWeekday - 1; i >= 0; i--) {
    const dayNum = daysInPrevMonth - i;
    const iso = toIsoDate(prevMonthYear, prevMonthIdx, dayNum);
    cells.push({ iso, dayNum, isOutside: true, weekdayIdx: cells.length % 7 });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = toIsoDate(safeYear, safeMonth, d);
    cells.push({ iso, dayNum: d, isOutside: false, weekdayIdx: cells.length % 7 });
  }

  let trailingDay = 1;
  while (cells.length % 7 !== 0) {
    const iso = toIsoDate(nextMonthYear, nextMonthIdx, trailingDay);
    cells.push({ iso, dayNum: trailingDay, isOutside: true, weekdayIdx: cells.length % 7 });
    trailingDay++;
  }

  const matchesFilter = (ev) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'sk') return ev.kind === 'sk' || ev.kind === 'laporan';
    return ev.kind === activeFilter;
  };

  const weekdayHeadersHtml = HARI_SINGKAT.map((h, idx) =>
    '<div class="cal-weekday' + (idx === 0 ? ' is-sunday' : '') + '">' + h + '</div>'
  ).join('');

  const dayButtonsHtml = cells
    .map((cell) => {
      const rawEvts = (eventsMap && eventsMap.get(cell.iso)) || [];
      const evts = rawEvts.filter(matchesFilter);
      const hasEvt = evts.length > 0;
      const isSelected = cell.iso === selectedIso;
      const isToday = cell.iso === todayIso;
      const classes = ['cal-day-btn'];
      if (cell.isOutside) classes.push('is-outside');
      if (cell.weekdayIdx === 0) classes.push('is-sunday');
      if (isToday) classes.push('is-today');
      if (isSelected) classes.push('is-selected');
      if (hasEvt) classes.push('has-event');

      const uniqueKinds = Array.from(new Set(evts.map((x) => x.kind || 'agenda'))).slice(0, 3);
      const dotsHtml = hasEvt
        ? '<span class="cal-dots-row" aria-hidden="true">' +
          uniqueKinds.map((k) => '<i class="cal-event-dot cal-dot-' + esc(k) + '"></i>').join('') +
          '</span>'
        : '';

      const evtTitle = hasEvt ? evts.map((x) => x.title).join(' | ') : formatIndonesianFullDate(cell.iso);
      return (
        '<button type="button" class="' + classes.join(' ') + '"' +
        ' data-cal-date="' + cell.iso + '"' +
        ' aria-pressed="' + (isSelected ? 'true' : 'false') + '"' +
        ' title="' + esc(evtTitle) + '">' +
        '<span>' + cell.dayNum + '</span>' +
        dotsHtml +
        '</button>'
      );
    })
    .join('');

  const selectedRawEvents = (eventsMap && eventsMap.get(selectedIso)) || [];
  const selectedEvents = selectedRawEvents.filter(matchesFilter);
  const selectedCountdown = getCountdownMeta(selectedIso);
  const selectedCdBadge = selectedCountdown.label && selectedCountdown.tone !== 'default'
    ? '<span class="agenda-countdown-pill ' + (selectedCountdown.tone === 'today' ? 'is-today' : (selectedCountdown.tone === 'soon' ? 'is-soon' : (selectedCountdown.tone === 'past' ? 'is-past' : ''))) + '">' + esc(selectedCountdown.label) + '</span>'
    : '';

  const filterDef = [
    { key: 'all', label: 'Semua' },
    { key: 'agenda', label: 'Agenda' },
    { key: 'deadline', label: 'Aktivasi' },
    { key: 'cair', label: 'Pencairan' }
  ];
  const filterBarHtml =
    '<div class="cal-filter-bar" role="tablist" aria-label="Filter kategori jadwal PIP">' +
    filterDef
      .map(
        (f) =>
          '<button type="button" class="cal-filter-chip' + (activeFilter === f.key ? ' is-active' : '') + '" data-cal-filter="' + f.key + '" role="tab" aria-selected="' + (activeFilter === f.key ? 'true' : 'false') + '">' +
          esc(f.label) +
          '</button>'
      )
      .join('') +
    '</div>';

  const agendaBoxTopHtml = editable
    ? '<p class="cal-agenda-empty">Klik tanggal mana saja di kalender untuk langsung menulis Agenda / Pengumuman baru pada tanggal tersebut.</p>'
    : '<p class="cal-agenda-empty">Belum ada agenda PIP terjadwal pada tanggal ini. <button type="button" class="btn-link-inline" data-cal-login-trigger="1" style="margin-left:4px;">Login Tim PIP untuk tambah agenda</button></p>';

  const agendaItemsHtml = selectedEvents.length
    ? '<ul class="cal-agenda-list">' +
      selectedEvents
        .map((ev) => {
          const ag = ev.agenda;
          const kindLabel = ev.kind === 'deadline' ? 'Batas Aktivasi' : (ev.kind === 'cair' ? 'Pencairan' : (ev.kind === 'sk' ? 'SK / Surat' : (ev.kind === 'laporan' ? 'Laporan' : 'Agenda PIP')));
          const badgeHtml =
            '<div class="cal-agenda-badges">' +
            '  <span class="badge cal-kind-pill-' + esc(ev.kind) + '">' + esc(kindLabel) + '</span>' +
            (ev.isCustomAgenda && ag
              ? '  <span class="badge ' + (ag.audience === 'team' ? 'badge-warn' : 'badge-ok') + '">' + (ag.audience === 'team' ? 'Khusus Tim PIP' : 'Siswa &amp; Tim') + '</span>' +
                (ag.notifyActive !== false ? '<span class="badge badge-blue">Notif WA Aktif</span>' : '')
              : '') +
            '</div>';
          const actionBtnsHtml = editable && ev.isCustomAgenda && ag
            ? '<div class="cal-agenda-actions">' +
              '  <button type="button" class="btn btn-sm" data-cal-edit="' + esc(ag.id) + '">Ubah</button>' +
              '  <button type="button" class="btn btn-sm btn-emerald" data-cal-wa="' + esc(ag.id) + '">Bagikan WA</button>' +
              '  <button type="button" class="btn btn-sm btn-danger" data-cal-del="' + esc(ag.id) + '">Hapus</button>' +
              '</div>'
            : '';
          return (
            '<li class="cal-agenda-item cal-kind-' + esc(ev.kind) + '">' +
            badgeHtml +
            '  <strong>' + esc(ev.title) + '</strong>' +
            '  <span>' + esc(ev.detail) + '</span>' +
            actionBtnsHtml +
            '</li>'
          );
        })
        .join('') +
      '</ul>'
    : (selectedRawEvents.length && activeFilter !== 'all'
        ? '<p class="cal-agenda-empty">Tidak ada jadwal kategori ini pada tanggal terpilih. Klik filter <strong>Semua</strong> untuk melihat agenda lainnya.</p>'
        : agendaBoxTopHtml);

  const editorFormHtml = editable && editorAgenda
    ? [
        '<form class="cal-form-card" id="cal-agenda-form">',
        '  <div class="cal-form-title">', editorAgenda.id ? 'Ubah Agenda / Pengumuman PIP' : 'Tambah Agenda / Pengumuman (' + esc(formatIndonesianLetterDate(editorAgenda.tanggal || selectedIso)) + ')', '</div>',
        '  <div class="cal-form-grid">',
        '    <div class="field"><label>Tanggal Kegiatan</label><input class="input" type="date" id="cal-ag-date" value="', esc(editorAgenda.tanggal || selectedIso), '" required></div>',
        '    <div class="field"><label>Waktu (Opsional)</label><input class="input" id="cal-ag-time" placeholder="mis. 08.00 - 11.00 WIB" value="', esc(editorAgenda.waktu || ''), '"></div>',
        '  </div>',
        '  <div class="field" style="margin-top:0.45rem;"><label>Judul Agenda / Pengumuman PIP</label><input class="input" id="cal-ag-title" placeholder="mis. Pencairan BRI Tahap 2 / Pengumuman Kumpul Berkas" value="', esc(editorAgenda.judul || ''), '" required></div>',
        '  <div class="cal-form-grid" style="margin-top:0.45rem;">',
        '    <div class="field"><label>Lokasi (Opsional)</label><input class="input" id="cal-ag-loc" placeholder="mis. BRI Unit Gondang / Ruang TU" value="', esc(editorAgenda.lokasi || ''), '"></div>',
        '    <div class="field"><label>Sasaran Pembaca</label><select class="input" id="cal-ag-aud">',
        '      <option value="all"', editorAgenda.audience !== 'team' ? ' selected' : '', '>Semua (Siswa, Ortu &amp; Tim PIP)</option>',
        '      <option value="team"', editorAgenda.audience === 'team' ? ' selected' : '', '>Khusus Tim Pengelola PIP</option>',
        '    </select></div>',
        '  </div>',
        '  <div class="field" style="margin-top:0.45rem;"><label>Catatan / Keterangan (Opsional)</label><textarea class="input" id="cal-ag-note" rows="2" placeholder="Syarat berkas atau arahan singkat...">' , esc(editorAgenda.catatan || ''), '</textarea></div>',
        '  <label class="cal-form-check"><input type="checkbox" id="cal-ag-notify"', editorAgenda.notifyActive !== false ? ' checked' : '', '> Tampilkan sebagai Banner, Toast &amp; Notifikasi Gelembung WA</label>',
        '  <div class="btn-row" style="margin-top:0.55rem;">',
        '    <button type="submit" class="btn btn-sm btn-emerald">Simpan Agenda</button>',
        '    <button type="button" class="btn btn-sm" id="cal-ag-cancel">Batal</button>',
        '  </div>',
        '</form>'
      ].join('')
    : '';

  return [
    '<div class="cal-widget">',
    '  <div class="cal-layout">',
    '    <div class="cal-left-col">',
    '      <div class="cal-header">',
    '        <div class="cal-title-wrap">',
    '          <span class="cal-month-name">', esc(BULAN_INDO[safeMonth]), ' ', safeYear, '</span>',
    '          <button type="button" class="cal-today-pill" data-cal-today="1" title="Kembali ke hari ini">Hari Ini</button>',
    '        </div>',
    '        <div class="cal-nav-group">',
    '          <button type="button" class="cal-nav-btn" data-cal-nav="prev" aria-label="Bulan sebelumnya" title="Bulan sebelumnya">',
    '            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="15 18 9 12 15 6"/></svg>',
    '          </button>',
    '          <button type="button" class="cal-nav-btn" data-cal-nav="next" aria-label="Bulan berikutnya" title="Bulan berikutnya">',
    '            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="9 18 15 12 9 6"/></svg>',
    '          </button>',
    '        </div>',
    '      </div>',
    '      <div class="cal-weekdays">', weekdayHeadersHtml, '</div>',
    '      <div class="cal-grid-7" role="grid" aria-label="Kalender Bulanan PIP">', dayButtonsHtml, '</div>',
    '      <div class="cal-legend" aria-label="Legenda warna titik kalender">',
    '        <span class="cal-legend-item"><i class="cal-event-dot cal-dot-agenda"></i>Agenda</span>',
    '        <span class="cal-legend-item"><i class="cal-event-dot cal-dot-cair"></i>Pencairan</span>',
    '        <span class="cal-legend-item"><i class="cal-event-dot cal-dot-deadline"></i>Aktivasi</span>',
    '        <span class="cal-legend-item"><i class="cal-event-dot cal-dot-sk"></i>SK / Laporan</span>',
    '      </div>',
    '    </div>',
    '    <div class="cal-right-col">',
    '      <div class="cal-agenda-box">',
    '        <div class="cal-agenda-head">',
    '          <div>',
    '            <div class="cal-kicker-row">',
    '              <span class="cal-agenda-kicker">Tanggal Terpilih</span>',
    selectedCdBadge,
    '            </div>',
    '            <div class="cal-agenda-date">', esc(formatIndonesianFullDate(selectedIso)), '</div>',
    '          </div>',
    '          <div class="btn-row">',
    editable ? '<button type="button" class="btn btn-sm btn-emerald" data-cal-add="1">+ Tambah Agenda</button>' : '',
    '            <button type="button" class="btn btn-sm" data-cal-copy="', esc(selectedIso), '" title="Salin tanggal format surat resmi">Salin Tgl</button>',
    '          </div>',
    '        </div>',
    filterBarHtml,
    agendaItemsHtml,
    editorFormHtml,
    '      </div>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('');
}

/**
 * Mounts and manages state transitions for the interactive 1-month Calendar Grid inside containerEl.
 */
export function mountCalendarGridWidget({
  containerEl,
  calState,
  cache,
  editable = false,
  includeTeamOnly = true,
  onSaveAgenda,
  onDeleteAgenda,
  onShareAgendaWa,
  onRequestLogin,
  onToast
}) {
  if (!containerEl) return;
  let editorAgenda = null;

  const repaint = () => {
    const eventsMap = collectCalendarEventsFromCache(cache, { includeTeamOnly });
    containerEl.innerHTML = renderCalendarGridHtml({
      year: calState.year,
      month: calState.month,
      selectedIso: calState.selectedIso,
      eventsMap,
      editable,
      editorAgenda,
      filterKind: calState.filterKind || 'all'
    });

    containerEl.querySelectorAll('[data-cal-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        calState.filterKind = btn.dataset.calFilter || 'all';
        repaint();
      });
    });

    const prevBtn = containerEl.querySelector('[data-cal-nav="prev"]');
    const nextBtn = containerEl.querySelector('[data-cal-nav="next"]');
    const todayBtn = containerEl.querySelector('[data-cal-today="1"]');
    const copyBtn = containerEl.querySelector('[data-cal-copy]');
    const addBtn = containerEl.querySelector('[data-cal-add="1"]');

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (calState.month === 0) {
          calState.month = 11;
          calState.year -= 1;
        } else {
          calState.month -= 1;
        }
        repaint();
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (calState.month === 11) {
          calState.month = 0;
          calState.year += 1;
        } else {
          calState.month += 1;
        }
        repaint();
      });
    }

    if (todayBtn) {
      todayBtn.addEventListener('click', () => {
        const now = new Date();
        calState.year = now.getFullYear();
        calState.month = now.getMonth();
        calState.selectedIso = getTodayIsoDate();
        repaint();
      });
    }

    containerEl.querySelectorAll('[data-cal-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const iso = btn.dataset.calDate;
        if (!iso) return;
        const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (m) {
          calState.year = Number(m[1]);
          calState.month = Number(m[2]) - 1;
        }
        calState.selectedIso = iso;
        if (editable) {
          editorAgenda = {
            id: '',
            tanggal: iso,
            judul: '',
            waktu: '',
            lokasi: '',
            audience: 'all',
            notifyActive: true,
            catatan: ''
          };
        } else {
          editorAgenda = null;
        }
        repaint();
        if (editable) {
          const titleEl = document.getElementById('cal-ag-title');
          if (titleEl) titleEl.focus();
        }
      });
    });

    const loginTrig = containerEl.querySelector('[data-cal-login-trigger="1"]');
    if (loginTrig && onRequestLogin) {
      loginTrig.addEventListener('click', () => onRequestLogin());
    }

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const letterDate = formatIndonesianLetterDate(calState.selectedIso);
        try {
          await navigator.clipboard.writeText(letterDate);
          if (onToast) onToast('Tanggal "' + letterDate + '" disalin ke clipboard.');
        } catch {
          if (onToast) onToast('Tanggal dipilih: ' + letterDate);
        }
      });
    }

    if (editable && addBtn) {
      addBtn.addEventListener('click', () => {
        editorAgenda = {
          id: '',
          tanggal: calState.selectedIso,
          judul: '',
          waktu: '',
          lokasi: '',
          audience: 'all',
          notifyActive: true,
          catatan: ''
        };
        repaint();
        const titleEl = document.getElementById('cal-ag-title');
        if (titleEl) titleEl.focus();
      });
    }

    const cancelBtn = document.getElementById('cal-ag-cancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        editorAgenda = null;
        repaint();
      });
    }

    const agForm = document.getElementById('cal-agenda-form');
    if (agForm && onSaveAgenda) {
      agForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          id: editorAgenda ? editorAgenda.id : '',
          tanggal: document.getElementById('cal-ag-date').value,
          judul: document.getElementById('cal-ag-title').value.trim(),
          waktu: document.getElementById('cal-ag-time').value.trim(),
          lokasi: document.getElementById('cal-ag-loc').value.trim(),
          audience: document.getElementById('cal-ag-aud').value,
          notifyActive: document.getElementById('cal-ag-notify').checked,
          catatan: document.getElementById('cal-ag-note').value.trim()
        };
        const saved = await onSaveAgenda(payload);
        if (saved && saved.tanggal) {
          const m = saved.tanggal.match(/^(\d{4})-(\d{2})-(\d{2})$/);
          if (m) {
            calState.year = Number(m[1]);
            calState.month = Number(m[2]) - 1;
          }
          calState.selectedIso = saved.tanggal;
        }
        editorAgenda = null;
        repaint();
      });
    }

    containerEl.querySelectorAll('[data-cal-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ag = ((cache && cache.agendaList) || []).find((x) => x.id === btn.dataset.calEdit);
        if (!ag) return;
        editorAgenda = { ...ag };
        repaint();
      });
    });

    containerEl.querySelectorAll('[data-cal-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.calDel;
        if (!id || !onDeleteAgenda) return;
        await onDeleteAgenda(id);
        editorAgenda = null;
        repaint();
      });
    });

    containerEl.querySelectorAll('[data-cal-wa]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ag = ((cache && cache.agendaList) || []).find((x) => x.id === btn.dataset.calWa);
        if (ag && onShareAgendaWa) onShareAgendaWa(ag);
      });
    });
  };

  repaint();
}

/**
 * Renders the seamless horizontal Infinite Logo Slider with soft left/right gradient fade,
 * CSS marquee animation that pauses on cursor hover, glowing perimeter borders, and clickable partner links.
 */
export function renderPartnerLogoSlider(containerEl, profil = {}, opts = {}) {
  if (!containerEl) return;
  const schoolName = profil.nomenklatur || 'SMPN 1 GONDANG';
  const bankName = profil.namaBankUker || 'BRI UNIT GONDANG';
  const npsn = String(profil.npsn || '20502646').trim() || '20502646';
  const logoSmpSrc = profil.logoSekolahDataUrl || './assets/img/logo-smpn1.png';
  const logoKabSrc = profil.logoKabDataUrl || './assets/img/logo-mojokerto.png';
  const rawWebsite = String(profil.website || '').trim();
  const useCustomWebsite =
    /^https?:\/\//i.test(rawWebsite) &&
    !/sekolah\.mojokertokab\.go\.id/i.test(rawWebsite);
  const schoolUrl = useCustomWebsite
    ? rawWebsite
    : 'https://sekolah.data.kemendikdasmen.go.id/pencarian/' + encodeURIComponent(npsn);

  const extArrowSvg =
    '<svg class="partner-link-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" aria-hidden="true">' +
    '<path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>';

  const partners = [
    {
      name: schoolName,
      role: 'Satuan Pendidikan Pelaksana',
      url: schoolUrl,
      title: 'Buka Profil Resmi ' + schoolName + ' di Kemendikdasmen',
      isImg: true,
      visual: '<img src="' + logoSmpSrc + '" alt="Logo Sekolah">'
    },
    {
      name: 'Pemkab Mojokerto',
      role: 'Dinas Pendidikan Daerah',
      url: 'https://dispendik.mojokertokab.go.id/',
      title: 'Buka Portal Resmi Dinas Pendidikan Kabupaten Mojokerto',
      isImg: true,
      visual: '<img src="' + logoKabSrc + '" alt="Logo Pemerintah Daerah">'
    },
    {
      name: bankName,
      role: 'Bank Penyalur SimPel PIP',
      url: 'https://bri.co.id/web/guest/tabungan-bri-simple',
      title: 'Buka Halaman Resmi Tabungan BRI SimPel (Bank BRI)',
      isImg: false,
      visual: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 21h18"/><path d="M3 10h18"/><path d="M5 6l7-3 7 3"/><path d="M4 10v11"/><path d="M20 10v11"/><path d="M8 14v3"/><path d="M12 14v3"/><path d="M16 14v3"/></svg>'
    },
    {
      name: 'Puslapdik Kemendikdasmen',
      role: 'Program Indonesia Pintar',
      url: 'https://puslapdik.kemendikdasmen.go.id/',
      title: 'Buka Portal Resmi Puslapdik Kemendikdasmen',
      isImg: false,
      visual: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>'
    },
    {
      name: 'SIPINTAR PIP',
      role: 'Sinkronisasi Data Nasional',
      url: 'https://pip.kemendikdasmen.go.id/home_v1',
      title: 'Buka Portal Resmi SIPINTAR Cek Penerima PIP Kemendikdasmen',
      isImg: false,
      visual: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>'
    },
    {
      name: 'Tim PIP & GNOTA Mandiri',
      role: 'Verifikasi & Anti-Monev',
      url: '#petunjuk',
      tabTarget: 'petunjuk',
      title: 'Buka Halaman Panduan Verifikasi & Tata Kelola Tim PIP Sekolah',
      isImg: false,
      visual: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>'
    }
  ];

  const buildItemsHtml = (isDuplicate = false) =>
    partners
      .map((p, idx) => {
        const isInternal = Boolean(p.tabTarget);
        const linkAttrs = isInternal
          ? 'href="' + esc(p.url) + '" data-partner-tab="' + esc(p.tabTarget) + '"'
          : 'href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer"';
        const tabIdxAttr = isDuplicate ? ' tabindex="-1"' : '';
        return (
          '<div class="partner-flow-unit">' +
          '  <a class="partner-logo-item partner-ring-' + ((idx % 4) + 1) + '" ' + linkAttrs + tabIdxAttr + ' title="' + esc(p.title) + '">' +
          '    <div class="partner-logo-mark' + (p.isImg ? ' is-img' : '') + '">' + p.visual + '</div>' +
          '    <div class="partner-logo-meta">' +
          '      <strong>' + esc(p.name) + extArrowSvg + '</strong>' +
          '      <span>' + esc(p.role) + '</span>' +
          '    </div>' +
          '  </a>' +
          '  <div class="partner-trail-connector partner-trail-' + ((idx % 4) + 1) + '" aria-hidden="true">' +
          '    <span class="partner-trail-beam"></span>' +
          '    <span class="partner-trail-spark"></span>' +
          '  </div>' +
          '</div>'
        );
      })
      .join('');

  const burstLayerHtml = [
    '<div class="partner-burst-layer" aria-hidden="true">',
    '  <span class="burst-node burst-n1"></span>',
    '  <span class="burst-node burst-n2"></span>',
    '  <span class="burst-node burst-n3"></span>',
    '  <span class="burst-node burst-n4"></span>',
    '  <span class="burst-spark bs-1"></span>',
    '  <span class="burst-spark bs-2"></span>',
    '  <span class="burst-spark bs-3"></span>',
    '  <span class="burst-spark bs-4"></span>',
    '  <span class="burst-spark bs-5"></span>',
    '  <span class="burst-spark bs-6"></span>',
    '</div>'
  ].join('');

  containerEl.innerHTML = [
    burstLayerHtml,
    '<div class="partner-slider-inner">',
    '  <div class="partner-slider-label">&#10024; Mitra Instansi, Bank Penyalur &amp; Ekosistem Layanan PIP &bull; Klik Lencana untuk Kunjungi Halaman</div>',
    '  <div class="logo-marquee-viewport" aria-label="Slider Logo Mitra PIP SMPN 1 Gondang">',
    '    <div class="logo-marquee-track">',
    '      <div class="logo-marquee-group">', buildItemsHtml(false), '</div>',
    '      <div class="logo-marquee-group" aria-hidden="true">', buildItemsHtml(true), '</div>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('');

  containerEl.querySelectorAll('a[data-partner-tab]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const targetTab = anchor.dataset.partnerTab;
      if (!targetTab) return;
      e.preventDefault();
      if (typeof opts.onOpenTab === 'function') {
        opts.onOpenTab(targetTab);
      } else {
        window.location.hash = '#' + targetTab;
      }
    });
  });
}

/**
 * Refreshes the Floating WhatsApp notification badge & agenda list without tearing down draft state.
 */
export function refreshWhatsappNotifications() {
  if (waWidgetCtrl && typeof waWidgetCtrl.refresh === 'function') {
    waWidgetCtrl.refresh();
  }
}

/**
 * Mounts the Floating WhatsApp CTA button at bottom-right with pulsing red numeric badge,
 * integrated Agenda & Pengumuman notification box (with mute & read state), and dynamic
 * Tim PIP recipients formatted as +628...
 */
export function initFloatingWhatsappWidget(rootEl, getProfilFn, options = {}) {
  if (!rootEl) return;

  let isOpen = waWidgetCtrl && waWidgetCtrl.rootEl === rootEl ? waWidgetCtrl.getIsOpen() : false;
  let isNotifOnly = false;
  let selectedIdx = 0;
  let customMessage = 'Halo Tim PIP SMPN 1 Gondang, saya ingin bertanya mengenai laporan / pencairan PIP.';

  const getCacheFn = options.getCacheFn || (() => ({}));
  const isUnlockedFn = options.isUnlockedFn || (() => false);
  const onJumpToDate = options.onJumpToDate || null;

  const quickTopics = [
    {
      label: 'Cara Isi Laporan & Foto PIP',
      msg: 'Halo Tim PIP SMPN 1 Gondang, mohon panduan cara mengisi rincian dana dan upload foto laporan PIP.'
    },
    {
      label: 'Bantuan Portal Siswa (NISN)',
      msg: 'Halo Tim PIP SMPN 1 Gondang, saya mengalami kendala saat verifikasi NISN & Tanggal Lahir di Portal Lapor Siswa.'
    },
    {
      label: 'Jadwal Pencairan / Berkas Fisik',
      msg: 'Halo Tim PIP SMPN 1 Gondang, saya ingin konfirmasi jadwal pengumpulan berkas fisik & pencairan dana PIP.'
    }
  ];

  const getActiveContacts = () => {
    const profil = typeof getProfilFn === 'function' ? getProfilFn() : {};
    const list = getTeamWaContacts(profil);
    return list.length
      ? list
      : [{ id: 'wa-default', nama: 'Tim PIP Sekolah', jabatan: 'Helpdesk PIP', wa: WHATSAPP_CTA_INTL }];
  };

  const buildWaHref = (rawPhone, msgText) => {
    const intl = formatIndonesianWaNumber(rawPhone) || WHATSAPP_CTA_INTL;
    return 'https://wa.me/' + intl + '?text=' + encodeURIComponent(msgText || '');
  };

  const buildNotifSectionHtml = (cache, includeTeamOnly, schoolTitle, notifOnlyMode = false) => {
    const info = getPipNotificationsFromCache(cache, { includeTeamOnly, maxDaysAhead: 30 });
    const muted = isPipNotifMuted();
    const readOnlyView = Boolean(notifOnlyMode || !includeTeamOnly);
    if (!info.items.length) {
      if (notifOnlyMode) {
        return {
          html: '<div class="wa-notif-box"><div class="wa-notif-empty">Belum ada agenda atau pengumuman PIP aktif saat ini.</div></div>',
          info
        };
      }
      return { html: '', info };
    }
    const topItems = readOnlyView ? info.items.slice(0, 25) : info.items.slice(0, 4);
    const shareText =
      'INFO AGENDA PIP ' + schoolTitle + ':\n' +
      topItems
        .map((it, i) => (i + 1) + '. [' + it.countdownLabel + '] ' + it.title + ' (' + formatIndonesianLetterDate(it.date) + ')')
        .join('\n');

    const rowsHtml = topItems
      .map((it) => {
        const tagCls = it.daysUntil === 0
          ? 'is-today'
          : (it.urgency === 'deadline' ? 'is-deadline' : (it.daysUntil === 1 ? 'is-soon' : (it.urgency === 'cair' ? 'is-cair' : '')));
        const rowCls = (!readOnlyView && !it.isRead ? ' is-unread' : '') + (it.daysUntil === 0 || it.urgency === 'deadline' ? ' is-urgent-row' : '') + (readOnlyView ? ' is-readonly' : '');
        const innerHtml =
          '  <div class="wa-notif-meta">' +
          '    <span class="wa-notif-tag ' + tagCls + '">' + esc(it.countdownLabel || it.kindLabel) + '</span>' +
          (it.isTeam ? '<span class="wa-notif-tag is-team">TIM PIP</span>' : '') +
          '    <small>' + esc(formatIndonesianLetterDate(it.date)) + '</small>' +
          '  </div>' +
          '  <div class="wa-notif-title">' + esc(it.title) + '</div>' +
          (it.detail ? '<div class="wa-notif-detail">' + esc(it.detail) + '</div>' : '');
        if (readOnlyView) {
          return '<div class="wa-notif-item' + rowCls + '">' + innerHtml + '</div>';
        }
        return (
          '<button type="button" class="wa-notif-item' + rowCls + '" data-wa-notif-id="' + esc(it.id) + '" data-wa-notif-iso="' + esc(it.date) + '">' +
          innerHtml +
          '</button>'
        );
      })
      .join('');

    const headToolsHtml = readOnlyView
      ? ''
      : [
          '    <div class="wa-notif-head-tools">',
          '      <button type="button" id="wa-notif-mute-btn" class="wa-mute-btn" title="' + (muted ? 'Nyalakan suara notifikasi' : 'Bisukan suara notifikasi') + '">' + (muted ? '&#128263;' : '&#128276;') + '</button>',
          info.unreadCount > 0
            ? '      <button type="button" id="wa-notif-mark-all" class="wa-link-btn">Tandai Dibaca</button>'
            : '      <span class="wa-read-pill">Terbaca</span>',
          '    </div>'
        ].join('');

    const actionsHtml = readOnlyView
      ? ''
      : [
          '  <div class="wa-notif-actions">',
          '    <button type="button" id="wa-notif-open-cal">Buka Kalender</button>',
          '    <a href="https://wa.me/?text=' + encodeURIComponent(shareText) + '" target="_blank" rel="noopener noreferrer">Bagikan WA</a>',
          '  </div>'
        ].join('');

    const html = [
      '<div class="wa-notif-box">',
      '  <div class="wa-notif-head">',
      '    <strong>Agenda &amp; Pengumuman (' + info.items.length + ')</strong>',
      headToolsHtml,
      '  </div>',
      rowsHtml,
      actionsHtml,
      '</div>'
    ].join('');

    return { html, info };
  };

  const render = () => {
    const profil = typeof getProfilFn === 'function' ? getProfilFn() : {};
    const cache = typeof getCacheFn === 'function' ? getCacheFn() : {};
    const includeTeamOnly = Boolean(typeof isUnlockedFn === 'function' && isUnlockedFn());
    const schoolTitle = (profil && profil.nomenklatur) || 'SMPN 1 Gondang';
    const contacts = getActiveContacts();
    if (selectedIdx >= contacts.length) selectedIdx = 0;
    const activeContact = contacts[selectedIdx] || contacts[0];
    const displayNum = formatDisplayPlus62(activeContact.wa);

    const { html: notifBoxHtml, info: notifInfo } = buildNotifSectionHtml(cache, includeTeamOnly, schoolTitle, isNotifOnly);
    const badgeCount = notifInfo.items.length;
    const badgeTxt = badgeCount > 9 ? '9+' : String(badgeCount);
    const badgeTitle = badgeCount + ' Agenda / Pengumuman PIP aktif' + (notifInfo.unreadCount > 0 ? (' (' + notifInfo.unreadCount + ' belum dibaca)') : '');
    const badgeHtml = badgeCount > 0
      ? '<span class="wa-notif-badge" id="wa-notif-badge" aria-live="polite" title="' + esc(badgeTitle) + '">' + badgeTxt + '</span>'
      : '<span class="wa-notif-badge" id="wa-notif-badge" style="display:none;" aria-live="polite">0</span>';
    const topNotifBtn = document.getElementById('btn-topbar-notif');
    const topNotifBadge = document.getElementById('topbar-notif-badge');
    if (topNotifBadge) {
      if (badgeCount > 0) {
        topNotifBadge.style.display = 'inline-flex';
        topNotifBadge.textContent = badgeTxt;
        topNotifBadge.title = badgeTitle;
      } else {
        topNotifBadge.style.display = 'none';
        topNotifBadge.textContent = '0';
      }
    }
    if (topNotifBtn) {
      topNotifBtn.classList.toggle('has-notifs', badgeCount > 0);
      topNotifBtn.title = badgeCount > 0 ? badgeTitle : 'Belum ada agenda/pengumuman PIP aktif';
      if (!topNotifBtn.dataset.waBound) {
        topNotifBtn.dataset.waBound = '1';
        topNotifBtn.addEventListener('click', () => {
          if (isOpen && isNotifOnly) {
            isOpen = false;
            isNotifOnly = false;
          } else {
            isOpen = true;
            isNotifOnly = true;
          }
          render();
        });
      }
    }

    const recipientChipsHtml = contacts
      .map(
        (c, idx) =>
          '<button type="button" class="wa-recipient-chip' + (idx === selectedIdx ? ' is-selected' : '') + '" data-wa-rec="' + idx + '">' +
          '  <strong>' + esc(c.nama) + '</strong>' +
          '  <span>' + esc(c.jabatan || 'Tim PIP') + ' &bull; ' + esc(formatDisplayPlus62(c.wa)) + '</span>' +
          '</button>'
      )
      .join('');

    const chipsHtml = quickTopics
      .map(
        (t, idx) =>
          '<button type="button" class="wa-topic-chip" data-wa-topic="' + idx + '">' +
          esc(t.label) +
          '</button>'
      )
      .join('');

    rootEl.innerHTML = [
      '<div class="wa-float-container">',
      '  <div class="wa-float-bubble', isOpen ? ' is-open' : '', isNotifOnly ? ' is-notif-only' : '', '" id="wa-float-bubble" role="dialog" aria-label="Notifikasi Agenda PIP &amp; WhatsApp Helpdesk" aria-hidden="', isOpen ? 'false' : 'true', '">',
      '    <div class="wa-bubble-head">',
      '      <div class="wa-bubble-avatar" aria-hidden="true">',
      isNotifOnly
        ? '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>'
        : '        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.11c-.24.68-1.42 1.3-1.95 1.38-.52.08-1.18.11-1.91-.12-.44-.14-1-.33-1.72-.64-3.02-1.31-4.99-4.37-5.14-4.57-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.05-2.52.27-.3.6-.38.8-.38h.58c.19 0 .44-.07.69.53.26.62.87 2.13.95 2.28.08.15.13.33.02.53-.1.2-.15.33-.3.5-.15.17-.32.38-.45.51-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.15 1.36 2.45 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.41-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.22.58.35.08.13.08.74-.16 1.42z"/></svg>',
      '      </div>',
      '      <div class="wa-bubble-title">',
      isNotifOnly
        ? '        <strong>Agenda &amp; Pengumuman PIP</strong><span>Informasi aktif sekolah</span>'
        : '        <strong>Helpdesk PIP ' + esc(schoolTitle) + '</strong><span>Tujuan: ' + esc(activeContact.nama) + ' (' + esc(displayNum) + ')</span>',
      '      </div>',
      '      <button type="button" class="wa-bubble-close" id="wa-bubble-close" aria-label="Tutup gelembung WhatsApp" title="Tutup">',
      '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
      '      </button>',
      '    </div>',
      '    <div class="wa-bubble-body">',
      notifBoxHtml,
      '      <div class="wa-greeting-msg">Assalamu\'alaikum / Halo! Pilih anggota Tim PIP tujuan di bawah, lalu pilih topik atau tulis pesan Anda:</div>',
      '      <div class="wa-recipient-list">', recipientChipsHtml, '</div>',
      '      <div class="wa-topic-list">', chipsHtml, '</div>',
      '      <textarea class="wa-msg-input" id="wa-custom-msg" rows="2" placeholder="Tulis pertanyaan Anda...">' , esc(customMessage), '</textarea>',
      '      <a class="wa-send-cta" id="wa-send-link" href="', esc(buildWaHref(activeContact.wa, customMessage)), '" target="_blank" rel="noopener noreferrer">',
      '        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2z"/></svg>',
      '        <span>Chat ', esc(activeContact.nama), ' (', esc(displayNum), ')</span>',
      '      </a>',
      '    </div>',
      '  </div>',
      '  <div class="wa-fab-wrap">',
      badgeHtml,
      '    <button type="button" class="wa-float-btn', isOpen ? ' is-active' : '', '" id="wa-float-toggle" aria-expanded="', isOpen ? 'true' : 'false', '" aria-controls="wa-float-bubble" title="Agenda, Pengumuman &amp; WhatsApp Tim PIP">',
      '      <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.11c-.24.68-1.42 1.3-1.95 1.38-.52.08-1.18.11-1.91-.12-.44-.14-1-.33-1.72-.64-3.02-1.31-4.99-4.37-5.14-4.57-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.05-2.52.27-.3.6-.38.8-.38h.58c.19 0 .44-.07.69.53.26.62.87 2.13.95 2.28.08.15.13.33.02.53-.1.2-.15.33-.3.5-.15.17-.32.38-.45.51-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.15 1.36 2.45 1.51.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.41-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.22.58.35.08.13.08.74-.16 1.42z"/></svg>',
      '    </button>',
      '  </div>',
      '</div>'
    ].join('');

    const toggleBtn = document.getElementById('wa-float-toggle');
    const closeBtn = document.getElementById('wa-bubble-close');
    const msgInput = document.getElementById('wa-custom-msg');
    const sendLink = document.getElementById('wa-send-link');
    const muteBtn = document.getElementById('wa-notif-mute-btn');
    const markAllBtn = document.getElementById('wa-notif-mark-all');
    const openCalBtn = document.getElementById('wa-notif-open-cal');

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        if (isOpen && isNotifOnly) {
          isNotifOnly = false;
        } else {
          isOpen = !isOpen;
          if (!isOpen) isNotifOnly = false;
        }
        render();
        if (isOpen && !isNotifOnly) {
          const inp = document.getElementById('wa-custom-msg');
          if (inp) inp.focus();
        }
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        isOpen = false;
        isNotifOnly = false;
        render();
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        setPipNotifMuted(!isPipNotifMuted());
        render();
      });
    }

    if (markAllBtn) {
      markAllBtn.addEventListener('click', () => {
        markAllPipNotificationsRead(cache, { includeTeamOnly });
        render();
      });
    }

    if (openCalBtn) {
      openCalBtn.addEventListener('click', () => {
        isOpen = false;
        render();
        if (onJumpToDate) onJumpToDate(notifInfo.items[0] ? notifInfo.items[0].date : getTodayIsoDate());
      });
    }

    rootEl.querySelectorAll('[data-wa-notif-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nid = btn.dataset.waNotifId;
        const iso = btn.dataset.waNotifIso;
        markPipNotificationRead(nid);
        isOpen = false;
        render();
        if (onJumpToDate && iso) onJumpToDate(iso);
      });
    });

    rootEl.querySelectorAll('[data-wa-rec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedIdx = Number(btn.dataset.waRec) || 0;
        render();
      });
    });

    if (msgInput && sendLink) {
      msgInput.addEventListener('input', (e) => {
        customMessage = e.target.value;
        sendLink.href = buildWaHref(activeContact.wa, customMessage);
      });
    }

    rootEl.querySelectorAll('[data-wa-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const topic = quickTopics[Number(btn.dataset.waTopic)];
        if (!topic) return;
        customMessage = topic.msg;
        if (msgInput) msgInput.value = customMessage;
        if (sendLink) sendLink.href = buildWaHref(activeContact.wa, customMessage);
      });
    });
  };

  waWidgetCtrl = {
    rootEl,
    refresh: render,
    getIsOpen: () => isOpen
  };

  render();
}

// =========================================================================
// BOTTOM DOCK BAR 5 SLOT + BOTTOM SHEET DRAWER ("Lainnya") GAYA SIM SEKOLAH PRO
// =========================================================================
let pipDockCtrl = null;

const DOCK_ICONS = {
  gauge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 12l4-4"/><path d="M12 7v1"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  printer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
  sync: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  install: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>'
};

export function syncPipBottomDockActive(activeTab, isUnlocked) {
  if (pipDockCtrl && typeof pipDockCtrl.update === 'function') {
    pipDockCtrl.update(activeTab, isUnlocked);
  }
}

export function initPipBottomDock({ onSelectTab, onOpenCalendar, onLogin, onLock, onInstall, isUnlockedFn, getActiveTabFn } = {}) {
  let dockEl = document.getElementById('pip-dock-bar');
  if (!dockEl) {
    dockEl = document.createElement('nav');
    dockEl.id = 'pip-dock-bar';
    dockEl.className = 'pip-dock-fixed no-print';
    dockEl.setAttribute('aria-label', 'Navigasi Bawah SIM-PIP');
    document.body.appendChild(dockEl);
  }
  let drawerBack = document.getElementById('pip-drawer-back');
  if (!drawerBack) {
    drawerBack = document.createElement('div');
    drawerBack.id = 'pip-drawer-back';
    drawerBack.className = 'pip-drawer-back hidden no-print';
    drawerBack.setAttribute('role', 'dialog');
    drawerBack.setAttribute('aria-modal', 'true');
    drawerBack.setAttribute('aria-label', 'Semua Menu SIM-PIP');
    document.body.appendChild(drawerBack);
  }

  let drawerOpen = false;
  const hasParentSimLink = Boolean(document.querySelector('a[href="../index.html"]'));

  const closeDrawer = () => {
    drawerOpen = false;
    drawerBack.classList.add('hidden');
    syncDockHighlight();
  };

  const syncDockHighlight = (tabOverride, unlockedOverride) => {
    const activeTab = tabOverride || (typeof getActiveTabFn === 'function' ? getActiveTabFn() : 'dashboard');
    const unlocked = unlockedOverride !== undefined ? Boolean(unlockedOverride) : Boolean(typeof isUnlockedFn === 'function' && isUnlockedFn());
    const primaryTabs = unlocked
      ? ['dashboard', 'siswa', 'cetak', 'nominasi']
      : ['dashboard', 'lapor', 'calendar', 'petunjuk'];
    dockEl.querySelectorAll('[data-pip-dock]').forEach((btn) => {
      const key = btn.dataset.pipDock;
      if (key === 'more') {
        btn.classList.toggle('is-active', drawerOpen || !primaryTabs.includes(activeTab));
      } else {
        btn.classList.toggle('is-active', key === activeTab && !drawerOpen);
      }
    });
  };

  const renderDrawerContent = (activeTab, unlocked) => {
    const items = unlocked
      ? [
          { tab: 'lapor', ico: 'check', title: 'Portal Lapor Siswa', desc: 'Tampilan lapor mandiri NISN + Tgl Lahir' },
          { tab: 'nota', ico: 'wallet', title: 'Rekap Nota & Saldo', desc: 'Pantau pemanfaatan & sisa dana 55 siswa' },
          { tab: 'wali', ico: 'users', title: 'Alih Wali & Pernyataan', desc: 'Surat pindah wali & pernyataan nota' },
          { tab: 'dokumen_tim', ico: 'doc', title: 'SK Tim, Cover & Monev', desc: 'Dokumen pelengkap resmi siap cetak' },
          { tab: 'sync', ico: 'sync', title: 'Impor & Sync 2 Arah', desc: 'MasterPIP Cloud, Backup JSON/ZIP & Excel' },
          { tab: 'pengaturan', ico: 'gear', title: 'Pengaturan & Cloud GAS', desc: 'Kop, WA Tim PIP, PIN & Link Setup' },
          { tab: 'petunjuk', ico: 'help', title: 'Petunjuk Aplikasi', desc: 'Panduan Siswa, Operator & Server GAS' },
          { action: 'install', ico: 'install', title: 'Install / Pasang App', desc: 'Pasang di HP, Tablet, iOS, iPad, Mac & PC' },
          { action: 'lock', ico: 'lock', title: 'Kunci Menu Admin', desc: 'Kembali ke Mode Aman Siswa', danger: true }
        ]
      : [
          { action: 'calendar', ico: 'calendar', title: 'Kalender Agenda PIP', desc: 'Jadwal pencairan, aktivasi & hitung mundur' },
          { tab: 'petunjuk', ico: 'help', title: 'Petunjuk Pengisian', desc: 'Cara foto & isi laporan PIP dengan benar' },
          { action: 'install', ico: 'install', title: 'Install / Pasang App', desc: 'Pasang di HP Android, iOS, iPad, Mac & PC' },
          { action: 'login', ico: 'lock', title: 'Login Tim PIP (PIN)', desc: 'Buka menu admin, cetak & sinkron 2 arah' }
        ];

    const backSimHtml = hasParentSimLink
      ? '<a class="pip-drawer-item" href="../index.html">' + DOCK_ICONS.home + '<div><strong>&larr; Kembali ke SIM Utama</strong><span>Halaman utama SIM Sekolah Pro</span></div></a>'
      : '';

    drawerBack.innerHTML = [
      '<div class="pip-drawer-sheet">',
      '  <div class="pip-drawer-handle" aria-hidden="true"></div>',
      '  <div class="pip-drawer-head">',
      '    <strong>Semua Menu SIM-PIP (' + (unlocked ? 'Tim Pengelola' : 'Siswa &amp; Ortu') + ')</strong>',
      '    <button type="button" class="pip-drawer-close" id="pip-drawer-close">Tutup</button>',
      '  </div>',
      '  <div class="pip-drawer-grid">',
      items.map((it) =>
        '<button type="button" class="pip-drawer-item' + (it.tab === activeTab ? ' is-active' : '') + (it.danger ? ' is-danger' : '') + '"' +
        (it.tab ? ' data-pip-drawer-tab="' + esc(it.tab) + '"' : '') +
        (it.action ? ' data-pip-drawer-act="' + esc(it.action) + '"' : '') + '>' +
        (DOCK_ICONS[it.ico] || DOCK_ICONS.grid) +
        '<div><strong>' + it.title + '</strong><span>' + it.desc + '</span></div></button>'
      ).join(''),
      backSimHtml,
      '  </div>',
      '</div>'
    ].join('');

    const closeBtn = drawerBack.querySelector('#pip-drawer-close');
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    drawerBack.querySelectorAll('[data-pip-drawer-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = b.dataset.pipDrawerTab;
        closeDrawer();
        if (onSelectTab) onSelectTab(t);
      });
    });
    drawerBack.querySelectorAll('[data-pip-drawer-act]').forEach((b) => {
      b.addEventListener('click', () => {
        const act = b.dataset.pipDrawerAct;
        closeDrawer();
        if (act === 'calendar' && onOpenCalendar) onOpenCalendar();
        else if (act === 'install' && onInstall) onInstall();
        else if (act === 'login' && onLogin) onLogin();
        else if (act === 'lock' && onLock) onLock();
      });
    });
  };

  const renderDock = (tabOverride, unlockedOverride) => {
    const activeTab = tabOverride || (typeof getActiveTabFn === 'function' ? getActiveTabFn() : 'dashboard');
    const unlocked = unlockedOverride !== undefined ? Boolean(unlockedOverride) : Boolean(typeof isUnlockedFn === 'function' && isUnlockedFn());
    const slots = unlocked
      ? [
          { key: 'dashboard', label: 'Beranda', ico: 'gauge' },
          { key: 'siswa', label: 'Data & Foto', ico: 'users' },
          { key: 'cetak', label: 'Cetak', ico: 'printer' },
          { key: 'nominasi', label: 'Nominasi', ico: 'doc' },
          { key: 'more', label: 'Lainnya', ico: 'grid' }
        ]
      : [
          { key: 'dashboard', label: 'Beranda', ico: 'gauge' },
          { key: 'lapor', label: 'Lapor PIP', ico: 'check' },
          { key: 'calendar', label: 'Kalender', ico: 'calendar' },
          { key: 'petunjuk', label: 'Petunjuk', ico: 'help' },
          { key: 'more', label: 'Lainnya', ico: 'grid' }
        ];

    dockEl.innerHTML =
      '<div class="pip-dock-inner">' +
      slots.map((s) =>
        '<button type="button" class="pip-dock-btn" data-pip-dock="' + s.key + '" aria-label="' + esc(s.label) + '">' +
        DOCK_ICONS[s.ico] +
        '<span>' + esc(s.label) + '</span></button>'
      ).join('') +
      '</div>';

    dockEl.querySelectorAll('[data-pip-dock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.pipDock;
        if (key === 'more') {
          if (drawerOpen) closeDrawer();
          else {
            drawerOpen = true;
            renderDrawerContent(
              typeof getActiveTabFn === 'function' ? getActiveTabFn() : 'dashboard',
              Boolean(typeof isUnlockedFn === 'function' && isUnlockedFn())
            );
            drawerBack.classList.remove('hidden');
            syncDockHighlight();
          }
          return;
        }
        closeDrawer();
        if (key === 'calendar') {
          if (onOpenCalendar) onOpenCalendar();
        } else if (onSelectTab) {
          onSelectTab(key);
        }
      });
    });

    syncDockHighlight(activeTab, unlocked);
  };

  drawerBack.onclick = (e) => {
    if (e.target === drawerBack) closeDrawer();
  };

  pipDockCtrl = { update: renderDock };
  renderDock();
}

/* =========================================================================
   SMART FLOATING MENU TOOLTIP ENGINE (SIM-PIP SMPN 1 Gondang)
   ========================================================================= */
(function initPipMenuTooltips() {
  if (typeof document === 'undefined' || window.__pipTipInit) return;
  window.__pipTipInit = true;
  var STORE_KEY = 'pip_menu_tooltip_v1';
  var enabled = true;
  try { if (localStorage.getItem(STORE_KEY) === '0') enabled = false; } catch (e) {}

  var TAB_TIPS = {
    dashboard: ['Dashboard PIP', 'Ringkasan statistik penerima PIP, progres kelengkapan berkas, kalender berbingkai warna mengalir & slider mitra resmi.'],
    siswa: ['Data Siswa Penerima', 'Kelola daftar penerima PIP, filter kelas/tahap/status laporan, cek kelengkapan 6 berkas & salin NISN.'],
    cetak: ['Cetak Dokumen PIP', 'Cetak SK penerima, rekap laporan pembukuan, tanda terima, dan bundel berkas dinas siap cetak.'],
    nominasi: ['Nominasi & Aktivasi', 'Pantau daftar nominasi penerima baru serta progres aktivasi rekening BRI SimPel.'],
    lapor: ['Lapor Dana & Foto PIP', 'Formulir unggah 6 berkas wajib: foto pencairan, barang & nota, akta lahir, KTP ayah/ibu, dan KK.'],
    petunjuk: ['Petunjuk Penggunaan', 'Panduan lengkap alur pencairan, aktivasi SimPel, cara unggah foto bukti & pelaporan ke Dinas Pendidikan.'],
    nota: ['Pembukuan & Nota', 'Catat rincian penggunaan dana PIP beserta foto barang/nota pembelian agar pembukuan rapi & akuntabel.'],
    wali: ['Rekap Wali Kelas', 'Pemantauan status pengumpulan laporan PIP per kelas untuk memudahkan koordinasi wali kelas.'],
    dokumen_tim: ['Dokumen Tim PIP', 'Kelola SK Tim PIP, surat pemberitahuan, serta arsip resmi koordinasi penerima PIP.'],
    sync: ['Sinkron Cloud 2 Arah', 'Hubungkan Google Apps Script (MasterPIP) untuk sinkronisasi 2 arah antara 28. LAPORAN PIP dan SIM Sekolah Pro.'],
    pengaturan: ['Pengaturan PIP', 'Atur identitas sekolah, tahap pencairan, pejabat penandatangan, keamanan PIN & cadangan data.']
  };

  var tipEl = null, showT = null, hideT = null, curEl = null, lastAt = 0, sEl = null, sTitle = '';
  function ensure() {
    if (tipEl && tipEl.isConnected) return tipEl;
    tipEl = document.createElement('div');
    tipEl.id = 'pipMenuHoverTip';
    tipEl.className = 'sim-hover-tip';
    tipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(tipEl);
    return tipEl;
  }
  function restoreTitle() {
    if (sEl && sTitle) { try { sEl.setAttribute('title', sTitle); } catch (e) {} }
    sEl = null; sTitle = '';
  }
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').replace(/[↗→‹›×]/g, '').trim(); }
  function escH(s) { return String(s || '').replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function resolve(el) {
    if (!el || !el.getAttribute) return null;
    if (el.hasAttribute('data-pip-more')) return { t: 'Semua Menu (Lainnya)', d: 'Buka laci daftar menu tambahan (Nota, Wali Kelas, Dokumen Tim, Sinkron Cloud & Pengaturan).', g: 'Dock Bawah', h: 'Klik untuk membuka laci' };
    var tk = el.getAttribute('data-tab') || el.getAttribute('data-pip-dock');
    if (tk && TAB_TIPS[tk]) {
      var isDock = el.classList && el.classList.contains('pip-dock-btn');
      var isDrawer = el.classList && el.classList.contains('drawer-item');
      return { t: TAB_TIPS[tk][0], d: TAB_TIPS[tk][1], g: isDock ? 'Dock Bawah' : (isDrawer ? 'Menu Laci' : 'Menu PIP'), h: 'Klik untuk membuka' };
    }
    if (el.getAttribute('data-cal-nav') === 'prev') return { t: 'Bulan Sebelumnya', d: 'Geser tampilan kalender agenda PIP ke bulan sebelumnya.', g: 'Kalender', h: '' };
    if (el.getAttribute('data-cal-nav') === 'next') return { t: 'Bulan Berikutnya', d: 'Geser tampilan kalender agenda PIP ke bulan berikutnya.', g: 'Kalender', h: '' };
    if (el.classList && el.classList.contains('partner-card-link')) {
      return { t: clean(el.getAttribute('title') || el.textContent) || 'Mitra PIP', d: 'Klik untuk langsung membuka halaman web resmi mitra ini di tab baru.', g: 'Mitra PIP', h: 'Buka tautan eksternal' };
    }
    var rawT = el.getAttribute('title') || el.getAttribute('aria-label');
    if (rawT && el.closest && el.closest('header, nav, .nav-bar, .pip-dock-fixed, .drawer-panel')) {
      return { t: clean(el.textContent) || 'Aksi Cepat', d: rawT, g: 'Aksi', h: '' };
    }
    return null;
  }
  function place(target, tip) {
    var r = target.getBoundingClientRect();
    var vw = window.innerWidth || 1280, vh = window.innerHeight || 720;
    tip.style.left = '0px'; tip.style.top = '0px';
    var tw = tip.offsetWidth || 240, th = tip.offsetHeight || 80, gap = 10;
    var inDock = target.closest && target.closest('.pip-dock-fixed, .pip-dock');
    var left = r.left + (r.width - tw) / 2;
    var top = (inDock || r.top > vh - th - 60) ? (r.top - th - gap) : (r.bottom + gap);
    if (top < 8) top = r.bottom + gap;
    if (top + th > vh - 8) top = r.top - th - gap;
    tip.style.left = Math.round(Math.max(8, Math.min(vw - tw - 8, left))) + 'px';
    tip.style.top = Math.round(Math.max(8, Math.min(vh - th - 8, top))) + 'px';
  }
  function show(target) {
    if (!enabled) return;
    if (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;
    var inf = resolve(target); if (!inf) return;
    var tip = ensure();
    restoreTitle();
    var ot = target.getAttribute('title');
    if (ot) { sEl = target; sTitle = ot; target.removeAttribute('title'); }
    tip.innerHTML = '<div class="sim-hover-tip-head"><span class="sim-hover-tip-title">' + escH(inf.t) + '</span><span class="sim-hover-tip-tag">' + escH(inf.g) + '</span></div><p class="sim-hover-tip-desc">' + escH(inf.d) + '</p>' + (inf.h ? '<div class="sim-hover-tip-hint">' + escH(inf.h) + '</div>' : '');
    place(target, tip);
    tip.classList.add('is-visible');
    lastAt = Date.now();
  }
  function hide(imm) {
    if (showT) { clearTimeout(showT); showT = null; }
    if (hideT) { clearTimeout(hideT); hideT = null; }
    var fn = function () { if (tipEl) tipEl.classList.remove('is-visible'); restoreTitle(); curEl = null; };
    if (imm) fn(); else hideT = setTimeout(fn, 60);
  }
  var SEL = '.nav-btn[data-tab],.drawer-item[data-tab],.pip-dock-btn[data-pip-dock],[data-pip-more],[data-cal-nav],.partner-card-link,header [title],nav [title]';
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType === 'touch') return;
    var t = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (!t || (curEl === t && tipEl && tipEl.classList.contains('is-visible'))) return;
    if (hideT) { clearTimeout(hideT); hideT = null; }
    if (showT) clearTimeout(showT);
    curEl = t;
    showT = setTimeout(function () { show(t); }, (Date.now() - lastAt < 550) ? 40 : 170);
  }, true);
  document.addEventListener('pointerout', function (e) {
    if (!curEl) return;
    var rel = e.relatedTarget;
    if (rel && curEl.contains && curEl.contains(rel)) return;
    if (!(rel && rel.closest && rel.closest(SEL))) hide(false);
  }, true);
  document.addEventListener('pointerdown', function () { hide(true); }, true);
  document.addEventListener('scroll', function () { hide(true); }, true);
  document.addEventListener('focusin', function (e) {
    var t = e.target && e.target.closest ? e.target.closest(SEL) : null;
    if (t) { curEl = t; showT = setTimeout(function () { show(t); }, 100); }
  }, true);
  document.addEventListener('focusout', function () { hide(true); }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') hide(true);
    if (e.altKey && (e.key === 'h' || e.key === 'H')) {
      enabled = !enabled;
      try { localStorage.setItem(STORE_KEY, enabled ? '1' : '0'); } catch (err) {}
      if (!enabled) hide(true);
    }
  });
  window.PipMenuTooltip = { isEnabled: function () { return enabled; }, setEnabled: function (v) { enabled = !!v; try { localStorage.setItem(STORE_KEY, enabled ? '1' : '0'); } catch (err) {} if (!enabled) hide(true); }, resolve: resolve };
})();
